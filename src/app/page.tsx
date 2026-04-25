'use client';

import dynamic from 'next/dynamic';

// Disable Server-Side Rendering for the Transcriber component to prevent ffmpeg.wasm Node.js errors
const Transcriber = dynamic(() => import('../components/Transcriber'), { ssr: false });

export default function Home() {
  return (
    <main className="container">
      <h1>Video Transcriber</h1>
      <p className="subtitle">
        Turn your video into high-quality subtitles entirely in your browser. 
      </p>
      
      <Transcriber />
    </main>
  );
}
