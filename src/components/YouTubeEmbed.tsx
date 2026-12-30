import { Youtube } from 'lucide-react';
import { extractYouTubeId } from '@/lib/utils';

interface YouTubeEmbedProps {
  url: string;
  title?: string;
}

export function YouTubeEmbed({ url, title }: YouTubeEmbedProps) {
  const videoId = extractYouTubeId(url);
  if (!videoId) {
    return (
      <div className="w-full aspect-video rounded-xl bg-zinc-900/90 border border-dashed border-zinc-700 flex flex-col items-center justify-center p-4 text-center">
        <Youtube className="w-8 h-8 text-zinc-600 mb-2" />
        <p className="text-xs text-zinc-400 font-medium">
          Sin video de YouTube válido
        </p>
        <p className="text-[11px] text-zinc-600 mt-0.5">
          Pegá un link de youtube.com, youtu.be o Shorts
        </p>
      </div>
    );
  }

  return (
    <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-zinc-800 shadow-inner">
      <iframe
        className="w-full h-full"
        src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`}
        title={title || 'Video del ejercicio'}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    </div>
  );
}
