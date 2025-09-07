import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(req: NextRequest) {
  const { conversation } = await req.json();

  if (!conversation || conversation.length === 0) {
    return NextResponse.json({ error: "Conversation is empty" }, { status: 400 });
  }

  const formattedConversation = conversation
    .map((entry: { speaker: string; text: string; }) => `${entry.speaker}: ${entry.text}`)
    .join("\n");

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4",
      messages: [
        {
          role: "system",
          content: `You are an expert interview coach. Analyze the following product management interview conversation and provide feedback. The user is the 'You' in the conversation. Provide a score out of 10, a list of strengths, and a list of areas to improve. Respond with a JSON object in the format: {"score": number, "strengths": ["strength1", "strength2"], "areasToImprove": ["area1", "area2"]}.`,
        },
        { role: "user", content: formattedConversation },
      ],
      response_format: { type: "json_object" },
    });

    const feedbackJson = completion.choices[0].message.content;

    if (!feedbackJson) {
      return NextResponse.json(
        { error: "Could not generate feedback" },
        { status: 500 }
      );
    }

    return NextResponse.json(JSON.parse(feedbackJson));
  } catch (error) {
    console.error("Error generating feedback:", error);
    return NextResponse.json(
      { error: "Error generating feedback" },
      { status: 500 }
    );
  }
}
