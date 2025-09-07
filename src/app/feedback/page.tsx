"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { db } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { useRouter } from "next/navigation";

interface ConversationEntry {
  speaker: "Interviewer" | "You";
  text: string;
}

interface FeedbackData {
  strengths: string[];
  areasToImprove: string[];
  score: number;
}

export default function Feedback() {
  const { data: session } = useSession();
  const router = useRouter();
  const [feedback, setFeedback] = useState<FeedbackData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [conversation, setConversation] = useState<ConversationEntry[]>([]);

  useEffect(() => {
    const storedConversation = sessionStorage.getItem("interviewConversation");
    if (storedConversation) {
      setConversation(JSON.parse(storedConversation));
    } else {
      // Handle case where there's no conversation data
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session && conversation.length > 0) {
      const generateAndSaveFeedback = async () => {
        setIsLoading(true);
        try {
          // 1. Generate Feedback from OpenAI
          const response = await fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conversation }),
          });
          const feedbackData: FeedbackData = await response.json();
          setFeedback(feedbackData);

          // 2. Save interview and feedback to Firebase
          await addDoc(collection(db, "interviews"), {
            userId: session.user?.email,
            timestamp: serverTimestamp(),
            conversation: conversation,
            score: feedbackData?.score || 0,
            feedback: {
              strengths: feedbackData?.strengths || [],
              areasToImprove: feedbackData?.areasToImprove || [],
            },
          });
        } catch (error) {
          console.error("Failed to get or save feedback:", error);
          // Optionally, set some error state to show the user
        } finally {
          setIsLoading(false);
        }
      };
      generateAndSaveFeedback();
    }
  }, [session, conversation]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <h1 className="text-4xl font-bold mb-8">Generating Feedback...</h1>
        <p>Please wait while we analyze your interview.</p>
      </div>
    );
  }

  if (!feedback) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen">
        <h1 className="text-4xl font-bold mb-8">Could not load feedback.</h1>
        <p>There was an error generating or retrieving your feedback.</p>
        <button
          onClick={() => router.push("/")}
          className="mt-8 bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
        >
          Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4">
      <h1 className="text-3xl md:text-4xl font-bold mb-8 text-center">Interview Feedback</h1>
      <div className="w-full max-w-md p-6 bg-white rounded-lg shadow-md">
        <div className="text-center mb-6">
          <p className="text-xl font-semibold">Overall Score</p>
          <p className="text-5xl font-bold text-blue-600">{feedback.score}/10</p>
        </div>
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-4 text-green-600">Strengths</h2>
          <ul className="list-disc list-inside space-y-2">
                          {feedback.strengths?.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
          </ul>
        </div>
        <div>
          <h2 className="text-2xl font-bold mb-4 text-red-600">Areas to Improve</h2>
          <ul className="list-disc list-inside space-y-2">
            {feedback.areasToImprove?.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </div>
      </div>
      <button
        onClick={() => router.push("/")}
        className="mt-8 bg-blue-500 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
      >
        Back to Home
      </button>
    </div>
  );
}
