import { useEffect, useRef, useState } from 'react';
import { Clock, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { formatTime } from '@/lib/utils';

function playTimerSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [0, 0.25].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now + offset);
      gain.gain.setValueAtTime(0.18, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    });
  } catch {
    // Audio playback might be blocked by browser policy
  }
}

interface RestTimerProps {
  defaultSeconds: number;
}

export function RestTimer({ defaultSeconds }: RestTimerProps) {
  const [timeLeft, setTimeLeft] = useState(defaultSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    setTimeLeft(defaultSeconds);
    setIsRunning(false);
    setFinished(false);
  }, [defaultSeconds]);

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = window.setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            setIsRunning(false);
            setFinished(true);
            playTimerSound();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning]);

  const handleToggle = () => {
    if (timeLeft === 0) {
      setTimeLeft(defaultSeconds);
      setFinished(false);
      setIsRunning(true);
    } else {
      setFinished(false);
      setIsRunning((prev) => !prev);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    setFinished(false);
    setTimeLeft(defaultSeconds);
  };

  const progress =
    defaultSeconds > 0 ? ((defaultSeconds - timeLeft) / defaultSeconds) * 100 : 0;

  return (
    <div
      className={`rounded-xl border p-3 transition-all ${
        finished
          ? 'bg-emerald-500/15 border-emerald-500/50 animate-pulse'
          : isRunning
          ? 'bg-sky-500/10 border-sky-500/40'
          : 'bg-zinc-900/80 border-zinc-800'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`p-2 rounded-lg ${
              finished
                ? 'bg-emerald-500/20 text-emerald-400'
                : isRunning
                ? 'bg-sky-500/20 text-sky-400'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {finished ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <Clock className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
              {finished ? '¡Tiempo cumplido!' : 'Descanso'}
            </div>
            <div
              className={`font-mono text-xl font-bold leading-none mt-0.5 ${
                finished
                  ? 'text-emerald-400'
                  : isRunning
                  ? 'text-sky-300'
                  : 'text-zinc-100'
              }`}
            >
              {formatTime(timeLeft)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggle}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all active:scale-95 ${
              isRunning
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                Pausar
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                {timeLeft === 0 ? 'Repetir' : 'Iniciar'}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reiniciar cronómetro"
            className="p-2 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-all active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {(isRunning || progress > 0) && (
        <div className="mt-2.5 h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              finished ? 'bg-emerald-400' : 'bg-sky-400'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
