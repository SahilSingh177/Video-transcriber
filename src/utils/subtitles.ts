export type SubtitleSegment = {
  start: number;
  end: number;
  text: string;
};

// Formats seconds into HH:MM:SS,mmm for SRT
function formatTimeSRT(seconds: number): string {
    const pad = (num: number, size: number) => ('000' + num).slice(size * -1);
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${pad(hrs, 2)}:${pad(mins, 2)}:${pad(secs, 2)},${pad(ms, 3)}`;
}

export function generateSRT(segments: SubtitleSegment[]): string {
  let srt = '';
  segments.forEach((segment, index) => {
    srt += `${index + 1}\n`;
    srt += `${formatTimeSRT(segment.start)} --> ${formatTimeSRT(segment.end)}\n`;
    srt += `${segment.text.trim()}\n\n`;
  });
  return srt;
}

