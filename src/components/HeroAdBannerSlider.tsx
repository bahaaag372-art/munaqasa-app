import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Megaphone,
  Sparkles,
  Store,
} from 'lucide-react';
import type { AdBanner } from '../types';
import { resolveAdBannerMedia } from '../utils/marketplaceLogic';

const DEFAULT_PROMO_IMAGE = '/src/assets/images/hero_damascus_craft_1796047049407.jpg';

export interface HeroAdBannerCardProps {
  banner: Pick<
    AdBanner,
    | 'id'
    | 'title'
    | 'description'
    | 'imageUrl'
    | 'mediaType'
    | 'videoUrl'
    | 'merchantName'
    | 'actionLabel'
  >;
  interactive?: boolean;
  hasSliderControls?: boolean;
  onActionClick?: () => void;
  testId?: string;
  imageFailed?: boolean;
  onImageError?: () => void;
}

export const HeroAdBannerCard: React.FC<HeroAdBannerCardProps> = ({
  banner,
  interactive = true,
  hasSliderControls = false,
  onActionClick,
  testId,
  imageFailed = false,
  onImageError,
}) => {
  const [localFailed, setLocalFailed] = useState(false);
  const resolvedMedia = resolveAdBannerMedia(banner);
  const hasMedia = Boolean(resolvedMedia.mediaUrl) && !imageFailed && !localFailed;
  const safeCtaLabel =
    banner.actionLabel && !/واتساب|whatsapp|wa\.me/i.test(banner.actionLabel)
      ? banner.actionLabel
      : 'اطلب عرض سعر مباشر';

  useEffect(() => {
    setLocalFailed(false);
  }, [banner.id, resolvedMedia.mediaUrl, resolvedMedia.mediaType]);

  const handleMediaError = () => {
    setLocalFailed(true);
    onImageError?.();
  };

  const innerContent = (
    <>
      {hasMedia ? (
        resolvedMedia.mediaType === 'video' ? (
          <video
            src={resolvedMedia.mediaUrl}
            poster={resolvedMedia.posterImageUrl}
            autoPlay
            muted
            loop
            playsInline
            onError={handleMediaError}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={resolvedMedia.mediaUrl}
            alt={banner.title || 'معاينة الإعلان الممول'}
            referrerPolicy="no-referrer"
            onError={handleMediaError}
            className={`h-full w-full object-cover ${
              interactive ? 'transition-transform duration-500 group-hover:scale-[1.02]' : ''
            }`}
          />
        )
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-emerald-400/50">
          <Megaphone className="h-16 w-16" />
        </div>
      )}

      {/* Subtle thin bottom-only gradient scrim leaving top and center unobstructed */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />

      {/* Compact Thin Bottom Strip: Metadata, 1-line Copy & Slim CTA */}
      <div
        data-testid="hero-ad-overlay-bar"
        className={`absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-2.5 ${
          hasSliderControls
            ? 'px-3.5 pb-10 sm:px-5 sm:pb-3'
            : 'px-3.5 pb-2.5 sm:px-5 sm:pb-3'
        }`}
      >
        <div className="min-w-0 max-w-2xl flex-1 space-y-0.5 text-right">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold leading-tight drop-shadow-xs">
            <span data-testid="hero-ad-sponsored-badge" className="text-amber-300">
              إعلان ممول
            </span>
            {banner.merchantName && (
              <>
                <span aria-hidden="true" className="text-white/45">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-white/95">
                  <Store className="h-2.5 w-2.5 text-emerald-300" />
                  <span className="truncate">{banner.merchantName}</span>
                </span>
              </>
            )}
          </div>

          <h2 className="line-clamp-1 text-xs font-extrabold leading-tight text-white drop-shadow-xs sm:text-base">
            {banner.title || 'عنوان إعلانك الرئيسي سيظهر هنا'}
          </h2>
          {banner.description && (
            <p className="line-clamp-1 text-[10px] leading-tight text-slate-100/90 sm:text-xs">
              {banner.description}
            </p>
          )}
        </div>

        <div className={`flex shrink-0 items-center ${hasSliderControls ? 'sm:pl-32' : ''}`}>
          <span
            data-testid="hero-ad-cta-pill"
            className={`inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition-colors whitespace-nowrap sm:px-3.5 ${
              interactive ? 'group-hover:bg-emerald-500' : ''
            }`}
          >
            <FilePlus2 className="h-3 w-3" />
            <span>{safeCtaLabel}</span>
          </span>
        </div>
      </div>
    </>
  );

  if (!interactive) {
    return (
      <div
        data-testid={testId}
        className="relative h-[270px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 text-right shadow-xs sm:h-[310px] lg:h-[330px]"
      >
        {innerContent}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onActionClick}
      data-testid={testId ?? 'hero-ad-direct-quote-btn'}
      aria-label={`${safeCtaLabel}: ${banner.title}${banner.merchantName ? ` - ${banner.merchantName}` : ''}`}
      className="group relative block h-full w-full cursor-pointer text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      {innerContent}
    </button>
  );
};

interface HeroAdBannerSliderProps {
  banners: AdBanner[];
  onOpenWizard: () => void;
  onRequestDirectQuote: (banner: AdBanner) => void;
}

export const HeroAdBannerSlider: React.FC<HeroAdBannerSliderProps> = ({
  banners,
  onOpenWizard,
  onRequestDirectQuote,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeIndex >= banners.length && banners.length > 0) {
      setActiveIndex(0);
    }
  }, [banners.length, activeIndex]);

  useEffect(() => {
    if (banners.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [banners.length, isPaused]);

  if (banners.length === 0) {
    return (
      <section
        aria-label="إعلان ترويجي لمنصة مناقصة"
        data-testid="hero-ad-banner-slider"
        className="relative h-[265px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-xs sm:h-[300px] lg:h-[325px]"
      >
        <div data-testid="hero-ad-default-promo" className="relative h-full w-full">
          {!failedImages.__default ? (
            <img
              src={DEFAULT_PROMO_IMAGE}
              alt="منصة مناقصة لعروض الأسعار والخدمات في سوريا"
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, __default: true }))
              }
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900" />
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />

          <div
            data-testid="hero-ad-overlay-bar"
            className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-2.5 px-3.5 pb-2.5 sm:px-5 sm:pb-3"
          >
            <div className="min-w-0 max-w-2xl flex-1 space-y-0.5 text-right">
              <div className="inline-flex items-center gap-1 text-[10px] font-bold leading-tight text-emerald-300 drop-shadow-xs">
                <Sparkles className="h-3 w-3" />
                <span>منصة مناقصة الموثوقة</span>
              </div>
              <h2 className="line-clamp-1 text-xs font-extrabold leading-tight text-white drop-shadow-xs sm:text-base">
                احصل على أفضل عروض الأسعار من التجار الموثقين في محافظتك
              </h2>
              <p className="line-clamp-1 text-[10px] leading-tight text-slate-100/90 sm:text-xs">
                قارن الأسعار والكفالات بشفافية مع حماية لرقم هاتفك حتى اعتماد العرض.
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={onOpenWizard}
                data-testid="hero-ad-default-cta-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-500 whitespace-nowrap sm:px-4"
              >
                <span>أطلق طلب تسعيرة مجاني</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const safeIndex = activeIndex % banners.length;
  const current = banners[safeIndex];

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % banners.length);
  };

  return (
    <section
      aria-label="منطقة إعلانات التجار الممولة"
      data-testid="hero-ad-banner-slider"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      className="relative h-[270px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-xs sm:h-[310px] lg:h-[330px]"
    >
      <div
        key={current.id}
        data-testid={`hero-ad-slide-${current.id}`}
        className="animate-slide-enter relative h-full w-full"
      >
        <HeroAdBannerCard
          banner={current}
          interactive
          hasSliderControls={banners.length > 1}
          onActionClick={() => onRequestDirectQuote(current)}
          imageFailed={Boolean(failedImages[current.id])}
          onImageError={() =>
            setFailedImages((prev) => ({ ...prev, [current.id]: true }))
          }
        />
      </div>

      {/* Bottom-Left Compact Navigation Arrows & Dots */}
      {banners.length > 1 && (
        <div className="absolute bottom-2 left-3.5 z-20 flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/65 px-1.5 py-0.5 backdrop-blur-xs sm:bottom-3 sm:left-5">
          <button
            type="button"
            onClick={handlePrev}
            data-testid="hero-ad-prev"
            aria-label="الإعلان السابق"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <div
            role="tablist"
            aria-label="شرائح الإعلانات الممولة"
            className="flex items-center gap-1 px-0.5"
          >
            {banners.map((ad, idx) => (
              <button
                key={ad.id}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                aria-label={`عرض الإعلان ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-5 bg-emerald-400'
                    : 'w-1.5 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            data-testid="hero-ad-next"
            aria-label="الإعلان التالي"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
