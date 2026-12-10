import React, { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Square, Trash2 } from 'lucide-react';
import { VoiceNotePlayer, formatAudioClock } from './VoiceNotePlayer';

interface VoiceNoteRecorderProps {
  maxSeconds: number;
  value: string | null;
  durationSec: number;
  onChange: (payload: { url: string | null; durationSec: number }) => void;
  testId?: string;
}

const PREFERRED_AUDIO_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function resolveSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const type of PREFERRED_AUDIO_TYPES) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('invalid_audio_read'));
      }
    };
    reader.onerror = () => reject(new Error('audio_read_failed'));
    reader.readAsDataURL(blob);
  });
}

export const VoiceNoteRecorder: React.FC<VoiceNoteRecorderProps> = ({
  maxSeconds,
  value,
  durationSec,
  onChange,
  testId = 'wizard-voice-recorder',
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const discardOnStopRef = useRef<boolean>(false);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopMediaTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
      stopTimer();
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore unmount cleanup error
      }
      stopMediaTracks();
    };
  }, []);

  const stopRecording = () => {
    stopTimer();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        stopMediaTracks();
        setIsRecording(false);
      }
    } else {
      stopMediaTracks();
      setIsRecording(false);
    }
  };

  const startRecording = async () => {
    setError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'التسجيل الصوتي المباشر غير مدعوم في هذا المتصفح حالياً. يمكنك إرفاق صورة أو كتابة وصف قصير.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      discardOnStopRef.current = false;

      const mimeType = resolveSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopTimer();
        stopMediaTracks();
        setIsRecording(false);
        if (discardOnStopRef.current) {
          discardOnStopRef.current = false;
          return;
        }
        const rawSec = Math.round((Date.now() - startedAtRef.current) / 1000);
        const finalDuration = Math.min(maxSeconds, Math.max(1, rawSec));
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        if (blob.size === 0) {
          setError('لم يتم التقاط صوت واضح، يرجى المحاولة مرة أخرى.');
          return;
        }
        try {
          const dataUrl = await blobToDataUrl(blob);
          onChange({ url: dataUrl, durationSec: finalDuration });
        } catch {
          setError('تعذر معالجة التسجيل الصوتي. يرجى إعادة المحاولة.');
        }
      };

      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSec(Math.min(maxSeconds, secs));
        if (secs >= maxSeconds) {
          stopRecording();
        }
      }, 250);
    } catch {
      stopMediaTracks();
      setIsRecording(false);
      setError(
        'تعذر الوصول إلى الميكروفون. يرجى منح صلاحية الميكروفون للمتصفح أو كتابة وصف مختصر.'
      );
    }
  };

  const handleDelete = () => {
    setError('');
    onChange({ url: null, durationSec: 0 });
  };

  const handleRerecord = async () => {
    onChange({ url: null, durationSec: 0 });
    await startRecording();
  };

  const progressPct =
    maxSeconds > 0 ? Math.min(100, Math.round((elapsedSec / maxSeconds) * 100)) : 0;

  return (
    <div
      data-testid={testId}
      className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
          <Mic className="h-4 w-4 text-emerald-700" />
          <span>تسجيل صوتي سريع للطلب (اختياري · حتى {maxSeconds} ثانية)</span>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700">
          يُغني عن كتابة وصف طويل
        </span>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="voice-recorder-error"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      {!value && !isRecording && (
        <button
          type="button"
          data-testid="voice-record-start-btn"
          onClick={startRecording}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400 bg-white px-4 py-3 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-50"
        >
          <Mic className="h-4 w-4 text-emerald-600" />
          <span>اضغط لبدء التسجيل الصوتي وشرح طلبك بصوتك</span>
        </button>
      )}

      {isRecording && (
        <div
          data-testid="voice-recording-active"
          className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
              <span>جاري التسجيل الصوتي...</span>
            </div>
            <span
              dir="ltr"
              data-testid="voice-recording-timer"
              className="font-mono-tabular text-xs font-extrabold text-rose-900"
            >
              {formatAudioClock(elapsedSec)} / {formatAudioClock(maxSeconds)}
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-rose-200">
            <div
              className="h-full rounded-full bg-rose-600 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              data-testid="voice-record-stop-btn"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>إيقاف ومعاينة التسجيل</span>
            </button>
          </div>
        </div>
      )}

      {value && !isRecording && (
        <div data-testid="voice-recorded-preview" className="space-y-2">
          <VoiceNotePlayer
            src={value}
            durationSec={durationSec}
            label="معاينة رسالتك الصوتية قبل الإرسال"
            tone="emerald"
            testId="wizard-voice-preview-player"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              data-testid="voice-record-rerecord-btn"
              onClick={handleRerecord}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة التسجيل</span>
            </button>
            <button
              type="button"
              data-testid="voice-record-delete-btn"
              onClick={handleDelete}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>حذف الصوت</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
