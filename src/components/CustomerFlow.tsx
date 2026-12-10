import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Columns2,
  FilePlus2,
  History,
  Image as ImageIcon,
  Lock,
  LogIn,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  X,
  Zap,
} from 'lucide-react';
import { SYRIAN_CITIES } from '../data/seedData';
import type {
  AdBanner,
  AdminSettings,
  CategoryConfig,
  ChatMessage,
  MarketplaceRequest,
  Merchant,
  Quote,
  Role,
} from '../types';
import {
  canCustomerCreateOpenRequest,
  countMeaningfulDescriptionChars,
  createDirectAdRequestPayload,
  DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER,
  formatMoney,
  formatRemainingCountdown,
  getActiveBannersForRole,
  getActiveHeroBanners,
  getCategoriesVisibleToCustomers,
  getCategorySubCategoriesForRole,
  getOpenCategoriesForCustomerRequests,
  getTierLabel,
  MAX_REQUEST_DESCRIPTION_LENGTH,
  MIN_REQUEST_DESCRIPTION_LENGTH,
  resolveAvailabilityStatus,
  resolveBannerTargetMerchant,
  resolveMerchantPrimaryCategory,
  sortQuotes,
  validateCustomerRequestSubmission,
  validateSyrianPhone,
} from '../utils/marketplaceLogic';
import { AdBannerCarousel } from './AdBannerCarousel';
import { CategoryIcon } from './CategoryIcon';
import { CategoryThumbnail } from './CategoryThumbnail';
import { HeroAdBannerSlider } from './HeroAdBannerSlider';
import { ImageLightboxModal } from './ImageLightboxModal';
import { QuotesComparisonModal } from './QuotesComparisonModal';
import { VoiceNotePlayer } from './VoiceNotePlayer';

export type CustomerSubView = 'home' | 'active_requests' | 'messages' | 'history';

type SafeMerchantSummary = Pick<
  Merchant,
  'id' | 'shopName' | 'verified' | 'city' | 'categoryIds'
>;

export interface RequireAuthRequest {
  role?: Role;
  reason: string;
  pendingAction?: { type: 'wizard'; categoryId?: string };
}

interface CustomerFlowProps {
  isGuest?: boolean;
  onRequireAuth?: (req: RequireAuthRequest) => void;
  requests: MarketplaceRequest[];
  quotes: Quote[];
  messages: ChatMessage[];
  categories: CategoryConfig[];
  merchants: SafeMerchantSummary[];
  customerId: string;
  customerName: string;
  customerPhone: string;
  defaultCity: string;
  defaultDistrict: string;
  adminSettings: AdminSettings;
  adBanners: AdBanner[];
  dismissedBannerIds: string[];
  onDismissBanner: (bannerId: string) => void;
  activeRequestId: string | null;
  onSelectRequest: (requestId: string | null) => void;
  onOpenWizard: (categoryId?: string) => void;
  onCreateDirectAdRequest: (req: MarketplaceRequest) => void;
  onSendMessage: (requestId: string, quoteId: string, text: string) => {
    wasMasked: boolean;
  };
  onAcceptOffer: (requestId: string, quoteId: string) => { error?: string } | void;
  onMarkPostAwardInteraction?: (requestId: string) => void;
  onSubmitReview: (requestId: string, rating: number, review: string) => void;
}

export const CustomerFlow: React.FC<CustomerFlowProps> = ({
  isGuest = false,
  onRequireAuth,
  requests,
  quotes,
  messages,
  categories,
  merchants,
  customerId,
  customerName,
  customerPhone,
  defaultCity,
  defaultDistrict,
  adminSettings,
  adBanners,
  dismissedBannerIds,
  onDismissBanner,
  activeRequestId,
  onSelectRequest,
  onOpenWizard,
  onCreateDirectAdRequest,
  onSendMessage,
  onAcceptOffer,
  onMarkPostAwardInteraction,
  onSubmitReview,
}) => {
  const visibleCategories = useMemo(
    () => getCategoriesVisibleToCustomers(categories),
    [categories]
  );
  const openCustomerCategories = useMemo(
    () => getOpenCategoriesForCustomerRequests(categories),
    [categories]
  );
  const [preparingNotice, setPreparingNotice] = useState<string>('');
  const [guestPreviewCategory, setGuestPreviewCategory] = useState<CategoryConfig | null>(null);
  const [subView, setSubView] = useState<CustomerSubView>('home');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [sortBy, setSortBy] = useState<'lowest_price' | 'highest_rating' | 'fastest_delivery'>(
    'lowest_price'
  );
  const [activeChatQuoteId, setActiveChatQuoteId] = useState<string | null>(null);
  const [hubChatQuoteId, setHubChatQuoteId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatMaskNotice, setChatMaskNotice] = useState(false);

  const [reviewModalRequestId, setReviewModalRequestId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Quick Direct Quote Request Modal for Sponsored Merchant Ads (zero external contact / zero phone reveal)
  const [directAdBanner, setDirectAdBanner] = useState<AdBanner | null>(null);
  const [directTitle, setDirectTitle] = useState('');
  const [directCity, setDirectCity] = useState(defaultCity || 'دمشق');
  const [directDistrict, setDirectDistrict] = useState(defaultDistrict || 'المزة');
  const [directNotes, setDirectNotes] = useState('');
  const [directFormError, setDirectFormError] = useState('');
  const [directSuccessNotice, setDirectSuccessNotice] = useState<{
    merchantName: string;
    requestId: string;
  } | null>(null);

  const [aiComparison, setAiComparison] = useState<{
    summary: string;
    bestValueMerchant?: string;
    fastestMerchant?: string;
    keyTradeoffs?: string[];
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [acceptError, setAcceptError] = useState('');
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);

  const chatSectionRef = React.useRef<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isGuest) {
      setSubView('home');
      setGuestPreviewCategory(null);
      return;
    }
    if (activeRequestId) {
      setSubView('active_requests');
    }
  }, [activeRequestId, isGuest]);

  const activeCustomerBanners = useMemo(
    () => getActiveBannersForRole(adBanners, 'customer', dismissedBannerIds, nowMs),
    [adBanners, dismissedBannerIds, nowMs]
  );

  const activeHeroBanners = useMemo(
    () => getActiveHeroBanners(adBanners, nowMs),
    [adBanners, nowMs]
  );

  const openRequests = useMemo(
    () => requests.filter((r) => r.status === 'open'),
    [requests]
  );

  const openRequestsQuota = useMemo(
    () =>
      canCustomerCreateOpenRequest({
        requests,
        customerId,
        maxOpenRequestsPerCustomer: adminSettings.maxOpenRequestsPerCustomer,
      }),
    [requests, customerId, adminSettings.maxOpenRequestsPerCustomer]
  );

  const isCustomerPhoneVerified = useMemo(
    () => validateSyrianPhone(customerPhone).valid,
    [customerPhone]
  );

  const pastRequests = useMemo(
    () => requests.filter((r) => r.status === 'awarded' || r.status === 'expired'),
    [requests]
  );

  // Quotes eligible for the Messages hub (all quotes across customer's requests)
  const messageThreads = useMemo(() => {
    return quotes.map((quote) => {
      const req = requests.find((r) => r.id === quote.requestId);
      const threadMsgs = messages.filter(
        (m) => m.requestId === quote.requestId && m.quoteId === quote.id
      );
      const lastMsg = threadMsgs[threadMsgs.length - 1] ?? null;
      return {
        quote,
        request: req,
        messagesCount: threadMsgs.length,
        lastMsg,
      };
    });
  }, [quotes, requests, messages]);

  const selectedHubThread = useMemo(() => {
    if (hubChatQuoteId) {
      const found = messageThreads.find((t) => t.quote.id === hubChatQuoteId);
      if (found) return found;
    }
    const withHistory = messageThreads.find((t) => t.messagesCount > 0);
    return withHistory ?? messageThreads[0] ?? null;
  }, [messageThreads, hubChatQuoteId]);

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === activeRequestId) ?? null,
    [requests, activeRequestId]
  );

  const requestQuotes = useMemo(() => {
    if (!selectedRequest) return [];
    const list = quotes.filter((q) => q.requestId === selectedRequest.id);
    return sortQuotes(list, sortBy, adminSettings.exchangeRateSypPerUsd);
  }, [quotes, selectedRequest, sortBy, adminSettings.exchangeRateSypPerUsd]);

  const activeChatQuote = useMemo(() => {
    if (activeChatQuoteId) {
      const explicit = requestQuotes.find((q) => q.id === activeChatQuoteId);
      if (explicit) return explicit;
    }
    const quoteWithHistory = requestQuotes.find((q) =>
      messages.some((m) => m.requestId === selectedRequest?.id && m.quoteId === q.id)
    );
    return quoteWithHistory ?? requestQuotes[0] ?? null;
  }, [requestQuotes, activeChatQuoteId, messages, selectedRequest]);

  const chatThread = useMemo(() => {
    if (!selectedRequest || !activeChatQuote) return [];
    return messages.filter(
      (m) => m.requestId === selectedRequest.id && m.quoteId === activeChatQuote.id
    );
  }, [messages, selectedRequest, activeChatQuote]);

  const hubChatThread = useMemo(() => {
    if (!selectedHubThread?.request) return [];
    return messages.filter(
      (m) =>
        m.requestId === selectedHubThread.request!.id &&
        m.quoteId === selectedHubThread.quote.id
    );
  }, [messages, selectedHubThread]);

  const handleRunAiCompare = async () => {
    if (!selectedRequest || requestQuotes.length === 0) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await fetch('/api/ai/compare-quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestTitle: selectedRequest.title,
          quotes: requestQuotes.map((q) => ({
            merchantName: q.merchantName,
            verified: q.merchantVerified,
            rating: q.merchantRating,
            price: `${q.price} ${q.currency}`,
            deliveryLabel: q.deliveryLabel,
            warranty: q.warranty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'تعذر إنشاء ملخص المقارنة.');
        return;
      }
      setAiComparison(data);
    } catch {
      setAiError('تعذر الاتصال بخدمة الذكاء الاصطناعي.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !activeChatQuote || !chatInput.trim()) return;
    const result = onSendMessage(selectedRequest.id, activeChatQuote.id, chatInput.trim());
    setChatInput('');
    if (result.wasMasked) {
      setChatMaskNotice(true);
    }
  };

  const handleSendHubChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHubThread?.request || !chatInput.trim()) return;
    const result = onSendMessage(
      selectedHubThread.request.id,
      selectedHubThread.quote.id,
      chatInput.trim()
    );
    setChatInput('');
    if (result.wasMasked) {
      setChatMaskNotice(true);
    }
  };

  const handleAccept = (quoteId: string) => {
    if (!selectedRequest) return;
    setAcceptError('');
    const res = onAcceptOffer(selectedRequest.id, quoteId);
    if (res && 'error' in res && res.error) {
      setAcceptError(res.error);
      return;
    }
    setCompareModalOpen(false);
    setReviewModalRequestId(selectedRequest.id);
  };

  const handleOpenWizardGuarded = (categoryId?: string) => {
    if (isGuest && onRequireAuth) {
      onRequireAuth({
        role: 'customer',
        reason:
          'سجّل دخولك أو أنشئ حسابك مجاناً خلال ثوانٍ لتتمكن من إرسال طلب التسعيرة واستلام عروض التجار المختصين.',
        pendingAction: { type: 'wizard', categoryId },
      });
      return;
    }
    onOpenWizard(categoryId);
  };

  const handleOpenDirectAdModal = (banner: AdBanner) => {
    if (isGuest && onRequireAuth) {
      onRequireAuth({
        role: 'customer',
        reason: 'سجّل دخولك لإرسال طلب تسعيرة خاص ومباشر لهذا المعلن.',
        pendingAction: { type: 'wizard' },
      });
      return;
    }
    const cityChoice = defaultCity && SYRIAN_CITIES[defaultCity] ? defaultCity : 'دمشق';
    const cityDistricts = SYRIAN_CITIES[cityChoice] ?? ['المركز'];
    const districtChoice =
      defaultDistrict && cityDistricts.includes(defaultDistrict)
        ? defaultDistrict
        : cityDistricts[0];

    setDirectAdBanner(banner);
    setDirectTitle('');
    setDirectCity(cityChoice);
    setDirectDistrict(districtChoice);
    setDirectNotes('');
    setDirectFormError('');
  };

  const handleSubmitDirectAdRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!directAdBanner) return;

    const quotaCheck = canCustomerCreateOpenRequest({
      requests,
      customerId,
      maxOpenRequestsPerCustomer: adminSettings.maxOpenRequestsPerCustomer,
    });
    if (!quotaCheck.allowed) {
      setDirectFormError(
        quotaCheck.error ||
          'وصلت إلى الحد الأقصى للطلبات المفتوحة في الوقت نفسه.'
      );
      return;
    }

    const qualityCheck = validateCustomerRequestSubmission({
      city: directCity,
      district: directDistrict,
      title: directTitle,
      description: directNotes,
      validCities: SYRIAN_CITIES,
    });
    if (!qualityCheck.valid) {
      setDirectFormError(
        qualityCheck.error || 'يرجى كتابة وصف واضح ومختصر لطلبك (15 حرفاً على الأقل).'
      );
      return;
    }

    const matchedMerchant = resolveBannerTargetMerchant(directAdBanner, merchants);
    const lockedCat = resolveMerchantPrimaryCategory(
      directAdBanner,
      merchants,
      categories
    );

    if (!lockedCat) return;

    const createdReq = createDirectAdRequestPayload({
      banner: directAdBanner,
      customerId,
      customerName,
      customerPhone,
      category: lockedCat,
      city: directCity,
      district: directDistrict,
      title: directTitle.trim() || `طلب تسعيرة خاص: ${directAdBanner.title}`,
      notes: directNotes,
      targetMerchantId: matchedMerchant?.id ?? directAdBanner.merchantId,
      targetMerchantName: matchedMerchant?.shopName ?? directAdBanner.merchantName,
    });

    onCreateDirectAdRequest(createdReq);
    setDirectSuccessNotice({
      merchantName: createdReq.targetMerchantName || 'التاجر المعلن',
      requestId: createdReq.id,
    });
    setDirectAdBanner(null);
  };

  const renderDirectAdRequestModal = () => {
    if (!directAdBanner) return null;
    const matchedMerchant = resolveBannerTargetMerchant(directAdBanner, merchants);
    const displayMerchantName =
      matchedMerchant?.shopName ?? directAdBanner.merchantName ?? 'التاجر المعلن';
    const lockedCategory = resolveMerchantPrimaryCategory(
      directAdBanner,
      merchants,
      categories
    );
    const availableDistricts = SYRIAN_CITIES[directCity] ?? ['المركز'];

    return (
      <div
        data-testid="direct-ad-request-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="direct-ad-modal-title"
      >
        <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
                <span>طلب تسعيرة خاص من الإعلان الممول</span>
                <span aria-hidden="true">·</span>
                <span>{displayMerchantName}</span>
              </div>
              <h2 id="direct-ad-modal-title" className="mt-1 text-base font-extrabold text-slate-900">
                اطلب عرض سعر مباشر من المعلن
              </h2>
              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{directAdBanner.title}</p>
            </div>
            <button
              type="button"
              onClick={() => setDirectAdBanner(null)}
              aria-label="إغلاق نافذة طلب التسعيرة"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmitDirectAdRequest} className="flex-1 space-y-4 overflow-y-auto p-6">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                <strong>خصوصيتك محفوظة 100%:</strong> يصل طلبك مباشرة إلى{' '}
                <strong>{displayMerchantName}</strong> دون كشف رقم هاتفك أو رقم التاجر، وتُفتح
                المحادثة وبيانات التواصل داخل التطبيق بعد قبول العرض.
              </span>
            </div>

            {directFormError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                {directFormError}
              </div>
            )}

            <div>
              <label htmlFor="direct-ad-title" className="mb-1 block text-xs font-bold text-slate-700">
                عنوان الطلب الخاص
              </label>
              <input
                id="direct-ad-title"
                type="text"
                value={directTitle}
                onChange={(e) => {
                  setDirectTitle(e.target.value);
                  if (directFormError) setDirectFormError('');
                }}
                placeholder={`مثال: أرغب بتسعيرة للعرض (${directAdBanner.title.slice(0, 32)}...)`}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="direct-ad-category" className="mb-1 block text-xs font-bold text-slate-700">
                التصنيف
              </label>
              <div
                data-testid="direct-ad-category-locked"
                className="flex cursor-not-allowed select-none flex-col gap-2 rounded-xl border border-slate-200 bg-slate-100/90 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 ring-1 ring-slate-200">
                    <CategoryIcon
                      iconName={lockedCategory?.iconName ?? 'Sparkles'}
                      className="h-3.5 w-3.5"
                    />
                  </span>
                  <input
                    id="direct-ad-category"
                    type="text"
                    readOnly
                    disabled
                    aria-readonly="true"
                    value={lockedCategory?.name ?? 'تصنيف التاجر'}
                    className="w-full min-w-0 cursor-not-allowed bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none disabled:opacity-100"
                  />
                </div>
                <span
                  data-testid="direct-ad-category-badge"
                  className="inline-flex w-fit max-w-full shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800"
                >
                  <Lock className="h-3 w-3 shrink-0 text-emerald-700" />
                  <span className="truncate">مرتبط بتصنيف {displayMerchantName}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="direct-ad-city" className="mb-1 block text-xs font-bold text-slate-700">
                  المحافظة
                </label>
                <select
                  id="direct-ad-city"
                  value={directCity}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setDirectCity(nextCity);
                    const nextDistricts = SYRIAN_CITIES[nextCity] ?? ['المركز'];
                    setDirectDistrict(nextDistricts[0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  {Object.keys(SYRIAN_CITIES).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="direct-ad-district" className="mb-1 block text-xs font-bold text-slate-700">
                  المنطقة
                </label>
                <select
                  id="direct-ad-district"
                  value={directDistrict}
                  onChange={(e) => setDirectDistrict(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  {availableDistricts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="direct-ad-notes" className="text-xs font-bold text-slate-700">
                  وصف واضح ومختصر للطلب (مطلوب · {MIN_REQUEST_DESCRIPTION_LENGTH} حرفاً على الأقل)
                </label>
                <span className="font-mono-tabular text-[11px] font-bold text-slate-500">
                  {countMeaningfulDescriptionChars(directNotes)} / {MIN_REQUEST_DESCRIPTION_LENGTH}
                </span>
              </div>
              <textarea
                id="direct-ad-notes"
                rows={3}
                maxLength={MAX_REQUEST_DESCRIPTION_LENGTH}
                value={directNotes}
                onChange={(e) => {
                  setDirectNotes(e.target.value);
                  if (directFormError) setDirectFormError('');
                }}
                placeholder="اذكر الكمية أو المواصفات أو موعد التنفيذ المطلوب بوضوح (لا تكتب رقم هاتفك هنا)..."
                className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="font-mono-tabular text-[11px] font-semibold text-slate-500">
                الطلبات المفتوحة: {openRequestsQuota.openCount} / {openRequestsQuota.maxAllowed}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDirectAdBanner(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!openRequestsQuota.allowed}
                  data-testid="submit-direct-ad-request-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>إرسال طلب التسعيرة للتاجر</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const renderReviewModal = () =>
    reviewModalRequestId ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <h3 id="review-modal-title" className="text-lg font-bold text-slate-900">
            تقييم جودة التنفيذ والخدمة
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            شاركنا تقييمك للتاجر بعد الاتفاق لضمان أعلى معايير الجودة في مناقصة.
          </p>

          <div className="mt-5 flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setReviewRating(star)}
                aria-label={`تقييم ${star} نجوم`}
                className="p-1"
              >
                <Star
                  className={`h-8 w-8 ${
                    star <= reviewRating
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="اكتب انطباعك عن سرعة الاستجابة والالتزام بالمواصفات..."
            className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
          />

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewModalRequestId(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              لاحقاً
            </button>
            <button
              type="button"
              onClick={() => {
                onSubmitReview(reviewModalRequestId, reviewRating, reviewComment);
                setReviewModalRequestId(null);
                setReviewComment('');
              }}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              حفظ التقييم
            </button>
          </div>
        </div>
      </div>
    ) : null;

  // 1. Focused Request Quote Comparison View
  if (selectedRequest) {
    const bidsCount = requestQuotes.length;
    const progressPercent = Math.min(100, Math.round((bidsCount / selectedRequest.maxBids) * 100));
    const isLocked = selectedRequest.status === 'awarded' || bidsCount >= selectedRequest.maxBids;
    const awardedQuote = requestQuotes.find((q) => q.id === selectedRequest.awardedQuoteId);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onSelectRequest(null);
              setAiComparison(null);
              setAiError('');
              setCompareModalOpen(false);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة إلى الطلبات</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>
              {selectedRequest.categoryName}
              {selectedRequest.subCategoryName ? ` · ${selectedRequest.subCategoryName}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {selectedRequest.city} - {selectedRequest.district}
            </span>
            <span aria-hidden="true">·</span>
            <span>{getTierLabel(selectedRequest.tier)}</span>
          </div>
        </div>

        {/* Request Overview + 5-Bid Cap Progress */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
                <span
                  className={
                    selectedRequest.status === 'awarded'
                      ? 'text-emerald-700'
                      : selectedRequest.status === 'expired'
                        ? 'text-amber-700'
                        : 'text-slate-700'
                  }
                >
                  {selectedRequest.status === 'awarded'
                    ? 'تم اعتماد العرض الفائز'
                    : selectedRequest.status === 'expired'
                      ? 'منتهي الصلاحية'
                      : formatRemainingCountdown(selectedRequest.expiresAt, nowMs)}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-slate-500">
                  مدة الطلب: {selectedRequest.durationHours} ساعة
                </span>
                {selectedRequest.isUrgent && (
                  <span
                    data-testid="customer-detail-urgent-badge"
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700"
                  >
                    <Zap className="h-3 w-3" />
                    <span>طلب مستعجل</span>
                  </span>
                )}
                {selectedRequest.workScopeLabel && (
                  <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                    {selectedRequest.workScopeLabel}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {selectedRequest.title}
              </h1>
              {selectedRequest.transportRoute && (
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700">
                  <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                  <span>
                    خط السير: من {selectedRequest.transportRoute.originCity} (
                    {selectedRequest.transportRoute.originDistrict}) ← إلى{' '}
                    {selectedRequest.transportRoute.destinationCity} (
                    {selectedRequest.transportRoute.destinationDistrict})
                  </span>
                </div>
              )}
              <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
                {selectedRequest.notes}
              </p>

              {(selectedRequest.voiceNoteUrl ||
                (selectedRequest.imageUrls && selectedRequest.imageUrls.length > 0)) && (
                <div className="mt-3 space-y-2.5 pt-1">
                  {selectedRequest.voiceNoteUrl && (
                    <VoiceNotePlayer
                      src={selectedRequest.voiceNoteUrl}
                      durationSec={selectedRequest.voiceNoteDurationSec}
                      label="رسالتك الصوتية المرفقة"
                      tone="emerald"
                      testId="customer-request-voice-player"
                    />
                  )}
                  {selectedRequest.imageUrls && selectedRequest.imageUrls.length > 0 && (
                    <div
                      data-testid="customer-request-images-strip"
                      className="flex flex-wrap items-center gap-2"
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                        <ImageIcon className="h-3.5 w-3.5 text-emerald-700" />
                        <span>الصور المرفقة ({selectedRequest.imageUrls.length}):</span>
                      </span>
                      {selectedRequest.imageUrls.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              images: selectedRequest.imageUrls ?? [],
                              index: idx,
                              title: `مرفقات طلب: ${selectedRequest.title}`,
                            })
                          }
                          className="h-12 w-16 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition-transform hover:scale-105"
                        >
                          <img
                            src={url}
                            alt={`صورة طلب ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="w-full shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:w-72">
              <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                <span>
                  تم استلام <span className="font-mono-tabular">{bidsCount}</span> من أصل{' '}
                  <span className="font-mono-tabular">{selectedRequest.maxBids}</span> عروض متاحة
                </span>
                {isLocked && <Lock className="h-4 w-4 text-emerald-700" />}
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                {bidsCount >= selectedRequest.maxBids
                  ? 'اكتمل الحد الأقصى للعروض لضمان جدية المنافسة وجودة التنفيذ.'
                  : `متبقي ${selectedRequest.maxBids - bidsCount} مقاعد للتجار قبل الإغلاق التلقائي.`}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            {selectedRequest.answers.map((ans) => (
              <div key={ans.questionId} className="text-xs">
                <div className="text-slate-500">{ans.questionLabel}</div>
                <div className="mt-0.5 font-semibold text-slate-900">{ans.answer}</div>
              </div>
            ))}
          </div>
        </section>

        {acceptError && (
          <div
            role="alert"
            data-testid="customer-accept-error"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
          >
            {acceptError}
          </div>
        )}

        {/* Awarded Merchant Contact Card */}
        {selectedRequest.status === 'awarded' && awardedQuote && (
          <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 shadow-xs">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  <span>تم اعتماد العرض الفائز وفتح بيانات التواصل المباشر</span>
                </div>
                <div className="text-xs text-emerald-800">
                  التاجر المعتمد: <strong>{awardedQuote.merchantName}</strong> · القيمة:{' '}
                  <strong className="font-mono-tabular">
                    {formatMoney(awardedQuote.price, awardedQuote.currency)}
                  </strong>
                </div>
                <div className="text-[11px] font-medium text-emerald-800/90">
                  {selectedRequest.customerInteractedAfterAward
                    ? 'تم تأكيد فتح التواصل مع التاجر.'
                    : 'يرجى التواصل مع التاجر خلال 24 ساعة قبل الإغلاق التلقائي للطلب.'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-emerald-950">
                <a
                  href={`tel:${awardedQuote.merchantPhone}`}
                  onClick={() => onMarkPostAwardInteraction?.(selectedRequest.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 font-mono-tabular transition-colors hover:bg-emerald-100/60"
                >
                  <Phone className="h-4 w-4 text-emerald-700" />
                  <span dir="ltr">{awardedQuote.merchantPhone}</span>
                </a>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2">
                  <MapPin className="h-4 w-4 text-emerald-700" />
                  <span>{awardedQuote.merchantLocation}</span>
                </div>
                {!selectedRequest.customerInteractedAfterAward && (
                  <button
                    type="button"
                    data-testid="customer-confirm-contact-btn"
                    onClick={() => {
                      onMarkPostAwardInteraction?.(selectedRequest.id);
                      setActiveChatQuoteId(awardedQuote.id);
                      chatSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }}
                    className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    بدء التواصل مع التاجر
                  </button>
                )}
                {!selectedRequest.customerRating && (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkPostAwardInteraction?.(selectedRequest.id);
                      setReviewModalRequestId(selectedRequest.id);
                    }}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    تقييم التاجر
                  </button>
                )}
              </div>
            </div>
            {selectedRequest.customerRating && (
              <div className="mt-3 border-t border-emerald-200 pt-2.5 text-xs text-emerald-900">
                تقييمك للصفقة: {'★'.repeat(selectedRequest.customerRating)} ({selectedRequest.customerRating}/5)
                {selectedRequest.customerReview ? ` — "${selectedRequest.customerReview}"` : ''}
              </div>
            )}
          </section>
        )}

        {/* Sort & AI Comparison Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            {(
              [
                { id: 'lowest_price', label: 'الأقل سعراً' },
                { id: 'highest_rating', label: 'الأعلى تقييماً' },
                { id: 'fastest_delivery', label: 'الأسرع تنفيذاً' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortBy === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {requestQuotes.length >= 2 && (
              <button
                type="button"
                data-testid="open-quotes-comparison-btn"
                onClick={() => setCompareModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Columns2 className="h-4 w-4" />
                <span>مقارنة العروض جنباً إلى جنب</span>
              </button>
            )}

            {adminSettings.aiFeaturesEnabled && requestQuotes.length > 0 && (
              <button
                type="button"
                onClick={handleRunAiCompare}
                disabled={aiLoading}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                <span>{aiLoading ? 'جاري تحليل العروض...' : 'ملخص مقارنة العروض بالذكاء الاصطناعي'}</span>
              </button>
            )}
          </div>
        </div>

        {aiError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {aiError}
          </div>
        )}

        {aiComparison && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                <Sparkles className="h-4 w-4 text-emerald-700" />
                <span>ملخص مقارنة العروض</span>
              </div>
              <button
                type="button"
                onClick={() => setAiComparison(null)}
                aria-label="إغلاق ملخص المقارنة"
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-800">{aiComparison.summary}</p>
            {aiComparison.keyTradeoffs && aiComparison.keyTradeoffs.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-slate-700">
                {aiComparison.keyTradeoffs.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Quotes + Chat Split Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {requestQuotes.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
                <Clock className="mx-auto h-8 w-8 text-slate-400" />
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  {selectedRequest.isDirectAdRequest
                    ? `بانتظار رد ${selectedRequest.targetMerchantName ?? 'التاجر المعلن'}`
                    : 'بانتظار عروض التجار المختصين'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedRequest.isDirectAdRequest
                    ? 'وصل إشعار طلبك الخاص للتاجر المعلن. فور موافقته وتقديم عرضه ستُفتح المحادثة معك لإتمام الصفقة.'
                    : `تم إرسال إشعار فوري للتجار في ${selectedRequest.city} وسيصلك أول عرض قريباً.`}
                </p>
              </div>
            ) : (
              requestQuotes.map((quote) => {
                const isWinner = quote.status === 'accepted';
                const isSelectedChat = activeChatQuote?.id === quote.id;
                return (
                  <article
                    key={quote.id}
                    className={`rounded-2xl border bg-white p-5 shadow-xs transition-colors ${
                      isWinner
                        ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                        : isSelectedChat
                          ? 'border-slate-400'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={quote.merchantAvatar}
                          alt={quote.merchantName}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {quote.merchantName}
                            </h3>
                            {quote.merchantVerified && (
                              <span
                                data-testid={`quote-verified-badge-${quote.id}`}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>حساب موثّق</span>
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                              <span className="tabular-nums">{quote.merchantRating.toFixed(1)}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {quote.merchantDealsCount} صفقة منجزة على مناقصة
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-left">
                        <div className="font-mono-tabular text-xl font-extrabold text-slate-900">
                          {formatMoney(quote.price, quote.currency)}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-emerald-700">
                          {quote.deliveryLabel}
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{quote.notes}</p>

                    {quote.imageUrls && quote.imageUrls.length > 0 && (
                      <div
                        className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50/75 p-3"
                        data-testid={`quote-portfolio-${quote.id}`}
                      >
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <ImageIcon className="h-3.5 w-3.5 text-emerald-700" />
                          <span>صور من أعمال التاجر</span>
                          <span className="font-mono-tabular text-[11px] font-semibold text-slate-500">
                            ({quote.imageUrls.length})
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                          {quote.imageUrls.map((url, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                setLightboxState({
                                  images: quote.imageUrls ?? [],
                                  index: idx,
                                  title: `أعمال ${quote.merchantName}`,
                                })
                              }
                              aria-label={`عرض صورة العمل ${idx + 1} من ${quote.merchantName}`}
                              className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white transition-all hover:border-emerald-500"
                            >
                              <img
                                src={url}
                                alt={`عمل سابق ${idx + 1} - ${quote.merchantName}`}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>الكفالة: {quote.warranty}</span>
                      <span>
                        {isWinner ? (
                          <span className="font-mono-tabular font-bold text-emerald-700">
                            هاتف التاجر: {quote.merchantPhone}
                          </span>
                        ) : (
                          'رقم الهاتف مخفي حتى اعتماد العرض'
                        )}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChatQuoteId(quote.id);
                          chatSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>محادثة</span>
                      </button>

                      {selectedRequest.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => handleAccept(quote.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>اعتماد العرض</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <aside ref={chatSectionRef} className="lg:col-span-5">
            <div className="sticky top-20 flex h-[540px] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <div className="text-sm font-bold text-slate-900">
                  {activeChatQuote
                    ? `محادثة مع ${activeChatQuote.merchantName}`
                    : 'المحادثة المباشرة المحمية'}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  لحماية حقوقك وضمان الكفالة، يظهر رقم الهاتف تلقائياً فور اعتماد العرض
                </p>
                {activeChatQuote?.imageUrls && activeChatQuote.imageUrls.length > 0 && (
                  <div
                    className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5"
                    data-testid="customer-chat-portfolio-strip"
                  >
                    <span className="text-[11px] font-bold text-slate-600">صور من أعمال التاجر:</span>
                    {activeChatQuote.imageUrls.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setLightboxState({
                            images: activeChatQuote.imageUrls ?? [],
                            index: idx,
                            title: `أعمال ${activeChatQuote.merchantName}`,
                          })
                        }
                        className="h-10 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition-transform hover:scale-105"
                      >
                        <img
                          src={url}
                          alt={`نموذج عمل ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {chatMaskNotice && (
                <div
                  role="status"
                  className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900"
                >
                  لحماية حقوقك وضمان الكفالة، يظهر رقم الهاتف تلقائياً فور اعتماد العرض. تم إخفاء
                  أرقام الهواتف أو الروابط تلقائياً.
                </div>
              )}

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {!activeChatQuote ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    اختر عرضاً لبدء المحادثة مع التاجر.
                  </p>
                ) : chatThread.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    لا توجد رسائل بعد. اسأل التاجر عن تفاصيل الكفالة أو التوريد.
                  </p>
                ) : (
                  chatThread.map((msg) => {
                    const isCustomer = msg.senderRole === 'customer';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                            isCustomer
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-900'
                          }`}
                        >
                          <div className="mb-1 text-[10px] opacity-70">{msg.senderName}</div>
                          <div>{msg.text}</div>
                        </div>
                        {msg.wasMasked && (
                          <span className="mt-1 text-[10px] font-medium text-amber-700">
                            تم حجب بيانات اتصال خارجية وفق سياسة مناقصة
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-2 border-t border-slate-200 p-3.5"
              >
                <input
                  type="text"
                  disabled={!activeChatQuote}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="اكتب رسالتك للتاجر..."
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none disabled:bg-slate-50"
                />
                <button
                  type="submit"
                  disabled={!activeChatQuote || !chatInput.trim()}
                  aria-label="إرسال الرسالة"
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-600 p-2.5 text-white transition-colors hover:bg-emerald-700 disabled:bg-slate-300"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </aside>
        </div>

        {renderReviewModal()}
        <QuotesComparisonModal
          isOpen={compareModalOpen}
          request={selectedRequest}
          quotes={requestQuotes}
          exchangeRateSypPerUsd={adminSettings.exchangeRateSypPerUsd}
          acceptError={acceptError}
          onClose={() => setCompareModalOpen(false)}
          onAcceptQuote={handleAccept}
          onOpenChat={(quoteId) => {
            setCompareModalOpen(false);
            setActiveChatQuoteId(quoteId);
            chatSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }}
          onPreviewImages={(images, index, title) =>
            setLightboxState({ images, index, title })
          }
        />
        <ImageLightboxModal
          images={lightboxState?.images ?? []}
          activeIndex={lightboxState?.index ?? null}
          title={lightboxState?.title}
          onClose={() => setLightboxState(null)}
          onSelectIndex={(index) =>
            setLightboxState((prev) => (prev ? { ...prev, index } : null))
          }
        />
      </div>
    );
  }

  // 2. Active Requests & Quotes Dedicated View
  if (subView === 'active_requests') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView('home')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة إلى الرئيسية</span>
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                طلباتي النشطة والعروض الواردة ({openRequests.length})
              </h1>
              <p className="text-xs text-slate-500">
                قارن العروض الواردة وتابع الوقت المتبقي لكل طلب قبل اختيار العرض الأفضل
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenWizard()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>طلب تسعيرة جديدة</span>
          </button>
        </div>

        {openRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <ClipboardList className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">لا توجد طلبات نشطة حالياً</h2>
            <p className="mt-1 text-xs text-slate-500">
              أطلق طلبك الجديد الآن ليصل إلى أفضل التجار الموثقين في محافظتك.
            </p>
            <button
              type="button"
              onClick={() => onOpenWizard()}
              className="mt-4 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              اطلب تسعيرة جديدة الآن
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {openRequests.map((req) => {
              const reqQuotes = quotes.filter((q) => q.requestId === req.id);
              const lowestQuote =
                reqQuotes.length > 0
                  ? sortQuotes(reqQuotes, 'lowest_price', adminSettings.exchangeRateSypPerUsd)[0]
                  : null;
              const countdown = formatRemainingCountdown(req.expiresAt, nowMs);

              return (
                <article
                  key={req.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-emerald-300"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {req.categoryName}
                        {req.subCategoryName ? ` · ${req.subCategoryName}` : ''} · {req.city} - {req.district}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {req.isUrgent && (
                          <span
                            data-testid={`customer-request-urgent-badge-${req.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700"
                          >
                            <Zap className="h-3 w-3" />
                            <span>مستعجل</span>
                          </span>
                        )}
                        {req.workScopeLabel && (
                          <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {req.workScopeLabel}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{countdown}</span>
                        </span>
                      </div>
                    </div>

                    <h2 className="mt-2 text-base font-bold text-slate-900">{req.title}</h2>
                    {req.transportRoute && (
                      <div className="mt-1 text-[11px] font-bold text-emerald-800">
                        من {req.transportRoute.originCity} ({req.transportRoute.originDistrict}) ← إلى{' '}
                        {req.transportRoute.destinationCity} ({req.transportRoute.destinationDistrict})
                      </div>
                    )}
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {req.notes}
                    </p>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        العروض: <span className="font-mono-tabular">{reqQuotes.length}</span> /{' '}
                        <span className="font-mono-tabular">{req.maxBids}</span>
                      </span>
                      {lowestQuote && (
                        <span className="font-mono-tabular font-bold text-emerald-700">
                          أقل عرض: {formatMoney(lowestQuote.price, lowestQuote.currency)}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{
                          width: `${Math.min(100, (reqQuotes.length / req.maxBids) * 100)}%`,
                        }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectRequest(req.id)}
                      className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
                    >
                      {reqQuotes.length > 0
                        ? `مقارنة العروض (${reqQuotes.length})`
                        : 'متابعة الطلب'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 3. Dedicated In-App Messages Hub View
  if (subView === 'messages') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView('home')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة إلى الرئيسية</span>
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">المحادثات المباشرة المحمية</h1>
              <p className="text-xs text-slate-500">
                تواصل مع التجار حول عروضهم مع حماية كاملة لرقم هاتفك حتى اعتماد العرض
              </p>
            </div>
          </div>
        </div>

        {messageThreads.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <MessageSquare className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">لا توجد محادثات بعد</h2>
            <p className="mt-1 text-xs text-slate-500">
              عند وصول أول عرض سعر على طلباتك ستتمكن من مراسلة التاجر مباشرة من هنا.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Conversations List */}
            <div className="space-y-2.5 lg:col-span-5">
              {messageThreads.map(({ quote, request, messagesCount, lastMsg }) => {
                const selected = selectedHubThread?.quote.id === quote.id;
                return (
                  <button
                    key={quote.id}
                    type="button"
                    onClick={() => {
                      setHubChatQuoteId(quote.id);
                      setChatMaskNotice(false);
                    }}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-right shadow-xs transition-colors ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={quote.merchantAvatar}
                      alt={quote.merchantName}
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {quote.merchantName}
                        </span>
                        <span className="font-mono-tabular text-xs font-extrabold text-emerald-700">
                          {formatMoney(quote.price, quote.currency)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-medium text-slate-500">
                        {request?.title}
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-600">
                        {lastMsg
                          ? lastMsg.text
                          : `اضغط لبدء محادثة (${messagesCount} رسائل)`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Conversation Pane */}
            <div className="lg:col-span-7">
              {selectedHubThread?.request && (
                <div className="flex h-[520px] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <div className="border-b border-slate-200 px-5 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {selectedHubThread.quote.merchantName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {selectedHubThread.request.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectRequest(selectedHubThread.request!.id)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        عرض تفاصيل الطلب
                      </button>
                    </div>
                    {selectedHubThread.quote.imageUrls && selectedHubThread.quote.imageUrls.length > 0 && (
                      <div
                        className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5"
                        data-testid="hub-chat-portfolio-strip"
                      >
                        <span className="text-[11px] font-bold text-slate-600">صور من أعمال التاجر:</span>
                        {selectedHubThread.quote.imageUrls.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setLightboxState({
                                images: selectedHubThread.quote.imageUrls ?? [],
                                index: idx,
                                title: `أعمال ${selectedHubThread.quote.merchantName}`,
                              })
                            }
                            className="h-10 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition-transform hover:scale-105"
                          >
                            <img
                              src={url}
                              alt={`نموذج عمل ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {chatMaskNotice && (
                    <div
                      role="status"
                      className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900"
                    >
                      تم إخفاء أرقام الهواتف أو الروابط تلقائياً لحماية حقوقك حتى اعتماد العرض.
                    </div>
                  )}

                  <div className="flex-1 space-y-3 overflow-y-auto p-4">
                    {hubChatThread.length === 0 ? (
                      <p className="py-12 text-center text-xs text-slate-500">
                        ابدأ المحادثة مع {selectedHubThread.quote.merchantName} للاستفسار عن التفاصيل أو الكفالة.
                      </p>
                    ) : (
                      hubChatThread.map((msg) => {
                        const isCustomer = msg.senderRole === 'customer';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                                isCustomer
                                  ? 'bg-slate-900 text-white'
                                  : 'border border-slate-200 bg-slate-50 text-slate-900'
                              }`}
                            >
                              <div className="mb-1 text-[10px] opacity-70">{msg.senderName}</div>
                              <div>{msg.text}</div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form
                    onSubmit={handleSendHubChat}
                    className="flex items-center gap-2 border-t border-slate-200 p-3.5"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="اكتب رسالتك هنا..."
                      className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      aria-label="إرسال الرسالة"
                      className="inline-flex items-center justify-center rounded-xl bg-emerald-600 p-2.5 text-white hover:bg-emerald-700 disabled:bg-slate-300"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}

        <ImageLightboxModal
          images={lightboxState?.images ?? []}
          activeIndex={lightboxState?.index ?? null}
          title={lightboxState?.title}
          onClose={() => setLightboxState(null)}
          onSelectIndex={(index) =>
            setLightboxState((prev) => (prev ? { ...prev, index } : null))
          }
        />
      </div>
    );
  }

  // 4. Past Requests History View
  if (subView === 'history') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView('home')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة إلى الرئيسية</span>
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                سجل الطلبات السابقة ({pastRequests.length})
              </h1>
              <p className="text-xs text-slate-500">
                مراجعة الصفقات المكتملة، بيانات التواصل المفتوحة، وتقييماتك السابقة
              </p>
            </div>
          </div>
        </div>

        {pastRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <History className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">سجل الطلبات فارغ حالياً</h2>
            <p className="mt-1 text-xs text-slate-500">
              ستظهر هنا الطلبات التي تعتمد عرضها الفائز أو تنتهي مدتها.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pastRequests.map((req) => {
              const awardedQuote = quotes.find((q) => q.id === req.awardedQuoteId);
              return (
                <article
                  key={req.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            req.status === 'awarded' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {req.status === 'awarded' ? 'صفقة منجزة ومعتمدة' : 'طلب منتهي'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          {req.categoryName}
                          {req.subCategoryName ? ` · ${req.subCategoryName}` : ''} · {req.city} - {req.district}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900">{req.title}</h2>
                    </div>

                    {awardedQuote && (
                      <div className="font-mono-tabular text-lg font-extrabold text-slate-900">
                        {formatMoney(awardedQuote.price, awardedQuote.currency)}
                      </div>
                    )}
                  </div>

                  {awardedQuote && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                      <div>
                        <span className="text-slate-500">التاجر المعتمد: </span>
                        <strong className="text-slate-900">{awardedQuote.merchantName}</strong>
                        <span className="mx-2 text-slate-300">|</span>
                        <span dir="ltr" className="font-mono-tabular font-bold text-emerald-700">
                          {awardedQuote.merchantPhone}
                        </span>
                      </div>

                      {req.customerRating ? (
                        <div className="font-semibold text-amber-600">
                          {'★'.repeat(req.customerRating)} ({req.customerRating}/5)
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReviewModalRequestId(req.id)}
                          className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          تقييم التاجر
                        </button>
                      )}
                    </div>
                  )}

                  {req.customerReview && (
                    <p className="mt-2.5 text-xs text-slate-600">"{req.customerReview}"</p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRequest(req.id)}
                      className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      عرض تفاصيل العروض
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetCat = categories.find((c) => c.id === req.categoryId);
                        if (targetCat && resolveAvailabilityStatus(targetCat) !== 'active') {
                          setPreparingNotice(
                            `قسم «${targetCat.name}» قيد التجهيز حالياً لتوفير نخبة المختصين والورشات في منطقتك، وسيتم إطلاقه قريباً.`
                          );
                          setSubView('home');
                          return;
                        }
                        onOpenWizard(req.categoryId);
                      }}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      طلب تسعيرة مشابهة
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {renderReviewModal()}
      </div>
    );
  }

  // 5. Decluttered Customer Home Screen (Supports Browse Before Login)
  const displayOpenCount = isGuest ? 0 : openRequests.length;
  const displayMessagesCount = isGuest ? 0 : messageThreads.length;
  const displayPastCount = isGuest ? 0 : pastRequests.length;

  return (
    <div className="space-y-6">
      {isGuest && (
        <section
          data-testid="guest-browse-banner"
          className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-emerald-950 shadow-xs sm:flex-row sm:items-center sm:px-6"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-emerald-800">
              <Sparkles className="h-4 w-4 text-emerald-700" />
              <span>وضع التصفح الحر — استكشف خدمات «مناقصة» قبل تسجيل الدخول</span>
            </div>
            <p className="text-xs leading-relaxed text-emerald-900/90">
              تصفّح الأقسام الرئيسية والتخصصات الفرعية وتعرّف على آلية طلب التسعيرات مجاناً. لن يُطلب منك تسجيل الدخول إلا عند إرسال طلب فعلي أو إدارة حسابك.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="guest-banner-login-btn"
              onClick={() =>
                onRequireAuth?.({
                  role: 'customer',
                  reason: 'سجّل دخولك أو أنشئ حسابك المجاني لبدء إرسال طلبات التسعيرة.',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              data-testid="guest-banner-merchant-btn"
              onClick={() =>
                onRequireAuth?.({
                  role: 'merchant',
                  reason: 'أنشئ حساب تاجر أو ورشة مجاناً لتحديد تخصصاتك وموقعك على الخريطة والبدء بتقديم العروض.',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100/70"
            >
              <Store className="h-3.5 w-3.5" />
              <span>انضم كتاجر</span>
            </button>
          </div>
        </section>
      )}

      <AdBannerCarousel
        banners={activeCustomerBanners}
        accentTone="customer"
        onDismiss={onDismissBanner}
        onActionClick={(banner) => {
          if (banner.merchantId || banner.merchantName || banner.merchantAdId) {
            handleOpenDirectAdModal(banner);
          } else {
            handleOpenWizardGuarded();
          }
        }}
      />

      {directSuccessNotice && (
        <div
          role="status"
          data-testid="direct-ad-success-toast"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs text-emerald-950 shadow-xs"
        >
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              تم إرسال طلب التسعيرة الخاص إلى <strong>{directSuccessNotice.merchantName}</strong> بنجاح دون كشف رقم هاتفك. ستصلك التسعيرة فور موافقة التاجر.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectRequest(directSuccessNotice.requestId);
                setDirectSuccessNotice(null);
              }}
              className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
            >
              متابعة الطلب
            </button>
            <button
              type="button"
              onClick={() => setDirectSuccessNotice(null)}
              aria-label="إغلاق الإشعار"
              className="p-1 text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Single Bold, Inviting Hero Action Card */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-9">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700">
              <span>دمشق · حلب · حمص · اللاذقية</span>
              {!isGuest && isCustomerPhoneVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="customer-phone-verified-indicator"
                    className="inline-flex items-center gap-1 text-emerald-800"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>حساب موثق برقم الهاتف</span>
                  </span>
                </>
              )}
            </div>
            <h1 className="max-w-3xl text-balance text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl lg:text-4xl">
              اطلب تسعيرتك خلال 60 ثانية ودع التجار الموثقين يتنافسون لخدمتك
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
              حدّد مواصفات طلبك عبر أسئلة ذكية، استقبل حتى {adminSettings.maxBidsPerRequest} عروض
              أسعار موثوقة، وقارنها بوضوح قبل كشف رقم هاتفك.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-4">
            <button
              type="button"
              data-testid="hero-new-request-btn"
              onClick={() => handleOpenWizardGuarded()}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-7 py-3.5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>اطلب تسعيرة جديدة الآن</span>
            </button>
            <span className="text-xs text-slate-500">
              مجاني بالكامل للزبائن · الحد الأقصى {adminSettings.maxOpenRequestsPerCustomer || DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER} طلبات مفتوحة
            </span>
          </div>
        </div>
      </section>

      {!isGuest && !openRequestsQuota.allowed && (
        <div
          role="alert"
          data-testid="customer-open-limit-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs font-semibold text-amber-950"
        >
          <span>{openRequestsQuota.error}</span>
          <button
            type="button"
            onClick={() => setSubView('active_requests')}
            className="rounded-xl bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-800"
          >
            إدارة الطلبات المفتوحة ({openRequestsQuota.openCount} / {openRequestsQuota.maxAllowed})
          </button>
        </div>
      )}

      {/* Wide Hero Ad Banner Slider (Sponsored Merchant Ads + Default Munaqasa Promo Fallback) */}
      <HeroAdBannerSlider
        banners={activeHeroBanners}
        onOpenWizard={() => handleOpenWizardGuarded()}
        onRequestDirectQuote={handleOpenDirectAdModal}
      />

      {/* 3 Clean Action Cards / Navigation Buttons */}
      <section aria-label="إجراءات الزبون الرئيسية" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          data-testid="customer-action-active-requests"
          onClick={() => {
            if (isGuest && onRequireAuth) {
              onRequireAuth({
                role: 'customer',
                reason: 'سجّل دخولك لعرض طلباتك النشطة ومتابعة عروض الأسعار الواردة لك.',
              });
              return;
            }
            setSubView('active_requests');
          }}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xs transition-all hover:border-emerald-500 hover:shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                <ClipboardList className="h-5 w-5" />
              </div>
              <span
                data-testid="customer-open-quota-counter"
                className="font-mono-tabular text-lg font-extrabold text-slate-900"
              >
                {displayOpenCount} / {openRequestsQuota.maxAllowed}
              </span>
            </div>
            <h2 className="mt-4 text-base font-extrabold text-slate-900">
              طلباتي النشطة والعروض الواردة
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              متابعة العداد الزمني ومقارنة عروض الأسعار واعتماد العرض الأنسب.
            </p>
          </div>
          <div className="mt-5 text-xs font-bold text-emerald-700">
            {isGuest ? 'تسجيل الدخول للمتابعة ←' : 'استعراض الطلبات ←'}
          </div>
        </button>

        <button
          type="button"
          data-testid="customer-action-messages"
          onClick={() => {
            if (isGuest && onRequireAuth) {
              onRequireAuth({
                role: 'customer',
                reason: 'سجّل دخولك للوصول إلى المحادثات المباشرة والمحمية مع التجار.',
              });
              return;
            }
            setSubView('messages');
          }}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xs transition-all hover:border-sky-500 hover:shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 transition-colors group-hover:bg-sky-600 group-hover:text-white">
                <MessageSquare className="h-5 w-5" />
              </div>
              <span className="font-mono-tabular text-lg font-extrabold text-slate-900">
                {displayMessagesCount}
              </span>
            </div>
            <h2 className="mt-4 text-base font-extrabold text-slate-900">المحادثات</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              رسائل مباشرة ومحمية مع التجار للاستفسار عن الكفالة وموعد التنفيذ.
            </p>
          </div>
          <div className="mt-5 text-xs font-bold text-sky-700">
            {isGuest ? 'تسجيل الدخول للمحادثات ←' : 'فتح المحادثات ←'}
          </div>
        </button>

        <button
          type="button"
          data-testid="customer-action-history"
          onClick={() => {
            if (isGuest && onRequireAuth) {
              onRequireAuth({
                role: 'customer',
                reason: 'سجّل دخولك لاستعراض سجل طلباتك السابقة وتقييماتك.',
              });
              return;
            }
            setSubView('history');
          }}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xs transition-all hover:border-slate-400 hover:shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 transition-colors group-hover:bg-slate-900 group-hover:text-white">
                <History className="h-5 w-5" />
              </div>
              <span className="font-mono-tabular text-lg font-extrabold text-slate-900">
                {displayPastCount}
              </span>
            </div>
            <h2 className="mt-4 text-base font-extrabold text-slate-900">سجل الطلبات السابقة</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              عرض الصفقات المكتملة وأرقام التجار المعتمدين وتقييماتك السابقة.
            </p>
          </div>
          <div className="mt-5 text-xs font-bold text-slate-800">
            {isGuest ? 'تسجيل الدخول للسجل ←' : 'عرض السجل ←'}
          </div>
        </button>
      </section>

      {/* Active & Upcoming Service Categories Quick-Launch Grid */}
      {visibleCategories.length > 0 && (
        <section
          aria-label="الأقسام والخدمات المتاحة"
          data-testid="customer-categories-section"
          className="space-y-3 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {isGuest
                  ? 'تصفح أقسام الخدمات والتخصصات الفرعية بحرية'
                  : 'تصفح أقسام الخدمات واطلب تسعيرة مباشرة'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isGuest
                  ? 'اضغط على أي قسم لاستعراض تخصصاته الفرعية وآلية العمل قبل إنشاء حسابك'
                  : 'اختر القسم المناسب للانتقال فوراً إلى الأسئلة الذكية واستلام عروض التجار المختصين'}
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-bold text-emerald-700">
              {openCustomerCategories.length} أقسام متاحة
              {visibleCategories.length > openCustomerCategories.length &&
                ` · ${visibleCategories.length - openCustomerCategories.length} قريباً`}
            </span>
          </div>

          {preparingNotice && (
            <div
              role="status"
              data-testid="customer-preparing-notice"
              className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950"
            >
              <div className="flex items-start gap-2 leading-relaxed">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{preparingNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreparingNotice('')}
                aria-label="إغلاق التنبيه"
                className="shrink-0 rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCategories.map((cat) => {
              const isPreparing = resolveAvailabilityStatus(cat) === 'preparing_for_customer';
              const customerSubCats = getCategorySubCategoriesForRole(cat, 'customer');
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (isPreparing) {
                      setPreparingNotice(
                        `قسم «${cat.name}» قيد التجهيز حالياً لتوفير نخبة المختصين والورشات في منطقتك، وسيتم إطلاقه قريباً لتتمكن من إرسال طلباتك.`
                      );
                      return;
                    }
                    setPreparingNotice('');
                    if (isGuest) {
                      setGuestPreviewCategory(cat);
                      return;
                    }
                    onOpenWizard(cat.id);
                  }}
                  data-preparing={isPreparing ? 'true' : undefined}
                  data-testid={`customer-cat-card-${cat.id}`}
                  className={`group flex items-center gap-3.5 rounded-2xl border p-3.5 text-right shadow-2xs transition-all sm:p-4 ${
                    isPreparing
                      ? 'border-amber-200/90 bg-amber-50/35 opacity-90 hover:border-amber-300'
                      : 'border-slate-200 bg-white hover:border-emerald-500 hover:bg-emerald-50/30 hover:shadow-xs'
                  }`}
                >
                  <CategoryThumbnail
                    category={cat}
                    sizeClassName="h-20 w-20 sm:h-[88px] sm:w-[88px]"
                    roundedClassName="rounded-2xl"
                    className={
                      isPreparing
                        ? 'opacity-80 grayscale-[25%]'
                        : 'transition-colors group-hover:ring-emerald-500/70'
                    }
                    testId={`customer-cat-thumb-${cat.id}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-slate-900">{cat.name}</span>
                      {isPreparing && (
                        <span
                          data-testid={`customer-cat-preparing-badge-${cat.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                        >
                          <Clock className="h-3 w-3" />
                          <span>قيد التجهيز قريباً</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {cat.description}
                    </p>
                    {customerSubCats.length > 0 && (
                      <div className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                        {customerSubCats.length} تخصصات فرعية
                        {isGuest ? ' · اضغط للمعاينة' : ''}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Guest Category & Sub-Categories Preview Modal (Browse Before Login) */}
      {isGuest && guestPreviewCategory && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="guest-category-preview-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <CategoryThumbnail
                  category={guestPreviewCategory}
                  sizeClassName="h-14 w-14"
                  roundedClassName="rounded-2xl"
                />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {guestPreviewCategory.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {guestPreviewCategory.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق المعاينة"
                onClick={() => setGuestPreviewCategory(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <h4 className="mb-2 text-xs font-extrabold text-slate-800">
                  التخصصات الفرعية المتوفرة ضمن هذا القسم:
                </h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {getCategorySubCategoriesForRole(guestPreviewCategory, 'customer').map((sub) => {
                    const subPrep = resolveAvailabilityStatus(sub) === 'preparing_for_customer';
                    return (
                      <div
                        key={sub.id}
                        data-testid={`guest-preview-subcat-${sub.id}`}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          subPrep
                            ? 'border-amber-200 bg-amber-50/50 text-amber-950'
                            : 'border-slate-200 bg-slate-50 font-semibold text-slate-800'
                        }`}
                      >
                        <span className="truncate">{sub.name}</span>
                        {subPrep && (
                          <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            قريباً
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {guestPreviewCategory.questions.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-xs font-extrabold text-slate-800">
                    الأسئلة الذكية لتحديد مواصفات طلبك بدقة:
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                    {guestPreviewCategory.questions.map((q) => (
                      <li key={q.id} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{q.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setGuestPreviewCategory(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  متابعة التصفح الحر
                </button>
                <button
                  type="button"
                  data-testid="guest-preview-request-cta"
                  onClick={() => {
                    const targetCat = guestPreviewCategory;
                    setGuestPreviewCategory(null);
                    onRequireAuth?.({
                      role: 'customer',
                      reason: `سجّل دخولك أو أنشئ حسابك مجاناً لإنشاء طلب تسعيرة في قسم «${targetCat.name}» واستلام عروض التجار المختصين.`,
                      pendingAction: { type: 'wizard', categoryId: targetCat.id },
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  <FilePlus2 className="h-4 w-4" />
                  <span>اطلب تسعيرة في هذا القسم</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {renderDirectAdRequestModal()}
    </div>
  );
};
