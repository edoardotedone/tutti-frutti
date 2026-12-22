/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, memo, useMemo } from 'react';
import Matter from 'matter-js';
import { Trophy, RefreshCw, Moon, Sun, Volume2, VolumeX, Vibrate } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { FRUIT_LEVELS, CANVAS_WIDTH, CANVAS_HEIGHT, GAME_OVER_Y, SPAWN_Y, type FruitLevel } from './constants';

// --- Utilities ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function shadeColor(color: string, percent: number) {
  let R = parseInt(color.substring(1, 3), 16);
  let G = parseInt(color.substring(3, 5), 16);
  let B = parseInt(color.substring(5, 7), 16);

  R = Math.floor((R * (100 + percent)) / 100);
  G = Math.floor((G * (100 + percent)) / 100);
  B = Math.floor((B * (100 + percent)) / 100);

  R = R < 255 ? R : 255;
  G = G < 255 ? G : 255;
  B = B < 255 ? B : 255;

  const RR = R.toString(16).length === 1 ? '0' + R.toString(16) : R.toString(16);
  const GG = G.toString(16).length === 1 ? '0' + G.toString(16) : G.toString(16);
  const BB = B.toString(16).length === 1 ? '0' + B.toString(16) : B.toString(16);

  return '#' + RR + GG + BB;
}

// --- Sub-components ---

const Scoreboard = memo(({ score, bestScore, darkMode }: { score: number; bestScore: number; darkMode: boolean }) => (
  <div className="w-full max-w-[400px] flex justify-between items-baseline px-2 shrink-0">
    <div className="flex flex-col">
      <span className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold leading-none mb-1">Score</span>
      <span key={score} className={cn("text-3xl font-bold tabular-nums leading-none score-pop", darkMode ? "text-slate-200" : "text-slate-800")}>{score}</span>
    </div>
    <div className="flex flex-col items-end">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-[#d4af37] font-semibold leading-none mb-1">
        <Trophy size={10} strokeWidth={3} />
        Best
      </div>
      <span className={cn("text-3xl font-bold tabular-nums leading-none", darkMode ? "text-slate-400" : "text-slate-600")}>{bestScore}</span>
    </div>
  </div>
));

const NextFruitIndicator = memo(({ nextTypes, loadedTextures, darkMode }: { nextTypes: number[]; loadedTextures: Record<number, HTMLCanvasElement>; darkMode?: boolean }) => (
  <div className="flex flex-col items-center min-w-[60px]">
    <span className={cn("text-[10px] uppercase tracking-widest mb-1 font-semibold", darkMode ? "text-slate-500" : "text-slate-400")}>Next</span>
    <div className="flex items-center gap-1.5">
      {nextTypes.map((type, i) => {
        const size = i === 0 ? 48 : 32;
        const borderColor = shadeColor(FRUIT_LEVELS[type].color, -20);
        const textureUrl = loadedTextures[type]?.toDataURL();
        return (
          <div
            key={i}
            className="rounded-full flex items-center justify-center overflow-hidden shadow-sm"
            style={{
              width: size,
              height: size,
              border: `${i === 0 ? 3 : 2}px solid ${borderColor}`,
              background: darkMode ? '#2a2a3e' : '#ffffff'
            }}
          >
            {textureUrl ? (
              <img src={textureUrl} className="w-full h-full object-cover" alt="" />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center"
                style={{ backgroundColor: FRUIT_LEVELS[type].color, fontSize: size / 2.5 }}
              >
                {FRUIT_LEVELS[type].icon}
              </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
));

const EvolutionBar = memo(({ score, loadedTextures, darkMode }: { score: number; loadedTextures: Record<number, HTMLCanvasElement>; darkMode?: boolean }) => {
  const textureUrls = useMemo(() => {
    const urls: Record<number, string> = {};
    FRUIT_LEVELS.forEach((fruit) => {
      if (loadedTextures[fruit.level]) {
        urls[fruit.level] = loadedTextures[fruit.level].toDataURL();
      }
    });
    return urls;
  }, [loadedTextures]);

  return (
    <div className="w-full max-w-[400px] mt-1 overflow-x-auto no-scrollbar py-1 shrink-0">
      <div className="flex gap-4 px-4 min-w-max items-center">
        {FRUIT_LEVELS.map((fruit) => {
          const isKingSuika = fruit.level === FRUIT_LEVELS.length - 1;
          return (
            <div key={fruit.level} className={cn("flex flex-col items-center transition-opacity opacity-60", score > 0 && "opacity-100")}>
              <div
                className="rounded-full shadow-sm flex items-center justify-center overflow-hidden border border-black/5 relative"
                style={{
                  backgroundColor: isKingSuika ? '#e2e8f0' : fruit.color,
                  width: 16 + fruit.level * 2.5,
                  height: 16 + fruit.level * 2.5
                }}
              >
                 {isKingSuika ? (
                   <span className="text-slate-500 font-bold" style={{ fontSize: `${10 + fruit.level * 0.5}px` }}>?</span>
                 ) : textureUrls[fruit.level] ? (
                  <img
                    src={textureUrls[fruit.level]}
                    className="w-full h-full object-cover"
                    alt=""
                  />
                ) : (
                  <span style={{ fontSize: `${10 + fruit.level * 0.5}px` }}>{fruit.icon}</span>
                )}
               </div>
             </div>
           );
        })}
      </div>
    </div>
  );
});

// --- Win evolution reel ---

// Plays the whole fruit chain with the real sprites, one pop per level,
// then reveals the win card. The betatester asked to "see the actual
// evolution, image included", not just a score overlay.
const WinOverlay = memo(({ score, onRestart }: { score: number; onRestart: () => void }) => {
  const total = FRUIT_LEVELS.length;
  const [step, setStep] = useState(0); // 0..total; step === total means the reel finished

  useEffect(() => {
    if (step >= total) return;
    // Hold a little longer on the King so the last frame lands.
    const delay = step === total - 1 ? 1200 : 400;
    const t = setTimeout(() => setStep((s) => s + 1), delay);
    return () => clearTimeout(t);
  }, [step, total]);

  const done = step >= total;
  const current = FRUIT_LEVELS[Math.min(step, total - 1)];
  const diameter = Math.min(240, 60 + current.radius * 1.3);

  return (
    <div className="absolute inset-0 bg-[#d4af37]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white z-50 overflow-hidden">
      {/* Evolving sprite */}
      <div
        key={step}
        className="win-pop rounded-full overflow-hidden shadow-2xl"
        style={{ width: diameter, height: diameter, border: `4px solid ${current.color}` }}
      >
        <img src={current.url} alt={current.name} className="w-full h-full object-cover" draggable={false} />
      </div>
      <span className="text-2xl font-black uppercase tracking-tight mt-3">{current.name}</span>
      <span className="text-xs uppercase tracking-widest opacity-80 mt-1">Level {Math.min(step + 1, total)} / {total}</span>

      {/* Journey strip: every fruit, lit up to the current step */}
      <div className="flex items-center justify-center gap-1.5 mt-4">
        {FRUIT_LEVELS.map((f, i) => (
          <div
            key={f.level}
            className={cn("rounded-full overflow-hidden transition-all duration-200", i <= step ? "opacity-100" : "opacity-25")}
            style={{ width: i === step ? 26 : 15, height: i === step ? 26 : 15, border: i === step ? `2px solid ${f.color}` : "none" }}
          >
            <img src={f.url} alt="" className="w-full h-full object-cover" draggable={false} />
          </div>
        ))}
      </div>

      {/* Win card, revealed once the reel finishes */}
      {done && (
        <div className="win-fade flex flex-col items-center">
          <span className="text-5xl mt-4">👑</span>
          <span className="text-4xl font-black uppercase tracking-tight">You Win!</span>
          <span className="text-lg opacity-90 font-medium">King Suika Evolved!</span>
          <span className="text-xl font-bold mt-1">Final Score: {score}</span>
          <button onClick={onRestart} className="mt-5 flex items-center gap-3 bg-white text-[#d4af37] px-8 py-4 rounded-full font-bold shadow-2xl hover:bg-slate-50 transition-colors active:scale-95">
            <RefreshCw size={24} />
            Play Again
          </button>
        </div>
      )}
    </div>
  );
});

// --- Main Component ---

interface GameProps {
  loadedTextures: Record<number, HTMLCanvasElement>;
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function Game({ loadedTextures, darkMode, setDarkMode }: GameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [gameId, setGameId] = useState(0);

  return (
    <div ref={containerRef} key={gameId} className="w-full max-w-[400px] h-[100dvh] flex flex-col select-none touch-none font-sans overflow-hidden mx-auto p-2" style={{ background: darkMode ? 'radial-gradient(circle at 50% 28%, #34344e 0%, #2a2a3e 55%, #232336 100%)' : 'radial-gradient(circle at 50% 28%, #f5eeff 0%, #e8e0f0 55%, #dcd0ea 100%)' }}>
      <GameContent loadedTextures={loadedTextures} setGameId={setGameId} gameId={gameId} darkMode={darkMode} setDarkMode={setDarkMode} />
    </div >
  );
}

interface GameContentProps {
  loadedTextures: Record<number, HTMLCanvasElement>;
  setGameId: React.Dispatch<React.SetStateAction<number>>;
  gameId: number;
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
}

function GameContent({ loadedTextures, setGameId, gameId, darkMode, setDarkMode }: GameContentProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Matter.Engine | null>(null);
  const runnerRef = useRef<Matter.Runner | null>(null);
  const inputXRef = useRef(CANVAS_WIDTH / 2);
  const lastSpawnTimeRef = useRef(0);
  // Retina DPI support
  const dprRef = useRef(1);

  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [currentFruitType, setCurrentFruitType] = useState(0);
  const [nextTypes, setNextTypes] = useState<number[]>([0, 0]);
  const currentFruitTypeRef = useRef(0);
  const nextTypesRef = useRef<number[]>([0, 0]);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isWin, setIsWin] = useState(false);

  // Ref synced with state for safe access inside the render loop without triggering re-setup
  const isGameOverRef = useRef(false);
  useEffect(() => { isGameOverRef.current = isGameOver; }, [isGameOver]);
  const darkModeRef = useRef(darkMode);
  useEffect(() => { darkModeRef.current = darkMode; }, [darkMode]);

  // Refs for proper render loop cleanup
  const activeRef = useRef(true);
  const animFrameRef = useRef<number | null>(null);

  // Set for deduplicating merges (keys: "bodyA_id-bodyB_id")
  const mergedPairsRef = useRef<Set<string>>(new Set());
  // Queue for deferred merge processing (avoids modifying world during collision iteration)
  const pendingMergesRef = useRef<Array<{ level: number; x: number; y: number }>>([]);

  // Countdown state for game-over warning
  const countdownRef = useRef(0);
  const [countdown, setCountdown] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastMergeSoundTimeRef = useRef(0);
  // Track which body IDs have already played their collision sound
  const collisionPlayedRef = useRef<Set<number>>(new Set());

  // Sound enabled state (persisted to localStorage)
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem('suika-sound');
    return saved !== null ? saved === 'true' : true;
  });
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => { soundEnabledRef.current = soundEnabled; }, [soundEnabled]);

  // --- Audio System ---

  const playMergeSound = (level: number) => {
    if (!soundEnabledRef.current) return;
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;

    // Non-blocking resume attempt
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    
    // If state is still not running, skip to avoid blocking/crashing
    if (ctx.state !== 'running' && ctx.state !== 'suspended') return;

    const now = ctx.currentTime;
    if (now - lastMergeSoundTimeRef.current < 0.1) return;
    lastMergeSoundTimeRef.current = now;

    // Defensive check for finite numbers
    const baseFreq = 220 + level * 40;
    if (!Number.isFinite(baseFreq)) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 1.2, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.15);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(now + 0.25);
    } catch (e) {
      console.error("Merge sound error:", e);
    }
  };

  const playCollisionSound = () => {
    if (!soundEnabledRef.current) return;
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;

    if (ctx.state === 'suspended') { ctx.resume(); }
    if (ctx.state !== 'running' && ctx.state !== 'suspended') return;

    const now = ctx.currentTime;
    try {
      // Short "thud" sound: low frequency triangle with quick decay
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(now + 0.1);
    } catch (e) {
      // Silently ignore
    }
  };


  // --- Game Logic ---

  useEffect(() => {
    const saved = localStorage.getItem('suika-best-score');
    if (saved) setBestScore(parseInt(saved, 10));
    const initialQueue = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)];
    setNextTypes(initialQueue);
    nextTypesRef.current = initialQueue; 

    const handleFirstInteraction = () => {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      window.removeEventListener('mousedown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };
    window.addEventListener('mousedown', handleFirstInteraction);
    window.addEventListener('touchstart', handleFirstInteraction);

    return () => {
      window.removeEventListener('mousedown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
      // Close the context so restarting the game does not leak hardware AudioContexts.
      audioCtxRef.current?.close();
      audioCtxRef.current = null;
    };
  }, []);

  // Track the best score from state: the physics handlers are bound once and
  // must never read a stale bestScore from a render closure.
  useEffect(() => {
    if (score > bestScore) {
      setBestScore(score);
      localStorage.setItem('suika-best-score', String(score));
    }
  }, [score, bestScore]);

  const spawnFruit = (level: number, x: number, y: number) => {
    if (!engineRef.current) return null;
    const config = FRUIT_LEVELS[level];
    const fruit = Matter.Bodies.circle(x, y, config.radius, {
      restitution: 0.08,
      friction: 0.3,
      frictionAir: 0.03,
      slop: 0.02,
      mass: Math.pow(FRUIT_LEVELS[level].radius / 15, 2),
      label: `fruit_${level}`,
      isStatic: false,
      collisionFilter: { group: 0, category: 0x0001, mask: 0x0001 },
      render: { visible: false }
    });

    (fruit as any).spawnTime = Date.now();
    Matter.Composite.add(engineRef.current.world, fruit);
    return fruit;
  };

  const createWalls = () => {
    if (!engineRef.current) return;
    const thickness = 1000;
    const walls = [
      Matter.Bodies.rectangle(CANVAS_WIDTH / 2, CANVAS_HEIGHT + thickness / 2, CANVAS_WIDTH + thickness, thickness, { isStatic: true, friction: 0.8, restitution: 0.1 }),
      Matter.Bodies.rectangle(-thickness / 2, CANVAS_HEIGHT / 2, thickness, CANVAS_HEIGHT * 2, { isStatic: true, friction: 0.8, restitution: 0.1 }),
      Matter.Bodies.rectangle(CANVAS_WIDTH + thickness / 2, CANVAS_HEIGHT / 2, thickness, CANVAS_HEIGHT * 2, { isStatic: true, friction: 0.8, restitution: 0.1 }),
    ];
    Matter.Composite.add(engineRef.current.world, walls);
  };

  // --- Merge juice (prototype A) ---
  interface Particle { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; size: number; color: string; }
  interface Ring { x: number; y: number; r: number; maxR: number; color: string; }
  interface Popup { x: number; y: number; text: string; life: number; color: string; }

  const particlesRef = useRef<Particle[]>([]);
  const ringsRef = useRef<Ring[]>([]);
  const popupsRef = useRef<Popup[]>([]);
  // body id → current squash amount, set on impact and decayed in the render loop
  const impactRef = useRef<Map<number, number>>(new Map());
  // slow background motes drifting up inside the board
  const motesRef = useRef<{ x: number; y: number; s: number; v: number }[]>([]);
  // washer shake: one use per game, oscillating force for 800ms after the click
  const [shakesLeft, setShakesLeft] = useState(3);
  const [shaking, setShaking] = useState(false);
  const shakeUntilRef = useRef(0);
  const shakeTimeoutRef = useRef<number | undefined>(undefined);
  const [shakeNudge, setShakeNudge] = useState(false);
  const shakesLeftRef = useRef(3);
  useEffect(() => { shakesLeftRef.current = shakesLeft; }, [shakesLeft]);
  const lastMergeRef = useRef(Date.now());
  const nudgeRef = useRef(false);
  const lastNudgeSyncRef = useRef(false);
  const buzz = (pattern: number | number[]) => {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  };
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => { reducedMotionRef.current = e.matches; };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const emitMergeFx = (level: number, x: number, y: number, gain: number) => {
    if (reducedMotionRef.current) return;
    const color = FRUIT_LEVELS[level].color;
    const particles = particlesRef.current;
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3.5;
      const life = 40 + Math.random() * 20;
      particles.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - 1.5, life, maxLife: life, size: 2 + Math.random() * 3, color });
    }
    if (particles.length > 240) particles.splice(0, particles.length - 240);
    ringsRef.current.push({ x, y, r: 8, maxR: (FRUIT_LEVELS[level + 1]?.radius ?? 60) + 20, color });
    if (ringsRef.current.length > 24) ringsRef.current.shift();
    popupsRef.current.push({ x, y: y - 10, text: `+${gain}`, life: 50, color });
    if (popupsRef.current.length > 12) popupsRef.current.shift();
  };

  const emitDust = (x: number, y: number) => {
    if (reducedMotionRef.current) return;
    const particles = particlesRef.current;
    for (let i = 0; i < 5; i++) {
      const life = 18 + Math.random() * 10;
      particles.push({ x, y, vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 1.6, life, maxLife: life, size: 1.5 + Math.random() * 1.5, color: '#d9d9e2' });
    }
    if (particles.length > 240) particles.splice(0, particles.length - 240);
  };

  const processPendingMerges = () => {    if (!engineRef.current || pendingMergesRef.current.length === 0) return;
    const merges = pendingMergesRef.current;
    pendingMergesRef.current = [];

    for (const merge of merges) {
      if (merge.level >= FRUIT_LEVELS.length - 1) {
        setIsWin(true);
        continue;
      }

      const newFruit = spawnFruit(merge.level + 1, merge.x, merge.y);
      lastMergeRef.current = Date.now();
      buzz(15);
      if (newFruit) {
        Matter.Sleeping.set(newFruit, false);
        // Suppress collision sound for the newly merged fruit so merge sound plays alone
        collisionPlayedRef.current.add(newFruit.id);
      }

      playMergeSound(merge.level);
      setScore((prev: number) => prev + FRUIT_LEVELS[merge.level].score);
      emitMergeFx(merge.level + 1, merge.x, merge.y, FRUIT_LEVELS[merge.level].score);

      // Joke mode: the run is won the moment the top fruit is born.
      if (merge.level + 1 >= FRUIT_LEVELS.length - 1) {
        setIsWin(true);
      }
    }
  };

  const handleMerge = (pair: Matter.Pair) => {
    const { bodyA, bodyB } = pair;
    if (!bodyA.label.startsWith('fruit_') || !bodyB.label.startsWith('fruit_')) return;
    if (bodyA.label !== bodyB.label) return;

    const level = parseInt(bodyA.label.split('_')[1], 10);

    // Deduplication: create a stable key from the two body ids (sorted)
    const idA = bodyA.id;
    const idB = bodyB.id;
    const pairKey = idA < idB ? `${idA}-${idB}` : `${idB}-${idA}`;
    if (mergedPairsRef.current.has(pairKey)) return;
    mergedPairsRef.current.add(pairKey);

    // Cap set size to prevent memory growth (keep last 500 entries)
    if (mergedPairsRef.current.size > 500) {
      const arr = Array.from(mergedPairsRef.current);
      mergedPairsRef.current = new Set(arr.slice(-250));
    }

    const midX = (bodyA.position.x + bodyB.position.x) / 2;
    const midY = (bodyA.position.y + bodyB.position.y) / 2;

    // Remove both bodies immediately (safe in collisionStart since iteration is over)
    Matter.Composite.remove(engineRef.current!.world, [bodyA, bodyB]);
    // Free the collision-sound dedup slots of the removed bodies so the
    // capped set never evicts the id of a fruit that is still on the board.
    collisionPlayedRef.current.delete(bodyA.id);
    collisionPlayedRef.current.delete(bodyB.id);
    impactRef.current.delete(bodyA.id);
    impactRef.current.delete(bodyB.id);

    // Queue merge for deferred processing
    pendingMergesRef.current.push({ level, x: midX, y: midY });
  };

  const triggerShake = () => {
    if (shakesLeft <= 0) return;
    setShakesLeft(prev => prev - 1);
    setShaking(true);
    buzz([30, 40, 30, 40, 60]);
    shakeUntilRef.current = performance.now() + 1200;
    const engine = engineRef.current;
    if (engine) {
      for (const body of Matter.Composite.allBodies(engine.world)) {
        if (!body.label.startsWith('fruit_')) continue;
        Matter.Body.setVelocity(body, {
          x: body.velocity.x + (Math.random() - 0.5) * 18,
          y: body.velocity.y - 6 - Math.random() * 10,
        });
        Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.6);
      }
    }
    shakeTimeoutRef.current = window.setTimeout(() => setShaking(false), 1200);
  };

  const startNewGame = () => {
    setGameId(prev => prev + 1);
  };

  useEffect(() => {
    setIsGameOver(false);
    setIsWin(false);
    setScore(0);
    const initialFruit = Math.floor(Math.random() * 4);
    const queue = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)];
    setCurrentFruitType(initialFruit);
    setNextTypes(queue);
    currentFruitTypeRef.current = initialFruit;
    nextTypesRef.current = queue;
  }, [gameId]);

  useEffect(() => {
    activeRef.current = true;
    const engine = Matter.Engine.create();
    const runner = Matter.Runner.create();
    engineRef.current = engine;
    runnerRef.current = runner;

    // Retina DPI: scale canvas internal resolution for crisp rendering
    const canvas = canvasRef.current;
    if (canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      dprRef.current = dpr;
      canvas.width = CANVAS_WIDTH * dpr;
      canvas.height = CANVAS_HEIGHT * dpr;
    }

    createWalls();

    // washer wobble: horizontal and vertical force while the shake window is open
    Matter.Events.on(engine, 'beforeUpdate', () => {
      const now = performance.now();
      if (now >= shakeUntilRef.current) return;
      for (const body of Matter.Composite.allBodies(engine.world)) {
        if (!body.label.startsWith('fruit_')) continue;
        Matter.Body.applyForce(body, body.position, {
          x: Math.sin(now / 14) * 0.004 * body.mass,
          y: Math.sin(now / 9 + body.id) * 0.002 * body.mass,
        });
      }
    });

    Matter.Events.on(engine, 'collisionStart', (event: Matter.IEventCollision<Matter.Engine>) => {
      const pairs = event.pairs;
      pairs.forEach((pair: Matter.Pair) => {
        const { bodyA, bodyB } = pair;

        const aFruit = bodyA.label.startsWith('fruit_');
        const bFruit = bodyB.label.startsWith('fruit_');

        // Merge takes priority: same-level fruit pair → merge, skip collision sound
        if (aFruit && bFruit && bodyA.label === bodyB.label) {
          handleMerge(pair);
          return; // Merge priority: no collision sound
        }

        // Collision sound: play once per fruit on first contact
        // Applies to fruit+wall, fruit+floor, and different-level fruit+fruit
        // Only a real fall squashes or puffs dust: relative speed at contact
        // (pre-solve, so it is the impact speed), not a resting fruit nudged by the pile
        const impactSpeed = Math.hypot(bodyA.velocity.x - bodyB.velocity.x, bodyA.velocity.y - bodyB.velocity.y);
        const fallSquash = impactSpeed > 3 ? Math.min(0.24, impactSpeed * 0.02) : 0;
        if (aFruit) {
          if (!collisionPlayedRef.current.has(bodyA.id)) {
            collisionPlayedRef.current.add(bodyA.id);
            playCollisionSound();
          }
          if (fallSquash) {
            impactRef.current.set(bodyA.id, fallSquash);
            if (!bFruit) emitDust((bodyA.position.x + bodyB.position.x) / 2, (bodyA.position.y + bodyB.position.y) / 2);
          }
        }
        if (bFruit) {
          if (!collisionPlayedRef.current.has(bodyB.id)) {
            collisionPlayedRef.current.add(bodyB.id);
            playCollisionSound();
          }
          if (fallSquash) {
            impactRef.current.set(bodyB.id, fallSquash);
            if (!aFruit) emitDust((bodyA.position.x + bodyB.position.x) / 2, (bodyA.position.y + bodyB.position.y) / 2);
          }
        }

        // Cap set size to prevent memory growth
        if (collisionPlayedRef.current.size > 200) {
          const arr = Array.from(collisionPlayedRef.current);
          collisionPlayedRef.current = new Set(arr.slice(-100));
        }
      });
    });

    // Process queued merges after each physics step (safe: no longer iterating collisions)
    Matter.Events.on(engine, 'afterUpdate', () => {
      processPendingMerges();
    });

    Matter.Runner.run(runner, engine);

    // Pause physics when tab is hidden, resume when visible
    const handleVisibilityChange = () => {
      if (document.hidden) {
        Matter.Runner.stop(runner);
      } else {
        Matter.Runner.run(runner, engine);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const loop = () => {
      if (!activeRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const dpr = dprRef.current;
      if (ctx && engine.world.bodies.length > 0) {
        // Scale context for DPI-aware rendering
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        const isDark = darkModeRef.current;

        // World: light gradient, ground strip and corner vignette give the board depth
        const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
        if (isDark) {
          bg.addColorStop(0, '#41415e');
          bg.addColorStop(1, '#2c2c42');
        } else {
          bg.addColorStop(0, '#f4fbff');
          bg.addColorStop(1, '#d3e9f6');
        }
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        const ground = ctx.createLinearGradient(0, CANVAS_HEIGHT - 70, 0, CANVAS_HEIGHT);
        ground.addColorStop(0, 'rgba(0,0,0,0)');
        ground.addColorStop(1, isDark ? 'rgba(0,0,0,0.30)' : 'rgba(70,110,140,0.10)');
        ctx.fillStyle = ground;
        ctx.fillRect(0, CANVAS_HEIGHT - 70, CANVAS_WIDTH, 70);

        const vignette = ctx.createRadialGradient(CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.42, CANVAS_WIDTH * 0.35, CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.5, CANVAS_HEIGHT * 0.75);
        vignette.addColorStop(0, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, isDark ? 'rgba(0,0,0,0.28)' : 'rgba(70,110,140,0.05)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        if (!reducedMotionRef.current) {
          const motes = motesRef.current;
          if (motes.length === 0) {
            for (let i = 0; i < 10; i++) {
              motes.push({ x: Math.random() * CANVAS_WIDTH, y: Math.random() * CANVAS_HEIGHT, s: 1 + Math.random() * 1.6, v: 0.12 + Math.random() * 0.25 });
            }
          }
          ctx.fillStyle = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(120,150,180,0.12)';
          for (const m of motes) {
            m.y -= m.v;
            if (m.y < -4) { m.y = CANVAS_HEIGHT + 4; m.x = Math.random() * CANVAS_WIDTH; }
            ctx.beginPath(); ctx.arc(m.x, m.y, m.s, 0, Math.PI * 2); ctx.fill();
          }
        }
        const threat = countdownRef.current > 0 && !reducedMotionRef.current;
        const pulse = threat ? 0.5 + 0.5 * Math.sin(performance.now() / 90) : 0;
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = threat
          ? `rgba(255,80,80,${(isDark ? 0.5 : 0.6) + pulse * 0.4})`
          : (isDark ? 'rgba(255,100,100,0.5)' : 'rgba(255,68,68,0.6)');
        ctx.lineWidth = threat ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(0, GAME_OVER_Y); ctx.lineTo(CANVAS_WIDTH, GAME_OVER_Y); ctx.stroke();
        ctx.setLineDash([]);

        const bodies = Matter.Composite.allBodies(engine.world);
        let maxViolationMs = 0;
        // during the shake window the danger line is paused: the bonus may not kill you
        const shakeActive = performance.now() < shakeUntilRef.current;

        bodies.forEach((body: Matter.Body) => {
          if (body.label.startsWith('fruit_')) {
            const level = parseInt(body.label.split('_')[1], 10);
            const radius = FRUIT_LEVELS[level].radius;
            ctx.save();
            ctx.translate(body.position.x, body.position.y);

            // Contact shading: soft ellipse so the pile reads as stacked, not floating
            ctx.fillStyle = 'rgba(0,0,0,0.10)';
            ctx.beginPath();
            ctx.ellipse(0, radius * 0.9, radius * 0.8, radius * 0.28, 0, 0, Math.PI * 2);
            ctx.fill();

            // Squash & stretch decays after an impact
            const squash = impactRef.current.get(body.id) ?? 0;
            if (squash > 0.01) {
              ctx.scale(1 + squash, 1 - squash);
              if (squash * 0.86 < 0.01) impactRef.current.delete(body.id);
              else impactRef.current.set(body.id, squash * 0.86);
            }

            ctx.rotate(body.angle);

            if (loadedTextures[level]) {
              ctx.beginPath();
              ctx.arc(0, 0, radius, 0, Math.PI * 2);
              ctx.clip();
              ctx.drawImage(loadedTextures[level], -radius, -radius, radius * 2, radius * 2);

              // Add color-matched outline (scales: 3.5px on small fruits → 14px on large fruits)
              ctx.beginPath();
              ctx.arc(0, 0, radius + 0.5, 0, Math.PI * 2);
              ctx.strokeStyle = FRUIT_LEVELS[level].color;
              ctx.lineWidth = 3.5 + (level / 11) * 10.5;
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.arc(0, 0, radius, 0, Math.PI * 2);
              ctx.fillStyle = FRUIT_LEVELS[level].color;
              ctx.fill();
            }
            ctx.restore();

            if (!shakeActive && body.position.y - radius < GAME_OVER_Y) {
              const violation = Date.now() - (body as any).spawnTime - 1000;
              if (violation > 0 && violation > maxViolationMs) maxViolationMs = violation;
            }
          }
        });

        // Tornado funnel over the board while the shake window is open
        const shakeLeft = shakeUntilRef.current - performance.now();
        if (shakeLeft > 0) {
          const stormNow = performance.now();
          const p = Math.min(1, shakeLeft / 1200);
          ctx.save();
          ctx.translate(CANVAS_WIDTH / 2 + Math.sin(stormNow / 50) * 6, CANVAS_HEIGHT / 2);
          ctx.strokeStyle = isDark ? `rgba(255,255,255,${0.30 * p})` : `rgba(70,100,140,${0.32 * p})`;
          ctx.lineWidth = 2.5;
          ctx.setLineDash([10, 16]);
          ctx.lineDashOffset = -stormNow / 6;
          for (let i = 0; i < 6; i++) {
            const t = i / 5;
            const rx = 150 - t * 115;
            ctx.beginPath();
            ctx.ellipse(0, -170 + t * 340, rx, rx * 0.28, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Merge juice: particles, expanding rings, floating score popups
        const particles = particlesRef.current;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.985; p.life -= 1;
          if (p.life <= 0) { particles.splice(i, 1); continue; }
          const a = p.life / p.maxLife;
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        const rings = ringsRef.current;
        for (let i = rings.length - 1; i >= 0; i--) {
          const ring = rings[i];
          ring.r += 3.4;
          const a = 1 - ring.r / ring.maxR;
          if (a <= 0) { rings.splice(i, 1); continue; }
          ctx.globalAlpha = a * 0.9;
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = 2 + a * 3;
          ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;

        const popups = popupsRef.current;
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        for (let i = popups.length - 1; i >= 0; i--) {
          const pop = popups[i];
          pop.y -= 0.7; pop.life -= 1;
          if (pop.life <= 0) { popups.splice(i, 1); continue; }
          ctx.globalAlpha = Math.min(1, pop.life / 25);
          ctx.strokeStyle = isDark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.65)';
          ctx.strokeText(pop.text, pop.x, pop.y);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = 'start';

        const GAME_OVER_MS = 8000;
        if (maxViolationMs > GAME_OVER_MS) {
          setIsGameOver(true);
          buzz([90, 50, 140]);
          if (countdownRef.current !== 0) { countdownRef.current = 0; setCountdown(0); }
        } else if (maxViolationMs > 0) {
          const remaining = Math.ceil((GAME_OVER_MS - maxViolationMs) / 1000);
          if (remaining !== countdownRef.current) {
            countdownRef.current = remaining;
            setCountdown(remaining);
          }
        } else {
          if (countdownRef.current !== 0) { countdownRef.current = 0; setCountdown(0); }
        }

        // stale pile: after 20s without a merge the SHAKE button pulses as a nudge
        const staleMs = Date.now() - lastMergeRef.current;
        if (staleMs > 20000 && !isGameOverRef.current && shakesLeftRef.current > 0) nudgeRef.current = true;
        else if (staleMs <= 20000) nudgeRef.current = false;
        if (nudgeRef.current !== lastNudgeSyncRef.current) {
          lastNudgeSyncRef.current = nudgeRef.current;
          setShakeNudge(nudgeRef.current);
        }

        if (!isGameOverRef.current) {
          const type = currentFruitTypeRef.current;
          const config = FRUIT_LEVELS[type];
          // landing prediction: topmost fruit circle under the held column, or the floor
          let landY = CANVAS_HEIGHT - config.radius;
          for (const body of Matter.Composite.allBodies(engine.world)) {
            if (!body.label.startsWith('fruit_')) continue;
            const br = FRUIT_LEVELS[parseInt(body.label.split('_')[1], 10)].radius;
            const sum = config.radius + br;
            const dx = body.position.x - inputXRef.current;
            if (Math.abs(dx) >= sum) continue;
            const y = body.position.y - Math.sqrt(sum * sum - dx * dx);
            if (y < landY) landY = y;
          }
          ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.30)' : 'rgba(0, 0, 0, 0.28)'; ctx.beginPath();
          ctx.moveTo(inputXRef.current, SPAWN_Y); ctx.lineTo(inputXRef.current, landY); ctx.stroke();
          ctx.globalAlpha = 0.5; ctx.setLineDash([4, 4]); ctx.strokeStyle = FRUIT_LEVELS[type].color;
          ctx.beginPath(); ctx.arc(inputXRef.current, landY, config.radius, 0, Math.PI * 2); ctx.stroke();
          ctx.restore(); ctx.globalAlpha = 1;
          ctx.globalAlpha = 0.6; ctx.save(); ctx.translate(inputXRef.current, SPAWN_Y);

          ctx.beginPath();
          ctx.arc(0, 0, config.radius, 0, Math.PI * 2);
          ctx.clip();

          if (loadedTextures[type]) {
            ctx.drawImage(loadedTextures[type], -config.radius, -config.radius, config.radius * 2, config.radius * 2);

            // Add color-matched outline (scales: 3.5px on small fruits → 14px on large fruits)
            ctx.beginPath();
            ctx.arc(0, 0, config.radius + 0.5, 0, Math.PI * 2);
            ctx.strokeStyle = FRUIT_LEVELS[type].color;
            ctx.lineWidth = 3.5 + (type / 11) * 10.5;
            ctx.stroke();
          } else {
            ctx.beginPath(); ctx.arc(0, 0, config.radius, 0, Math.PI * 2); ctx.fillStyle = config.color; ctx.fill();
          }
          ctx.restore(); ctx.globalAlpha = 1.0;
        }

        ctx.restore(); // Restore DPI transform
      }
      requestAnimationFrame(loop);
    };

    const animFrame = requestAnimationFrame(loop);
    return () => {
      activeRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearTimeout(shakeTimeoutRef.current);
      Matter.Engine.clear(engine);
      Matter.Runner.stop(runner);
      cancelAnimationFrame(animFrame);
    };
  }, [gameId]);

  // Use refs instead of stale state inside event handlers
  const onInteractionMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (isGameOverRef.current) return;
    // Prevent default touch scrolling while dragging
    if ('touches' in e) e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const scaledX = ((clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const config = FRUIT_LEVELS[currentFruitTypeRef.current];
    inputXRef.current = Math.max(config.radius, Math.min(CANVAS_WIDTH - config.radius, scaledX));
  };

  const onInteractionEnd = () => {
    if (isGameOverRef.current) return;
    const now = Date.now();
    if (now - lastSpawnTimeRef.current < 500) return;
    const fruit = spawnFruit(currentFruitTypeRef.current, inputXRef.current, SPAWN_Y);
    if (fruit) {
      lastSpawnTimeRef.current = now;
      buzz(10);
      const [first, second] = nextTypesRef.current;
      setCurrentFruitType(first);
      currentFruitTypeRef.current = first;
      const queue = [second, Math.floor(Math.random() * 4)];
      nextTypesRef.current = queue;
      setNextTypes(queue);
    }
  };

  return (
    <div className="relative flex flex-col w-full h-full">
      {/* Header container for Score and Next */}
      <div className="w-full px-2 mb-2 shrink-0 flex flex-col gap-1">
        <Scoreboard score={score} bestScore={bestScore} darkMode={darkMode} />
        <div className="flex justify-between items-center">
          <NextFruitIndicator nextTypes={nextTypes} loadedTextures={loadedTextures} darkMode={darkMode} />
          <div className="flex items-center gap-2">
            <button
              aria-label={shakesLeft > 0 ? `Shake the board to rearrange buried fruit, ${shakesLeft} uses left this game` : 'Shake uses exhausted this game'}
              onClick={triggerShake}
              disabled={shakesLeft <= 0}
              className={cn(
                "flex items-center gap-1.5 h-11 px-3 rounded-full font-bold text-xs tracking-wide transition-all",
                shakesLeft > 0
                  ? (shakeNudge ? "shake-ready animate-pulse bg-gradient-to-b from-amber-400 to-orange-500 text-amber-950 hover:from-amber-300 hover:to-orange-400 active:scale-95" : "shake-ready bg-gradient-to-b from-amber-400 to-orange-500 text-amber-950 hover:from-amber-300 hover:to-orange-400 active:scale-95")
                  : cn("opacity-50 cursor-not-allowed", darkMode ? "bg-slate-600 text-slate-400" : "bg-slate-300 text-slate-400"),
              )}
            >
              <Vibrate size={16} />
              SHAKE
              <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] leading-none", shakesLeft > 0 ? "bg-amber-950/20 text-amber-950" : "bg-black/20 text-current line-through")}>
                {shakesLeft}
              </span>
            </button>
            <button
              aria-label="Toggle sound"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                localStorage.setItem('suika-sound', String(next));
              }}
              className={cn("w-11 h-11 rounded-full flex items-center justify-center transition-colors", darkMode ? "bg-slate-600 hover:bg-slate-500" : "bg-slate-200 hover:bg-slate-300")}
            >
              {soundEnabled ? <Volume2 size={18} className="text-slate-700" /> : <VolumeX size={18} className="text-slate-400" />}
            </button>
            <button
              aria-label="Toggle dark mode"
              onClick={() => setDarkMode((d) => !d)}
              className={cn("w-11 h-11 rounded-full flex items-center justify-center transition-colors", darkMode ? "bg-slate-600 hover:bg-slate-500" : "bg-slate-200 hover:bg-slate-300")}
            >
              {darkMode ? <Sun size={18} className="text-yellow-500" /> : <Moon size={18} className="text-slate-600" />}
            </button>
          </div>
        </div>
      </div>

       <div className="flex-1 w-full min-h-0 flex items-center justify-center overflow-hidden">
         <div className={cn("relative aspect-[400/600] max-h-full rounded-3xl overflow-hidden border-4 transition-colors", shaking && "board-shake", darkMode ? "bg-[#3a3a52] border-[#4a4a62]" : "bg-[#d4e6f1] border-[#b8d4e3]")}
           style={{ boxShadow: darkMode ? '0 25px 50px -12px rgba(0,0,0,0.5), inset 0 2px 0 rgba(255,255,255,0.08), inset 0 -12px 32px rgba(0,0,0,0.35)' : '0 25px 50px -12px rgba(0,0,0,0.25), inset 0 2px 0 rgba(255,255,255,0.55), inset 0 -12px 32px rgba(70,110,140,0.18)' }}>
           <canvas
             ref={canvasRef}
             className="w-full h-full object-contain block"
             onMouseMove={onInteractionMove}
             onMouseUp={onInteractionEnd}
             onTouchMove={onInteractionMove}
             onTouchEnd={onInteractionEnd}
           />
         </div>
       </div>

      {countdown > 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-40">
          <div className="text-8xl font-black text-red-500/80 animate-pulse drop-shadow-lg">
            {countdown}
          </div>
        </div>
      )}

      {isGameOver && (
        <div className="absolute inset-0 bg-[#ff6b6b]/90 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center text-white z-50">
          <span className="text-5xl font-black mb-2 uppercase tracking-tight">Game Over</span>
          <span className="text-lg opacity-80 mb-8 font-medium">Final Score: {score}</span>
          <button onClick={startNewGame} className="flex items-center gap-3 bg-white text-[#ff6b6b] px-8 py-4 rounded-full font-bold shadow-2xl hover:bg-slate-50 transition-colors active:scale-95">
            <RefreshCw size={24} />
            Try Again
          </button>
        </div>
      )}

      {isWin && <WinOverlay score={score} onRestart={startNewGame} />}

      <EvolutionBar score={score} loadedTextures={loadedTextures} darkMode={darkMode} />
    </div>
  );
}