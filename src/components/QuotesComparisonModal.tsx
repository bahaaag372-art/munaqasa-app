import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Image as ImageIcon,
  MessageSquare,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type { MarketplaceRequest, Quote } from '../types';
import { findLowestPriceQuoteIds, formatMoney } from '../utils/marketplaceLogic';

interface QuotesComparisonModalProps {
  isOpen: boolean;
  request: MarketplaceRequest;
  quotes: Quote[];
  exchangeRateSypPerUsd: number;
  acceptError?: string;
  onClose: () => void;
  onAcceptQuote: (quoteId: string) => void;
  onOpenChat: (quoteId: string) => void;
  onPreviewImages: (images: string[], index: number, title: string) => void;
}

export const QuotesComparisonModal: React.FC<QuotesComparisonModalProps> = ({
  isOpen,
  request,
  quotes,
  exchangeRateSypPerUsd,
  acceptError,
  onClose,
  onAcceptQuote,
  onOpenChat,
  onPreviewImages,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  const lowestPriceIds = useMemo(
    () => findLowestPriceQuoteIds(quotes, exchangeRateSypPerUsd),
    [quotes, exchangeRateSypPerUsd]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || quotes.length < 2) return null;

  const handleScrollHorizontal = (direction: 'start' | 'end') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    // In RTL, negative scrollLeft moves visually toward the left (more columns)
    const step = 240;
    el.scrollBy({
      left: direction === 'end' ? -step : step,
      behavior: 'smooth',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quotes-compare-modal-title"
      data-testid="quotes-comparison-modal"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Columns2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="quotes-compare-modal-title"
                className="truncate text-base font-extrabold text-slate-900 sm:text-lg"
              >
                مقارنة العروض جنباً إلى جنب
              </h2>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {request.title} ·{' '}
                <span className="font-mono-tabular font-semibold">{quotes.length}</span> عروض متقابلة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => handleScrollHorizontal('start')}
                aria-label="التمرير لليمين"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScrollHorizontal('end')}
                aria-label="التمرير لليسار"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة المقارنة"
              data-testid="close-quotes-comparison-btn"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mobile swipe cue + error alert */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-medium text-slate-600 sm:px-6">
          <span>تُثبّت عناوين المعايير على اليمين أثناء التمرير الأفقي بين العروض</span>
          <span className="font-mono-tabular text-slate-500">
            مرّر أفقياً لعرض كل الأعمدة ({quotes.length})
          </span>
        </div>

        {acceptError && (
          <div
            role="alert"
            className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 sm:mx-6"
          >
            {acceptError}
          </div>
        )}

        {/* Horizontally scrollable comparison table with sticky right-hand criteria column (RTL) */}
        <div
          ref={scrollContainerRef}
          data-testid="quotes-comparison-scroll-area"
          className="flex-1 overflow-auto overscroll-contain scroll-smooth"
        >
          <table className="w-max min-w-full border-separate border-spacing-0 text-right">
            <caption className="sr-only">
              جدول مقارنة عروض الأسعار للطلب: {request.title}
            </caption>

            <thead>
              <tr>
                <th
                  scope="col"
                  data-testid="compare-sticky-header-cell"
                  className="sticky right-0 top-0 z-30 w-[112px] min-w-[112px] border-b border-l border-slate-200 bg-slate-100 px-3 py-3.5 align-middle text-xs font-extrabold text-slate-800 shadow-[-4px_0_10px_-6px_rgba(15,23,42,0.12)] sm:w-[156px] sm:min-w-[156px] sm:px-4"
                >
                  معيار المقارنة
                </th>

                {quotes.map((quote) => {
                  const isLowest = lowestPriceIds.includes(quote.id);
                  const isAccepted = quote.status === 'accepted';
                  const avatarBroken = failedAvatars[quote.id];

                  return (
                    <th
                      key={quote.id}
                      scope="col"
                      data-testid={`compare-col-header-${quote.id}`}
                      className={`sticky top-0 z-10 w-[212px] min-w-[212px] border-b border-l border-slate-200 px-3.5 py-3.5 text-right align-top last:border-l-0 sm:w-[248px] sm:min-w-[248px] sm:px-4 ${
                        isAccepted
                          ? 'bg-emerald-50'
                          : isLowest
                            ? 'bg-emerald-50/75'
                            : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {avatarBroken || !quote.merchantAvatar ? (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs font-extrabold text-slate-700">
                            {quote.merchantName.slice(0, 2)}
                          </div>
                        ) : (
                          <img
                            src={quote.merchantAvatar}
                            alt={quote.merchantName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAvatars((prev) => ({ ...prev, [quote.id]: true }))
                            }
                            className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-extrabold text-slate-900">
                            {quote.merchantName}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
                            <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                              <span className="tabular-nums">{quote.merchantRating.toFixed(1)}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{quote.merchantDealsCount} صفقة</span>
                            {quote.merchantVerified && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  data-testid={`compare-verified-badge-${quote.id}`}
                                  className="inline-flex items-center gap-0.5 font-bold text-emerald-700"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  <span>حساب موثّق</span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {/* Row 1: Price + Lowest Price Badge */}
              <tr>
                <th
                  scope="row"
                  data-testid="compare-row-label-price"
                  className="sticky right-0 z-20 border-b border-l border-slate-200 bg-slate-50 px-3 py-3.5 align-top text-xs font-bold text-slate-700 shadow-[-4px_0_10px_-6px_rgba(15,23,42,0.12)] sm:px-4"
                >
                  السعر المعروض
                </th>
                {quotes.map((quote) => {
                  const isLowest = lowestPriceIds.includes(quote.id);
                  return (
                    <td
                      key={quote.id}
                      data-testid={`compare-cell-price-${quote.id}`}
                      className={`border-b border-l border-slate-200 px-3.5 py-3.5 align-top last:border-l-0 sm:px-4 ${
                        isLowest ? 'bg-emerald-50/45' : 'bg-white'
                      }`}
                    >
                      <div className="font-mono-tabular text-lg font-extrabold text-slate-900">
                        {formatMoney(quote.price, quote.currency)}
                      </div>
                      {isLowest && (
                        <div
                          data-testid={`compare-lowest-price-badge-${quote.id}`}
                          className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>الأقل سعراً</span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Row 2: Delivery / Execution Duration */}
              <tr>
                <th
                  scope="row"
                  data-testid="compare-row-label-delivery"
                  className="sticky right-0 z-20 border-b border-l border-slate-200 bg-slate-50 px-3 py-3.5 align-top text-xs font-bold text-slate-700 shadow-[-4px_0_10px_-6px_rgba(15,23,42,0.12)] sm:px-4"
                >
                  مدة التنفيذ / التسليم
                </th>
                {quotes.map((quote) => (
                  <td
                    key={quote.id}
                    className="border-b border-l border-slate-200 bg-white px-3.5 py-3.5 align-top text-xs font-bold text-slate-800 last:border-l-0 sm:px-4"
                  >
                    {quote.deliveryLabel}
                  </td>
                ))}
              </tr>

              {/* Row 3: Warranty & Technical Notes */}
              <tr>
                <th
                  scope="row"
                  data-testid="compare-row-label-warranty"
                  className="sticky right-0 z-20 border-b border-l border-slate-200 bg-slate-50 px-3 py-3.5 align-top text-xs font-bold text-slate-700 shadow-[-4px_0_10px_-6px_rgba(15,23,42,0.12)] sm:px-4"
                >
                  الكفالة والملاحظات الفنية
                </th>
                {quotes.map((quote) => (
                  <td
                    key={quote.id}
                    className="border-b border-l border-slate-200 bg-white px-3.5 py-3.5 align-top last:border-l-0 sm:px-4"
                  >
                    <div className="text-xs font-bold text-slate-900">
                      الكفالة: {quote.warranty || 'غير محددة'}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {quote.notes || 'لا توجد ملاحظات إضافية'}
                    </p>
                  </td>
                ))}
              </tr>

              {/* Row 4: Attached Portfolio Images */}
              <tr>
                <th
                  scope="row"
                  data-testid="compare-row-label-portfolio"
                  className="sticky right-0 z-20 border-b border-l border-slate-200 bg-slate-50 px-3 py-3.5 align-top text-xs font-bold text-slate-700 shadow-[-4px_0_10px_-6px_rgba(15,23,42,0.12)] sm:px-4"
                >
                  صور الأعمال المرفقة
                </th>
                {quotes.map((quote) => {
                  const imgs = quote.imageUrls ?? [];
                  return (
                    <td
                      key={quote.id}
                      data-testid={`compare-cell-portfolio-${quote.id}`}
                      className="border-b border-l border-slate-200 bg-white px-3.5 py-3.5 align-top last:border-l-0 sm:px-4"
                    >
                      {imgs.length > 0 ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                            <ImageIcon className="h-3.5 w-3.5 text-emerald-700" />
                            <span>
                              متوفر (<span className="font-mono-tabular">{imgs.length}</span>)
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {imgs.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                data-testid={`compare-preview-img-${quote.id}-${idx}`}
                                onClick={() =>
                                  onPreviewImages(imgs, idx, `أعمال ${quote.merchantName}`)
                                }
                                aria-label={`معاينة صورة عمل ${idx + 1} من ${quote.merchantName}`}
                                className="h-12 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition-transform hover:scale-105 hover:border-emerald-500"
                              >
                                <img
                                  src={url}
                                  alt={`عمل ${idx + 1} - ${quote.merchantName}`}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">لا توجد صور مرفقة</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Row 5: Direct Accept Quote Action at Bottom of Each Column */}
              <tr>
                <th
                  scope="row"
                  data-testid="compare-row-label-action"
                  className="sticky bottom-0 right-0 z-30 border-l border-slate-200 bg-slate-50 px-3 py-4 align-middle text-xs font-bold text-slate-700 shadow-[-4px_0_10px_-6px_rgba(15,23,42,0.12)] sm:px-4"
                >
                  اختيار العرض
                </th>
                {quotes.map((quote) => {
                  const isAccepted = quote.status === 'accepted';
                  return (
                    <td
                      key={quote.id}
                      className="sticky bottom-0 z-10 border-l border-slate-200 bg-slate-50/95 px-3.5 py-3.5 align-middle backdrop-blur-xs last:border-l-0 sm:px-4"
                    >
                      <div className="space-y-2">
                        {request.status === 'open' ? (
                          <button
                            type="button"
                            data-testid={`compare-accept-btn-${quote.id}`}
                            onClick={() => onAcceptQuote(quote.id)}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>قبول العرض</span>
                          </button>
                        ) : isAccepted ? (
                          <div className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-800">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>تم قبول العرض</span>
                          </div>
                        ) : (
                          <div className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-400">
                            تم اعتماد عرض آخر
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenChat(quote.id)}
                          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>محادثة</span>
                        </button>
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
