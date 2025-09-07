import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { questions } from "@/lib/questions";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const getNextQuestion = (conversationHistory: { role: "system" | "user" | "assistant"; content: string }[]): string => {
  const askedQuestions = conversationHistory
    .filter(m => m.role === 'assistant')
    .map(m => m.content);
  
  const availableQuestions = questions.filter(q => !askedQuestions.includes(q));

  if (availableQuestions.length > 0) {
    const randomIndex = Math.floor(Math.random() * availableQuestions.length);
    return availableQuestions[randomIndex];
  }
  
  // Fallback if all questions have been asked
  return "Let's switch gears. What is a product you admire, and how would you improve it?";
};

export async function POST(req: NextRequest) {
  const { message, conversation } = await req.json();

  const conversationHistory = conversation.map((entry: { speaker: string; text: string; }) => ({
    role: entry.speaker === "Interviewer" ? "assistant" : "user",
    content: entry.text,
  }));

  try {
    const nextQuestion = getNextQuestion(conversationHistory);

    const speech = await openai.audio.speech.create({
      model: "tts-1",
      voice: "alloy",
      input: nextQuestion,
    });

    const buffer = Buffer.from(await speech.arrayBuffer());

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "X-Question-Text": encodeURIComponent(nextQuestion),
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Error generating response" },
      { status: 500 }
    );
  }
}
