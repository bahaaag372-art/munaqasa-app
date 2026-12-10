import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BellRing,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Image as ImageIcon,
  Lock,
  Megaphone,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { SYRIAN_CITIES } from '../data/seedData';
import type {
  AdBanner,
  AdminSettings,
  CategoryConfig,
  ChatMessage,
  Currency,
  MarketplaceRequest,
  Merchant,
  MerchantNotification,
  Quote,
  QuoteTemplate,
} from '../types';
import {
  MAX_QUOTE_PORTFOLIO_IMAGES,
  POINTS_GUARANTEE_COPY,
  canMerchantBid,
  commitNumericDraft,
  commitOptionalNumericDraft,
  computeCustomDelivery,
  doesMerchantMatchRequestRouting,
  findRequestSubCategory,
  formatMerchantCoverageLabel,
  formatMoney,
  getActiveBannersForRole,
  getAvailableRequestsForMerchant,
  getAvailableSubCategoriesForCategories,
  getEffectiveBidRule,
  getPendingDirectAdRequestsForMerchant,
  getQuoteRefundablePoints,
  getTierLabel,
  validateSyrianPhone,
  isAdBannerExpired,
  parseDeliveryHoursToCustom,
  resolveMerchantDistricts,
  validatePortfolioImageFiles,
  type DeliveryUnit,
} from '../utils/marketplaceLogic';
import { readImageFileAsDataUrl } from '../utils/imageUpload';
import { AdBannerCarousel } from './AdBannerCarousel';
import { CategoryIcon } from './CategoryIcon';
import { HeroAdBannerCard } from './HeroAdBannerSlider';
import { ImageLightboxModal } from './ImageLightboxModal';
import { VoiceNotePlayer } from './VoiceNotePlayer';

export type MerchantSubView = 'home' | 'available_requests' | 'active_bids' | 'completed_deals';

interface MerchantFlowProps {
  merchant: Merchant;
  requests: MarketplaceRequest[];
  quotes: Quote[];
  messages: ChatMessage[];
  categories: CategoryConfig[];
  adminSettings: AdminSettings;
  adBanners: AdBanner[];
  merchantNotifications?: MerchantNotification[];
  dismissedBannerIds: string[];
  onDismissBanner: (bannerId: string) => void;
  onDismissMerchantNotification?: (notificationId: string) => void;
  onOpenSettingsTab: (tab: 'wallet' | 'packages' | 'ads' | 'profile' | 'support') => void;
  onToggleAvailability: (merchantId: string) => void;
  onSubmitQuote: (payload: {
    requestId: string;
    merchantId: string;
    price: number;
    currency: Currency;
    deliveryHours: number;
    deliveryLabel: string;
    warranty: string;
    notes: string;
    imageUrls?: string[];
  }) => { error?: string; quote?: Quote } | Promise<{ error?: string; quote?: Quote }>;
  onSaveTemplate: (merchantId: string, template: QuoteTemplate) => void;
  onSendMessage: (
    requestId: string,
    quoteId: string,
    text: string,
    senderRole: 'merchant',
    senderName: string
  ) => { wasMasked: boolean };
}

export const MerchantFlow: React.FC<MerchantFlowProps> = ({
  merchant,
  requests,
  quotes,
  messages,
  categories,
  adminSettings,
  adBanners,
  merchantNotifications,
  dismissedBannerIds,
  onDismissBanner,
  onDismissMerchantNotification,
  onOpenSettingsTab,
  onToggleAvailability,
  onSubmitQuote,
  onSaveTemplate,
  onSendMessage,
}) => {
  const [subView, setSubView] = useState<MerchantSubView>('home');
  const [selectedCityFilter, setSelectedCityFilter] = useState<string>('all');
  const [selectedDistrictFilter, setSelectedDistrictFilter] = useState<string>('all');
  const [urgentViewMode, setUrgentViewMode] = useState<'urgent_first' | 'urgent_only' | 'all'>(
    'urgent_first'
  );
  const [biddingRequest, setBiddingRequest] = useState<MarketplaceRequest | null>(null);

  useEffect(() => {
    setSelectedCityFilter('all');
    setSelectedDistrictFilter('all');
    setUrgentViewMode('urgent_first');
  }, [merchant.id]);

  // Quick Quote form state
  const [price, setPrice] = useState('2100');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [deliveryOption, setDeliveryOption] = useState<'4' | '12' | '24' | '48' | 'custom'>('24');
  const [deliveryHours, setDeliveryHours] = useState(24);
  const [deliveryLabel, setDeliveryLabel] = useState('تركيب وتسليم خلال 24 ساعة');
  const [customDurationValue, setCustomDurationValue] = useState('10');
  const [customDurationUnit, setCustomDurationUnit] = useState<DeliveryUnit>('days');
  const [customDurationNote, setCustomDurationNote] = useState('');
  const [warranty, setWarranty] = useState('كفالة سنتان شاملة');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [quoteError, setQuoteError] = useState('');
  const [aiPolishing, setAiPolishing] = useState(false);
  const [aiPolishError, setAiPolishError] = useState('');
  const [portfolioImages, setPortfolioImages] = useState<string[]>([]);
  const [portfolioImageError, setPortfolioImageError] = useState('');
  const [bidSuccessMsg, setBidSuccessMsg] = useState('');

  // Merchant Chat & Lightbox state
  const [activeChatQuoteId, setActiveChatQuoteId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatMaskAlert, setChatMaskAlert] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);

  const isAvailable = merchant.isAvailable ?? true;
  const paymentEnabled = adminSettings.shamCashEnabled;

  const unreadRefundNotifications = useMemo(
    () =>
      (merchantNotifications ?? []).filter(
        (n) => n.merchantId === merchant.id && !n.read
      ),
    [merchantNotifications, merchant.id]
  );

  const merchantSpecialtyLabels = useMemo(
    () =>
      (merchant.categoryIds ?? [])
        .map((id) => categories.find((c) => c.id === id)?.name)
        .filter((name): name is string => Boolean(name)),
    [merchant.categoryIds, categories]
  );

  const merchantSubCategoryLabels = useMemo(() => {
    const pairs = getAvailableSubCategoriesForCategories(categories, merchant.categoryIds ?? []);
    if (!Array.isArray(merchant.subCategoryIds)) {
      return pairs.map((item) => item.subCategory.name);
    }
    const idSet = new Set(merchant.subCategoryIds);
    return pairs
      .filter((item) => idSet.has(item.subCategory.id))
      .map((item) => item.subCategory.name);
  }, [categories, merchant.categoryIds, merchant.subCategoryIds]);

  const activeMerchantBanners = useMemo(
    () => getActiveBannersForRole(adBanners, 'merchant', dismissedBannerIds),
    [adBanners, dismissedBannerIds]
  );

  const myQuotes = useMemo(
    () => quotes.filter((q) => q.merchantId === merchant.id),
    [quotes, merchant.id]
  );

  const pendingDirectAdRequests = useMemo(
    () => getPendingDirectAdRequestsForMerchant(requests, quotes, merchant.id),
    [requests, quotes, merchant.id]
  );

  const merchantSponsoredAds = useMemo(
    () =>
      adBanners.filter(
        (ad) =>
          (ad.merchantId === merchant.id ||
            (ad.merchantName &&
              ad.merchantName.trim().toLowerCase() ===
                merchant.shopName.trim().toLowerCase())) &&
          (ad.placement === 'hero' || ad.placement === 'both' || Boolean(ad.merchantAdId))
      ),
    [adBanners, merchant.id, merchant.shopName]
  );

  const specialtyOpenRequests = useMemo(
    () => getAvailableRequestsForMerchant({ requests, merchant }),
    [requests, merchant]
  );

  const merchantCoveredDistricts = useMemo(
    () => resolveMerchantDistricts(merchant),
    [merchant]
  );

  const districtFilterOptions = useMemo(() => {
    if (selectedCityFilter !== 'all') {
      const cityList = SYRIAN_CITIES[selectedCityFilter] ?? [];
      if (selectedCityFilter === merchant.city && merchantCoveredDistricts.length > 0) {
        return cityList.filter((d) => merchantCoveredDistricts.includes(d));
      }
      return cityList;
    }
    const seen = new Set<string>();
    const list: string[] = [];
    for (const d of merchantCoveredDistricts) {
      if (d && !seen.has(d)) {
        seen.add(d);
        list.push(d);
      }
    }
    for (const req of specialtyOpenRequests) {
      if (req.district && !seen.has(req.district)) {
        seen.add(req.district);
        list.push(req.district);
      }
    }
    return list;
  }, [selectedCityFilter, merchant.city, merchantCoveredDistricts, specialtyOpenRequests]);

  const homeUrgentCount = useMemo(
    () => specialtyOpenRequests.filter((r) => Boolean(r.isUrgent)).length,
    [specialtyOpenRequests]
  );

  const urgentMatchingCount = useMemo(
    () =>
      getAvailableRequestsForMerchant({
        requests,
        merchant,
        cityFilter: selectedCityFilter,
        districtFilter: selectedDistrictFilter,
        urgentFilter: 'urgent_only',
      }).length,
    [requests, merchant, selectedCityFilter, selectedDistrictFilter]
  );

  const availableOpenRequests = useMemo(
    () =>
      getAvailableRequestsForMerchant({
        requests,
        merchant,
        cityFilter: selectedCityFilter,
        districtFilter: selectedDistrictFilter,
        urgentFilter: urgentViewMode === 'urgent_only' ? 'urgent_only' : 'all',
        prioritizeUrgent: urgentViewMode === 'urgent_first',
      }),
    [requests, merchant, selectedCityFilter, selectedDistrictFilter, urgentViewMode]
  );

  const activeBidItems = useMemo(() => {
    return myQuotes
      .filter((q) => {
        const req = requests.find((r) => r.id === q.requestId);
        return req && req.status === 'open';
      })
      .map((quote) => ({
        quote,
        request: requests.find((r) => r.id === quote.requestId)!,
      }));
  }, [myQuotes, requests]);

  const completedDealItems = useMemo(() => {
    return myQuotes
      .filter((q) => q.status === 'accepted')
      .map((quote) => ({
        quote,
        request: requests.find((r) => r.id === quote.requestId)!,
      }))
      .filter((item) => Boolean(item.request));
  }, [myQuotes, requests]);

  const selectedChatItem = useMemo(() => {
    if (activeChatQuoteId) {
      const explicit = activeBidItems.find((i) => i.quote.id === activeChatQuoteId);
      if (explicit) return explicit;
    }
    return activeBidItems[0] ?? null;
  }, [activeBidItems, activeChatQuoteId]);

  const chatThread = useMemo(() => {
    if (!selectedChatItem) return [];
    return messages.filter(
      (m) =>
        m.requestId === selectedChatItem.quote.requestId &&
        m.quoteId === selectedChatItem.quote.id
    );
  }, [messages, selectedChatItem]);

  const syncDeliveryFromPresetOrCustom = (hrs: number, label: string) => {
    if (hrs === 4 || hrs === 12 || hrs === 24 || hrs === 48) {
      setDeliveryOption(String(hrs) as '4' | '12' | '24' | '48');
      setDeliveryHours(hrs);
      setDeliveryLabel(label);
      setCustomDurationNote('');
    } else {
      const parsed = parseDeliveryHoursToCustom(hrs);
      setDeliveryOption('custom');
      setCustomDurationValue(String(parsed.value));
      setCustomDurationUnit(parsed.unit);
      setCustomDurationNote(label);
      setDeliveryHours(hrs);
      setDeliveryLabel(label);
    }
  };

  const resolvedDelivery = useMemo(() => {
    if (deliveryOption === 'custom') {
      return computeCustomDelivery(
        Number(customDurationValue),
        customDurationUnit,
        customDurationNote
      );
    }
    return { deliveryHours, deliveryLabel };
  }, [
    deliveryOption,
    customDurationValue,
    customDurationUnit,
    customDurationNote,
    deliveryHours,
    deliveryLabel,
  ]);

  const handleOpenBidModal = (req: MarketplaceRequest) => {
    const isDirectForMe = Boolean(req.targetMerchantId && req.targetMerchantId === merchant.id);
    if (!isDirectForMe && !doesMerchantMatchRequestRouting(merchant, req)) {
      return;
    }
    setBiddingRequest(req);
    setQuoteError('');
    setAiPolishError('');
    setPortfolioImages([]);
    setPortfolioImageError('');
    if (merchant.savedTemplates[0]) {
      const tpl = merchant.savedTemplates[0];
      setWarranty(tpl.warranty);
      syncDeliveryFromPresetOrCustom(tpl.deliveryHours, tpl.deliveryLabel);
      setQuoteNotes(tpl.notes);
    } else {
      syncDeliveryFromPresetOrCustom(24, 'تركيب وتسليم خلال 24 ساعة');
      setQuoteNotes('');
    }
  };

  const handleAddPortfolioImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setPortfolioImageError('');
    const check = validatePortfolioImageFiles(
      portfolioImages.length,
      fileList.map((f) => f.size)
    );
    if (!check.valid) {
      setPortfolioImageError(check.error || 'تعذر إرفاق الصورة.');
      if (check.allowedCount === 0) return;
    }

    const toRead = fileList.slice(0, MAX_QUOTE_PORTFOLIO_IMAGES - portfolioImages.length);
    const added: string[] = [];
    for (const file of toRead) {
      const res = await readImageFileAsDataUrl(file, 1280);
      if (res.error) {
        setPortfolioImageError(res.error);
        continue;
      }
      if (res.dataUrl) {
        added.push(res.dataUrl);
      }
    }
    if (added.length > 0) {
      setPortfolioImages((prev) => [...prev, ...added].slice(0, MAX_QUOTE_PORTFOLIO_IMAGES));
    }
  };

  const handleRemovePortfolioImage = (index: number) => {
    setPortfolioImageError('');
    setPortfolioImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleApplyTemplate = (tpl: QuoteTemplate) => {
    setWarranty(tpl.warranty);
    syncDeliveryFromPresetOrCustom(tpl.deliveryHours, tpl.deliveryLabel);
    setQuoteNotes(tpl.notes);
  };

  const handleAiPolish = async () => {
    if (!biddingRequest) return;
    setAiPolishing(true);
    setAiPolishError('');
    try {
      const res = await fetch('/api/ai/polish-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestTitle: biddingRequest.title,
          price,
          currency,
          deliveryLabel: resolvedDelivery.deliveryLabel,
          warranty,
          notes: quoteNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiPolishError(data.error || 'تعذر تحسين الصياغة.');
        return;
      }
      if (data.polishedNotes) {
        setQuoteNotes(data.polishedNotes);
      }
    } catch {
      setAiPolishError('تعذر الاتصال بخدمة الذكاء الاصطناعي.');
    } finally {
      setAiPolishing(false);
    }
  };

  const handleSubmitQuoteForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!biddingRequest) return;
    const numericPrice = Number(price);
    if (!numericPrice || numericPrice <= 0) {
      setQuoteError('يرجى إدخال سعر صحيح.');
      return;
    }

    if (deliveryOption === 'custom') {
      const numericDuration = Number(customDurationValue);
      if (!Number.isFinite(numericDuration) || numericDuration < 1) {
        setQuoteError('يرجى إدخال مدة تنفيذ مخصصة صحيحة (1 فأكثر).');
        return;
      }
    }

    const res = await onSubmitQuote({
      requestId: biddingRequest.id,
      merchantId: merchant.id,
      price: numericPrice,
      currency,
      deliveryHours: resolvedDelivery.deliveryHours,
      deliveryLabel: resolvedDelivery.deliveryLabel,
      warranty,
      notes: quoteNotes.trim() || 'توريد وتنفيذ وفق المواصفات القياسية مع الكفالة.',
      imageUrls: portfolioImages.length > 0 ? portfolioImages : undefined,
    });

    if (res?.error) {
      setQuoteError(res.error);
      return;
    }

    if (saveAsTemplate && templateName.trim()) {
      onSaveTemplate(merchant.id, {
        id: `tpl_${Date.now()}`,
        title: templateName.trim(),
        warranty,
        deliveryHours: resolvedDelivery.deliveryHours,
        deliveryLabel: resolvedDelivery.deliveryLabel,
        notes: quoteNotes.trim(),
      });
    }

    const wasDirectAd = Boolean(biddingRequest.isDirectAdRequest);
    const closedTitle = biddingRequest.title;
    setBiddingRequest(null);
    setSaveAsTemplate(false);
    setTemplateName('');
    setPortfolioImages([]);
    setPortfolioImageError('');

    if (wasDirectAd && res?.quote) {
      if (paymentEnabled) {
        const entryCost = res.quote.entryPointsSpent ?? 1;
        const awardCost = res.quote.awardPointsCost ?? 0;
        setBidSuccessMsg(
          `تم قبول الطلب الخاص وخصم ${entryCost} نقطة رسوم دخول (غير مستردة). ستُخصم ${awardCost} نقطة اعتماد عند اختيار الزبون لعرضك وإتمام الصفقة.`
        );
      } else {
        setBidSuccessMsg('تم قبول الطلب الخاص وإرسال عرضك بنجاح.');
      }
      setActiveChatQuoteId(res.quote.id);
      setSubView('active_bids');
    } else if (res?.quote && paymentEnabled) {
      const entryCost = res.quote.entryPointsSpent ?? 1;
      const awardCost = res.quote.awardPointsCost ?? 0;
      setBidSuccessMsg(
        `تم إرسال عرضك على "${closedTitle}" بنجاح (خصم ${entryCost} نقطة دخول، وتُخصم ${awardCost} نقطة اعتماد عند اختيار عرضك).`
      );
    } else {
      setBidSuccessMsg(`تم إرسال عرضك على "${closedTitle}" بنجاح.`);
    }
  };

  const handleMerchantSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatItem || !chatInput.trim()) return;
    const res = onSendMessage(
      selectedChatItem.quote.requestId,
      selectedChatItem.quote.id,
      chatInput.trim(),
      'merchant',
      merchant.shopName
    );
    setChatInput('');
    if (res.wasMasked) setChatMaskAlert(true);
  };

  const renderQuoteModal = () =>
    biddingRequest ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-quote-title"
      >
        <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 id="quick-quote-title" className="text-base font-bold text-slate-900">
                تقديم عرض سعر
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{biddingRequest.title}</p>
            </div>
            <button
              type="button"
              onClick={() => setBiddingRequest(null)}
              aria-label="إغلاق نافذة تقديم العرض"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmitQuoteForm} className="flex-1 space-y-4 overflow-y-auto p-6">
            {(() => {
              const bidRule = getEffectiveBidRule(
                biddingRequest.tier,
                adminSettings,
                categories.find((c) => c.id === biddingRequest.categoryId),
                findRequestSubCategory(categories, biddingRequest)
              );
              return (
                <div className="space-y-2">
                  {biddingRequest.isUrgent && (
                    <div
                      data-testid="quote-modal-urgent-notice"
                      className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800"
                    >
                      <Zap className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>
                        {paymentEnabled
                          ? 'طلب مستعجل (حاجة فورية / طارئة) — يُطبّق نفس نظام النقاط وسقف العروض المعتاد.'
                          : 'طلب مستعجل (حاجة فورية / طارئة) — أولوية في العرض مع سقف العروض المعتاد.'}
                      </span>
                    </div>
                  )}
                  {biddingRequest.isDirectAdRequest && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                      <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        {paymentEnabled ? (
                          <>
                            <strong>طلب تسعيرة خاص من إعلانك الممول:</strong> يُخصم{' '}
                            <strong className="font-mono-tabular">{bidRule.entryPointCost} نقطة</strong>{' '}
                            رسوم دخول عند إرسال العرض، وتُخصم{' '}
                            <strong className="font-mono-tabular">{bidRule.awardPointCost} نقطة</strong>{' '}
                            اعتماد عند قبول الزبون وتُفتح المحادثة مباشرة.
                          </>
                        ) : (
                          <>
                            <strong>طلب تسعيرة خاص من إعلانك الممول:</strong> قدّم عرضك مباشرةً ليتم فتح
                            المحادثة مع الزبون فوراً.
                          </>
                        )}
                      </span>
                    </div>
                  )}
                  {paymentEnabled && (
                    <div
                      data-testid="quote-modal-guarantee-copy"
                      className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950"
                    >
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{POINTS_GUARANTEE_COPY}</span>
                    </div>
                  )}
                  {(biddingRequest.notes ||
                    biddingRequest.voiceNoteUrl ||
                    (biddingRequest.imageUrls && biddingRequest.imageUrls.length > 0)) && (
                    <div
                      data-testid="quote-modal-request-attachments"
                      className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-3"
                    >
                      <div className="text-[11px] font-extrabold text-slate-800">
                        تفاصيل ومرفقات الزبون ({biddingRequest.city} - {biddingRequest.district})
                      </div>
                      {biddingRequest.notes && (
                        <p className="text-xs leading-relaxed text-slate-600">
                          {biddingRequest.notes}
                        </p>
                      )}
                      {biddingRequest.voiceNoteUrl && (
                        <VoiceNotePlayer
                          src={biddingRequest.voiceNoteUrl}
                          durationSec={biddingRequest.voiceNoteDurationSec}
                          label="رسالة الزبون الصوتية"
                          tone="amber"
                          compact
                          testId="quote-modal-voice-player"
                        />
                      )}
                      {biddingRequest.imageUrls && biddingRequest.imageUrls.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-600">
                            صور الطلب ({biddingRequest.imageUrls.length}):
                          </span>
                          {biddingRequest.imageUrls.map((url, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                setLightboxState({
                                  images: biddingRequest.imageUrls ?? [],
                                  index: idx,
                                  title: `صور طلب: ${biddingRequest.title}`,
                                })
                              }
                              className="h-11 w-14 overflow-hidden rounded-lg border border-slate-200 bg-white transition-transform hover:scale-105"
                            >
                              <img
                                src={url}
                                alt={`مرفق الزبون ${idx + 1}`}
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
              );
            })()}

            {quoteError && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <span>{quoteError}</span>
                {paymentEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setBiddingRequest(null);
                      onOpenSettingsTab('wallet');
                    }}
                    className="font-bold underline"
                  >
                    شحن المحفظة
                  </button>
                )}
              </div>
            )}

            {merchant.savedTemplates.length > 0 && (
              <div>
                <span className="mb-1.5 block text-xs font-bold text-slate-700">
                  قوالب عروض جاهزة (تعبئة بنقرة واحدة)
                </span>
                <div className="flex flex-wrap gap-2">
                  {merchant.savedTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-500 hover:bg-emerald-50"
                    >
                      <FileText className="h-3.5 w-3.5 text-emerald-700" />
                      <span>{tpl.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label htmlFor="quote-price" className="mb-1 block text-xs font-bold text-slate-700">
                  السعر المقترح
                </label>
                <input
                  id="quote-price"
                  type="number"
                  min={1}
                  dir="ltr"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  onBlur={() => setPrice((prev) => commitOptionalNumericDraft(prev, { min: 1 }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="quote-curr" className="mb-1 block text-xs font-bold text-slate-700">
                  العملة
                </label>
                <select
                  id="quote-curr"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="USD">دولار (USD)</option>
                  <option value="SYP">ليرة سورية (SYP)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="quote-delivery" className="mb-1 block text-xs font-bold text-slate-700">
                  سرعة التنفيذ / التسليم
                </label>
                <select
                  id="quote-delivery"
                  value={deliveryOption}
                  onChange={(e) => {
                    const val = e.target.value as '4' | '12' | '24' | '48' | 'custom';
                    setDeliveryOption(val);
                    if (val !== 'custom') {
                      const hrs = Number(val);
                      setDeliveryHours(hrs);
                      const map: Record<number, string> = {
                        4: 'وصول وتنفيذ خلال 4 ساعات',
                        12: 'تسليم خلال 12 ساعة',
                        24: 'تركيب وتسليم خلال 24 ساعة',
                        48: 'تنفيذ خلال 48 ساعة',
                      };
                      setDeliveryLabel(map[hrs] ?? `خلال ${hrs} ساعة`);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="4">فوري (خلال 4 ساعات)</option>
                  <option value="12">نفس اليوم (12 ساعة)</option>
                  <option value="24">خلال 24 ساعة</option>
                  <option value="48">خلال 48 ساعة</option>
                  <option value="custom">مدة مخصصة / وقت مفتوح (يحدده التاجر)</option>
                </select>
              </div>

              <div>
                <label htmlFor="quote-warranty" className="mb-1 block text-xs font-bold text-slate-700">
                  الضمان والكفالة
                </label>
                <input
                  id="quote-warranty"
                  type="text"
                  value={warranty}
                  onChange={(e) => setWarranty(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            {deliveryOption === 'custom' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    تحديد مدة التنفيذ المخصصة
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <Clock className="h-3 w-3" />
                    <span>سيظهر للزبون: {resolvedDelivery.deliveryLabel}</span>
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="custom-delivery-value"
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      العدد
                    </label>
                    <input
                      id="custom-delivery-value"
                      type="number"
                      min={1}
                      max={365}
                      dir="ltr"
                      value={customDurationValue}
                      onChange={(e) => setCustomDurationValue(e.target.value)}
                      onBlur={() =>
                        setCustomDurationValue((prev) =>
                          String(
                            commitNumericDraft(prev, {
                              fallback: 1,
                              min: 1,
                              max: 365,
                              integer: true,
                            })
                          )
                        )
                      }
                      placeholder="10"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="custom-delivery-unit"
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      الوحدة الزمنية
                    </label>
                    <select
                      id="custom-delivery-unit"
                      value={customDurationUnit}
                      onChange={(e) => setCustomDurationUnit(e.target.value as DeliveryUnit)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="days">أيام</option>
                      <option value="weeks">أسابيع</option>
                      <option value="months">أشهر</option>
                      <option value="hours">ساعات</option>
                    </select>
                  </div>
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="custom-delivery-note"
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      وصف أو ملاحظة إضافية (اختياري)
                    </label>
                    <input
                      id="custom-delivery-note"
                      type="text"
                      value={customDurationNote}
                      onChange={(e) => setCustomDurationNote(e.target.value)}
                      placeholder="مثال: خلال 10 أيام عمل"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="quote-notes" className="text-xs font-bold text-slate-700">
                  تفاصيل العرض الفني
                </label>
                {adminSettings.aiFeaturesEnabled && (
                  <button
                    type="button"
                    onClick={handleAiPolish}
                    disabled={aiPolishing}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{aiPolishing ? 'جاري التحسين...' : 'تحسين صياغة العرض'}</span>
                  </button>
                )}
              </div>
              <textarea
                id="quote-notes"
                rows={3}
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
                placeholder="اذكر نوع القطع/المواد المشمولة بالسعر ومزايا التنفيذ..."
                className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              {aiPolishError && <p className="mt-1 text-xs text-red-600">{aiPolishError}</p>}
            </div>

            {/* Optional Merchant Portfolio Work Images ("صور من أعمالك") */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Camera className="h-3.5 w-3.5 text-emerald-700" />
                    <span>صور من أعمالك</span>
                    <span className="font-medium text-slate-500">
                      (اختياري · حتى {MAX_QUOTE_PORTFOLIO_IMAGES} صور)
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    أرفق نماذج من مشاريعك السابقة لتعزيز ثقة الزبون عند مقارنة العروض (
                    <span className="font-mono-tabular">
                      {portfolioImages.length}/{MAX_QUOTE_PORTFOLIO_IMAGES}
                    </span>
                    )
                  </p>
                </div>

                {portfolioImages.length < MAX_QUOTE_PORTFOLIO_IMAGES && (
                  <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50">
                    <span>+ إضافة صور</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      data-testid="quote-portfolio-input"
                      className="sr-only"
                      onChange={handleAddPortfolioImages}
                    />
                  </label>
                )}
              </div>

              {portfolioImageError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {portfolioImageError}
                </p>
              )}

              {portfolioImages.length > 0 && (
                <div
                  className="grid grid-cols-3 gap-2.5 sm:grid-cols-5"
                  data-testid="quote-portfolio-preview-grid"
                >
                  {portfolioImages.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 24)}`}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <img
                        src={src}
                        alt={`صورة عمل ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        data-testid={`remove-quote-image-${idx}`}
                        aria-label={`حذف الصورة ${idx + 1}`}
                        onClick={() => handleRemovePortfolioImage(idx)}
                        className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/80 text-white transition-colors hover:bg-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={saveAsTemplate}
                  onChange={(e) => setSaveAsTemplate(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                <span>حفظ هذا العرض كقالب جاهز للمرات القادمة</span>
              </label>
              {saveAsTemplate && (
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="اسم القالب (مثال: عرض 5KW القياسي)"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              )}
            </div>

            {/* Two-Stage Point Cost Disclosure inside Quote Modal (shown only when payment is enabled) */}
            <div
              className={`flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 ${
                paymentEnabled ? 'justify-between' : 'justify-end'
              }`}
            >
              {paymentEnabled &&
                (() => {
                  const bidRule = getEffectiveBidRule(
                    biddingRequest.tier,
                    adminSettings,
                    categories.find((c) => c.id === biddingRequest.categoryId),
                    findRequestSubCategory(categories, biddingRequest)
                  );
                  return (
                    <div className="text-xs text-slate-600" data-testid="quote-modal-cost-split">
                      <div>
                        رسوم الدخول الآن:{' '}
                        <strong className="font-mono-tabular text-slate-900">
                          {bidRule.entryPointCost} نقطة
                        </strong>{' '}
                        <span className="font-semibold text-rose-600">(غير مستردة)</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        نقاط الاعتماد عند اختيار الزبون لعرضك:{' '}
                        <strong className="font-mono-tabular text-emerald-700">
                          {bidRule.awardPointCost} نقطة
                        </strong>{' '}
                        <span>({getTierLabel(biddingRequest.tier)})</span>
                      </div>
                    </div>
                  );
                })()}
              <button
                type="submit"
                data-testid="submit-merchant-quote-btn"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                {paymentEnabled ? <Coins className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                <span>
                  {biddingRequest.isDirectAdRequest
                    ? 'قبول الطلب وتقديم عرض سعر'
                    : 'إرسال العرض الآن'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;

  // 1. Available Requests Feed View
  if (subView === 'available_requests') {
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
                الطلبات المتاحة للتسعير ({availableOpenRequests.length})
              </h1>
              <p className="text-xs text-slate-500">
                تُعرض هنا الطلبات المفتوحة المطابقة لاختصاصك المسجل لتقديم عرض سعر منافس
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              data-testid="merchant-specialty-badge"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-bold text-emerald-900"
            >
              <span>اختصاصك:</span>
              <span>
                {merchantSpecialtyLabels.length > 0
                  ? merchantSpecialtyLabels.join(' · ')
                  : 'غير محدد'}
              </span>
              {merchantSubCategoryLabels.length > 0 && (
                <span
                  data-testid="merchant-subcategories-badge"
                  className="font-semibold text-emerald-700"
                >
                  ({merchantSubCategoryLabels.join('، ')})
                </span>
              )}
            </div>

            <select
              aria-label="تصفية حسب المحافظة"
              data-testid="merchant-city-filter"
              value={selectedCityFilter}
              onChange={(e) => {
                setSelectedCityFilter(e.target.value);
                setSelectedDistrictFilter('all');
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs"
            >
              <option value="all">كل المحافظات</option>
              {Object.keys(SYRIAN_CITIES).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>

            <select
              aria-label="تصفية حسب الحي"
              data-testid="merchant-district-filter"
              value={selectedDistrictFilter}
              onChange={(e) => setSelectedDistrictFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs"
            >
              <option value="all">كل الأحياء</option>
              {districtFilterOptions.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="تصفية وترتيب الطلبات المستعجلة"
              data-testid="merchant-urgent-filter-group"
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
            >
              <button
                type="button"
                data-testid="merchant-urgent-mode-first"
                onClick={() => setUrgentViewMode('urgent_first')}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  urgentViewMode === 'urgent_first'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>المستعجل أولاً</span>
              </button>
              <button
                type="button"
                data-testid="merchant-urgent-mode-only"
                onClick={() => setUrgentViewMode('urgent_only')}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  urgentViewMode === 'urgent_only'
                    ? 'bg-rose-600 text-white'
                    : 'text-rose-700 hover:bg-rose-50'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>
                  مستعجل فقط (<span className="font-mono-tabular">{urgentMatchingCount}</span>)
                </span>
              </button>
              <button
                type="button"
                data-testid="merchant-urgent-mode-all"
                onClick={() => setUrgentViewMode('all')}
                className={`inline-flex min-h-[34px] shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  urgentViewMode === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>الكل</span>
              </button>
            </div>
          </div>
        </div>

        {paymentEnabled && (
          <div
            data-testid="available-requests-guarantee-bar"
            className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs leading-relaxed text-emerald-950"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{POINTS_GUARANTEE_COPY}</span>
          </div>
        )}

        {bidSuccessMsg && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
          >
            <span>{bidSuccessMsg}</span>
            <button
              type="button"
              onClick={() => setBidSuccessMsg('')}
              aria-label="إغلاق التنبيه"
              className="text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {availableOpenRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Briefcase className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              لا توجد طلبات متاحة ضمن اختصاصك ونطاقك المخدوم حالياً
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              جرّب تغيير فلتر المحافظة أو الحي، أو توسيع المناطق المخدومة من ملفك التجاري في الإعدادات.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {availableOpenRequests.map((req) => {
              const reqQuotes = quotes.filter((q) => q.requestId === req.id);
              const myQuote = reqQuotes.find((q) => q.merchantId === merchant.id);
              const remainingSlots = Math.max(0, req.maxBids - reqQuotes.length);
              const reqCategory = categories.find((c) => c.id === req.categoryId);
              const bidEligibility = canMerchantBid({
                merchant,
                requestTier: req.tier,
                requestStatus: req.status,
                currentBidsCount: reqQuotes.length,
                maxBids: req.maxBids,
                alreadyQuoted: Boolean(myQuote),
                settings: adminSettings,
                category: reqCategory,
                requestTargetMerchantId: req.targetMerchantId,
                request: req,
              });

              return (
                <article
                  key={req.id}
                  data-testid={`merchant-available-request-${req.id}`}
                  className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs ${
                    req.isDirectAdRequest
                      ? 'border-amber-300 bg-amber-50/25'
                      : req.isUrgent
                        ? 'border-rose-300 bg-rose-50/20'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
                        <CategoryIcon iconName={reqCategory?.iconName} className="h-3.5 w-3.5 text-slate-500" />
                        <span>
                          {req.categoryName}
                          {req.subCategoryName ? ` · ${req.subCategoryName}` : ''} · {req.city} - {req.district}
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {req.isUrgent && (
                          <span
                            data-testid={`merchant-request-urgent-badge-${req.id}`}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-2xs"
                          >
                            <Zap className="h-3 w-3" />
                            <span>مستعجل</span>
                          </span>
                        )}
                        {req.isDirectAdRequest && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            طلب تسعيرة خاص من إعلانك الممول
                          </span>
                        )}
                        {req.workScopeLabel && (
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {req.workScopeLabel}
                          </span>
                        )}
                        <span className="font-semibold text-amber-700">
                          {getTierLabel(req.tier)}
                        </span>
                      </div>
                    </div>

                    <h2 className="mt-2 text-base font-bold text-slate-900">{req.title}</h2>
                    {req.transportRoute && (
                      <div className="mt-1 text-[11px] font-bold text-emerald-800">
                        خط السير: من {req.transportRoute.originCity} ({req.transportRoute.originDistrict}) ← إلى{' '}
                        {req.transportRoute.destinationCity} ({req.transportRoute.destinationDistrict})
                      </div>
                    )}
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{req.notes}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <span>الزبون: {req.customerName}</span>
                      {validateSyrianPhone(req.customerPhone).valid && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>زبون موثق برقم الهاتف</span>
                        </span>
                      )}
                      <span>· رقم الهاتف محمي حتى اعتماد العرض</span>
                    </p>

                    <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3">
                      {req.answers.map((a) => (
                        <div key={a.questionId}>
                          <div className="text-[11px] text-slate-500">{a.questionLabel}</div>
                          <div className="font-semibold text-slate-800">{a.answer}</div>
                        </div>
                      ))}
                    </div>

                    {(req.voiceNoteUrl || (req.imageUrls && req.imageUrls.length > 0)) && (
                      <div
                        data-testid={`merchant-request-media-${req.id}`}
                        className="mt-3 space-y-2.5"
                      >
                        {req.voiceNoteUrl && (
                          <VoiceNotePlayer
                            src={req.voiceNoteUrl}
                            durationSec={req.voiceNoteDurationSec}
                            label="رسالة الزبون الصوتية"
                            tone="amber"
                            testId={`merchant-request-voice-${req.id}`}
                          />
                        )}
                        {req.imageUrls && req.imageUrls.length > 0 && (
                          <div
                            data-testid={`merchant-request-images-${req.id}`}
                            className="rounded-xl border border-slate-200 bg-slate-50/75 p-2.5"
                          >
                            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                              <ImageIcon className="h-3.5 w-3.5 text-amber-700" />
                              <span>صور مرفقة من الزبون ({req.imageUrls.length})</span>
                            </div>
                            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                              {req.imageUrls.map((url, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  data-testid={`merchant-request-image-btn-${req.id}-${idx}`}
                                  onClick={() =>
                                    setLightboxState({
                                      images: req.imageUrls ?? [],
                                      index: idx,
                                      title: `صور طلب: ${req.title}`,
                                    })
                                  }
                                  aria-label={`معاينة صورة الطلب ${idx + 1}`}
                                  className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white transition-all hover:border-amber-500"
                                >
                                  <img
                                    src={url}
                                    alt={`صورة الطلب ${idx + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                    <div className="text-xs font-semibold text-slate-700">
                      {remainingSlots === 0 ? (
                        <span className="text-red-600">اكتملت المقاعد (5 من 5)</span>
                      ) : (
                        <span>
                          متبقي <span className="font-mono-tabular text-emerald-700">{remainingSlots}</span>{' '}
                          مقاعد من <span className="font-mono-tabular">{req.maxBids}</span>
                        </span>
                      )}
                    </div>

                    {myQuote ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-emerald-700">
                          تم تقديم عرضك ({formatMoney(myQuote.price, myQuote.currency)})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveChatQuoteId(myQuote.id);
                            setSubView('active_bids');
                          }}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          المحادثة
                        </button>
                      </div>
                    ) : bidEligibility.allowed ? (
                      <button
                        type="button"
                        onClick={() => handleOpenBidModal(req)}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
                      >
                        {paymentEnabled
                          ? req.isDirectAdRequest
                            ? `قبول الطلب وتقديم عرض سعر (${bidEligibility.entryPointCost} نقطة دخول)`
                            : `تقديم عرض سعر (${bidEligibility.entryPointCost} نقطة دخول)`
                          : req.isDirectAdRequest
                            ? 'قبول الطلب وتقديم عرض سعر'
                            : 'تقديم عرض سعر'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <Lock className="h-3.5 w-3.5" />
                        <span>{bidEligibility.reason}</span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {renderQuoteModal()}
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

  // 2. Active Bids & In-App Chats View
  if (subView === 'active_bids') {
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
                عروضي الجارية والمحادثات ({activeBidItems.length})
              </h1>
              <p className="text-xs text-slate-500">
                تابع حالة عروضك وتواصل مع الزبائن داخل المحادثة المحمية
              </p>
            </div>
          </div>
        </div>

        {bidSuccessMsg && (
          <div
            role="status"
            data-testid="merchant-bid-success-banner"
            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
          >
            <span>{bidSuccessMsg}</span>
            <button
              type="button"
              onClick={() => setBidSuccessMsg('')}
              aria-label="إغلاق التنبيه"
              className="text-emerald-700 hover:text-emerald-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeBidItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <MessageSquare className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">لا توجد عروض جارية حالياً</h2>
            <p className="mt-1 text-xs text-slate-500">
              استعرض الطلبات المتاحة لتقديم عروض أسعار جديدة والتواصل مع الزبائن.
            </p>
            <button
              type="button"
              onClick={() => setSubView('available_requests')}
              className="mt-4 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              تصفح الطلبات المتاحة
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {activeBidItems.map(({ quote, request }) => {
                const selected = selectedChatItem?.quote.id === quote.id;
                return (
                  <button
                    key={quote.id}
                    type="button"
                    onClick={() => {
                      setActiveChatQuoteId(quote.id);
                      setChatMaskAlert(false);
                    }}
                    className={`flex w-full flex-col gap-2 rounded-2xl border p-4 text-right shadow-xs transition-colors ${
                      selected
                        ? 'border-amber-500 bg-amber-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-500">
                        {request.city} - {request.district}
                      </span>
                      <span className="font-mono-tabular font-extrabold text-emerald-700">
                        {formatMoney(quote.price, quote.currency)}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{request.title}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>الزبون: {request.customerName}</span>
                      <span className="flex items-center gap-2">
                        {quote.imageUrls && quote.imageUrls.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <ImageIcon className="h-3 w-3" />
                            <span>{quote.imageUrls.length} صور أعمال</span>
                          </span>
                        )}
                        <span>{quote.deliveryLabel}</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7">
              {selectedChatItem && (
                <div className="flex h-[520px] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <div className="border-b border-slate-200 px-5 py-3.5">
                    <div className="text-sm font-bold text-slate-900">
                      محادثة مع {selectedChatItem.request.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedChatItem.request.title} · يُمنع مشاركة أرقام الهواتف قبل اعتماد العرض
                    </div>
                    {selectedChatItem.quote.imageUrls && selectedChatItem.quote.imageUrls.length > 0 && (
                      <div
                        className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5"
                        data-testid="merchant-chat-portfolio-strip"
                      >
                        <span className="text-[11px] font-bold text-slate-600">صور من أعمالك:</span>
                        {selectedChatItem.quote.imageUrls.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setLightboxState({
                                images: selectedChatItem.quote.imageUrls ?? [],
                                index: idx,
                                title: 'صور من أعمالك المرفقة بالعرض',
                              })
                            }
                            className="h-11 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition-transform hover:scale-105"
                          >
                            <img
                              src={url}
                              alt={`صورة عمل ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {chatMaskAlert && (
                    <div
                      role="status"
                      className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                    >
                      تم حجب رقم الهاتف أو الرابط تلقائياً للحفاظ على أمان المنصة.
                    </div>
                  )}

                  <div className="flex-1 space-y-3 overflow-y-auto p-4">
                    {chatThread.length === 0 ? (
                      <p className="py-12 text-center text-xs text-slate-500">
                        لا توجد رسائل بعد مع الزبون. يمكنك توضيح تفاصيل الكفالة أو التوريد هنا.
                      </p>
                    ) : (
                      chatThread.map((m) => (
                        <div
                          key={m.id}
                          className={`flex flex-col ${
                            m.senderRole === 'merchant' ? 'items-start' : 'items-end'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs ${
                              m.senderRole === 'merchant'
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-200 bg-slate-50 text-slate-900'
                            }`}
                          >
                            <div className="mb-1 text-[10px] opacity-70">{m.senderName}</div>
                            <div>{m.text}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={handleMerchantSendChat}
                    className="flex items-center gap-2 border-t border-slate-200 p-3.5"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="اكتب ردك للزبون..."
                      className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      aria-label="إرسال الرد"
                      className="rounded-xl bg-emerald-600 p-2.5 text-white hover:bg-emerald-700 disabled:bg-slate-300"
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

  // 3. Completed Deals & Customer Reviews View
  if (subView === 'completed_deals') {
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
                صفقاتي المكتملة والتقييمات ({completedDealItems.length})
              </h1>
              <p className="text-xs text-slate-500">
                سجل الصفقات التي تم الفوز بها وأرقام التواصل المفتوحة وآراء العملاء
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-600">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              <span className="tabular-nums">{merchant.rating.toFixed(1)}</span>
            </div>
            <span className="text-slate-300">|</span>
            <div className="font-semibold text-slate-700">
              إجمالي الصفقات المنجزة:{' '}
              <strong className="font-mono-tabular text-slate-900">{merchant.completedDeals}</strong>
            </div>
          </div>
        </div>

        {completedDealItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <Award className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900">لا توجد صفقات مكتملة بعد</h2>
            <p className="mt-1 text-xs text-slate-500">
              فور اعتماد أحد الزبائن لعرضك، ستظهر تفاصيل الصفقة والتقييم هنا.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {completedDealItems.map(({ quote, request }) => {
              const { entryFee, awardPoints } = getQuoteRefundablePoints(quote);

              return (
                <article
                  key={quote.id}
                  data-testid={`merchant-completed-deal-${request.id}`}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>تم اعتماد عرضك</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">
                          {request.city} - {request.district}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900">{request.title}</h2>
                    </div>

                    <div className="text-left">
                      <div className="font-mono-tabular text-lg font-extrabold text-slate-900">
                        {formatMoney(quote.price, quote.currency)}
                      </div>
                      {paymentEnabled && (
                        <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-500">
                          دخول: {entryFee} نقطة (ثابتة) · اعتماد: {awardPoints} نقطة
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                    <div className="font-semibold text-emerald-950">
                      العميل: <strong>{request.customerName}</strong>
                    </div>
                    <div className="inline-flex items-center gap-1.5 font-mono-tabular font-bold text-emerald-800">
                      <Phone className="h-3.5 w-3.5" />
                      <span dir="ltr">{request.customerPhone}</span>
                    </div>
                  </div>

                  {request.customerRating ? (
                    <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
                      <div className="font-bold text-amber-600">
                        تقييم الزبون: {'★'.repeat(request.customerRating)} ({request.customerRating}/5)
                      </div>
                      {request.customerReview && (
                        <p className="mt-1 text-slate-700">"{request.customerReview}"</p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">لم يُضف الزبون تقييماً مكتوباً بعد.</p>
                  )}

                  {/* Points Policy Status (Non-refundable once customer opens communication) */}
                  {paymentEnabled && (
                    <div
                      data-testid={`merchant-deal-policy-status-${request.id}`}
                      className="mt-4 border-t border-slate-100 pt-3 text-xs"
                    >
                      {request.refundStatus === 'approved' ? (
                        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تم إرجاع {awardPoints} نقطة اعتماد (مع بقاء 1 نقطة الدخول ثابتة)</span>
                        </span>
                      ) : request.customerInteractedAfterAward ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>فرصة مكتملة · تم فتح التواصل مع الزبون ونقاط الاعتماد مستحقة ولا تُسترد</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            بانتظار تفاعل الزبون · تُسترد نقاط الاعتماد تلقائياً بعد 24 ساعة إن لم يفتح التواصل
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 4. Decluttered Merchant Home Screen (NO point balances, NO subscriptions, NO KPI clutter)
  return (
    <div className="space-y-6">
      <AdBannerCarousel
        banners={activeMerchantBanners}
        accentTone="merchant"
        onDismiss={onDismissBanner}
        onActionClick={() =>
          onOpenSettingsTab(
            paymentEnabled
              ? 'wallet'
              : adminSettings.paidMerchantAdsEnabled
                ? 'ads'
                : 'profile'
          )
        }
      />

      {/* Clean Welcome Header + Availability Toggle */}
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <img
            src={merchant.avatar}
            alt={merchant.shopName}
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-2xl border border-slate-200 object-cover"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                أهلاً بك، {merchant.shopName}
              </h1>
              {merchant.verified && (
                <span
                  data-testid="merchant-verified-badge"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>حساب موثّق</span>
                </span>
              )}
              {merchant.phoneVerified && (
                <span
                  data-testid="merchant-home-phone-verified"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800"
                >
                  <Phone className="h-3 w-3" />
                  <span>رقم الهاتف موثق بـ OTP</span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500" data-testid="merchant-home-location-summary">
              {formatMerchantCoverageLabel(merchant, SYRIAN_CITIES[merchant.city]?.length)} · اختر الإجراء المطلوب للبدء
            </p>
            {merchantSubCategoryLabels.length > 0 && (
              <p
                className="mt-1 text-[11px] font-semibold text-emerald-700"
                data-testid="merchant-home-subcategories-summary"
              >
                التخصصات الفرعية المفعّلة: {merchantSubCategoryLabels.join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 sm:justify-start">
          <div>
            <div className="text-xs font-bold text-slate-900">متاح لاستقبال الطلبات</div>
            <div className={`text-[11px] font-semibold ${isAvailable ? 'text-emerald-700' : 'text-slate-500'}`}>
              {isAvailable ? 'نشط ويصلك تنبيهات العملاء' : 'متوقف مؤقتاً'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isAvailable}
            aria-label="متاح لاستقبال الطلبات"
            onClick={() => onToggleAvailability(merchant.id)}
            className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
              isAvailable ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                isAvailable ? '-translate-x-7' : '-translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Account Verification Status Banner (non-blocking) */}
      {!merchant.verified && (
        <section
          data-testid="merchant-verification-banner"
          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
            merchant.verificationStatus === 'rejected'
              ? 'border-rose-200 bg-rose-50 text-rose-950'
              : merchant.verificationStatus === 'pending'
                ? 'border-sky-200 bg-sky-50 text-sky-950'
                : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <ShieldCheck
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                merchant.verificationStatus === 'rejected'
                  ? 'text-rose-700'
                  : merchant.verificationStatus === 'pending'
                    ? 'text-sky-700'
                    : 'text-amber-700'
              }`}
            />
            <div className="space-y-0.5">
              <div className="font-extrabold">
                {merchant.verificationStatus === 'pending'
                  ? 'طلب توثيق حسابك قيد المراجعة'
                  : merchant.verificationStatus === 'rejected'
                    ? 'تم رفض طلب توثيق الحساب'
                    : 'وثّق حسابك للحصول على شارة «حساب موثّق»'}
              </div>
              <p className="leading-relaxed opacity-90">
                {merchant.verificationStatus === 'pending'
                  ? 'تم استلام صورة الهوية والصورة الشخصية بنجاح، وفور اعتماد الإدارة ستظهر شارة التوثيق على جميع عروضك.'
                  : merchant.verificationStatus === 'rejected'
                    ? `سبب الرفض: ${merchant.verificationRejectionReason || 'يرجى التأكد من وضوح صورة الهوية والصورة الشخصية.'}`
                    : 'ارفع صورة الهوية وصورة شخصية حقيقية للتاجر من إعدادات التوثيق لزيادة ثقة الزبائن وفرص قبول عروضك.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="merchant-banner-verify-btn"
            onClick={() => onOpenSettingsTab('profile')}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold text-white transition-colors ${
              merchant.verificationStatus === 'rejected'
                ? 'bg-rose-700 hover:bg-rose-800'
                : merchant.verificationStatus === 'pending'
                  ? 'bg-sky-700 hover:bg-sky-800'
                  : 'bg-amber-700 hover:bg-amber-800'
            }`}
          >
            {merchant.verificationStatus === 'pending'
              ? 'عرض حالة التوثيق'
              : merchant.verificationStatus === 'rejected'
                ? 'إعادة إرسال الوثائق'
                : 'توثيق الحساب الآن'}
          </button>
        </section>
      )}

      {/* Merchant Points & Refund Notifications (24h Auto-Refund / Admin Review Decisions) */}
      {paymentEnabled && unreadRefundNotifications.length > 0 && (
        <section
          aria-label="إشعارات استرداد النقاط"
          data-testid="merchant-refund-notifications"
          className="space-y-2.5"
        >
          {unreadRefundNotifications.map((notif) => {
            const tone =
              notif.type === 'manual_refund_rejected'
                ? 'border-rose-200 bg-rose-50 text-rose-950'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950';
            return (
              <div
                key={notif.id}
                role="status"
                data-testid={`merchant-notification-${notif.id}`}
                className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-2xs ${tone}`}
              >
                <div className="flex items-start gap-2.5">
                  <BellRing className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-extrabold">{notif.title}</div>
                    <p className="mt-0.5 leading-relaxed opacity-90">{notif.message}</p>
                  </div>
                </div>
                {onDismissMerchantNotification && (
                  <button
                    type="button"
                    aria-label="إغلاق الإشعار"
                    onClick={() => onDismissMerchantNotification(notif.id)}
                    className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* شريط ضمان النقاط */}
      {paymentEnabled && (
        <section
          aria-label="شريط ضمان النقاط"
          data-testid="merchant-points-guarantee-bar"
          className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3.5 text-xs leading-relaxed text-emerald-950 shadow-2xs"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>{POINTS_GUARANTEE_COPY}</span>
        </section>
      )}

      {/* Instant Notifications: Private Direct Quote Requests from Merchant's Sponsored Ads (NO customer phone revealed) */}
      {pendingDirectAdRequests.length > 0 && (
        <section
          aria-label="إشعارات طلبات التسعيرة الخاصة من إعلانك الممول"
          data-testid="merchant-direct-ad-notifications"
          className="space-y-3 rounded-3xl border border-amber-300 bg-amber-50/75 p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white">
                <BellRing className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  طلب تسعيرة خاص من إعلانك الممول ({pendingDirectAdRequests.length})
                </h2>
                <p className="text-xs text-slate-600">
                  {paymentEnabled
                    ? 'تفاصيل الطلب معروضة بدون رقم هاتف الزبون. يُخصم 1 نقطة دخول الآن، وتُخصم نقاط الاعتماد عند تأكيد الصفقة (وتُسترجع تلقائياً خلال 24 ساعة إن لم يفتح الزبون).'
                    : 'تفاصيل الطلب معروضة بدون رقم هاتف الزبون. يمكنك قبول الطلب وتقديم عرض سعرك مباشرةً.'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {pendingDirectAdRequests.map((req) => {
              const reqCat = categories.find((c) => c.id === req.categoryId);
              const reqSub = findRequestSubCategory(categories, req);
              const bidRule = getEffectiveBidRule(req.tier, adminSettings, reqCat, reqSub);
              const eligibility = canMerchantBid({
                merchant,
                requestTier: req.tier,
                requestStatus: req.status,
                currentBidsCount: quotes.filter((q) => q.requestId === req.id).length,
                maxBids: req.maxBids,
                alreadyQuoted: false,
                settings: adminSettings,
                category: reqCat,
                subCategory: reqSub,
                requestTargetMerchantId: req.targetMerchantId,
                request: req,
              });

              return (
                <article
                  key={req.id}
                  data-testid={`merchant-direct-ad-card-${req.id}`}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-200 bg-white p-4 shadow-2xs lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      {req.isUrgent && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-white">
                          <Zap className="h-3 w-3" />
                          <span>مستعجل</span>
                        </span>
                      )}
                      {req.workScopeLabel && (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                          {req.workScopeLabel}
                        </span>
                      )}
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-900">
                        طلب تسعيرة خاص من إعلانك الممول
                      </span>
                      <span className="text-slate-500">
                        {req.categoryName}
                        {req.subCategoryName ? ` · ${req.subCategoryName}` : ''} · {req.city} - {req.district}
                      </span>
                      <span className="text-slate-500">· الزبون: {req.customerName}</span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900">{req.title}</h3>
                    {req.transportRoute && (
                      <div className="text-[11px] font-bold text-emerald-800">
                        خط السير: من {req.transportRoute.originCity} ({req.transportRoute.originDistrict}) ← إلى{' '}
                        {req.transportRoute.destinationCity} ({req.transportRoute.destinationDistrict})
                      </div>
                    )}
                    <p className="text-xs leading-relaxed text-slate-600">{req.notes}</p>
                    {req.voiceNoteUrl && (
                      <div className="pt-1">
                        <VoiceNotePlayer
                          src={req.voiceNoteUrl}
                          durationSec={req.voiceNoteDurationSec}
                          label="رسالة الزبون الصوتية"
                          tone="amber"
                          compact
                          testId={`merchant-direct-ad-voice-${req.id}`}
                        />
                      </div>
                    )}
                    {req.imageUrls && req.imageUrls.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {req.imageUrls.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setLightboxState({
                                images: req.imageUrls ?? [],
                                index: idx,
                                title: `صور طلب: ${req.title}`,
                              })
                            }
                            className="h-11 w-14 overflow-hidden rounded-lg border border-slate-200 bg-white transition-transform hover:scale-105"
                          >
                            <img
                              src={url}
                              alt={`صورة الطلب ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                    {req.sourceAdTitle && (
                      <div className="text-[11px] font-medium text-slate-500">
                        مصدر الطلب: إعلان «{req.sourceAdTitle}»
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                    {paymentEnabled && (
                      <div className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
                        <Coins className="h-3.5 w-3.5 text-amber-600" />
                        <span>
                          دخول: {bidRule.entryPointCost} نقطة · اعتماد: {bidRule.awardPointCost} نقطة
                        </span>
                      </div>
                    )}

                    {eligibility.allowed ? (
                      <button
                        type="button"
                        data-testid={`accept-ad-lead-${req.id}`}
                        onClick={() => handleOpenBidModal(req)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>قبول الطلب وتقديم عرض سعر</span>
                      </button>
                    ) : (
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-[11px] font-semibold text-rose-700">
                          {eligibility.reason}
                        </span>
                        {paymentEnabled && (
                          <button
                            type="button"
                            onClick={() => onOpenSettingsTab('wallet')}
                            className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                          >
                            شحن النقاط
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Merchant Sponsored Hero Ad Exact Customer-Parity Section */}
      {(merchantSponsoredAds.length > 0 || adminSettings.paidMerchantAdsEnabled) && (
        <section
          aria-label="معاينة إعلاناتك الممولة"
          data-testid="merchant-sponsored-ad-section"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Megaphone className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  إعلانك الممول (كما يظهر للزبائن تماماً)
                </h2>
                <p className="text-xs text-slate-500">
                  معاينة مطابقة لحجم وشكل البانر الرئيسي في صفحة الزبون
                </p>
              </div>
            </div>

            {adminSettings.paidMerchantAdsEnabled && (
              <button
                type="button"
                onClick={() => onOpenSettingsTab('ads')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-xs transition-colors hover:bg-slate-50"
              >
                <Megaphone className="h-3.5 w-3.5 text-emerald-700" />
                <span>إدارة إعلاناتي وحجز مساحة</span>
              </button>
            )}
          </div>

          {merchantSponsoredAds.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-dashed border-slate-300 bg-white p-6">
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  لا يوجد لديك إعلان بانر رئيسي منشور حالياً
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  احجز مساحة إعلانية لعرض خدمات متجرك في البانر الرئيسي واستقبال طلبات تسعيرة خاصة مباشرة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSettingsTab('ads')}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                أعلن عن متجرك الآن
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {merchantSponsoredAds.map((ad) => {
                const expired = isAdBannerExpired(ad.expiresAt);
                const statusBadge = ad.cancelled
                  ? { label: 'ملغي من الإدارة (مخفي عن الزبائن)', tone: 'border-rose-200 bg-rose-50 text-rose-700' }
                  : !ad.active
                    ? { label: 'متوقف مؤقتاً (مخفي عن الزبائن)', tone: 'border-amber-200 bg-amber-50 text-amber-800' }
                    : expired
                      ? { label: 'منتهي الصلاحية', tone: 'border-rose-200 bg-rose-50 text-rose-700' }
                      : { label: 'مفعّل ويظهر الآن للزبائن', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800' };

                return (
                  <div key={ad.id} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span
                        data-testid={`merchant-ad-status-${ad.id}`}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${statusBadge.tone}`}
                      >
                        <span>{statusBadge.label}</span>
                      </span>
                      {ad.expiresAt && (
                        <span className="font-mono-tabular text-[11px] text-slate-500">
                          ينتهي في: {ad.expiresAt.slice(0, 10)}
                        </span>
                      )}
                    </div>
                    <div className={!ad.active || ad.cancelled || expired ? 'opacity-65 grayscale-[25%]' : ''}>
                      <HeroAdBannerCard
                        banner={ad}
                        interactive={false}
                        testId={`merchant-hero-preview-${ad.id}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3 Clean, Large Action Cards */}
      <section aria-label="إجراءات التاجر الرئيسية" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => setSubView('available_requests')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xs transition-all hover:border-amber-500 hover:shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 transition-colors group-hover:bg-amber-600 group-hover:text-white">
                <Briefcase className="h-6 w-6" />
              </div>
              <span
                data-testid="merchant-home-available-count"
                className="font-mono-tabular text-xl font-extrabold text-slate-900"
              >
                {specialtyOpenRequests.length}
              </span>
            </div>
            <h2 className="mt-5 flex flex-wrap items-center gap-2 text-base font-extrabold text-slate-900">
              <span>الطلبات المتاحة للتسعير</span>
              {homeUrgentCount > 0 && (
                <span
                  data-testid="merchant-home-urgent-badge"
                  className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white"
                >
                  <Zap className="h-3 w-3" />
                  <span className="font-mono-tabular">{homeUrgentCount} مستعجل</span>
                </span>
              )}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              تصفح طلبات الزبائن ضمن اختصاصك حسب المحافظة والحي وقدّم عرض سعرك بسهولة.
            </p>
          </div>
          <div className="mt-6 text-xs font-bold text-amber-700">تصفح الطلبات ←</div>
        </button>

        <button
          type="button"
          onClick={() => setSubView('active_bids')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xs transition-all hover:border-emerald-500 hover:shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                <MessageSquare className="h-6 w-6" />
              </div>
              <span className="font-mono-tabular text-xl font-extrabold text-slate-900">
                {activeBidItems.length}
              </span>
            </div>
            <h2 className="mt-5 text-base font-extrabold text-slate-900">
              عروضي الجارية والمحادثات
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              متابعة العروض المرسلة والتواصل المباشر المحمي مع الزبائن.
            </p>
          </div>
          <div className="mt-6 text-xs font-bold text-emerald-700">عرض المحادثات ←</div>
        </button>

        <button
          type="button"
          onClick={() => setSubView('completed_deals')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xs transition-all hover:border-slate-400 hover:shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 transition-colors group-hover:bg-slate-900 group-hover:text-white">
                <Award className="h-6 w-6" />
              </div>
              <span className="font-mono-tabular text-xl font-extrabold text-slate-900">
                {completedDealItems.length}
              </span>
            </div>
            <h2 className="mt-5 text-base font-extrabold text-slate-900">
              صفقاتي المكتملة والتقييمات
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              استعراض الصفقات المنجزة وأرقام الزبائن المفتوحة وتقييمات العملاء.
            </p>
          </div>
          <div className="mt-6 text-xs font-bold text-slate-800">عرض الصفقات ←</div>
        </button>
      </section>

      {renderQuoteModal()}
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
};
