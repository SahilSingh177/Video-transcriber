'use client';

import React, { useState, useRef, useEffect } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { generateSRT, SubtitleSegment } from '../utils/subtitles';
import { UploadCloud, Download, Loader2, FileVideo } from 'lucide-react';

export default function Transcriber() {
  const [status, setStatus] = useState<string>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [subtitles, setSubtitles] = useState<{ srt: string } | null>(null);
  const [originalName, setOriginalName] = useState<string>('subtitles');
  
  const ffmpegRef = useRef(new FFmpeg());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    loadFFmpeg();
  }, []);

  const loadFFmpeg = async () => {
    try {
      const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
      const ffmpeg = ffmpegRef.current;
      ffmpeg.on('progress', ({ progress }) => {
        setProgress(Math.round(progress * 100));
      });
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      setIsReady(true);
    } catch (e) {
      console.error("FFmpeg load failed", e);
      setStatus('error');
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatus('extracting');
    setProgress(0);
    setSubtitles(null);
    
    // Strip file extension
    const extensionIdx = file.name.lastIndexOf('.');
    const basename = extensionIdx !== -1 ? file.name.substring(0, extensionIdx) : file.name;
    setOriginalName(basename);

    const ffmpeg = ffmpegRef.current;
    
    try {
      await ffmpeg.writeFile('input.mp4', await fetchFile(file));
      
      // Extract audio with lame mp3 and break into 10 minute chunks using -f segment
      await ffmpeg.exec([
        '-i', 'input.mp4',
        '-vn',
        '-c:a', 'libmp3lame',
        '-q:a', '5',
        '-f', 'segment',
        '-segment_time', '600',
        'chunk_%03d.mp3'
      ]);

      setStatus('transcribing');
      setProgress(0);
      
      const files = await ffmpeg.listDir('.');
      const chunkFiles = files.filter(f => f.name.startsWith('chunk_') && f.name.endsWith('.mp3'));
      chunkFiles.sort((a, b) => a.name.localeCompare(b.name));

      let allSegments: SubtitleSegment[] = [];
      const chunkDuration = 600;

      for (let i = 0; i < chunkFiles.length; i++) {
        const chunkName = chunkFiles[i].name;
        setProgress(Math.round((i / chunkFiles.length) * 100));
        
        const chunkData = await ffmpeg.readFile(chunkName) as Uint8Array;
        const audioBlob = new Blob([chunkData as any], { type: 'audio/mp3' });
        const audioFile = new File([audioBlob], `audio_${i}.mp3`, { type: 'audio/mp3' });

        const formData = new FormData();
        formData.append('file', audioFile);
        formData.append('model', 'whisper-large-v3-turbo');

        const res = await fetch('/api/transcribe', {
          method: 'POST',
          body: formData
        });

        if (!res.ok) {
           const err = await res.json();
           throw new Error(err.error || `Failed to transcribe chunk ${i}`);
        }

        const transcription = await res.json();
        
        const offset = i * chunkDuration;
        const adjustedSegments = (transcription.segments || []).map((seg: any) => ({
          ...seg,
          start: seg.start + offset,
          end: seg.end + offset
        }));

        allSegments = [...allSegments, ...adjustedSegments];
      }

      setProgress(100);
      setStatus('done');

      const srt = generateSRT(allSegments);
      setSubtitles({ srt });

    } catch (err: any) {
      console.error(err);
      setStatus('error');
      alert(`An error occurred: ${err.message}`);
    } finally {
      // Cleanup
      try {
        const files = await ffmpeg.listDir('.');
        for (const f of files) {
          if (!f.isDir) await ffmpeg.deleteFile(f.name);
        }
      } catch (e) {}
    }
  };

  const downloadFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusMessages: Record<string, string> = {
    idle: 'Drop a video or click here',
    extracting: 'Extracting audio safely in your browser...',
    transcribing: 'Groq Whisper is transcribing your chunks...',
    done: 'Transcription Complete!',
    error: 'An error occurred during processing.'
  };

  return (
    <div style={{ width: '100%', maxWidth: '800px', margin: '0 auto' }}>
      <input 
        type="file" 
        accept="video/*,audio/*" 
        ref={fileInputRef} 
        onChange={handleFileSelect} 
        style={{ display: 'none' }} 
      />

      <div 
        className={`dropzone ${status !== 'idle' && status !== 'error' && status !== 'done' ? 'active' : ''}`}
        onClick={() => {
           if (isReady && (status === 'idle' || status === 'error' || status === 'done')) {
             fileInputRef.current?.click();
           }
        }}
        style={{ opacity: isReady ? 1 : 0.5, cursor: isReady ? 'pointer' : 'wait' }}
      >
        {status === 'idle' || status === 'error' ? (
           <UploadCloud className="dropzone-icon" size={48} />
        ) : status === 'done' ? (
           <FileVideo className="dropzone-icon" size={48} />
        ) : (
           <Loader2 className="dropzone-icon spinner" size={48} />
        )}
        <p>
          {isReady ? (
            <><span>Choose a media file</span> or drag & drop</>
          ) : (
             <>Loading FFmpeg WASM Core Engine...</>
          )}
        </p>
        <p style={{ fontSize: '0.875rem' }}>Up to 3GB supported locally via browser chunking</p>
      </div>

      {(status === 'extracting' || status === 'transcribing') && (
        <div className="status-card">
          <div className="status-header">
            <Loader2 size={18} className="spinner" />
            <span>{statusMessages[status]}</span>
          </div>
          <div className="progress-bar">
             <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="progress-text">
            <span>{status === 'extracting' ? 'FFmpeg Conversion' : 'Calling Groq API'}</span>
            <span>{progress}%</span>
          </div>
        </div>
      )}

      {subtitles && status === 'done' && (
         <div className="status-card" style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <button className="btn" onClick={() => downloadFile(subtitles.srt, `${originalName}.srt`)}>
              <Download size={18} />
              Download .SRT
            </button>
         </div>
      )}
    </div>
  );
}
