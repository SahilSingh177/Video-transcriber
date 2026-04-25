import { NextResponse } from 'next/server';
import OpenAI from 'openai';

export async function POST(req: Request) {
  try {
    const openai = new OpenAI({
      apiKey: process.env.GROQ_API_KEY || '',
      baseURL: 'https://api.groq.com/openai/v1',
    });

    const formData = await req.formData();
    const file = formData.get('file') as File;
    const model = formData.get('model') as string || 'whisper-large-v3-turbo';
    
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const transcription = await openai.audio.transcriptions.create({
      file: file,
      model: model,
      response_format: 'verbose_json',
    });

    return NextResponse.json(transcription);
  } catch (error: any) {
    console.error("Transcription error:", error);
    return NextResponse.json({ error: error.message || "Error transcribing audio" }, { status: 500 });
  }
}
