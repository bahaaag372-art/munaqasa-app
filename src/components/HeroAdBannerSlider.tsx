import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import type { AdBanner } from '../types';

const DEFAULT_PROMO_IMAGE = '/src/assets/images/hero_damascus_craft_1796047049407.jpg';

export interface HeroAdBannerCardProps {
  banner: Pick<
    AdBanner,
    'id' | 'title' | 'description' | 'imageUrl' | 'merchantName' | 'actionLabel'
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
  const hasImage = Boolean(banner.imageUrl) && !imageFailed && !localFailed;
  const safeCtaLabel =
    banner.actionLabel && !/واتساب|whatsapp|wa\.me/i.test(banner.actionLabel)
      ? banner.actionLabel
      : 'اطلب عرض سعر مباشر';

  const handleImgError = () => {
    setLocalFailed(true);
    onImageError?.();
  };

  const innerContent = (
    <>
      {hasImage ? (
        <img
          src={banner.imageUrl}
          alt={banner.title || 'معاينة الإعلان الممول'}
          referrerPolicy="no-referrer"
          onError={handleImgError}
          className={`h-full w-full object-cover ${
            interactive ? 'transition-transform duration-500 group-hover:scale-[1.02]' : ''
          }`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-emerald-400/50">
          <Megaphone className="h-16 w-16" />
        </div>
      )}

      {/* Bottom-only subtle transparent scrim leaving top and center completely clear */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />

      {/* Bottom-Aligned Metadata, Copy & In-App Direct Quote CTA */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between ${
          hasSliderControls
            ? 'px-4 pb-12 sm:px-7 sm:pb-5'
            : 'px-4 pb-4 sm:px-7 sm:pb-5'
        }`}
      >
        <div className="max-w-2xl space-y-1 text-right">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold drop-shadow-xs">
            <span data-testid="hero-ad-sponsored-badge" className="text-amber-300">
              إعلان ممول
            </span>
            {banner.merchantName && (
              <>
                <span aria-hidden="true" className="text-white/45">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-white">
                  <Store className="h-3 w-3 text-emerald-300" />
                  <span>{banner.merchantName}</span>
                </span>
              </>
            )}
            <span className="hidden items-center gap-1 text-[10px] font-semibold text-emerald-200 sm:inline-flex">
              <span aria-hidden="true" className="text-white/45">
                ·
              </span>
              <ShieldCheck className="h-3 w-3 text-emerald-300" />
              <span>طلب خاص داخل التطبيق</span>
            </span>
          </div>

          <h2 className="line-clamp-1 text-base font-extrabold leading-snug text-white drop-shadow-xs sm:text-xl">
            {banner.title || 'عنوان إعلانك الرئيسي سيظهر هنا'}
          </h2>
          {banner.description && (
            <p className="line-clamp-1 text-xs leading-relaxed text-slate-100 sm:text-sm">
              {banner.description}
            </p>
          )}
        </div>

        <div className={`flex shrink-0 items-center ${hasSliderControls ? 'sm:pl-36' : ''}`}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors whitespace-nowrap ${
              interactive ? 'group-hover:bg-emerald-500' : ''
            }`}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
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

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />

          <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2.5 px-4 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-7 sm:pb-5">
            <div className="max-w-2xl space-y-1 text-right">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 drop-shadow-xs">
                <Sparkles className="h-3.5 w-3.5" />
                <span>منصة مناقصة الموثوقة</span>
              </div>
              <h2 className="line-clamp-1 text-base font-extrabold leading-snug text-white drop-shadow-xs sm:text-xl">
                احصل على أفضل عروض الأسعار من التجار الموثقين في محافظتك
              </h2>
              <p className="line-clamp-1 text-xs leading-relaxed text-slate-100 sm:text-sm">
                قارن الأسعار والكفالات بشفافية كاملة مع حماية تامة لرقم هاتفك حتى اعتماد العرض المناسب.
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={onOpenWizard}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-500 whitespace-nowrap"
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

      {/* Bottom-Left Navigation Arrows & Dots (keeps top and middle of image unobstructed) */}
      {banners.length > 1 && (
        <div className="absolute bottom-3.5 left-4 z-20 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/65 px-2 py-1 backdrop-blur-xs sm:bottom-6 sm:left-6">
          <button
            type="button"
            onClick={handlePrev}
            data-testid="hero-ad-prev"
            aria-label="الإعلان السابق"
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div
            role="tablist"
            aria-label="شرائح الإعلانات الممولة"
            className="flex items-center gap-1.5 px-1"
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
                className={`h-2 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-6 bg-emerald-400'
                    : 'w-2 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            data-testid="hero-ad-next"
            aria-label="الإعلان التالي"
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      )}
    </section>
  );
};
