"use client";

import { useState, useEffect, useRef } from "react";
import AudioRecorder from "@/components/AudioRecorder";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { questions } from "@/lib/questions";

const INTERVIEW_DURATION = 15 * 60; // 15 minutes
const INACTIVITY_TIMEOUT = 30 * 1000; // 30 seconds

interface ConversationEntry {
  speaker: "Interviewer" | "You";
  text: string;
}

const getRandomQuestion = (currentConversation: ConversationEntry[]) => {
  const askedQuestions = new Set(currentConversation.filter(c => c.speaker === 'Interviewer').map(c => c.text));
  const availableQuestions = questions.filter(q => !askedQuestions.has(q));
  if (availableQuestions.length === 0) {
    return "That's all the questions I have for now. Tell me more about your problem-solving process."; // Fallback question
  }
  const randomIndex = Math.floor(Math.random() * availableQuestions.length);
  return availableQuestions[randomIndex];
};

export default function Interview() {
  const [conversation, setConversation] = useState<ConversationEntry[]>(() => [
    { speaker: "Interviewer", text: questions[0] },
  ]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(INTERVIEW_DURATION);
  const router = useRouter();
  const { data: session, status } = useSession();
  const inactivityTimer = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/');
    }
  }, [status, router]);

  const endInterview = () => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    sessionStorage.setItem(
      "interviewConversation",
      JSON.stringify(conversation)
    );
    router.push("/feedback");
  };

  const resetInactivityTimer = () => {
    if (inactivityTimer.current) {
      clearTimeout(inactivityTimer.current);
    }
    inactivityTimer.current = setTimeout(() => {
      endInterview();
    }, INACTIVITY_TIMEOUT);
  };

  const speakQuestion = async (questionText: string) => {
      setIsLoading(true);
      try {
        const response = await fetch('/api/text-to-speech', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: questionText }),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            console.error("Failed to fetch question audio.", {
                status: response.status,
                body: errorBody,
            });
            // Don't return, just log the error. The question is already on screen.
        } else {
            const audioBlob = await response.blob();
            const url = URL.createObjectURL(audioBlob);
            setAudioUrl(url); // This will trigger the useEffect to play the audio
        }
      } catch (error) {
          console.error("Error in speakQuestion:", error);
      } finally {
          setIsLoading(false);
      }
  };

  const handleTranscription = async (transcription: string) => {
    setIsLoading(true);
    resetInactivityTimer();

    const newConversation = [...conversation, { speaker: "You" as const, text: transcription }];
    const nextQuestion = getRandomQuestion(newConversation);
    
    setConversation([...newConversation, { speaker: "Interviewer" as const, text: nextQuestion }]);
    await speakQuestion(nextQuestion);
  };
  
  const handleSkipQuestion = async () => {
    setIsLoading(true);
    resetInactivityTimer();

    const nextQuestion = getRandomQuestion(conversation);
    // Add a placeholder for the skipped question answer for context if needed, or just the new question
    setConversation(prev => [...prev, { speaker: "You", text: "[SKIPPED]" }, { speaker: "Interviewer", text: nextQuestion }]);
    await speakQuestion(nextQuestion);
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prevTime) => {
        if (prevTime <= 1) {
          clearInterval(timer);
          endInterview();
          return 0;
        }
        return prevTime - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [endInterview]);

  useEffect(() => {
    // Play the very first question on component mount, only when authenticated
    if (status === 'authenticated' && conversation.length === 1) {
        speakQuestion(conversation[0].text);
        resetInactivityTimer();
    }

    return () => {
      if (inactivityTimer.current) {
        clearTimeout(inactivityTimer.current);
      }
    };
  }, [status]); // Rerun when session status changes

  useEffect(() => {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(e => console.error("Audio play failed:", e));
      audio.onended = () => {
        resetInactivityTimer();
      };
    }
  }, [audioUrl]);

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds < 10 ? "0" : ""}${remainingSeconds}`;
  };

  const currentQuestion = conversation.filter(c => c.speaker === 'Interviewer').pop()?.text || "Loading...";

  if (status === 'loading') {
    return <div className="flex items-center justify-center min-h-screen">Loading session...</div>;
  }

  if (status === 'unauthenticated') {
    return null; // Or a message, but the redirect will handle it
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-4 text-gray-800">
      <div className="absolute top-4 right-4 text-lg font-mono bg-white px-3 py-1 rounded-lg shadow">
        {formatTime(timeLeft)}
      </div>
      <h1 className="text-3xl md:text-4xl font-bold mb-8 text-center text-gray-900">Interview in Progress</h1>
      <div className="w-full max-w-2xl p-6 bg-white rounded-lg shadow-xl">
        <div className="mb-6">
            <p className="text-xl mb-4 font-semibold text-gray-700">Interviewer:</p>
            <p className="text-lg text-black min-h-[6rem] flex items-center justify-center text-center p-4 bg-gray-100 rounded-md">
                {currentQuestion}
            </p>
        </div>
        <div className="flex items-center justify-center my-8">
          <AudioRecorder onTranscription={handleTranscription} disabled={isLoading} />
        </div>
      </div>
      <div className="flex gap-4 mt-8">
        <button
          onClick={handleSkipQuestion}
          disabled={isLoading}
          className="px-6 py-2 font-bold text-white bg-blue-500 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 disabled:bg-gray-400 transition-colors"
        >
          Skip Question
        </button>
        <button
          onClick={endInterview}
          className="px-6 py-2 font-bold text-white bg-red-500 rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-opacity-50"
        >
          End Interview
        </button>
      </div>
    </div>
  );
}
