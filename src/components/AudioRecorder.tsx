"use client";

import { useState, useRef, useEffect } from "react";

const SILENCE_THRESHOLD = -50; // in dB
const PAUSE_DURATION = 2000; // in ms

interface AudioRecorderProps {
  onTranscription: (transcription: string) => void;
  disabled?: boolean;
}

export default function AudioRecorder({ onTranscription, disabled }: AudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  const silenceTimer = useRef<NodeJS.Timeout | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const source = useRef<MediaStreamAudioSourceNode | null>(null);

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder.current = new MediaRecorder(stream);
    mediaRecorder.current.ondataavailable = (event) => {
      audioChunks.current.push(event.data);
    };
    mediaRecorder.current.onstop = async () => {
      setIsLoading(true);
      const audioBlob = new Blob(audioChunks.current, { type: "audio/webm" });
      const file = new File([audioBlob], "recording.webm", {
        type: "audio/webm",
      });

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      const { transcription } = await response.json();
      onTranscription(transcription);
      audioChunks.current = [];
      setIsLoading(false);
    };

    audioContext.current = new AudioContext();
    analyser.current = audioContext.current.createAnalyser();
    source.current = audioContext.current.createMediaStreamSource(stream);
    source.current.connect(analyser.current);
    analyser.current.fftSize = 2048;

    mediaRecorder.current.start();
    setIsRecording(true);
    detectSilence();
  };

  const stopRecording = () => {
    if (mediaRecorder.current && isRecording) {
      mediaRecorder.current.stop();
      setIsRecording(false);
      if (silenceTimer.current) {
        clearTimeout(silenceTimer.current);
      }
      if (audioContext.current) {
        audioContext.current.close();
      }
    }
  };

  const detectSilence = () => {
    if (analyser.current) {
      const data = new Float32Array(analyser.current.frequencyBinCount);
      analyser.current.getFloatFrequencyData(data);
      const average = data.reduce((a, b) => a + b, 0) / data.length;

      if (average < SILENCE_THRESHOLD) {
        if (!silenceTimer.current) {
          silenceTimer.current = setTimeout(() => {
            stopRecording();
          }, PAUSE_DURATION);
        }
      } else {
        if (silenceTimer.current) {
          clearTimeout(silenceTimer.current);
          silenceTimer.current = null;
        }
      }
    }
    if (isRecording) {
      requestAnimationFrame(detectSilence);
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  useEffect(() => {
    return () => {
      if (silenceTimer.current) {
        clearTimeout(silenceTimer.current);
      }
      if (audioContext.current) {
        audioContext.current.close();
      }
    };
  }, []);

  return (
    <div className="flex flex-col items-center">
      <button
        onClick={handleToggleRecording}
        disabled={isLoading || disabled}
        className={`w-16 h-16 rounded-full ${
          isRecording ? "bg-red-500" : "bg-green-500"
        } disabled:bg-gray-400`}
      >
        {isLoading ? "..." : isRecording ? "Stop" : "Record"}
      </button>
    </div>
  );
}
