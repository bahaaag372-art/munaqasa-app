import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface ImageLightboxModalProps {
  images: string[];
  activeIndex: number | null;
  title?: string;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  images,
  activeIndex,
  title = 'معاينة صور الأعمال',
  onClose,
  onSelectIndex,
}) => {
  const isOpen = activeIndex !== null && images.length > 0 && activeIndex >= 0 && activeIndex < images.length;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && images.length > 1 && activeIndex !== null) {
        onSelectIndex((activeIndex + 1) % images.length);
      } else if (e.key === 'ArrowRight' && images.length > 1 && activeIndex !== null) {
        onSelectIndex((activeIndex - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activeIndex, images.length, onClose, onSelectIndex]);

  if (!isOpen || activeIndex === null) return null;

  const currentSrc = images[activeIndex];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="portfolio-lightbox-modal"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="text-xs font-bold text-slate-200">
            {title} ·{' '}
            <span className="font-mono-tabular text-slate-400">
              {activeIndex + 1} / {images.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المعاينة"
            className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex flex-1 items-center justify-center bg-slate-950 p-3 sm:p-5">
          <img
            src={currentSrc}
            alt={`${title} ${activeIndex + 1}`}
            referrerPolicy="no-referrer"
            className="max-h-[70vh] w-auto max-w-full rounded-xl object-contain"
          />

          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="الصورة السابقة"
                onClick={() => onSelectIndex((activeIndex - 1 + images.length) % images.length)}
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-white transition-colors hover:bg-slate-800"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="الصورة التالية"
                onClick={() => onSelectIndex((activeIndex + 1) % images.length)}
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-white transition-colors hover:bg-slate-800"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
