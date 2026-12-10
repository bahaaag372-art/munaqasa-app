import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Megaphone, X } from 'lucide-react';
import type { AdBanner } from '../types';

interface AdBannerCarouselProps {
  banners: AdBanner[];
  accentTone?: 'customer' | 'merchant';
  onDismiss: (bannerId: string) => void;
  onActionClick?: (banner: AdBanner) => void;
}

export const AdBannerCarousel: React.FC<AdBannerCarouselProps> = ({
  banners,
  accentTone = 'customer',
  onDismiss,
  onActionClick,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imageFailedIds, setImageFailedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeIndex >= banners.length && banners.length > 0) {
      setActiveIndex(0);
    }
  }, [banners.length, activeIndex]);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  if (banners.length === 0) {
    return null;
  }

  const current = banners[activeIndex % banners.length];
  const hasImage = Boolean(current.imageUrl) && !imageFailedIds[current.id];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % banners.length);
  };

  return (
    <section
      aria-label="إعلانات وعروض منصة مناقصة"
      data-testid="ad-banner-carousel"
      className="relative h-[245px] w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-900 shadow-xs sm:h-[280px]"
    >
      <div key={current.id} className="animate-slide-enter relative h-full w-full">
        {/* Full-bleed background visual (top and center unobstructed) */}
        {hasImage ? (
          <img
            src={current.imageUrl}
            alt={current.title}
            referrerPolicy="no-referrer"
            onError={() =>
              setImageFailedIds((prev) => ({ ...prev, [current.id]: true }))
            }
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center ${
              accentTone === 'merchant'
                ? 'bg-gradient-to-br from-slate-900 via-amber-950 to-slate-900 text-amber-400/60'
                : 'bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-emerald-400/60'
            }`}
          >
            <Megaphone className="h-12 w-12 opacity-80" />
          </div>
        )}

        {/* Light/subtle bottom-only transparent gradient scrim for readability */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />

        {/* Subtle corner dismiss button */}
        <button
          type="button"
          onClick={() => onDismiss(current.id)}
          aria-label="إخفاء هذا الإعلان"
          title="إخفاء الإعلان"
          className="absolute left-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-slate-950/45 text-white/90 backdrop-blur-xs transition-colors hover:bg-slate-950/75"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Bottom-Aligned Copy, Action Button & Carousel Controls */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 px-4 pb-3.5 sm:flex-row sm:items-end sm:justify-between sm:px-7 sm:pb-5">
          <div className="max-w-2xl space-y-0.5 text-right">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold drop-shadow-xs">
              <span
                className={
                  accentTone === 'merchant' ? 'text-amber-300' : 'text-emerald-300'
                }
              >
                {current.merchantAdId ? 'إعلان تجاري مميّز' : 'إعلان مناقصة'}
              </span>
              <span aria-hidden="true" className="text-white/45">
                ·
              </span>
              <span className="text-white/90">
                {current.targetAudience === 'all'
                  ? 'للزبائن والتجار'
                  : current.targetAudience === 'merchants'
                    ? 'مخصص للتجار'
                    : 'مخصص للزبائن'}
              </span>
            </div>

            <h2 className="line-clamp-1 text-sm font-extrabold leading-snug text-white drop-shadow-xs sm:text-lg">
              {current.title}
            </h2>

            {current.description && (
              <p className="line-clamp-1 text-xs leading-relaxed text-slate-100">
                {current.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {current.actionLabel && onActionClick && (
              <button
                type="button"
                onClick={() => onActionClick(current)}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors whitespace-nowrap ${
                  accentTone === 'merchant'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {current.actionLabel}
              </button>
            )}

          {banners.length > 1 && (
            <div className="flex shrink-0 items-center gap-1.5 self-end rounded-full border border-white/15 bg-slate-950/60 px-2 py-1 backdrop-blur-xs">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="الإعلان السابق"
                className="flex h-6 w-6 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              <div className="flex items-center gap-1.5 px-1" role="tablist" aria-label="تبديل الإعلانات">
                {banners.map((ad, idx) => (
                  <button
                    key={ad.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeIndex}
                    aria-label={`عرض الإعلان ${idx + 1}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeIndex
                        ? accentTone === 'merchant'
                          ? 'w-5 bg-amber-400'
                          : 'w-5 bg-emerald-400'
                        : 'w-1.5 bg-white/45 hover:bg-white/75'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleNext}
                aria-label="الإعلان التالي"
                className="flex h-6 w-6 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          </div>
        </div>
      </div>
    </section>
  );
};
