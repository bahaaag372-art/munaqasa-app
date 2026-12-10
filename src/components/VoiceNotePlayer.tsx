import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';

interface VoiceNotePlayerProps {
  src: string;
  durationSec?: number;
  label?: string;
  tone?: 'emerald' | 'amber' | 'slate';
  compact?: boolean;
  testId?: string;
}

export function formatAudioClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({
  src,
  durationSec,
  label = 'رسالة صوتية من الزبون',
  tone = 'emerald',
  compact = false,
  testId,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [loadedDuration, setLoadedDuration] = useState<number>(durationSec ?? 0);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setCurrentSec(0);
    setLoadedDuration(durationSec ?? 0);
    setLoadError(false);
  }, [src, durationSec]);

  const effectiveDuration =
    loadedDuration > 0 && Number.isFinite(loadedDuration)
      ? loadedDuration
      : durationSec && durationSec > 0
        ? durationSec
        : 0;

  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentSec / effectiveDuration) * 100))
      : 0;

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      setLoadError(false);
      await audio.play();
      setPlaying(true);
    } catch {
      setLoadError(true);
      setPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    setCurrentSec(next);
    if (audioRef.current && Number.isFinite(next)) {
      audioRef.current.currentTime = next;
    }
  };

  const toneClasses =
    tone === 'amber'
      ? {
          box: 'border-amber-200 bg-amber-50/75 text-amber-950',
          btn: 'bg-amber-600 hover:bg-amber-700 text-white',
          barFill: 'bg-amber-600',
          accent: 'text-amber-700',
        }
      : tone === 'slate'
        ? {
            box: 'border-slate-200 bg-slate-50 text-slate-900',
            btn: 'bg-slate-900 hover:bg-slate-800 text-white',
            barFill: 'bg-slate-800',
            accent: 'text-slate-600',
          }
        : {
            box: 'border-emerald-200 bg-emerald-50/75 text-emerald-950',
            btn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
            barFill: 'bg-emerald-600',
            accent: 'text-emerald-700',
          };

  return (
    <div
      data-testid={testId}
      className={`rounded-xl border ${toneClasses.box} ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setLoadedDuration(Math.max(durationSec ?? 0, Math.round(d)));
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentSec(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentSec(0);
        }}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onError={() => {
          setLoadError(true);
          setPlaying(false);
        }}
        className="sr-only"
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          data-testid={testId ? `${testId}-toggle` : undefined}
          aria-label={playing ? 'إيقاف الصوت مؤقتاً' : 'تشغيل الرسالة الصوتية'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-2xs transition-colors ${toneClasses.btn}`}
        >
          {playing ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 translate-x-[-1px]" />
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 truncate">
              <Volume2 className={`h-3.5 w-3.5 shrink-0 ${toneClasses.accent}`} />
              <span className="truncate">{label}</span>
            </span>
            <span
              dir="ltr"
              className="font-mono-tabular shrink-0 text-[11px] font-bold opacity-85"
            >
              {formatAudioClock(currentSec)} / {formatAudioClock(effectiveDuration)}
            </span>
          </div>

          <div className="relative flex items-center">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/90 ring-1 ring-black/5">
              <div
                className={`h-full rounded-full transition-all duration-150 ${toneClasses.barFill}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(1, effectiveDuration)}
              step={0.1}
              value={Math.min(currentSec, Math.max(1, effectiveDuration))}
              onChange={handleSeek}
              aria-label="شريط تقديم وتأخير الصوت"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        </div>
      </div>

      {loadError && (
        <p className="mt-1.5 text-[11px] font-semibold text-rose-700">
          تعذر تشغيل التسجيل الصوتي على هذا المتصفح.
        </p>
      )}
    </div>
  );
};
