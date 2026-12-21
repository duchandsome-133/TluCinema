import React from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function TrailerModal() {
  const { trailerUrl, setTrailerUrl } = useApp();
  if (!trailerUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={() => setTrailerUrl(null)}
    >
      <div
        className="w-full max-w-4xl bg-black rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#0b1320] text-white">
          <h4 className="font-oswald uppercase text-lg font-semibold">
            Trailer — {trailerUrl.title}
          </h4>
          <button
            onClick={() => setTrailerUrl(null)}
            className="p-1 rounded-full hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="aspect-video w-full bg-black">
          <iframe
            title={trailerUrl.title}
            src={trailerUrl.url}
            className="w-full h-full"
            allow="autoplay; encrypted-media"
            allowFullScreen
          />
        </div>
      </div>
    </div>
  );
}
