import React, { useEffect, useState } from 'react';
import Game from './Game';
import { FRUIT_LEVELS } from './constants';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [loadedTextures, setLoadedTextures] = useState<Record<number, HTMLCanvasElement> | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(true);

  useEffect(() => {
    async function loadAllTextures() {
      try {
        const texturePromises = FRUIT_LEVELS.map((fruit) => {
          // A missing texture must not fail the whole load: resolve with null
          // and Game.tsx falls back to a colored circle for that level.
          return new Promise<[number, HTMLCanvasElement | null]>((resolve) => {
            const img = new Image();
            img.src = fruit.url;
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0);
                resolve([fruit.level, canvas]);
              } else {
                console.warn(`Could not get 2d context for fruit ${fruit.level}`);
                resolve([fruit.level, null]);
              }
            };
            img.onerror = () => {
              console.warn(`Failed to load image: ${fruit.url}. Level ${fruit.level} will use the fallback texture.`);
              resolve([fruit.level, null]);
            };
          });
        });

        const results = await Promise.all(texturePromises);
        const textureMap: Record<number, HTMLCanvasElement> = {};
        results.forEach(([level, canvas]) => {
          if (canvas) {
            textureMap[level] = canvas;
          }
        });

        setLoadedTextures(textureMap);
      } catch (error) {
        console.error("Error loading textures:", error);
      } finally {
        setLoading(false);
      }
    }

    loadAllTextures();
  }, []);

  if (loading) {
    return (
      <div className="w-full h-[100dvh] flex items-center justify-center bg-[#fdfaf3]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-[#ff6b6b] border-t-transparent rounded-full animate-spin"></div>
          <span className="text-slate-500 font-medium animate-pulse">Caricamento...</span>
        </div>
      </div>
    );
  }

  if (!loadedTextures) {
    return (
      <div className="w-full h-[100dvh] flex items-center justify-center bg-[#fdfaf3]">
        <span className="text-red-500">Errore nel caricamento delle risorse.</span>
      </div>
    );
  }

  return (
    <div className={cn("w-full h-[100dvh] flex items-center justify-center transition-colors", darkMode ? "bg-[#15152b]" : "bg-[#f4eefb]")} style={{ margin: 0, padding: 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' }}>
      <Game loadedTextures={loadedTextures} darkMode={darkMode} setDarkMode={setDarkMode} />
    </div>
  );
}