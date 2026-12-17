import React, { useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Coins,
  CreditCard,
  Eye,
  EyeOff,
  FileCheck2,
  Gift,
  Image as ImageIcon,
  LifeBuoy,
  Lock,
  MapPin,
  Megaphone,
  Mic,
  Package,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { AD_IMAGE_PRESETS, CATEGORY_IMAGE_PRESETS, SYRIAN_CITIES } from '../data/seedData';
import type {
  AdBanner,
  AdBannerPlacement,
  AdMediaType,
  AdPricingTier,
  AdTargetAudience,
  AdminSettings,
  BannedAccount,
  CategoryAvailabilityStatus,
  CategoryConfig,
  Currency,
  FlaggedAlert,
  MarketplaceRequest,
  Merchant,
  MerchantAdBooking,
  MerchantReferral,
  PaymentTransaction,
  PaymentVerificationMode,
  PointPackage,
  Quote,
  RequestTier,
  SubCategoryConfig,
  SupportTicket,
  TopUpRequest,
} from '../types';
import {
  buildAdminCustomerDirectory,
  buildCustomerOpenRequestSummaries,
  buildSalesLedgerLists,
  checkAccountBanStatus,
  commitNumericDraft,
  commitOptionalNumericDraft,
  computeAdminAnalytics,
  computePerformanceComparison,
  computeSalesLedgerSummary,
  computeSpecialtyMerchantStats,
  DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER,
  DEFAULT_MAX_VOICE_NOTE_SECONDS,
  DEFAULT_PERFORMANCE_TARGETS,
  DEFAULT_REFERRAL_REWARD_POINTS,
  formatDurationMinutes,
  formatMerchantCoverageLabel,
  formatPerformanceMetricValue,
  formatPerformanceVariance,
  formatRemainingCountdown,
  getAvailabilityStatusLabel,
  getPackageDisplayAmounts,
  getQuoteRefundablePoints,
  isAdBannerExpired,
  isValidAdVideoUrlInput,
  lookupSalesVerificationCase,
  MAX_VOICE_NOTE_SECONDS,
  MIN_VOICE_NOTE_SECONDS,
  normalizeArabicDigits,
  parseCategoryOptionsCsv,
  resolveAdBannerMedia,
  resolveAvailabilityStatus,
  resolveMaxVoiceNoteSeconds,
  resolveMerchantDistricts,
  resolveMerchantMapLocation,
  resolveMerchantReferralCode,
  resolvePackageAmounts,
  validateAdImageFileSize,
  validateAdVideoFile,
} from '../utils/marketplaceLogic';
import { readImageFileAsDataUrl } from '../utils/imageUpload';
import { CategoryIcon, CATEGORY_ICON_OPTIONS } from './CategoryIcon';
import { CategoryThumbnail } from './CategoryThumbnail';
import { ImageLightboxModal } from './ImageLightboxModal';
import { LocationMapPicker } from './LocationMapPicker';
import { ShamCashQrSvg } from './ShamCashQrSvg';

interface DraftCategoryQuestion {
  id: string;
  label: string;
  optionsCsv: string;
}

interface EditablePackageRow {
  id: string;
  name: string;
  points: string;
  priceAmount: string;
  currency: Currency;
  perks: string;
  grantsVerifiedBadge: boolean;
  priorityAlerts: boolean;
  active: boolean;
}

function toEditablePackageRow(pkg: PointPackage): EditablePackageRow {
  const currency: Currency = pkg.primaryCurrency ?? 'USD';
  const amount = currency === 'SYP' ? pkg.priceSyp : pkg.priceUsd;
  const safePoints = Number.isFinite(pkg.points) && pkg.points > 0 ? pkg.points : 1;
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 1;
  return {
    id: pkg.id,
    name: pkg.name,
    points: String(safePoints),
    priceAmount: String(safeAmount),
    currency,
    perks: pkg.perks,
    grantsVerifiedBadge: Boolean(pkg.grantsVerifiedBadge),
    priorityAlerts: Boolean(pkg.priorityAlerts),
    active: pkg.active !== false,
  };
}

interface EditableAdTierRow {
  id: string;
  name: string;
  durationDays: string;
  priceAmount: string;
  currency: Currency;
  targetAudience: AdTargetAudience;
  active: boolean;
}

function toEditableAdTierRow(tier: AdPricingTier): EditableAdTierRow {
  const safeDays =
    Number.isFinite(tier.durationDays) && tier.durationDays > 0 ? tier.durationDays : 1;
  const safePrice =
    Number.isFinite(tier.priceAmount) && tier.priceAmount > 0 ? tier.priceAmount : 1;
  return {
    id: tier.id,
    name: tier.name,
    durationDays: String(safeDays),
    priceAmount: String(safePrice),
    currency: tier.currency,
    targetAudience: tier.targetAudience,
    active: tier.active !== false,
  };
}

interface AdminFlowProps {
  requests: MarketplaceRequest[];
  quotes: Quote[];
  merchants: Merchant[];
  pointPackages: PointPackage[];
  topUpRequests: TopUpRequest[];
  paymentTransactions: PaymentTransaction[];
  flaggedAlerts: FlaggedAlert[];
  categories: CategoryConfig[];
  adminSettings: AdminSettings;
  adBanners: AdBanner[];
  supportTickets: SupportTicket[];
  referrals?: MerchantReferral[];
  bannedAccounts?: BannedAccount[];
  onUpdateSettings: (partial: Partial<AdminSettings>) => void;
  onSavePointPackages: (packages: PointPackage[]) => void;
  onProcessTopUp: (topUpId: string, approve: boolean) => void;
  onProcessPaymentTransaction: (txId: string, approve: boolean) => void;
  onToggleMerchantVerified: (merchantId: string, verified: boolean) => void;
  onReviewMerchantVerification?: (
    merchantId: string,
    approve: boolean,
    rejectionReason?: string
  ) => { error?: string } | void;
  onAdjustMerchantPoints: (merchantId: string, delta: number) => void;
  onBanAccount?: (payload: {
    role: 'customer' | 'merchant';
    accountId: string;
    displayName: string;
    phone?: string;
    email?: string;
    reason: string;
  }) => void;
  onUnbanAccount?: (bannedId: string) => void;
  onResolveFlag: (flagId: string, status: 'resolved' | 'dismissed') => void;
  onSaveCategory: (category: CategoryConfig) => void;
  onSetCategoryAvailability?: (categoryId: string, status: CategoryAvailabilityStatus) => void;
  onSetSubCategoryAvailability?: (
    categoryId: string,
    subCategoryId: string,
    status: CategoryAvailabilityStatus
  ) => void;
  onToggleCategoryActive: (categoryId: string) => void;
  onDeleteCategory: (categoryId: string) => void;
  onRunAutoRefundSweep: () => number;
  onRefundSingleRequest?: (requestId: string, ticketId?: string) => boolean;
  onRejectRefundCase?: (payload: { requestId?: string; ticketId?: string }) => boolean;
  onCreateAdBanner: (ad: Omit<AdBanner, 'id' | 'createdAt'>) => void;
  onUpdateAdBanner: (adId: string, partial: Partial<AdBanner>) => void;
  onDeleteAdBanner: (adId: string) => void;
  onToggleAdBanner: (adId: string) => void;
  onCancelAdBanner: (adId: string) => void;
  onResolveTicket: (ticketId: string, adminReply?: string) => void;
  // Paid Merchant Ads props
  adPricingTiers: AdPricingTier[];
  merchantAdBookings: MerchantAdBooking[];
  onSaveAdPricingTiers: (tiers: AdPricingTier[]) => void;
  onConfirmMerchantAdPayment: (bookingId: string) => void;
  onPublishMerchantAd: (bookingId: string) => void;
  onRejectMerchantAd: (bookingId: string) => void;
}

export const AdminFlow: React.FC<AdminFlowProps> = ({
  requests,
  quotes,
  merchants,
  pointPackages,
  topUpRequests,
  paymentTransactions,
  flaggedAlerts,
  categories,
  adminSettings,
  adBanners,
  supportTickets,
  referrals = [],
  bannedAccounts = [],
  onUpdateSettings,
  onSavePointPackages,
  onProcessTopUp,
  onProcessPaymentTransaction,
  onToggleMerchantVerified,
  onReviewMerchantVerification,
  onAdjustMerchantPoints,
  onBanAccount,
  onUnbanAccount,
  onResolveFlag,
  onSaveCategory,
  onSetCategoryAvailability,
  onSetSubCategoryAvailability,
  onToggleCategoryActive,
  onDeleteCategory,
  onRunAutoRefundSweep,
  onRefundSingleRequest,
  onRejectRefundCase,
  onCreateAdBanner,
  onUpdateAdBanner,
  onDeleteAdBanner,
  onToggleAdBanner,
  onCancelAdBanner,
  onResolveTicket,
  adPricingTiers,
  merchantAdBookings,
  onSaveAdPricingTiers,
  onConfirmMerchantAdPayment,
  onPublishMerchantAd,
  onRejectMerchantAd,
}) => {
  const [activeTab, setActiveTab] = useState<
    | 'payments'
    | 'payment_settings'
    | 'packages'
    | 'ads'
    | 'tickets'
    | 'tiers'
    | 'moderation'
    | 'merchants'
  >('payments');
  const [paymentSubView, setPaymentSubView] = useState<'topups' | 'transactions'>('topups');
  const [salesLedgerOpen, setSalesLedgerOpen] = useState(false);
  const [activeLedgerCard, setActiveLedgerCard] = useState<
    'completed' | 'incomplete' | 'auto_refund' | null
  >(null);
  const [salesVerifyQuery, setSalesVerifyQuery] = useState('');
  const [activeVerifiedRef, setActiveVerifiedRef] = useState<string | null>(null);
  const [salesVerifyError, setSalesVerifyError] = useState('');
  const [salesRefundSuccess, setSalesRefundSuccess] = useState('');
  const [ticketRoleFilter, setTicketRoleFilter] = useState<'all' | 'customer' | 'merchant'>('all');
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [refundBanner, setRefundBanner] = useState('');
  const [aiAuditResult, setAiAuditResult] = useState<Record<string, string>>({});

  // Dynamic Categories & Smart Questions Modal state
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [catFormId, setCatFormId] = useState<string | null>(null);
  const [catFormName, setCatFormName] = useState('');
  const [catFormDesc, setCatFormDesc] = useState('');
  const [catFormIcon, setCatFormIcon] = useState('Wrench');
  const [catFormImageUrl, setCatFormImageUrl] = useState('');
  const [catFormTier, setCatFormTier] = useState<RequestTier>('tier2');
  const [catFormPointCost, setCatFormPointCost] = useState('');
  const [catFormRequireVerified, setCatFormRequireVerified] = useState(false);
  const [catFormAvailabilityStatus, setCatFormAvailabilityStatus] =
    useState<CategoryAvailabilityStatus>('active');
  const [catFormQuestions, setCatFormQuestions] = useState<DraftCategoryQuestion[]>([]);
  const [catFormSubCategories, setCatFormSubCategories] = useState<SubCategoryConfig[]>([]);
  const [newSubCategoryName, setNewSubCategoryName] = useState('');
  const [newSubCategoryCost, setNewSubCategoryCost] = useState('');
  const [catFormError, setCatFormError] = useState('');
  const [catToast, setCatToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [catMerchantCityFilter, setCatMerchantCityFilter] = useState<string>('all');
  const [catMerchantDistrictFilter, setCatMerchantDistrictFilter] = useState<string>('all');
  const [expandedRegionStatsCatId, setExpandedRegionStatsCatId] = useState<string | null>(null);
  const [verificationFilter, setVerificationFilter] = useState<
    'pending' | 'verified' | 'rejected' | 'all'
  >('pending');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [verifyFeedback, setVerifyFeedback] = useState<
    Record<string, { type: 'error' | 'success'; text: string }>
  >({});
  const [verifyLightbox, setVerifyLightbox] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);

  // Point Packages Manager state
  const [draftPackages, setDraftPackages] = useState<EditablePackageRow[]>(() =>
    pointPackages.map(toEditablePackageRow)
  );
  const [pkgToast, setPkgToast] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgPoints, setNewPkgPoints] = useState('500');
  const [newPkgPrice, setNewPkgPrice] = useState('50');
  const [newPkgCurrency, setNewPkgCurrency] = useState<Currency>('USD');
  const [newPkgPerks, setNewPkgPerks] = useState('شارة موثق + أولوية تنبيهات');
  const [newPkgVerified, setNewPkgVerified] = useState(true);
  const [newPkgPriority, setNewPkgPriority] = useState(false);
  const [newPkgActive, setNewPkgActive] = useState(true);

  React.useEffect(() => {
    setDraftPackages(pointPackages.map(toEditablePackageRow));
  }, [pointPackages]);

  // Admin numeric settings string drafts (allow "" while editing, clamp strictly on onBlur)
  const safeNumberString = (val: unknown, fallback: number): string => {
    const n = Number(val);
    return String(Number.isFinite(n) && n > 0 ? n : fallback);
  };

  const [draftFxRate, setDraftFxRate] = useState(() =>
    safeNumberString(adminSettings.exchangeRateSypPerUsd, 14000)
  );
  const [draftTierCosts, setDraftTierCosts] = useState<Record<RequestTier, string>>(() => ({
    tier1: safeNumberString(adminSettings.tierCosts.tier1, 8),
    tier2: safeNumberString(adminSettings.tierCosts.tier2, 18),
    tier3: safeNumberString(adminSettings.tierCosts.tier3, 35),
  }));
  const [draftMaxBids, setDraftMaxBids] = useState(() =>
    safeNumberString(adminSettings.maxBidsPerRequest, 5)
  );
  const [draftMaxOpenRequests, setDraftMaxOpenRequests] = useState(() =>
    safeNumberString(
      adminSettings.maxOpenRequestsPerCustomer,
      DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER
    )
  );
  const [draftReferralReward, setDraftReferralReward] = useState(() =>
    safeNumberString(adminSettings.referralRewardPoints, DEFAULT_REFERRAL_REWARD_POINTS)
  );
  const [draftMaxVoiceSeconds, setDraftMaxVoiceSeconds] = useState(() =>
    safeNumberString(
      resolveMaxVoiceNoteSeconds(adminSettings),
      DEFAULT_MAX_VOICE_NOTE_SECONDS
    )
  );

  React.useEffect(() => {
    setDraftFxRate(safeNumberString(adminSettings.exchangeRateSypPerUsd, 14000));
  }, [adminSettings.exchangeRateSypPerUsd]);

  React.useEffect(() => {
    setDraftTierCosts({
      tier1: safeNumberString(adminSettings.tierCosts.tier1, 8),
      tier2: safeNumberString(adminSettings.tierCosts.tier2, 18),
      tier3: safeNumberString(adminSettings.tierCosts.tier3, 35),
    });
  }, [
    adminSettings.tierCosts.tier1,
    adminSettings.tierCosts.tier2,
    adminSettings.tierCosts.tier3,
  ]);

  React.useEffect(() => {
    setDraftMaxBids(safeNumberString(adminSettings.maxBidsPerRequest, 5));
  }, [adminSettings.maxBidsPerRequest]);

  React.useEffect(() => {
    setDraftMaxOpenRequests(
      safeNumberString(
        adminSettings.maxOpenRequestsPerCustomer,
        DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER
      )
    );
  }, [adminSettings.maxOpenRequestsPerCustomer]);

  React.useEffect(() => {
    setDraftReferralReward(
      safeNumberString(adminSettings.referralRewardPoints, DEFAULT_REFERRAL_REWARD_POINTS)
    );
  }, [adminSettings.referralRewardPoints]);

  React.useEffect(() => {
    setDraftMaxVoiceSeconds(
      safeNumberString(
        resolveMaxVoiceNoteSeconds(adminSettings),
        DEFAULT_MAX_VOICE_NOTE_SECONDS
      )
    );
  }, [adminSettings.maxVoiceNoteSeconds]);

  // Ad Banner Manager form state
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [adTitle, setAdTitle] = useState('');
  const [adDescription, setAdDescription] = useState('');
  const [adActionLabel, setAdActionLabel] = useState('');
  const [adTargetAudience, setAdTargetAudience] = useState<AdTargetAudience>('customers');
  const [adPlacement, setAdPlacement] = useState<AdBannerPlacement>('hero');
  const [adMerchantId, setAdMerchantId] = useState('');
  const [adMerchantName, setAdMerchantName] = useState('');
  const [adExpiresDate, setAdExpiresDate] = useState('');
  const [adMediaType, setAdMediaType] = useState<AdMediaType>('image');
  const [adImageUrl, setAdImageUrl] = useState(AD_IMAGE_PRESETS[0].imageUrl);
  const [adVideoUrl, setAdVideoUrl] = useState('');
  const [adActive, setAdActive] = useState(true);
  const [adFormFeedback, setAdFormFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [adListPlacementFilter, setAdListPlacementFilter] = useState<
    'all' | 'hero' | 'top_strip'
  >('all');

  // Paid Merchant Ad Pricing Tiers Editor state
  const [draftAdTiers, setDraftAdTiers] = useState<EditableAdTierRow[]>(() =>
    adPricingTiers.map(toEditableAdTierRow)
  );
  const [adTierToast, setAdTierToast] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [newAdTierName, setNewAdTierName] = useState('');
  const [newAdTierDays, setNewAdTierDays] = useState('14');
  const [newAdTierPrice, setNewAdTierPrice] = useState('45');
  const [newAdTierCurrency, setNewAdTierCurrency] = useState<Currency>('USD');
  const [newAdTierAudience, setNewAdTierAudience] = useState<AdTargetAudience>('customers');

  React.useEffect(() => {
    setDraftAdTiers(adPricingTiers.map(toEditableAdTierRow));
  }, [adPricingTiers]);

  const pendingMerchantAdsCount = merchantAdBookings.filter(
    (b) => b.status === 'pending_payment' || b.status === 'pending_review'
  ).length;

  // Instant Ban / Expel confirmation modal state
  const [banTarget, setBanTarget] = useState<{
    role: 'customer' | 'merchant';
    accountId: string;
    displayName: string;
    phone: string;
  } | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banModalError, setBanModalError] = useState('');
  const [banFeedbackMsg, setBanFeedbackMsg] = useState('');

  const handleOpenBanModal = (target: {
    role: 'customer' | 'merchant';
    accountId: string;
    displayName: string;
    phone: string;
  }) => {
    setBanTarget(target);
    setBanReason('');
    setBanModalError('');
  };

  const handleConfirmBanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    const cleanReason = banReason.trim();
    if (cleanReason.length < 4) {
      setBanModalError('يرجى كتابة سبب واضح للحظر والطرد (4 أحرف على الأقل) ليظهر في سجل المنصة.');
      return;
    }
    onBanAccount?.({
      role: banTarget.role,
      accountId: banTarget.accountId,
      displayName: banTarget.displayName,
      phone: banTarget.phone,
      reason: cleanReason,
    });
    setBanFeedbackMsg(
      `تم طرد وحظر حساب «${banTarget.displayName}» وإيقاف دخوله ومنع رقم هاتفه فوراً وإخفاء عروضه وطلباته النشطة.`
    );
    setBanTarget(null);
    setBanReason('');
    setBanModalError('');
  };

  const pendingTopUps = topUpRequests.filter((t) => t.status === 'pending');
  const activeRequestsCount = requests.filter((r) => r.status === 'open').length;

  const kpiAnalytics = React.useMemo(
    () =>
      computeAdminAnalytics({
        requests,
        quotes,
        merchants,
        topUpRequests,
        paymentTransactions,
        pointPackages,
        exchangeRateSypPerUsd: adminSettings.exchangeRateSypPerUsd,
      }),
    [
      requests,
      quotes,
      merchants,
      topUpRequests,
      paymentTransactions,
      pointPackages,
      adminSettings.exchangeRateSypPerUsd,
    ]
  );

  const salesSummary = React.useMemo(
    () => computeSalesLedgerSummary(requests, quotes, supportTickets),
    [requests, quotes, supportTickets]
  );

  const salesLists = React.useMemo(
    () => buildSalesLedgerLists(requests, quotes),
    [requests, quotes]
  );

  const verifiedCase = React.useMemo(
    () =>
      activeVerifiedRef
        ? lookupSalesVerificationCase(activeVerifiedRef, {
            requests,
            quotes,
            supportTickets,
          })
        : null,
    [activeVerifiedRef, requests, quotes, supportTickets]
  );

  // Expected vs Actual Performance Targets Editor state
  const savedTargets = React.useMemo(
    () => ({
      monthlyRequests:
        adminSettings.performanceTargets?.monthlyRequests ??
        DEFAULT_PERFORMANCE_TARGETS.monthlyRequests,
      activeMerchants:
        adminSettings.performanceTargets?.activeMerchants ??
        DEFAULT_PERFORMANCE_TARGETS.activeMerchants,
      pointsRevenueUsd:
        adminSettings.performanceTargets?.pointsRevenueUsd ??
        DEFAULT_PERFORMANCE_TARGETS.pointsRevenueUsd,
    }),
    [adminSettings.performanceTargets]
  );

  const [editingTargetsOpen, setEditingTargetsOpen] = useState(false);
  const [performanceViewMode, setPerformanceViewMode] = useState<'table' | 'chart'>('table');
  const [hoveredPerfMetricId, setHoveredPerfMetricId] = useState<string | null>(null);
  const [draftTargets, setDraftTargets] = useState<{
    monthlyRequests: string;
    activeMerchants: string;
    pointsRevenueUsd: string;
  }>(() => ({
    monthlyRequests: String(savedTargets.monthlyRequests),
    activeMerchants: String(savedTargets.activeMerchants),
    pointsRevenueUsd: String(savedTargets.pointsRevenueUsd),
  }));

  React.useEffect(() => {
    if (!editingTargetsOpen) {
      setDraftTargets({
        monthlyRequests: String(savedTargets.monthlyRequests),
        activeMerchants: String(savedTargets.activeMerchants),
        pointsRevenueUsd: String(savedTargets.pointsRevenueUsd),
      });
    }
  }, [savedTargets, editingTargetsOpen]);

  const effectivePerformanceTargets = React.useMemo(() => {
    if (!editingTargetsOpen) return savedTargets;

    const parseLivePositive = (raw: string, fallback: number, integer: boolean): number => {
      const cleaned = normalizeArabicDigits(raw).trim();
      if (!cleaned) return fallback;
      const num = Number(cleaned);
      if (!Number.isFinite(num) || num <= 0) return fallback;
      return integer ? Math.max(1, Math.round(num)) : Number(Math.max(1, num).toFixed(2));
    };

    return {
      monthlyRequests: parseLivePositive(
        draftTargets.monthlyRequests,
        savedTargets.monthlyRequests,
        true
      ),
      activeMerchants: parseLivePositive(
        draftTargets.activeMerchants,
        savedTargets.activeMerchants,
        true
      ),
      pointsRevenueUsd: parseLivePositive(
        draftTargets.pointsRevenueUsd,
        savedTargets.pointsRevenueUsd,
        false
      ),
    };
  }, [editingTargetsOpen, draftTargets, savedTargets]);

  const performanceRows = React.useMemo(
    () => computePerformanceComparison(kpiAnalytics, effectivePerformanceTargets),
    [kpiAnalytics, effectivePerformanceTargets]
  );

  const performanceChartYMax = React.useMemo(() => {
    const maxPct = Math.max(100, ...performanceRows.map((r) => r.achievementPercent));
    if (maxPct <= 100) return 120;
    return Math.ceil((maxPct + 15) / 20) * 20;
  }, [performanceRows]);

  const commitTargetFieldOnBlur = (
    field: 'monthlyRequests' | 'activeMerchants' | 'pointsRevenueUsd'
  ) => {
    const isInt = field !== 'pointsRevenueUsd';
    const fallback = savedTargets[field];
    const committed = commitNumericDraft(draftTargets[field], {
      fallback,
      min: 1,
      integer: isInt,
    });
    setDraftTargets((prev) => ({
      ...prev,
      [field]: String(committed),
    }));
    onUpdateSettings({
      performanceTargets: {
        ...savedTargets,
        [field]: committed,
      },
    });
  };

  const handleSaveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const nextTargets = {
      monthlyRequests: commitNumericDraft(draftTargets.monthlyRequests, {
        fallback: savedTargets.monthlyRequests,
        min: 1,
        integer: true,
      }),
      activeMerchants: commitNumericDraft(draftTargets.activeMerchants, {
        fallback: savedTargets.activeMerchants,
        min: 1,
        integer: true,
      }),
      pointsRevenueUsd: commitNumericDraft(draftTargets.pointsRevenueUsd, {
        fallback: savedTargets.pointsRevenueUsd,
        min: 1,
        integer: false,
      }),
    };
    onUpdateSettings({ performanceTargets: nextTargets });
    setDraftTargets({
      monthlyRequests: String(nextTargets.monthlyRequests),
      activeMerchants: String(nextTargets.activeMerchants),
      pointsRevenueUsd: String(nextTargets.pointsRevenueUsd),
    });
    setEditingTargetsOpen(false);
  };

  const handleResetDefaultTargets = () => {
    onUpdateSettings({ performanceTargets: { ...DEFAULT_PERFORMANCE_TARGETS } });
    setDraftTargets({
      monthlyRequests: String(DEFAULT_PERFORMANCE_TARGETS.monthlyRequests),
      activeMerchants: String(DEFAULT_PERFORMANCE_TARGETS.activeMerchants),
      pointsRevenueUsd: String(DEFAULT_PERFORMANCE_TARGETS.pointsRevenueUsd),
    });
  };

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateSettings({ shamCashCustomQrDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const openAddCategoryModal = () => {
    setCatFormId(null);
    setCatFormName('');
    setCatFormDesc('');
    setCatFormIcon('Wrench');
    setCatFormImageUrl('');
    setCatFormTier('tier2');
    setCatFormPointCost('');
    setCatFormRequireVerified(false);
    setCatFormAvailabilityStatus('active');
    setCatFormQuestions([
      {
        id: `q_${Date.now()}_1`,
        label: '',
        optionsCsv: '',
      },
    ]);
    setCatFormSubCategories([]);
    setNewSubCategoryName('');
    setNewSubCategoryCost('');
    setCatFormError('');
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: CategoryConfig) => {
    setCatFormId(cat.id);
    setCatFormName(cat.name);
    setCatFormDesc(cat.description);
    setCatFormIcon(cat.iconName || 'Wrench');
    setCatFormImageUrl(cat.imageUrl ?? '');
    setCatFormTier(cat.defaultTier);
    setCatFormPointCost(cat.defaultPointCost ? String(cat.defaultPointCost) : '');
    setCatFormRequireVerified(Boolean(cat.requireVerifiedMerchant));
    setCatFormAvailabilityStatus(resolveAvailabilityStatus(cat));
    setCatFormQuestions(
      cat.questions.length > 0
        ? cat.questions.slice(0, 3).map((q) => ({
            id: q.id,
            label: q.label,
            optionsCsv: q.options.join('، '),
          }))
        : [
            {
              id: `${cat.id}_q1`,
              label: '',
              optionsCsv: '',
            },
          ]
    );
    setCatFormSubCategories(
      (cat.subCategories ?? []).map((sub) => {
        const status = resolveAvailabilityStatus(sub);
        return {
          ...sub,
          availabilityStatus: status,
          active: status !== 'hidden',
        };
      })
    );
    setNewSubCategoryName('');
    setNewSubCategoryCost('');
    setCatFormError('');
    setCategoryModalOpen(true);
  };

  const handleCategoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCatFormError('');
    const res = await readImageFileAsDataUrl(file, 800);
    if (res.error || !res.dataUrl) {
      setCatFormError(res.error || 'تعذر قراءة صورة التصنيف.');
      return;
    }
    setCatFormImageUrl(res.dataUrl);
  };

  const handleAddDraftQuestion = () => {
    if (catFormQuestions.length >= 3) return;
    setCatFormQuestions((prev) => [
      ...prev,
      {
        id: `q_${Date.now()}_${prev.length + 1}`,
        label: '',
        optionsCsv: '',
      },
    ]);
  };

  const handleRemoveDraftQuestion = (qId: string) => {
    if (catFormQuestions.length <= 1) return;
    setCatFormQuestions((prev) => prev.filter((q) => q.id !== qId));
  };

  const handleUpdateDraftQuestion = (
    qId: string,
    partial: Partial<DraftCategoryQuestion>
  ) => {
    setCatFormQuestions((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, ...partial } : q))
    );
  };

  const handleAddSubCategory = () => {
    const trimmed = newSubCategoryName.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;
    if (
      catFormSubCategories.some(
        (sub) => sub.name.trim().replace(/\s+/g, ' ').toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCatFormError('هذا التخصص الفرعي مضاف بالفعل ضمن هذا التصنيف (يُمنع التكرار).');
      return;
    }
    const parsedSubCost = newSubCategoryCost.trim()
      ? Math.round(Number(newSubCategoryCost.trim()))
      : undefined;
    if (
      parsedSubCost !== undefined &&
      (!Number.isFinite(parsedSubCost) || parsedSubCost < 1 || parsedSubCost > 500)
    ) {
      setCatFormError('نقاط التخصص الفرعي يجب أن تكون بين 1 و 500 نقطة.');
      return;
    }
    setCatFormError('');
    setCatFormSubCategories((prev) => [
      ...prev,
      {
        id: `sub_${Date.now()}_${prev.length + 1}`,
        name: trimmed,
        active: true,
        availabilityStatus: 'active',
        defaultPointCost: parsedSubCost,
      },
    ]);
    setNewSubCategoryName('');
    setNewSubCategoryCost('');
  };

  const handleUpdateSubCategoryName = (subId: string, name: string) => {
    setCatFormSubCategories((prev) =>
      prev.map((sub) => (sub.id === subId ? { ...sub, name } : sub))
    );
  };

  const handleUpdateSubCategoryPointCost = (subId: string, rawVal: string) => {
    const trimmed = rawVal.trim();
    const parsed = trimmed === '' ? undefined : Number(trimmed);
    setCatFormSubCategories((prev) =>
      prev.map((sub) => {
        if (sub.id !== subId) return sub;
        if (parsed === undefined) {
          return { ...sub, defaultPointCost: undefined };
        }
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return sub;
        }
        return { ...sub, defaultPointCost: Math.min(500, Math.round(parsed)) };
      })
    );
  };

  const handleChangeSubCategoryAvailability = (
    subId: string,
    status: CategoryAvailabilityStatus
  ) => {
    setCatFormSubCategories((prev) =>
      prev.map((sub) =>
        sub.id === subId
          ? { ...sub, availabilityStatus: status, active: status !== 'hidden' }
          : sub
      )
    );
  };

  const handleRemoveSubCategory = (subId: string) => {
    setCatFormSubCategories((prev) => prev.filter((sub) => sub.id !== subId));
  };

  const applyCategoryAvailability = (
    cat: CategoryConfig,
    status: CategoryAvailabilityStatus
  ) => {
    if (onSetCategoryAvailability) {
      onSetCategoryAvailability(cat.id, status);
    } else if (status === 'hidden' || resolveAvailabilityStatus(cat) === 'hidden') {
      onToggleCategoryActive(cat.id);
    } else {
      onSaveCategory({
        ...cat,
        availabilityStatus: status,
        active: true,
      });
    }
    const text =
      status === 'active'
        ? `تم تفعيل التصنيف "${cat.name}" للجميع (الزبائن والتجار).`
        : status === 'preparing_for_customer'
          ? `تم وضع التصنيف "${cat.name}" في حالة "قيد التجهيز للزبون" — متاح لتسجيل التجار فقط ومقفل للزبائن.`
          : `تم إخفاء التصنيف "${cat.name}" من واجهتي الزبائن والتجار.`;
    setCatToast({ type: 'success', text });
  };

  const applySubCategoryAvailability = (
    cat: CategoryConfig,
    sub: SubCategoryConfig,
    status: CategoryAvailabilityStatus
  ) => {
    if (onSetSubCategoryAvailability) {
      onSetSubCategoryAvailability(cat.id, sub.id, status);
    } else {
      onSaveCategory({
        ...cat,
        subCategories: (cat.subCategories ?? []).map((item) =>
          item.id === sub.id
            ? { ...item, availabilityStatus: status, active: status !== 'hidden' }
            : item
        ),
      });
    }
    const text =
      status === 'active'
        ? `تم تفعيل التخصص "${sub.name}" في قسم ${cat.name} للزبائن والتجار.`
        : status === 'preparing_for_customer'
          ? `تم وضع التخصص "${sub.name}" في حالة "قيد التجهيز للزبون" — متاح للتجار فقط ومقفل للزبائن.`
          : `تم إخفاء التخصص "${sub.name}" من واجهتي الزبائن والتجار.`;
    setCatToast({ type: 'success', text });
  };

  const handleSubmitCategoryForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = catFormName.trim();
    if (!trimmedName) {
      setCatFormError('يرجى إدخال اسم التصنيف.');
      return;
    }

    const parsedCostNum = catFormPointCost.trim() ? Number(catFormPointCost.trim()) : undefined;
    if (
      parsedCostNum !== undefined &&
      (!Number.isFinite(parsedCostNum) || parsedCostNum < 1)
    ) {
      setCatFormError('تكلفة النقاط الافتراضية يجب أن تكون رقماً صحيحاً (1 نقطة فأكثر).');
      return;
    }

    const validQuestions = catFormQuestions
      .slice(0, 3)
      .filter((q) => q.label.trim().length > 0)
      .map((q, idx) => ({
        id: q.id || `q_${Date.now()}_${idx + 1}`,
        label: q.label.trim(),
        options: parseCategoryOptionsCsv(q.optionsCsv),
      }));

    if (validQuestions.length === 0) {
      setCatFormError('يرجى إدخال سؤال ذكي واحد على الأقل مع خياراته.');
      return;
    }

    const missingOptions = validQuestions.find((q) => q.options.length === 0);
    if (missingOptions) {
      setCatFormError(
        `يرجى إضافة خيارات سريعة (مفصولة بفاصلة) للسؤال: "${missingOptions.label}"`
      );
      return;
    }

    const cleanSubCategories: SubCategoryConfig[] = catFormSubCategories
      .map((sub) => {
        const subStatus = resolveAvailabilityStatus(sub);
        return {
          id: sub.id,
          name: sub.name.trim(),
          active: subStatus !== 'hidden',
          availabilityStatus: subStatus,
          defaultPointCost:
            typeof sub.defaultPointCost === 'number' && sub.defaultPointCost > 0
              ? Math.round(sub.defaultPointCost)
              : undefined,
        };
      })
      .filter((sub) => sub.name.length > 0);

    const targetId = catFormId ?? `cat_${Date.now()}`;
    const builtCategory: CategoryConfig = {
      id: targetId,
      name: trimmedName,
      description: catFormDesc.trim() || 'خدمات وعروض أسعار متخصصة',
      iconName: catFormIcon,
      imageUrl: catFormImageUrl.trim() || undefined,
      defaultTier: catFormTier,
      defaultPointCost: parsedCostNum ? Math.round(parsedCostNum) : undefined,
      requireVerifiedMerchant: catFormRequireVerified,
      active: catFormAvailabilityStatus !== 'hidden',
      availabilityStatus: catFormAvailabilityStatus,
      subCategories: cleanSubCategories,
      questions: validQuestions.map((q, idx) => ({
        id: catFormId ? q.id : `${targetId}_q${idx + 1}`,
        label: q.label,
        options: q.options,
      })),
    };

    onSaveCategory(builtCategory);
    setCategoryModalOpen(false);
    setCatToast({
      type: 'success',
      text: catFormId
        ? `تم تحديث التصنيف "${trimmedName}" (${getAvailabilityStatusLabel(catFormAvailabilityStatus)}) وتحديثه فوراً.`
        : `تمت إضافة التصنيف "${trimmedName}" (${getAvailabilityStatusLabel(catFormAvailabilityStatus)}) وتفعيله فوراً.`,
    });
  };

  const handleRunAiAudit = async (flag: FlaggedAlert) => {
    try {
      const res = await fetch('/api/ai/flag-anomaly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snippet: flag.snippet, contextType: flag.type }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiAuditResult((prev) => ({
          ...prev,
          [flag.id]: data.error || 'تعذر الفحص بالذكاء الاصطناعي.',
        }));
        return;
      }
      setAiAuditResult((prev) => ({
        ...prev,
        [flag.id]: `${data.isSuspicious ? 'مخالفة مؤكدة' : 'سليم'}: ${data.reason}`,
      }));
    } catch {
      setAiAuditResult((prev) => ({
        ...prev,
        [flag.id]: 'تعذر الاتصال بخدمة الذكاء الاصطناعي.',
      }));
    }
  };

  const resetAdForm = () => {
    setEditingAdId(null);
    setAdTitle('');
    setAdDescription('');
    setAdActionLabel('');
    setAdTargetAudience('customers');
    setAdPlacement('hero');
    setAdMerchantId('');
    setAdMerchantName('');
    setAdExpiresDate('');
    setAdMediaType('image');
    setAdImageUrl(AD_IMAGE_PRESETS[0].imageUrl);
    setAdVideoUrl('');
    setAdActive(true);
  };

  const handleAdImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeCheck = validateAdImageFileSize(file.size);
    if (!sizeCheck.valid) {
      setAdFormFeedback({
        type: 'error',
        text: sizeCheck.error ?? 'حجم الصورة غير مناسب.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAdMediaType('image');
        setAdImageUrl(reader.result);
        setAdFormFeedback(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAdVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateAdVideoFile(file);
    if (!check.valid) {
      setAdFormFeedback({
        type: 'error',
        text: check.error ?? 'ملف الفيديو غير صالح.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAdMediaType('video');
        setAdVideoUrl(reader.result);
        setAdFormFeedback(null);
      }
    };
    reader.onerror = () => {
      setAdFormFeedback({
        type: 'error',
        text: 'تعذر قراءة ملف الفيديو. جرّب ملفاً أصغر أو استخدم رابط MP4 / WebM مباشر.',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAdBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim() || !adDescription.trim()) {
      setAdFormFeedback({
        type: 'error',
        text: 'يرجى إدخال عنوان الإعلان والنص الترويجي.',
      });
      return;
    }

    if (adMediaType === 'video') {
      if (!adVideoUrl.trim() || !isValidAdVideoUrlInput(adVideoUrl)) {
        setAdFormFeedback({
          type: 'error',
          text: 'يرجى رفع ملف فيديو (MP4 أو WebM) أو إدخال رابط فيديو مباشر صالح.',
        });
        return;
      }
    }

    const selectedMerchant = merchants.find((m) => m.id === adMerchantId);
    const resolvedMerchantName =
      adMerchantName.trim() || selectedMerchant?.shopName || undefined;

    if ((adPlacement === 'hero' || adPlacement === 'both') && !adMerchantId && !resolvedMerchantName) {
      setAdFormFeedback({
        type: 'error',
        text: 'يرجى اختيار التاجر المعلن المرتبط بإعلان البانر الرئيسي.',
      });
      return;
    }

    const resolvedExpiresAt = adExpiresDate.trim()
      ? `${adExpiresDate.trim()}T23:59:59.999Z`
      : undefined;

    const payload: Omit<AdBanner, 'id' | 'createdAt'> = {
      title: adTitle.trim(),
      description: adDescription.trim(),
      actionLabel: adActionLabel.trim() || 'اطلب عرض سعر مباشر',
      targetAudience: adPlacement === 'hero' ? 'customers' : adTargetAudience,
      placement: adPlacement,
      merchantId: adMerchantId || selectedMerchant?.id || undefined,
      merchantName: resolvedMerchantName,
      expiresAt: resolvedExpiresAt,
      mediaType: adMediaType,
      imageUrl: adMediaType === 'image' ? adImageUrl.trim() : adImageUrl.trim(),
      videoUrl: adMediaType === 'video' ? adVideoUrl.trim() : undefined,
      active: adActive,
      cancelled: adActive ? false : undefined,
    };

    if (editingAdId) {
      onUpdateAdBanner(editingAdId, payload);
      setAdFormFeedback({
        type: 'success',
        text: 'تم تحديث الإعلان بنجاح وسيظهر مباشرة مع زر طلب التسعيرة الخاص داخل التطبيق.',
      });
    } else {
      onCreateAdBanner(payload);
      setAdFormFeedback({
        type: 'success',
        text: 'تم نشر الإعلان الجديد بنجاح مع ربطه بطلب التسعيرة المباشر للتاجر داخل التطبيق.',
      });
    }
    resetAdForm();
  };

  const handleStartEditAd = (ad: AdBanner) => {
    const resolvedMedia = resolveAdBannerMedia(ad);
    setEditingAdId(ad.id);
    setAdTitle(ad.title);
    setAdDescription(ad.description);
    setAdActionLabel(ad.actionLabel ?? '');
    setAdTargetAudience(ad.targetAudience);
    setAdPlacement(ad.placement ?? 'top_strip');
    const matchedMerch =
      (ad.merchantId ? merchants.find((m) => m.id === ad.merchantId) : undefined) ??
      (ad.merchantName
        ? merchants.find(
            (m) => m.shopName.trim().toLowerCase() === ad.merchantName!.trim().toLowerCase()
          )
        : undefined);
    setAdMerchantId(matchedMerch?.id ?? ad.merchantId ?? '');
    setAdMerchantName(ad.merchantName ?? matchedMerch?.shopName ?? '');
    setAdExpiresDate(ad.expiresAt ? ad.expiresAt.slice(0, 10) : '');
    setAdMediaType(resolvedMedia.mediaType);
    setAdImageUrl(
      resolvedMedia.mediaType === 'image'
        ? resolvedMedia.mediaUrl || AD_IMAGE_PRESETS[0].imageUrl
        : resolvedMedia.posterImageUrl || AD_IMAGE_PRESETS[0].imageUrl
    );
    setAdVideoUrl(resolvedMedia.mediaType === 'video' ? resolvedMedia.mediaUrl : '');
    setAdActive(ad.active);
    setAdFormFeedback(null);
  };

  const commitFxRateDraft = (): number => {
    const committed = commitNumericDraft(draftFxRate, {
      fallback: 14000,
      min: 1000,
      integer: true,
    });
    setDraftFxRate(String(committed));
    if (committed !== adminSettings.exchangeRateSypPerUsd) {
      onUpdateSettings({ exchangeRateSypPerUsd: committed });
    }
    return committed;
  };

  const commitTierCostDraft = (tierId: RequestTier) => {
    const committed = commitNumericDraft(draftTierCosts[tierId] ?? '', {
      fallback: 1,
      min: 1,
      max: 200,
      integer: true,
    });
    setDraftTierCosts((prev) => ({ ...prev, [tierId]: String(committed) }));
    if (committed !== adminSettings.tierCosts[tierId]) {
      onUpdateSettings({
        tierCosts: {
          ...adminSettings.tierCosts,
          [tierId]: committed,
        },
      });
    }
  };

  const commitMaxBidsDraft = () => {
    const committed = commitNumericDraft(draftMaxBids, {
      fallback: 5,
      min: 2,
      max: 15,
      integer: true,
    });
    setDraftMaxBids(String(committed));
    if (committed !== adminSettings.maxBidsPerRequest) {
      onUpdateSettings({ maxBidsPerRequest: committed });
    }
  };

  const commitMaxOpenRequestsDraft = () => {
    const committed = commitNumericDraft(draftMaxOpenRequests, {
      fallback: DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER,
      min: 1,
      max: 20,
      integer: true,
    });
    setDraftMaxOpenRequests(String(committed));
    if (committed !== adminSettings.maxOpenRequestsPerCustomer) {
      onUpdateSettings({ maxOpenRequestsPerCustomer: committed });
    }
  };

  const commitMaxVoiceSecondsDraft = () => {
    const committed = commitNumericDraft(draftMaxVoiceSeconds, {
      fallback: DEFAULT_MAX_VOICE_NOTE_SECONDS,
      min: MIN_VOICE_NOTE_SECONDS,
      max: MAX_VOICE_NOTE_SECONDS,
      integer: true,
    });
    setDraftMaxVoiceSeconds(String(committed));
    if (committed !== resolveMaxVoiceNoteSeconds(adminSettings)) {
      onUpdateSettings({ maxVoiceNoteSeconds: committed });
    }
  };

  const buildAdTiersFromDraft = (rows: EditableAdTierRow[]): AdPricingTier[] | null => {
    const built: AdPricingTier[] = [];
    for (const t of rows) {
      const name = t.name.trim();
      const days = Math.round(Number(t.durationDays));
      const priceVal = Number(t.priceAmount);
      if (
        !name ||
        !t.durationDays.trim() ||
        !t.priceAmount.trim() ||
        !Number.isFinite(days) ||
        days < 1 ||
        !Number.isFinite(priceVal) ||
        priceVal <= 0
      ) {
        return null;
      }
      built.push({
        id: t.id,
        name,
        durationDays: days,
        priceAmount: priceVal,
        currency: t.currency,
        targetAudience: t.targetAudience,
        active: t.active,
      });
    }
    return built;
  };

  const handleSaveAdTiers = () => {
    const cleaned = buildAdTiersFromDraft(draftAdTiers);
    if (!cleaned) {
      setAdTierToast({
        type: 'error',
        text: 'يرجى التأكد من صحة اسم الباقة وعدد الأيام (1 فأكثر) والسعر في جميع الباقات.',
      });
      return;
    }
    setDraftAdTiers(cleaned.map(toEditableAdTierRow));
    onSaveAdPricingTiers(cleaned);
    setAdTierToast({
      type: 'success',
      text: 'تم حفظ أسعار وباقات الإعلانات المأجورة بنجاح وتحديثها في واجهة التجار فوراً.',
    });
  };

  const handleAddAdTier = (e: React.FormEvent) => {
    e.preventDefault();
    const existingCleaned = buildAdTiersFromDraft(draftAdTiers);
    if (!existingCleaned) {
      setAdTierToast({
        type: 'error',
        text: 'يرجى تصحيح القيم غير الصالحة في الباقات الإعلانية الحالية أولاً.',
      });
      return;
    }

    const days = Math.round(Number(newAdTierDays));
    const price = Number(newAdTierPrice);
    if (
      !newAdTierName.trim() ||
      !newAdTierDays.trim() ||
      !newAdTierPrice.trim() ||
      !Number.isFinite(days) ||
      days < 1 ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      setAdTierToast({
        type: 'error',
        text: 'يرجى إدخال اسم الباقة والمدة والسعر بشكل صحيح.',
      });
      return;
    }
    const newTier: AdPricingTier = {
      id: `ad_tier_${Date.now()}`,
      name: newAdTierName.trim(),
      durationDays: days,
      priceAmount: price,
      currency: newAdTierCurrency,
      targetAudience: newAdTierAudience,
      active: true,
    };
    const next = [...existingCleaned, newTier];
    setDraftAdTiers(next.map(toEditableAdTierRow));
    onSaveAdPricingTiers(next);
    setNewAdTierName('');
    setAdTierToast({
      type: 'success',
      text: `تمت إضافة الباقة الإعلانية "${newTier.name}" بنجاح.`,
    });
  };

  const buildPackagesFromDraft = (
    rows: EditablePackageRow[],
    exchangeRateSypPerUsd: number
  ): PointPackage[] | null => {
    const built: PointPackage[] = [];
    for (const row of rows) {
      const name = row.name.trim();
      const points = Math.round(Number(row.points));
      const priceVal = Number(row.priceAmount);
      if (
        !name ||
        !row.points.trim() ||
        !row.priceAmount.trim() ||
        !Number.isFinite(points) ||
        points < 1 ||
        !Number.isFinite(priceVal) ||
        priceVal <= 0
      ) {
        return null;
      }
      const amounts = resolvePackageAmounts(
        priceVal,
        row.currency,
        exchangeRateSypPerUsd
      );
      built.push({
        id: row.id,
        name,
        points,
        ...amounts,
        active: row.active,
        perks: row.perks.trim() || 'رصيد نقاط لتقديم عروض الأسعار',
        grantsVerifiedBadge: row.grantsVerifiedBadge,
        priorityAlerts: row.priorityAlerts,
      });
    }
    return built;
  };

  const handleSaveAllPackages = () => {
    const effectiveRate = commitFxRateDraft();
    const built = buildPackagesFromDraft(draftPackages, effectiveRate);
    if (!built) {
      setPkgToast({
        type: 'error',
        text: 'يرجى التأكد من صحة اسم الباقة وعدد النقاط (1 فأكثر) والسعر في جميع الصفوف.',
      });
      return;
    }
    onSavePointPackages(built);
    setPkgToast({
      type: 'success',
      text: 'تم حفظ تحديثات باقات النقاط والأسعار بنجاح وتحديث واجهة التجار وبوابة شام كاش فوراً.',
    });
  };

  const handleAddNewPackage = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveRate = commitFxRateDraft();
    const name = newPkgName.trim();
    const points = Math.round(Number(newPkgPoints));
    const priceVal = Number(newPkgPrice);
    if (
      !name ||
      !newPkgPoints.trim() ||
      !newPkgPrice.trim() ||
      !Number.isFinite(points) ||
      points < 1 ||
      !Number.isFinite(priceVal) ||
      priceVal <= 0
    ) {
      setPkgToast({
        type: 'error',
        text: 'يرجى إدخال اسم الباقة وعدد النقاط والسعر بشكل صحيح قبل الإضافة.',
      });
      return;
    }

    const existingBuilt = buildPackagesFromDraft(draftPackages, effectiveRate);
    if (!existingBuilt) {
      setPkgToast({
        type: 'error',
        text: 'يرجى تصحيح القيم غير الصالحة في الباقات الحالية أولاً.',
      });
      return;
    }

    const amounts = resolvePackageAmounts(
      priceVal,
      newPkgCurrency,
      effectiveRate
    );
    const createdPkg: PointPackage = {
      id: `pkg_${Date.now()}`,
      name,
      points,
      ...amounts,
      active: newPkgActive,
      perks: newPkgPerks.trim() || 'رصيد نقاط لتقديم عروض الأسعار',
      grantsVerifiedBadge: newPkgVerified,
      priorityAlerts: newPkgPriority,
    };

    const nextAll = [...existingBuilt, createdPkg];
    onSavePointPackages(nextAll);
    setDraftPackages(nextAll.map(toEditablePackageRow));
    setNewPkgName('');
    setNewPkgPoints('500');
    setNewPkgPrice(newPkgCurrency === 'SYP' ? '700000' : '50');
    setPkgToast({
      type: 'success',
      text: `تمت إضافة الباقة "${name}" وحفظها وتفعيلها لمتجر التجار وبوابة شام كاش بنجاح.`,
    });
  };

  const handleUpdateDraftRow = (
    pkgId: string,
    partial: Partial<EditablePackageRow>
  ) => {
    setDraftPackages((prev) =>
      prev.map((row) => {
        if (row.id !== pkgId) return row;
        const nextRow = { ...row, ...partial };
        // Convert displayed amount cleanly if admin switches USD <-> SYP inline
        if (partial.currency && partial.currency !== row.currency) {
          const currentNum = Number(row.priceAmount);
          const rate = adminSettings.exchangeRateSypPerUsd || 14000;
          if (Number.isFinite(currentNum) && currentNum > 0) {
            nextRow.priceAmount =
              partial.currency === 'SYP'
                ? String(Math.round(currentNum * rate))
                : String(Number((currentNum / rate).toFixed(2)));
          }
        }
        return nextRow;
      })
    );
  };

  const handleVerifySalesCaseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSalesRefundSuccess('');
    const trimmed = salesVerifyQuery.trim();
    if (!trimmed) {
      setSalesVerifyError('أدخل رقم الطلب أو المرجع المراد التحقق منه.');
      setActiveVerifiedRef(null);
      return;
    }
    const found = lookupSalesVerificationCase(trimmed, {
      requests,
      quotes,
      supportTickets,
    });
    if (!found) {
      setSalesVerifyError('لم يتم العثور على حالة مطابقة لهذا المعرّف.');
      setActiveVerifiedRef(null);
      return;
    }
    setSalesVerifyError('');
    setActiveVerifiedRef(trimmed);
  };

  const handleInspectRefundCaseId = (caseId: string) => {
    setSalesRefundSuccess('');
    setSalesVerifyError('');
    setSalesVerifyQuery(caseId);
    setActiveVerifiedRef(caseId);
  };

  const handleToggleLedgerCard = (card: 'completed' | 'incomplete' | 'auto_refund') => {
    setSalesVerifyError('');
    setActiveLedgerCard((prev) => (prev === card ? null : card));
  };

  const handleTriggerRefundApprove = (
    requestId: string,
    refundablePoints: number,
    ticketId?: string
  ) => {
    if (!onRefundSingleRequest) return;
    const refunded = onRefundSingleRequest(requestId, ticketId);
    if (refunded) {
      setSalesVerifyError('');
      setSalesRefundSuccess(
        `تم التدخل الاستثنائي وإرجاع ${refundablePoints} نقطة اعتماد للطلب #${requestId} (مع بقاء 1 نقطة رسوم الدخول غير مستردة).`
      );
    }
  };

  const handleTriggerRefundReject = (payload: {
    requestId?: string;
    ticketId?: string;
    displayId: string;
  }) => {
    if (!onRejectRefundCase) return;
    const rejected = onRejectRefundCase({
      requestId: payload.requestId,
      ticketId: payload.ticketId,
    });
    if (rejected) {
      setSalesVerifyError('');
      setSalesRefundSuccess(
        `تم إغلاق الحالة الاستثنائية #${payload.displayId} وفق سياسة النقاط.`
      );
    }
  };

  if (salesLedgerOpen) {
    return (
      <div className="space-y-6" data-testid="admin-sales-ledger-page">
        {/* Top Bar of Standalone Sales Ledger View */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">سجل البيعات</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              عرض افتراضي مختصر بالأرقام فقط · اضغط على أي بطاقة لعرض الحالات المرتبطة بها عند الحاجة
            </p>
          </div>

          <button
            type="button"
            data-testid="sales-ledger-back-btn"
            onClick={() => {
              setSalesLedgerOpen(false);
              setActiveLedgerCard(null);
              setActiveVerifiedRef(null);
              setSalesVerifyQuery('');
              setSalesVerifyError('');
              setSalesRefundSuccess('');
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>العودة إلى الإعدادات</span>
          </button>
        </div>

        {/* Clickable Count-Only Summary Cards */}
        <section
          aria-label="إحصائيات سجل البيعات المختصرة"
          data-testid="sales-ledger-counts-only"
          className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <button
            type="button"
            data-testid="sales-card-completed"
            aria-pressed={activeLedgerCard === 'completed'}
            onClick={() => handleToggleLedgerCard('completed')}
            className={`group flex flex-col justify-between rounded-2xl border p-5 text-right shadow-xs transition-all cursor-pointer ${
              activeLedgerCard === 'completed'
                ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-sm'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">عدد البيعات التامة</span>
              {activeLedgerCard === 'completed' ? (
                <ChevronUp className="h-4 w-4 text-emerald-700 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
              )}
            </div>
            <div
              data-testid="sales-completed-count"
              className="mt-2 font-mono-tabular text-3xl font-extrabold text-emerald-700"
            >
              {salesSummary.completedSalesCount.toLocaleString('en-US')}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                نسبة الإتمام:{' '}
                <strong className="font-mono-tabular text-slate-700">
                  {salesSummary.completionRate}%
                </strong>{' '}
                · من أصل {salesSummary.totalDealsCount.toLocaleString('en-US')}
              </span>
              <span className="font-semibold text-emerald-700 shrink-0">
                {activeLedgerCard === 'completed' ? 'إخفاء' : 'عرض القائمة'}
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="sales-card-incomplete"
            aria-pressed={activeLedgerCard === 'incomplete'}
            onClick={() => handleToggleLedgerCard('incomplete')}
            className={`group flex flex-col justify-between rounded-2xl border p-5 text-right shadow-xs transition-all cursor-pointer ${
              activeLedgerCard === 'incomplete'
                ? 'border-slate-800 bg-slate-50/80 ring-2 ring-slate-800/15'
                : 'border-slate-200 bg-white hover:border-slate-400 hover:shadow-sm'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">عدد البيعات غير التامة</span>
              {activeLedgerCard === 'incomplete' ? (
                <ChevronUp className="h-4 w-4 text-slate-800 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-slate-700 shrink-0" />
              )}
            </div>
            <div
              data-testid="sales-incomplete-count"
              className="mt-2 font-mono-tabular text-3xl font-extrabold text-slate-900"
            >
              {salesSummary.incompleteSalesCount.toLocaleString('en-US')}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                جارية:{' '}
                <strong className="font-mono-tabular text-slate-700">
                  {salesSummary.openIncompleteCount}
                </strong>{' '}
                · منتهية/مستردة:{' '}
                <strong className="font-mono-tabular text-slate-700">
                  {salesSummary.expiredOrRefundedCount}
                </strong>
              </span>
              <span className="font-semibold text-slate-700 shrink-0">
                {activeLedgerCard === 'incomplete' ? 'إخفاء' : 'عرض الحالات'}
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="sales-card-auto-refund"
            aria-pressed={activeLedgerCard === 'auto_refund'}
            onClick={() => handleToggleLedgerCard('auto_refund')}
            className={`group flex flex-col justify-between rounded-2xl border p-5 text-right shadow-xs transition-all cursor-pointer ${
              activeLedgerCard === 'auto_refund'
                ? 'border-amber-500 bg-amber-50/50 ring-2 ring-amber-500/20'
                : 'border-slate-200 bg-white hover:border-amber-300 hover:shadow-sm'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">
                نسبة الاسترداد التلقائي (24 ساعة)
              </span>
              {activeLedgerCard === 'auto_refund' ? (
                <ChevronUp className="h-4 w-4 text-amber-700 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
              )}
            </div>
            <div
              data-testid="sales-auto-refund-rate"
              className="mt-2 font-mono-tabular text-3xl font-extrabold text-amber-600"
            >
              {salesSummary.autoRefund24hRate}%
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                <strong className="font-mono-tabular text-slate-700">
                  {salesSummary.autoRefund24hCount}
                </strong>{' '}
                حالة خلال 24 ساعة · 1 نقطة الدخول ثابتة
              </span>
              <span className="font-semibold text-amber-700 shrink-0">
                {activeLedgerCard === 'auto_refund' ? 'إخفاء' : 'عرض الحالات'}
              </span>
            </div>
          </button>
        </section>

        {salesVerifyError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
          >
            {salesVerifyError}
          </div>
        )}

        {salesRefundSuccess && (
          <div
            role="status"
            data-testid="sales-refund-success-msg"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900"
          >
            {salesRefundSuccess}
          </div>
        )}

        {/* Drill-Down List Revealed ONLY When a Card is Clicked */}
        {activeLedgerCard === 'completed' && (
          <section
            data-testid="sales-ledger-list-completed"
            className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  قائمة البيعات التامة ({salesLists.completedItems.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  الطلبات المكتملة التي تم قبول عرض التاجر فيها · اضغط "فتح التفاصيل" عند الحاجة
                </p>
              </div>
              <button
                type="button"
                data-testid="sales-close-list-btn"
                onClick={() => setActiveLedgerCard(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                <span>إغلاق القائمة</span>
              </button>
            </div>

            {salesLists.completedItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                لا توجد بيعات تامة مسجلة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {salesLists.completedItems.map((item) => (
                  <div
                    key={item.requestId}
                    data-testid={`sales-completed-item-${item.requestId}`}
                    className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-700"
                        >
                          #{item.requestId}
                        </span>
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {item.statusLabel}
                        </span>
                        {item.acceptedPriceLabel && (
                          <span className="font-mono-tabular text-xs font-bold text-slate-800">
                            {item.acceptedPriceLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">{item.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.categoryName} ·{' '}
                        {item.quotesCount === 1 ? 'عرض واحد' : `${item.quotesCount} عروض`} ·{' '}
                        {new Date(item.createdAt).toLocaleDateString('ar-SY')}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`sales-open-case-btn-${item.requestId}`}
                      onClick={() => handleInspectRefundCaseId(item.requestId)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>فتح التفاصيل</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeLedgerCard === 'incomplete' && (
          <section
            data-testid="sales-ledger-list-incomplete"
            className="rounded-2xl border border-slate-300 bg-white p-5 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  قائمة البيعات غير التامة ({salesLists.incompleteItems.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  حالات غير مكتملة أو ملغاة أو لم يتم الاتفاق عليها بعد · اضغط "فحص الحالة" لمعاينة التفاصيل
                </p>
              </div>
              <button
                type="button"
                data-testid="sales-close-list-btn"
                onClick={() => setActiveLedgerCard(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                <span>إغلاق القائمة</span>
              </button>
            </div>

            {salesLists.incompleteItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                لا توجد بيعات غير تامة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {salesLists.incompleteItems.map((item) => {
                  const badgeStyle =
                    item.incompleteCategory === 'cancelled_refunded'
                      ? 'border-slate-200 bg-slate-100 text-slate-700'
                      : item.incompleteCategory === 'no_agreement'
                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                        : item.statusLabel.includes('رفض')
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : 'border-amber-200 bg-amber-50 text-amber-900';

                  return (
                    <div
                      key={item.requestId}
                      data-testid={`sales-incomplete-item-${item.requestId}`}
                      className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            dir="ltr"
                            className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-700"
                          >
                            #{item.requestId}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${badgeStyle}`}
                          >
                            {item.statusLabel}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-900">{item.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.categoryName} ·{' '}
                          {item.quotesCount === 1 ? 'عرض واحد' : `${item.quotesCount} عروض`} ·{' '}
                          {new Date(item.createdAt).toLocaleDateString('ar-SY')}
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`sales-open-case-btn-${item.requestId}`}
                        onClick={() => handleInspectRefundCaseId(item.requestId)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>فحص الحالة</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeLedgerCard === 'auto_refund' && (
          <section
            data-testid="sales-ledger-list-auto-refund"
            className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  حالات الاسترداد التلقائي خلال 24 ساعة ({salesLists.autoRefundItems.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  طلبات أُغلقت تلقائياً لعدم فتح الزبون للتواصل خلال 24 ساعة، مع إرجاع نقاط الاعتماد وبقاء 1 نقطة الدخول ثابتة
                </p>
              </div>
              <button
                type="button"
                data-testid="sales-close-list-btn"
                onClick={() => setActiveLedgerCard(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                <span>إغلاق القائمة</span>
              </button>
            </div>

            {salesLists.autoRefundItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                لا توجد حالات استرداد تلقائي خلال 24 ساعة مسجلة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {salesLists.autoRefundItems.map((item) => (
                  <div
                    key={item.requestId}
                    data-testid={`sales-auto-refund-item-${item.requestId}`}
                    className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-700"
                        >
                          #{item.requestId}
                        </span>
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                          {item.statusLabel}
                        </span>
                        {item.refundedAwardPoints > 0 && (
                          <span className="font-mono-tabular text-xs font-bold text-emerald-700">
                            +{item.refundedAwardPoints} نقطة اعتماد مستردة
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">{item.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.categoryName} ·{' '}
                        {item.quotesCount === 1 ? 'عرض واحد' : `${item.quotesCount} عروض`} ·{' '}
                        {new Date(item.createdAt).toLocaleDateString('ar-SY')}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`sales-open-case-btn-${item.requestId}`}
                      onClick={() => handleInspectRefundCaseId(item.requestId)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>فتح التفاصيل</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Revealed Single-Case Linked Details (shown ONLY on explicit selection or ref lookup) */}
        {verifiedCase && (
          <div
            data-testid="sales-verified-case-panel"
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="text-xs font-extrabold text-slate-900">
                بيانات التحقق للحالة المحددة
                {verifiedCase.request && (
                  <span dir="ltr" className="mr-2 font-mono-tabular text-slate-500">
                    #{verifiedCase.request.id}
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="sales-hide-verification-btn"
                onClick={() => {
                  setActiveVerifiedRef(null);
                  setSalesVerifyError('');
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>إخفاء التفاصيل</span>
              </button>
            </div>

            {verifiedCase.request && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">الطلب / الصنف: </span>
                    <strong className="text-slate-900">
                      {verifiedCase.request.categoryName} · {verifiedCase.request.title}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">الطرف المشتري: </span>
                    <strong className="text-slate-900">
                      {verifiedCase.request.customerName}
                    </strong>{' '}
                    <span className="text-slate-500">
                      ({verifiedCase.request.city} - {verifiedCase.request.district})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">حالة البيعة: </span>
                    <strong
                      className={
                        verifiedCase.request.status === 'awarded'
                          ? 'text-emerald-700'
                          : verifiedCase.request.status === 'expired'
                            ? 'text-slate-600'
                            : 'text-amber-700'
                      }
                    >
                      {verifiedCase.request.status === 'awarded'
                        ? verifiedCase.request.customerInteractedAfterAward
                          ? 'فرصة مكتملة (تم فتح التواصل)'
                          : 'بيعة معتمدة (بانتظار تفاعل الزبون)'
                        : verifiedCase.request.status === 'expired'
                          ? 'غير تامة (منتهية / مستردة)'
                          : 'غير تامة (قيد الانتظار)'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">حالة فتح الطلب والتواصل: </span>
                    <strong className="text-slate-900">
                      {verifiedCase.request.status === 'awarded'
                        ? verifiedCase.request.customerInteractedAfterAward
                          ? 'فتح الزبون التواصل بعد الاعتماد'
                          : 'لم يتفاعل الزبون بعد الاعتماد'
                        : verifiedCase.request.openedByCustomer
                          ? 'تم فتح الطلب والاطلاع عليه'
                          : 'لم يُفتح من المشتري بعد'}
                    </strong>
                  </div>
                </div>

                {/* Linked Merchant Quotes */}
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="text-xs font-bold text-slate-700">
                    التجار والعروض المرتبطة ({verifiedCase.quotes.length})
                  </div>
                  {verifiedCase.quotes.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      لا توجد عروض مقدمة من التجار على هذا الطلب.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/50">
                      {verifiedCase.quotes.map((q) => {
                        const { entryFee, awardPoints } = getQuoteRefundablePoints(q);
                        return (
                          <div
                            key={q.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <span className="font-bold text-slate-900">{q.merchantName}</span>
                              <span className="mx-1.5 text-slate-400">·</span>
                              <span className="font-mono-tabular text-slate-700">
                                {q.price.toLocaleString('en-US')} {q.currency}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
                              <span className="text-slate-600">
                                دخول: <strong>{entryFee}</strong> · اعتماد:{' '}
                                <strong className="text-emerald-700">{awardPoints}</strong>
                              </span>
                              <span
                                className={
                                  q.status === 'accepted'
                                    ? 'font-bold text-emerald-700'
                                    : q.status === 'rejected'
                                      ? 'font-semibold text-slate-500'
                                      : 'font-semibold text-amber-700'
                                }
                              >
                                {q.status === 'accepted'
                                  ? 'عرض مقبول'
                                  : q.status === 'rejected'
                                    ? 'غير مختار'
                                    : 'معلق'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {verifiedCase.ticket && (
              <div className="space-y-1 border-t border-slate-200 pt-3 text-xs">
                <div className="font-bold text-slate-800">
                  تذكرة المراجعة المرتبطة (<span dir="ltr">{verifiedCase.ticket.id}</span>)
                </div>
                <div className="text-slate-700">
                  المرسل: <strong>{verifiedCase.ticket.senderName}</strong> · الموضوع:{' '}
                  {verifiedCase.ticket.subject}
                </div>
                <p className="text-slate-600">{verifiedCase.ticket.message}</p>
              </div>
            )}

            {(verifiedCase.canApproveExceptionalRefund || verifiedCase.canCloseExceptionalCase) && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                <div className="text-xs text-slate-700">
                  {verifiedCase.canApproveExceptionalRefund ? (
                    <>
                      تدخل إداري لحالة استثنائية (رقم وهمي أو خلل تقني): يمكن إرجاع{' '}
                      <strong className="font-mono-tabular text-emerald-700">
                        {verifiedCase.refundablePointsTotal} نقطة اعتماد
                      </strong>{' '}
                      للتجار المشاركين (مع بقاء 1 نقطة الدخول غير مستردة).
                    </>
                  ) : (
                    'يمكنك إغلاق هذه الحالة الاستثنائية بعد التحقق.'
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {verifiedCase.canApproveExceptionalRefund &&
                    verifiedCase.request &&
                    onRefundSingleRequest && (
                      <button
                        type="button"
                        data-testid="sales-approve-refund-btn"
                        onClick={() =>
                          handleTriggerRefundApprove(
                            verifiedCase.request!.id,
                            verifiedCase.refundablePointsTotal,
                            verifiedCase.ticket?.id
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          إرجاع النقاط (تدخل استثنائي · {verifiedCase.refundablePointsTotal})
                        </span>
                      </button>
                    )}

                  {verifiedCase.canCloseExceptionalCase && onRejectRefundCase && (
                    <button
                      type="button"
                      data-testid="sales-reject-refund-btn"
                      onClick={() =>
                        handleTriggerRefundReject({
                          requestId: verifiedCase.request?.id,
                          ticketId: verifiedCase.ticket?.id,
                          displayId:
                            verifiedCase.ticket?.id ??
                            verifiedCase.request?.id ??
                            activeVerifiedRef ??
                            '',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 whitespace-nowrap"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>إغلاق الحالة الاستثنائية</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Exceptional-Cases Direct Reference Lookup Section (clean & compact in default view) */}
        <section
          data-testid="sales-on-demand-verification"
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              التدخل الإداري للحالات الاستثنائية
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              أدخل رقم الطلب أو العرض أو التذكرة للتحقق والتدخل في الحالات الاستثنائية فقط (مثل بلاغات الأرقام الوهمية أو الأعطال التقنية).
            </p>
          </div>

          <form
            onSubmit={handleVerifySalesCaseSubmit}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="flex-1">
              <label htmlFor="sales-verify-ref" className="sr-only">
                رقم الطلب أو المرجع للتحقق
              </label>
              <input
                id="sales-verify-ref"
                data-testid="sales-verify-input"
                type="text"
                dir={salesVerifyQuery ? 'ltr' : 'rtl'}
                value={salesVerifyQuery}
                onChange={(e) => setSalesVerifyQuery(e.target.value)}
                placeholder="أدخل رقم الطلب أو العرض أو التذكرة للتحقق"
                className={`w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none ${
                  salesVerifyQuery ? 'text-left' : 'text-right'
                }`}
              />
            </div>
            <button
              type="submit"
              data-testid="sales-verify-submit-btn"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span>التحقق من الحالة</span>
            </button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">لوحة الإدارة</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            متابعة الطلبات، مراجعة الاسترداد، وإدارة الدفع والتجار
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const refundedCount = onRunAutoRefundSweep();
            setRefundBanner(
              refundedCount > 0
                ? `تم تنفيذ فحص 24 ساعة واسترداد نقاط الاعتماد تلقائياً لـ ${refundedCount} طلب غير مفتوح (مع إبقاء 1 نقطة الدخول ثابتة).`
                : 'لا توجد طلبات متجاوزة لـ 24 ساعة بدون تفاعل الزبون حالياً.'
            );
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          <span>فحص الاسترداد التلقائي (24 ساعة)</span>
        </button>
      </div>

      {refundBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {refundBanner}
        </div>
      )}

      {/* 1. Primary 4 Summary Cards */}
      <section
        aria-label="ملخص الإدارة الأساسي"
        data-testid="admin-primary-cards"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">الطلبات النشطة</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-extrabold text-slate-900">
            {activeRequestsCount}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('payments');
            setPaymentSubView('topups');
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 text-right transition-colors hover:border-slate-300 hover:bg-slate-50/60"
        >
          <div className="text-xs font-medium text-slate-500">طلبات شحن معلقة</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-extrabold text-amber-600">
            {pendingTopUps.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSalesLedgerOpen(true);
            setActiveLedgerCard('auto_refund');
            setActiveVerifiedRef(null);
            setSalesVerifyQuery('');
            setSalesVerifyError('');
            setSalesRefundSuccess('');
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 text-right transition-colors hover:border-slate-300 hover:bg-slate-50/60"
        >
          <div className="text-xs font-medium text-slate-500">
            الاسترداد التلقائي (24 ساعة)
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-extrabold text-slate-900">
            {salesSummary.autoRefund24hRate}%
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('merchants')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-right transition-colors hover:border-slate-300 hover:bg-slate-50/60"
        >
          <div className="text-xs font-medium text-slate-500">التجار النشطون</div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-extrabold text-emerald-700">
            {kpiAnalytics.activeMerchantsCount}
          </div>
        </button>
      </section>

      {/* 2. Calm 8 KPIs Grid */}
      <section
        aria-labelledby="admin-analytics-heading"
        data-testid="admin-kpi-analytics"
        className="space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="admin-analytics-heading" className="text-sm font-extrabold text-slate-900">
            الإحصائيات ومؤشرات الأداء
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">الطلبات اليومية</div>
            <div className="mt-1.5 flex items-baseline gap-1 text-slate-900">
              <span className="font-mono-tabular text-xl font-extrabold sm:text-2xl">
                {kpiAnalytics.dailyRequestsAvg}
              </span>
              <span className="text-xs font-semibold text-slate-500">/ يوم</span>
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              آخر 24 ساعة: {kpiAnalytics.requestsLast24h}
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">طلبات عليها عروض</div>
            <div className="mt-1.5 font-mono-tabular text-xl font-extrabold text-slate-900 sm:text-2xl">
              {kpiAnalytics.requestsWithQuotesRate}%
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              {kpiAnalytics.requestsWithQuotesCount} من {kpiAnalytics.totalRequests} طلب
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">متوسط العروض للطلب</div>
            <div className="mt-1.5 font-mono-tabular text-xl font-extrabold text-slate-900 sm:text-2xl">
              {kpiAnalytics.avgQuotesPerRequest}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              إجمالي {kpiAnalytics.totalQuotes} عرض
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">سرعة أول عرض</div>
            <div className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {formatDurationMinutes(kpiAnalytics.avgFirstQuoteMinutes)}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              متوسط زمن الاستجابة
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">نسبة اختيار العروض</div>
            <div className="mt-1.5 font-mono-tabular text-xl font-extrabold text-slate-900 sm:text-2xl">
              {kpiAnalytics.offerSelectionRate}%
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              {kpiAnalytics.awardedRequestsCount} صفقات معتمدة
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">عودة المشترين</div>
            <div className="mt-1.5 font-mono-tabular text-xl font-extrabold text-slate-900 sm:text-2xl">
              {kpiAnalytics.repeatBuyersRate}%
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              {kpiAnalytics.repeatBuyersCount} من {kpiAnalytics.totalUniqueBuyers} مشترين
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">تجار مكررو الشحن</div>
            <div className="mt-1.5 font-mono-tabular text-xl font-extrabold text-slate-900 sm:text-2xl">
              {kpiAnalytics.repeatTopUpMerchantsCount}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              {kpiAnalytics.repeatTopUpRate}% من الشاحنين
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="truncate text-xs font-medium text-slate-500">متوسط إيراد التاجر</div>
            <div className="mt-1.5 font-mono-tabular text-xl font-extrabold text-slate-900 sm:text-2xl">
              ${kpiAnalytics.avgRevenuePerActiveMerchantUsd.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">
              عبر {kpiAnalytics.activeMerchantsCount} تاجر نشط
            </div>
          </article>
        </div>
      </section>

      {/* 3. Single Clean View: تحليل الأداء: المتوقع مقابل الفعلي */}
      <section
        aria-labelledby="admin-target-vs-actual-heading"
        data-testid="admin-target-vs-actual"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="admin-target-vs-actual-heading"
            className="text-sm font-extrabold text-slate-900"
          >
            تحليل الأداء: المتوقع مقابل الفعلي
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="طريقة عرض تحليل الأداء"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs"
            >
              <button
                type="button"
                data-testid="perf-view-table-btn"
                onClick={() => setPerformanceViewMode('table')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors whitespace-nowrap ${
                  performanceViewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                جدول المقارنة
              </button>
              <button
                type="button"
                data-testid="perf-view-chart-btn"
                onClick={() => setPerformanceViewMode('chart')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors whitespace-nowrap ${
                  performanceViewMode === 'chart'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الرسم البياني
              </button>
            </div>

            <button
              type="button"
              data-testid="edit-performance-targets-btn"
              onClick={() => {
                if (!editingTargetsOpen) {
                  setDraftTargets({
                    monthlyRequests: String(savedTargets.monthlyRequests),
                    activeMerchants: String(savedTargets.activeMerchants),
                    pointsRevenueUsd: String(savedTargets.pointsRevenueUsd),
                  });
                }
                setEditingTargetsOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Pencil className="h-3.5 w-3.5 text-slate-500" />
              <span>{editingTargetsOpen ? 'إغلاق التعديل' : 'تعديل الأهداف المتوقعة'}</span>
            </button>
          </div>
        </div>

        {editingTargetsOpen && (
          <form
            onSubmit={handleSaveTargets}
            data-testid="performance-targets-editor"
            className="space-y-3 border-t border-slate-100 pt-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">
                تحديد الأهداف المتوقعة
              </div>
              <button
                type="button"
                onClick={handleResetDefaultTargets}
                className="text-[11px] font-semibold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
              >
                استعادة الافتراضي
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600">
                  الطلبات الشهرية المتوقعة
                </span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  data-testid="target-input-monthly-requests"
                  value={draftTargets.monthlyRequests}
                  onChange={(e) =>
                    setDraftTargets((prev) => ({
                      ...prev,
                      monthlyRequests: e.target.value,
                    }))
                  }
                  onBlur={() => commitTargetFieldOnBlur('monthlyRequests')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600">
                  التجار النشطون المتوقعون
                </span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  data-testid="target-input-active-merchants"
                  value={draftTargets.activeMerchants}
                  onChange={(e) =>
                    setDraftTargets((prev) => ({
                      ...prev,
                      activeMerchants: e.target.value,
                    }))
                  }
                  onBlur={() => commitTargetFieldOnBlur('activeMerchants')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600">
                  إيرادات النقاط المتوقعة ($)
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  data-testid="target-input-points-revenue"
                  value={draftTargets.pointsRevenueUsd}
                  onChange={(e) =>
                    setDraftTargets((prev) => ({
                      ...prev,
                      pointsRevenueUsd: e.target.value,
                    }))
                  }
                  onBlur={() => commitTargetFieldOnBlur('pointsRevenueUsd')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftTargets({
                    monthlyRequests: String(savedTargets.monthlyRequests),
                    activeMerchants: String(savedTargets.activeMerchants),
                    pointsRevenueUsd: String(savedTargets.pointsRevenueUsd),
                  });
                  setEditingTargetsOpen(false);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                data-testid="save-performance-targets-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Save className="h-3.5 w-3.5" />
                <span>حفظ الأهداف</span>
              </button>
            </div>
          </form>
        )}

        {performanceViewMode === 'table' ? (
          <div className="overflow-x-auto border-t border-slate-100 pt-2">
            <table
              data-testid="performance-comparison-table"
              className="w-full min-w-[500px] border-collapse text-right text-xs"
            >
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-3">البند</th>
                  <th className="px-3 py-2.5">المتوقع</th>
                  <th className="px-3 py-2.5">الفعلي</th>
                  <th className="px-3 py-2.5">التباين +/-</th>
                  <th className="py-2.5 pr-3">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {performanceRows.map((row) => {
                  const varianceTextColor =
                    row.status === 'achieved'
                      ? 'text-emerald-700'
                      : row.status === 'slight_deviation'
                        ? 'text-amber-700'
                        : 'text-rose-700';

                  const circleColor =
                    row.status === 'achieved'
                      ? 'bg-emerald-500'
                      : row.status === 'slight_deviation'
                        ? 'bg-amber-500'
                        : 'bg-rose-600';

                  return (
                    <tr
                      key={row.id}
                      data-testid={`perf-row-${row.id}`}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="py-3 pl-3 font-bold text-slate-900">{row.label}</td>
                      <td className="px-3 py-3 font-mono-tabular font-medium text-slate-600">
                        {formatPerformanceMetricValue(row.expected, row.isCurrency)}
                      </td>
                      <td className="px-3 py-3 font-mono-tabular font-extrabold text-slate-900">
                        {formatPerformanceMetricValue(row.actual, row.isCurrency)}
                      </td>
                      <td className={`px-3 py-3 font-bold ${varianceTextColor}`}>
                        <span dir="ltr" className="inline-block font-mono-tabular">
                          {formatPerformanceVariance(row.variance, row.isCurrency)}
                        </span>
                        <span className="mr-1.5 text-[11px] font-normal text-slate-500">
                          (<span dir="ltr" className="font-mono-tabular">{row.variancePercent > 0 ? `+${row.variancePercent}%` : `${row.variancePercent}%`}</span>)
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          data-testid={`perf-status-${row.id}`}
                          data-status={row.status}
                          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 whitespace-nowrap"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${circleColor}`}
                          />
                          <span>{row.statusLabel}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-xs border border-slate-300 bg-slate-200"
                  />
                  <span>المتوقع</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <span aria-hidden="true" className="h-3 w-3 rounded-xs bg-blue-600" />
                  <span>الفعلي</span>
                </span>
              </div>

              {hoveredPerfMetricId && (
                <div className="text-[11px] font-medium text-slate-600">
                  {(() => {
                    const active = performanceRows.find((r) => r.id === hoveredPerfMetricId);
                    if (!active) return null;
                    return (
                      <span>
                        {active.label}: فعلي{' '}
                        <strong className="font-mono-tabular text-slate-900">
                          {formatPerformanceMetricValue(active.actual, active.isCurrency)}
                        </strong>{' '}
                        من{' '}
                        <strong className="font-mono-tabular text-slate-700">
                          {formatPerformanceMetricValue(active.expected, active.isCurrency)}
                        </strong>{' '}
                        (<span className="font-mono-tabular">{active.achievementPercent}%</span>)
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>

            <div
              role="img"
              aria-label="رسم بياني عمودي يقارن بين المتوقع والفعلي للطلبات الشهرية والتجار النشطين وإيرادات النقاط"
              data-testid="performance-grouped-bar-chart"
              className="pt-2"
            >
              <div className="flex items-stretch gap-3">
                <div className="relative h-48 w-10 shrink-0 select-none text-[10px] font-medium text-slate-400">
                  <span style={{ bottom: '0%' }} className="absolute left-0 -translate-y-1/2 font-mono-tabular">
                    0%
                  </span>
                  <span
                    style={{ bottom: `${(50 / performanceChartYMax) * 100}%` }}
                    className="absolute left-0 translate-y-1/2 font-mono-tabular"
                  >
                    50%
                  </span>
                  <span
                    style={{ bottom: `${(100 / performanceChartYMax) * 100}%` }}
                    className="absolute left-0 translate-y-1/2 font-mono-tabular font-bold text-slate-600"
                  >
                    100%
                  </span>
                </div>

                <div className="relative h-48 flex-1 border-b border-slate-200">
                  <div
                    aria-hidden="true"
                    style={{ bottom: `${(50 / performanceChartYMax) * 100}%` }}
                    className="pointer-events-none absolute inset-x-0 border-t border-slate-100"
                  />
                  <div
                    aria-hidden="true"
                    style={{ bottom: `${(100 / performanceChartYMax) * 100}%` }}
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-400/75"
                  />

                  <div className="relative z-10 grid h-full grid-cols-3 gap-4 px-2 sm:px-6">
                    {performanceRows.map((row) => {
                      const expectedHeightPct = Math.min(100, (100 / performanceChartYMax) * 100);
                      const rawActualPct = (row.achievementPercent / performanceChartYMax) * 100;
                      const actualHeightPct =
                        row.actual > 0 ? Math.min(100, Math.max(4, rawActualPct)) : 0;

                      return (
                        <div
                          key={row.id}
                          data-testid={`chart-group-${row.id}`}
                          onMouseEnter={() => setHoveredPerfMetricId(row.id)}
                          onMouseLeave={() => setHoveredPerfMetricId(null)}
                          className="flex h-full items-end justify-center gap-2 sm:gap-3"
                        >
                          <div className="flex h-full flex-col items-center justify-end">
                            <span className="mb-1 font-mono-tabular text-[11px] font-semibold text-slate-500">
                              {formatPerformanceMetricValue(row.expected, row.isCurrency)}
                            </span>
                            <div
                              data-testid={`bar-expected-${row.id}`}
                              style={{ height: `${expectedHeightPct}%` }}
                              className="w-7 rounded-t-md border border-b-0 border-slate-300 bg-slate-200 sm:w-11"
                            />
                          </div>

                          <div className="flex h-full flex-col items-center justify-end">
                            <span className="mb-1 font-mono-tabular text-[11px] font-bold text-slate-900">
                              {formatPerformanceMetricValue(row.actual, row.isCurrency)}
                            </span>
                            <div
                              data-testid={`bar-actual-${row.id}`}
                              style={{ height: `${actualHeightPct}%` }}
                              className="w-7 rounded-t-md bg-blue-600 transition-colors hover:bg-blue-700 sm:w-11"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex items-start gap-3">
                <div className="w-10 shrink-0" aria-hidden="true" />
                <div className="grid flex-1 grid-cols-3 gap-4 px-2 sm:px-6">
                  {performanceRows.map((row) => (
                    <div key={row.id} className="text-center text-xs font-bold text-slate-800">
                      {row.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4. Unified Admin Tabs Toolbar + Sales Ledger Corner Action */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              {
                id: 'payments',
                label:
                  pendingTopUps.length > 0
                    ? `طلبات الشحن (${pendingTopUps.length})`
                    : 'طلبات الشحن',
                icon: Coins,
              },
              {
                id: 'payment_settings',
                label: 'إعدادات شام كاش والدفع',
                icon: CreditCard,
              },
              {
                id: 'packages',
                label: 'الباقات',
                icon: Package,
              },
              {
                id: 'ads',
                label: 'الإعلانات',
                icon: Megaphone,
              },
              {
                id: 'tickets',
                label:
                  supportTickets.filter((t) => t.status === 'open').length > 0
                    ? `الشكاوى (${supportTickets.filter((t) => t.status === 'open').length})`
                    : 'الشكاوى',
                icon: LifeBuoy,
              },
              {
                id: 'tiers',
                label: 'التصنيفات',
                icon: Settings2,
              },
              {
                id: 'moderation',
                label:
                  flaggedAlerts.filter((f) => f.status === 'open').length > 0
                    ? `الأمان (${flaggedAlerts.filter((f) => f.status === 'open').length})`
                    : 'الأمان',
                icon: ShieldAlert,
              },
              {
                id: 'merchants',
                label:
                  bannedAccounts.length > 0
                    ? `المستخدمون والتجار (${merchants.length})`
                    : 'المستخدمون والتجار',
                icon: Users,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="sales-ledger-corner-btn"
          onClick={() => {
            setSalesLedgerOpen(true);
            setActiveVerifiedRef(null);
            setSalesVerifyQuery('');
            setSalesVerifyError('');
            setSalesRefundSuccess('');
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
        >
          <FileCheck2 className="h-3.5 w-3.5 text-slate-700" />
          <span>سجل البيعات</span>
          <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </div>

      {/* Tab 1: Pending Top-Ups & Unified Payment Transactions Log */}
      {activeTab === 'payments' && (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {paymentSubView === 'topups'
                  ? `طلبات شحن النقاط (${topUpRequests.length})`
                  : `سجل معاملات بوابة الدفع (${paymentTransactions.length})`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {paymentSubView === 'topups'
                  ? 'مراجعة أرقام الحوالات واعتماد النقاط لمحفظة التاجر'
                  : 'سجل المعاملات المرتبطة ببوابة شام كاش'}
              </p>
            </div>

            <div
              role="group"
              aria-label="عرض طلبات الشحن أو السجل"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setPaymentSubView('topups')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors whitespace-nowrap ${
                  paymentSubView === 'topups'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                طلبات الشحن ({pendingTopUps.length})
              </button>
              <button
                type="button"
                onClick={() => setPaymentSubView('transactions')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors whitespace-nowrap ${
                  paymentSubView === 'transactions'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                سجل المعاملات ({paymentTransactions.length})
              </button>
            </div>
          </div>

          {paymentSubView === 'topups' ? (
            <div className="divide-y divide-slate-100 px-5 py-2">
              {topUpRequests.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  لا توجد طلبات شحن مسجلة حالياً.
                </p>
              ) : (
                topUpRequests.map((topUp) => (
                  <div
                    key={topUp.id}
                    className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-sm font-bold text-slate-900">
                          {topUp.merchantName}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`font-bold ${
                            topUp.status === 'approved'
                              ? 'text-emerald-700'
                              : topUp.status === 'rejected'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {topUp.status === 'approved'
                            ? 'معتمد'
                            : topUp.status === 'rejected'
                              ? 'مرفوض'
                              : 'بانتظار الاعتماد'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {topUp.packageName} ·{' '}
                        <strong className="font-mono-tabular">${topUp.amountUsd}</strong> (
                        <span className="font-mono-tabular">
                          {topUp.amountSyp.toLocaleString('en-US')} ل.س
                        </span>
                        )
                      </div>
                      <div className="text-xs text-slate-500">
                        رقم الحوالة:{' '}
                        <span dir="ltr" className="font-mono-tabular font-bold text-slate-800">
                          {topUp.transactionRef}
                        </span>
                        {topUp.receiptNote ? ` · ${topUp.receiptNote}` : ''}
                      </div>
                    </div>

                    {topUp.status === 'pending' && (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onProcessTopUp(topUp.id, true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>اعتماد وشحن النقاط</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onProcessTopUp(topUp.id, false)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>رفض</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div data-testid="admin-payment-transactions-table" className="p-5">
              {paymentTransactions.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  لا توجد معاملات مسجلة بعد.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 font-semibold">رقم العملية</th>
                        <th className="py-2 font-semibold">التاجر / الباقة</th>
                        <th className="py-2 font-semibold">المبلغ والنقاط</th>
                        <th className="py-2 font-semibold">الحالة</th>
                        <th className="py-2 font-semibold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paymentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-2.5 pl-2">
                            <div dir="ltr" className="font-mono-tabular font-bold text-slate-900">
                              {tx.providerTransactionId}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {tx.provider} · {tx.createdAt.slice(0, 10)}
                            </div>
                          </td>
                          <td className="py-2.5 pl-2">
                            <div className="font-semibold text-slate-900">
                              {tx.merchantName || tx.merchantId}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {tx.packageName || tx.packageId}
                            </div>
                          </td>
                          <td className="py-2.5 pl-2 font-mono-tabular">
                            <div className="font-bold text-slate-900">
                              {tx.amount.toLocaleString('en-US')}
                            </div>
                            <div className="text-[11px] text-emerald-700">
                              +{tx.pointsAmount} نقطة
                            </div>
                          </td>
                          <td className="py-2.5 pl-2">
                            <span
                              className={`text-xs font-bold ${
                                tx.status === 'completed'
                                  ? 'text-emerald-700'
                                  : tx.status === 'rejected' || tx.status === 'failed'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {tx.status === 'completed'
                                ? 'مكتملة'
                                : tx.status === 'failed'
                                  ? 'فاشلة'
                                  : tx.status === 'rejected'
                                    ? 'مرفوضة'
                                    : 'معلقة'}
                            </span>
                          </td>
                          <td className="py-2.5">
                            {tx.status === 'pending' ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onProcessPaymentTransaction(tx.id, true)}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                >
                                  اعتماد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onProcessPaymentTransaction(tx.id, false)}
                                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700"
                                >
                                  رفض
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">مكتملة</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Integrated Payment Gateway & Sham Cash QR Settings */}
      {activeTab === 'payment_settings' && (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                إعدادات بوابة الدفع وشام كاش QR
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                تتحكم مباشرة في نافذة شحن النقاط وطريقة التحقق من الحوالات
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`text-xs font-bold ${
                  adminSettings.shamCashEnabled ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {adminSettings.shamCashEnabled ? 'البوابة مفعّلة' : 'البوابة متوقفة'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={adminSettings.shamCashEnabled}
                aria-label="تفعيل أو تعطيل الدفع عبر QR شام كاش"
                onClick={() =>
                  onUpdateSettings({ shamCashEnabled: !adminSettings.shamCashEnabled })
                }
                className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
                  adminSettings.shamCashEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    adminSettings.shamCashEnabled ? '-translate-x-7' : '-translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-slate-100 lg:grid-cols-12 lg:divide-x lg:divide-x-reverse lg:divide-y-0">
            {/* Column 1: Sham Cash Account & QR */}
            <div className="space-y-4 p-6 lg:col-span-6">
              <div>
                <label
                  htmlFor="admin-wallet-id"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  رقم محفظة شام كاش المعروض للتجار
                </label>
                <input
                  id="admin-wallet-id"
                  type="text"
                  dir="ltr"
                  value={adminSettings.shamCashWalletId}
                  onChange={(e) => onUpdateSettings({ shamCashWalletId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-disabled-msg"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  رسالة الصيانة عند إيقاف البوابة
                </label>
                <textarea
                  id="admin-disabled-msg"
                  rows={2}
                  value={adminSettings.shamCashDisabledMessage}
                  onChange={(e) =>
                    onUpdateSettings({ shamCashDisabledMessage: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <ShamCashQrSvg
                  walletId={adminSettings.shamCashWalletId}
                  customQrDataUrl={adminSettings.shamCashCustomQrDataUrl}
                  size={108}
                />
                <div className="flex flex-col gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>تحديث صورة QR</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrUpload}
                      className="hidden"
                    />
                  </label>
                  {adminSettings.shamCashCustomQrDataUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ shamCashCustomQrDataUrl: undefined })}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                    >
                      استعادة الافتراضي
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Column 2: Payment Verification Mode */}
            <div
              data-testid="admin-payment-mode-settings"
              className="space-y-4 p-6 lg:col-span-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900">وضع التحقق من الحوالات</h3>
                <span
                  data-testid="payment-mode-badge"
                  className="text-xs font-bold text-slate-600"
                >
                  {adminSettings.paymentVerificationMode === 'api'
                    ? 'الوضع الآلي (ShamCash API)'
                    : 'الوضع اليدوي'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'manual' as PaymentVerificationMode,
                      title: 'الوضع اليدوي',
                      desc: 'اعتماد الحوالات مباشرة من تبويب طلبات الشحن.',
                    },
                    {
                      id: 'api' as PaymentVerificationMode,
                      title: 'وضع ShamCash API',
                      desc: 'مطابقة آلية عبر دالة verify-payment عند التفعيل.',
                    },
                  ] as const
                ).map((modeOpt) => {
                  const selected = adminSettings.paymentVerificationMode === modeOpt.id;
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      data-testid={`payment-mode-${modeOpt.id}`}
                      onClick={() =>
                        onUpdateSettings({ paymentVerificationMode: modeOpt.id })
                      }
                      className={`rounded-xl border p-3 text-right transition-colors ${
                        selected
                          ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{modeOpt.title}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                        {modeOpt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="admin-shamcash-merchant-code"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  معرّف التاجر في ShamCash API (اختياري)
                </label>
                <input
                  id="admin-shamcash-merchant-code"
                  type="text"
                  dir="ltr"
                  value={adminSettings.shamCashApiMerchantCode ?? ''}
                  onChange={(e) =>
                    onUpdateSettings({ shamCashApiMerchantCode: e.target.value })
                  }
                  placeholder="SHAMCASH-MERCHANT-CODE"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-start gap-2 pt-1 text-[11px] text-slate-500">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>
                  المفاتيح السرية تُحفظ حصراً في متغيرات الخادم ولا تُعرض أو تُخزن في المتصفح.
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Tab 1A: Point Packages & Pricing Manager */}
      {activeTab === 'packages' && (
        <div className="space-y-5">
          {pkgToast && (
            <div
              role="status"
              data-testid="packages-save-toast"
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold shadow-xs ${
                pkgToast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {pkgToast.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertOctagon className="h-4 w-4 shrink-0 text-red-600" />
                )}
                <span>{pkgToast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setPkgToast(null)}
                className="text-xs font-semibold opacity-70 hover:opacity-100"
              >
                إغلاق
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Editable Packages List */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    إدارة باقات النقاط والأسعار ({draftPackages.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    عدّل أسماء الباقات، النقاط، الأسعار، العملة، أو المزايا، ثم احفظ لتحديث نافذة التجار وشام كاش فوراً
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                    <label htmlFor="admin-fx-rate" className="font-semibold text-slate-600">
                      سعر الصرف ($1):
                    </label>
                    <input
                      id="admin-fx-rate"
                      type="number"
                      min={1000}
                      step={100}
                      dir="ltr"
                      value={draftFxRate}
                      onChange={(e) => setDraftFxRate(e.target.value)}
                      onBlur={commitFxRateDraft}
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono-tabular text-xs font-bold text-slate-900"
                    />
                    <span className="text-slate-500">ل.س</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveAllPackages}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700"
                  >
                    <Save className="h-4 w-4" />
                    <span>حفظ التغييرات</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {draftPackages.map((pkgRow, idx) => {
                  const previewRate =
                    Number(draftFxRate) >= 1000
                      ? Number(draftFxRate)
                      : adminSettings.exchangeRateSypPerUsd;
                  const previewAmounts = resolvePackageAmounts(
                    Number(pkgRow.priceAmount) || 1,
                    pkgRow.currency,
                    previewRate
                  );
                  const previewDisplay = getPackageDisplayAmounts({
                    id: pkgRow.id,
                    name: pkgRow.name,
                    points: Number(pkgRow.points) || 1,
                    ...previewAmounts,
                    perks: pkgRow.perks,
                    active: pkgRow.active,
                  });

                  return (
                    <article
                      key={pkgRow.id}
                      data-testid={`admin-package-row-${pkgRow.id}`}
                      className={`rounded-2xl border p-4 transition-colors ${
                        pkgRow.active
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200 bg-slate-50/80 opacity-85'
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-500">#{idx + 1}</span>
                          <span
                            className={`font-bold ${
                              pkgRow.active ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {pkgRow.active ? 'مفعّلة للتجار' : 'مخفية عن التجار'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            في شام كاش:{' '}
                            <strong className="font-mono-tabular text-slate-900">
                              {previewDisplay.transferSummary}
                            </strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={pkgRow.active}
                            aria-label={`تفعيل أو إخفاء ${pkgRow.name}`}
                            onClick={() =>
                              handleUpdateDraftRow(pkgRow.id, { active: !pkgRow.active })
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                              pkgRow.active ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                pkgRow.active ? '-translate-x-6' : '-translate-x-1'
                              }`}
                            />
                          </button>

                          {draftPackages.length > 1 && (
                            <button
                              type="button"
                              aria-label={`حذف ${pkgRow.name}`}
                              onClick={() =>
                                setDraftPackages((prev) => prev.filter((r) => r.id !== pkgRow.id))
                              }
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`pkg-name-${pkgRow.id}`}
                            className="mb-1 block text-[11px] font-bold text-slate-600"
                          >
                            اسم الباقة
                          </label>
                          <input
                            id={`pkg-name-${pkgRow.id}`}
                            type="text"
                            value={pkgRow.name}
                            onChange={(e) =>
                              handleUpdateDraftRow(pkgRow.id, { name: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`pkg-points-${pkgRow.id}`}
                            className="mb-1 block text-[11px] font-bold text-slate-600"
                          >
                            عدد النقاط
                          </label>
                          <input
                            id={`pkg-points-${pkgRow.id}`}
                            type="number"
                            min={1}
                            dir="ltr"
                            value={pkgRow.points}
                            onChange={(e) =>
                              handleUpdateDraftRow(pkgRow.id, { points: e.target.value })
                            }
                            onBlur={() =>
                              handleUpdateDraftRow(pkgRow.id, {
                                points: String(
                                  commitNumericDraft(pkgRow.points, {
                                    fallback: 1,
                                    min: 1,
                                    integer: true,
                                  })
                                ),
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left font-mono-tabular text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`pkg-price-${pkgRow.id}`}
                            className="mb-1 block text-[11px] font-bold text-slate-600"
                          >
                            سعر الباقة
                          </label>
                          <input
                            id={`pkg-price-${pkgRow.id}`}
                            type="number"
                            min={1}
                            step="any"
                            dir="ltr"
                            value={pkgRow.priceAmount}
                            onChange={(e) =>
                              handleUpdateDraftRow(pkgRow.id, { priceAmount: e.target.value })
                            }
                            onBlur={() =>
                              handleUpdateDraftRow(pkgRow.id, {
                                priceAmount: String(
                                  commitNumericDraft(pkgRow.priceAmount, {
                                    fallback: 1,
                                    min: 1,
                                  })
                                ),
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left font-mono-tabular text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`pkg-curr-${pkgRow.id}`}
                            className="mb-1 block text-[11px] font-bold text-slate-600"
                          >
                            العملة
                          </label>
                          <select
                            id={`pkg-curr-${pkgRow.id}`}
                            value={pkgRow.currency}
                            onChange={(e) =>
                              handleUpdateDraftRow(pkgRow.id, {
                                currency: e.target.value as Currency,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                          >
                            <option value="USD">دولار (USD)</option>
                            <option value="SYP">ليرة سورية (SYP)</option>
                          </select>
                        </div>

                        <div className="sm:col-span-7">
                          <label
                            htmlFor={`pkg-perks-${pkgRow.id}`}
                            className="mb-1 block text-[11px] font-bold text-slate-600"
                          >
                            الميزة الإضافية / الشارة
                          </label>
                          <input
                            id={`pkg-perks-${pkgRow.id}`}
                            type="text"
                            value={pkgRow.perks}
                            onChange={(e) =>
                              handleUpdateDraftRow(pkgRow.id, { perks: e.target.value })
                            }
                            placeholder="مثال: شارة موثق + أولوية تنبيهات"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-end gap-3 pb-1 sm:col-span-5">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={pkgRow.grantsVerifiedBadge}
                              onChange={(e) =>
                                handleUpdateDraftRow(pkgRow.id, {
                                  grantsVerifiedBadge: e.target.checked,
                                })
                              }
                              className="rounded accent-emerald-600"
                            />
                            <span>شارة موثق</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={pkgRow.priorityAlerts}
                              onChange={(e) =>
                                handleUpdateDraftRow(pkgRow.id, {
                                  priorityAlerts: e.target.checked,
                                })
                              }
                              className="rounded accent-emerald-600"
                            />
                            <span>أولوية تنبيهات</span>
                          </label>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Add New Point Package Form */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">إضافة باقة نقاط جديدة</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  أضف باقة موسمية أو مخصصة لتظهر فوراً في قائمة الشحن لدى التجار
                </p>
              </div>

              <form onSubmit={handleAddNewPackage} className="space-y-3.5">
                <div>
                  <label htmlFor="new-pkg-name" className="mb-1 block text-xs font-bold text-slate-700">
                    اسم الباقة
                  </label>
                  <input
                    id="new-pkg-name"
                    type="text"
                    value={newPkgName}
                    onChange={(e) => setNewPkgName(e.target.value)}
                    placeholder="مثال: باقة الشركات والمقاولين"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="new-pkg-points" className="mb-1 block text-xs font-bold text-slate-700">
                      عدد النقاط
                    </label>
                    <input
                      id="new-pkg-points"
                      type="number"
                      min={1}
                      dir="ltr"
                      value={newPkgPoints}
                      onChange={(e) => setNewPkgPoints(e.target.value)}
                      onBlur={() =>
                        setNewPkgPoints((prev) =>
                          String(
                            commitNumericDraft(prev, {
                              fallback: 1,
                              min: 1,
                              integer: true,
                            })
                          )
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left font-mono-tabular text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-pkg-currency" className="mb-1 block text-xs font-bold text-slate-700">
                      العملة
                    </label>
                    <select
                      id="new-pkg-currency"
                      value={newPkgCurrency}
                      onChange={(e) => setNewPkgCurrency(e.target.value as Currency)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="USD">دولار (USD)</option>
                      <option value="SYP">ليرة سورية (SYP)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="new-pkg-price" className="mb-1 block text-xs font-bold text-slate-700">
                    سعر الباقة
                  </label>
                  <input
                    id="new-pkg-price"
                    type="number"
                    min={1}
                    step="any"
                    dir="ltr"
                    value={newPkgPrice}
                    onChange={(e) => setNewPkgPrice(e.target.value)}
                    onBlur={() =>
                      setNewPkgPrice((prev) =>
                        String(
                          commitNumericDraft(prev, {
                            fallback: 1,
                            min: 1,
                          })
                        )
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left font-mono-tabular text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="new-pkg-perks" className="mb-1 block text-xs font-bold text-slate-700">
                    الميزة الإضافية / الشارة
                  </label>
                  <input
                    id="new-pkg-perks"
                    type="text"
                    value={newPkgPerks}
                    onChange={(e) => setNewPkgPerks(e.target.value)}
                    placeholder="شارة موثق أو أولوية تنبيهات"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newPkgVerified}
                      onChange={(e) => setNewPkgVerified(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>تتضمن تفعيل شارة "تاجر موثق" تلقائياً</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newPkgPriority}
                      onChange={(e) => setNewPkgPriority(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>أولوية تنبيهات الطلبات الكبيرة</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newPkgActive}
                      onChange={(e) => setNewPkgActive(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>تفعيل الباقة فور إضافتها</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  <span>إضافة الباقة وحفظها</span>
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* Tab 1B: Ads & Banners Manager */}
      {activeTab === 'ads' && (
        <div className="space-y-6">
          {/* Master Feature Toggle for Paid Merchant Ads */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Megaphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  تفعيل الإعلانات المدفوعة للتجار
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  عند التفعيل، يظهر قسم &quot;أعلن عن متجرك · إعلاناتي&quot; داخل إعدادات التجار لحجز مساحات إعلانية عبر شام كاش
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`text-xs font-bold ${
                  adminSettings.paidMerchantAdsEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {adminSettings.paidMerchantAdsEnabled ? 'مفعّل للتجار' : 'معطّل حالياً'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={adminSettings.paidMerchantAdsEnabled}
                aria-label="تفعيل الإعلانات المدفوعة للتجار"
                onClick={() =>
                  onUpdateSettings({
                    paidMerchantAdsEnabled: !adminSettings.paidMerchantAdsEnabled,
                  })
                }
                className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
                  adminSettings.paidMerchantAdsEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    adminSettings.paidMerchantAdsEnabled ? '-translate-x-7' : '-translate-x-1'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Ad Packages & Duration Pricing Editor + Merchant Ad Fulfillment Queue */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Ad Pricing Tiers Editor */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    باقات وأسعار الإعلانات المأجورة
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    حدّد مدة الظهور والسعر والعملة وموقع العرض لكل باقة إعلانية
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveAdTiers}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>حفظ الأسعار</span>
                </button>
              </div>

              {adTierToast && (
                <div
                  role="status"
                  data-testid="ad-tiers-save-toast"
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                    adTierToast.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {adTierToast.text}
                </div>
              )}

              <div className="space-y-3">
                {draftAdTiers.map((tier) => (
                  <div
                    key={tier.id}
                    className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={tier.name}
                        aria-label={`اسم باقة الإعلان ${tier.name}`}
                        onChange={(e) =>
                          setDraftAdTiers((prev) =>
                            prev.map((item) =>
                              item.id === tier.id ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                      />
                      <button
                        type="button"
                        role="switch"
                        aria-checked={tier.active}
                        aria-label={`تفعيل باقة ${tier.name}`}
                        onClick={() =>
                          setDraftAdTiers((prev) =>
                            prev.map((item) =>
                              item.id === tier.id ? { ...item, active: !item.active } : item
                            )
                          )
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          tier.active ? 'bg-emerald-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            tier.active ? '-translate-x-6' : '-translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label
                          htmlFor={`ad-tier-days-${tier.id}`}
                          className="mb-1 block text-[10px] font-bold text-slate-600"
                        >
                          الأيام
                        </label>
                        <input
                          id={`ad-tier-days-${tier.id}`}
                          type="number"
                          min={1}
                          dir="ltr"
                          value={tier.durationDays}
                          onChange={(e) =>
                            setDraftAdTiers((prev) =>
                              prev.map((item) =>
                                item.id === tier.id
                                  ? { ...item, durationDays: e.target.value }
                                  : item
                              )
                            )
                          }
                          onBlur={() =>
                            setDraftAdTiers((prev) =>
                              prev.map((item) =>
                                item.id === tier.id
                                  ? {
                                      ...item,
                                      durationDays: String(
                                        commitNumericDraft(item.durationDays, {
                                          fallback: 1,
                                          min: 1,
                                          integer: true,
                                        })
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-left font-mono-tabular text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`ad-tier-price-${tier.id}`}
                          className="mb-1 block text-[10px] font-bold text-slate-600"
                        >
                          السعر
                        </label>
                        <input
                          id={`ad-tier-price-${tier.id}`}
                          type="number"
                          min={1}
                          step="any"
                          dir="ltr"
                          value={tier.priceAmount}
                          onChange={(e) =>
                            setDraftAdTiers((prev) =>
                              prev.map((item) =>
                                item.id === tier.id
                                  ? { ...item, priceAmount: e.target.value }
                                  : item
                              )
                            )
                          }
                          onBlur={() =>
                            setDraftAdTiers((prev) =>
                              prev.map((item) =>
                                item.id === tier.id
                                  ? {
                                      ...item,
                                      priceAmount: String(
                                        commitNumericDraft(item.priceAmount, {
                                          fallback: 1,
                                          min: 1,
                                        })
                                      ),
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-left font-mono-tabular text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-600">
                          العملة
                        </label>
                        <select
                          value={tier.currency}
                          onChange={(e) =>
                            setDraftAdTiers((prev) =>
                              prev.map((item) =>
                                item.id === tier.id
                                  ? { ...item, currency: e.target.value as Currency }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                        >
                          <option value="USD">USD</option>
                          <option value="SYP">SYP</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-600">
                          الظهور
                        </label>
                        <select
                          value={tier.targetAudience}
                          onChange={(e) =>
                            setDraftAdTiers((prev) =>
                              prev.map((item) =>
                                item.id === tier.id
                                  ? {
                                      ...item,
                                      targetAudience: e.target.value as AdTargetAudience,
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                        >
                          <option value="customers">شريط الزبائن</option>
                          <option value="merchants">شريط التجار</option>
                          <option value="all">الكل</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add New Ad Pricing Tier */}
              <form
                onSubmit={handleAddAdTier}
                className="space-y-2.5 border-t border-slate-100 pt-3"
              >
                <div className="text-xs font-bold text-slate-800">إضافة مدة إعلانية جديدة</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newAdTierName}
                    onChange={(e) => setNewAdTierName(e.target.value)}
                    placeholder="مثال: إعلان أسبوعين"
                    className="col-span-2 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    id="new-ad-tier-days"
                    type="number"
                    min={1}
                    dir="ltr"
                    value={newAdTierDays}
                    onChange={(e) => setNewAdTierDays(e.target.value)}
                    onBlur={() =>
                      setNewAdTierDays((prev) =>
                        String(
                          commitNumericDraft(prev, {
                            fallback: 1,
                            min: 1,
                            integer: true,
                          })
                        )
                      )
                    }
                    placeholder="الأيام"
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-left font-mono-tabular text-xs"
                  />
                  <input
                    id="new-ad-tier-price"
                    type="number"
                    min={1}
                    step="any"
                    dir="ltr"
                    value={newAdTierPrice}
                    onChange={(e) => setNewAdTierPrice(e.target.value)}
                    onBlur={() =>
                      setNewAdTierPrice((prev) =>
                        String(
                          commitNumericDraft(prev, {
                            fallback: 1,
                            min: 1,
                          })
                        )
                      )
                    }
                    placeholder="السعر"
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-left font-mono-tabular text-xs"
                  />
                  <select
                    value={newAdTierCurrency}
                    onChange={(e) => setNewAdTierCurrency(e.target.value as Currency)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="USD">دولار (USD)</option>
                    <option value="SYP">ليرة سورية (SYP)</option>
                  </select>
                  <select
                    value={newAdTierAudience}
                    onChange={(e) => setNewAdTierAudience(e.target.value as AdTargetAudience)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="customers">شريط الزبائن</option>
                    <option value="merchants">شريط التجار</option>
                    <option value="all">الكل</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة الباقة الإعلانية</span>
                </button>
              </form>
            </section>

            {/* Merchant Paid Ad Fulfillment Queue */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    طلبات إعلانات التجار ({merchantAdBookings.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    أكّد حوالة شام كاش لإشعار التاجر، ثم راجع الصورة 3:1 وانشرها مع مؤقت الانتهاء التلقائي
                  </p>
                </div>
                {pendingMerchantAdsCount > 0 && (
                  <span className="rounded-xl bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                    {pendingMerchantAdsCount} بانتظار إجراء الإدارة
                  </span>
                )}
              </div>

              {merchantAdBookings.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                  لا توجد حجوزات إعلانات من التجار حتى الآن.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {merchantAdBookings.map((booking) => {
                    const priceText =
                      booking.currency === 'USD'
                        ? `$${booking.priceAmount.toLocaleString('en-US')}`
                        : `${booking.priceAmount.toLocaleString('en-US')} ل.س`;
                    const audienceText =
                      booking.targetAudience === 'customers'
                        ? 'شريط الزبائن'
                        : booking.targetAudience === 'merchants'
                          ? 'شريط التجار'
                          : 'الكل';

                    return (
                      <article
                        key={booking.id}
                        data-testid={`admin-merchant-ad-${booking.id}`}
                        className="space-y-3 rounded-2xl border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-sm font-extrabold text-slate-900">
                                {booking.merchantName}
                              </span>
                              <span
                                className={`font-bold ${
                                  booking.status === 'live'
                                    ? 'text-emerald-700'
                                    : booking.status === 'pending_review'
                                      ? 'text-sky-700'
                                      : booking.status === 'awaiting_creative'
                                        ? 'text-indigo-700'
                                        : booking.status === 'rejected'
                                          ? 'text-red-600'
                                          : booking.status === 'expired'
                                            ? 'text-slate-500'
                                            : 'text-amber-700'
                                }`}
                              >
                                {booking.status === 'pending_payment'
                                  ? 'بانتظار تأكيد الدفع'
                                  : booking.status === 'awaiting_creative'
                                    ? 'تم إشعار التاجر لرفع الصورة والنص'
                                    : booking.status === 'pending_review'
                                      ? 'بانتظار مراجعة الصورة والنشر'
                                      : booking.status === 'live'
                                        ? 'منشور حالياً'
                                        : booking.status === 'expired'
                                          ? 'منتهي الصلاحية'
                                          : 'مرفوض'}
                              </span>
                            </div>

                            <div className="text-xs text-slate-600">
                              {booking.tierName} ({booking.durationDays} يوم) · {audienceText} ·{' '}
                              <strong className="font-mono-tabular text-slate-900">
                                {priceText}
                              </strong>
                            </div>

                            <div className="text-xs text-slate-500">
                              رقم الحوالة:{' '}
                              <span dir="ltr" className="font-mono-tabular font-bold text-slate-800">
                                {booking.transactionRef}
                              </span>
                              {booking.receiptNote ? ` · ${booking.receiptNote}` : ''}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {booking.status === 'pending_payment' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onConfirmMerchantAdPayment(booking.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>تأكيد الدفع وإشعار التاجر</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRejectMerchantAd(booking.id)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>رفض</span>
                                </button>
                              </>
                            )}

                            {booking.status === 'pending_review' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onPublishMerchantAd(booking.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>اعتماد ونشر الإعلان</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRejectMerchantAd(booking.id)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>رفض</span>
                                </button>
                              </>
                            )}

                            {booking.status === 'live' && (
                              <div className="flex flex-wrap items-center gap-2">
                                {booking.expiresAt && (
                                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                                    <Clock className="h-3.5 w-3.5" />
                                    <span>{formatRemainingCountdown(booking.expiresAt)}</span>
                                  </div>
                                )}
                                {(() => {
                                  const linkedBanner = booking.liveBannerId
                                    ? adBanners.find((b) => b.id === booking.liveBannerId)
                                    : adBanners.find((b) => b.merchantAdId === booking.id);
                                  if (!linkedBanner) return null;
                                  return (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onToggleAdBanner(linkedBanner.id)}
                                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                                          linkedBanner.active
                                            ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                        }`}
                                      >
                                        {linkedBanner.active ? (
                                          <>
                                            <PauseCircle className="h-3.5 w-3.5" />
                                            <span>إيقاف مؤقت</span>
                                          </>
                                        ) : (
                                          <>
                                            <PlayCircle className="h-3.5 w-3.5" />
                                            <span>تفعيل</span>
                                          </>
                                        )}
                                      </button>
                                      {!linkedBanner.cancelled && (
                                        <button
                                          type="button"
                                          onClick={() => onCancelAdBanner(linkedBanner.id)}
                                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                                        >
                                          <Ban className="h-3.5 w-3.5" />
                                          <span>إلغاء الإعلان</span>
                                        </button>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Creative Preview when submitted or live */}
                        {booking.adTitle && (
                          <div className="grid grid-cols-1 items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 md:grid-cols-12">
                            <div className="aspect-[3/1] w-full overflow-hidden bg-slate-100 md:col-span-5">
                              {booking.adImageDataUrl ? (
                                <img
                                  src={booking.adImageDataUrl}
                                  alt={booking.adTitle}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-slate-400">
                                  <ImageIcon className="h-5 w-5" />
                                </div>
                              )}
                            </div>
                            <div className="space-y-1 p-3 md:col-span-7">
                              <div className="text-xs font-extrabold text-slate-900">
                                {booking.adTitle}
                              </div>
                              <p className="line-clamp-2 text-[11px] text-slate-600">
                                {booking.adDescription}
                              </p>
                              {booking.adActionLabel && (
                                <span className="inline-block rounded-lg bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                  {booking.adActionLabel}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Existing Manual Admin Banner Creator & Active Banners List */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Create / Edit Ad Banner Form */}
            <section
              data-testid="admin-ad-form-section"
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editingAdId ? 'تعديل الإعلان الحالي' : 'إنشاء إعلان بانر رئيسي أو شريط علوي'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    اربط الإعلان بالتاجر المعلن داخل التطبيق وتاريخ الانتهاء دون كشف أرقام هواتف أو روابط خارجية
                  </p>
                </div>
                {editingAdId && (
                  <button
                    type="button"
                    onClick={resetAdForm}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              {adFormFeedback && (
                <div
                  role="status"
                  data-testid="ad-form-feedback"
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
                    adFormFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {adFormFeedback.text}
                </div>
              )}

              <form onSubmit={handleSaveAdBanner} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ad-placement" className="mb-1 block text-xs font-bold text-slate-700">
                      موقع العرض
                    </label>
                    <select
                      id="ad-placement"
                      value={adPlacement}
                      onChange={(e) => {
                        const nextPlacement = e.target.value as AdBannerPlacement;
                        setAdPlacement(nextPlacement);
                        if (nextPlacement === 'hero') {
                          setAdTargetAudience('customers');
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="hero">منطقة البانر الرئيسي (Hero Slider)</option>
                      <option value="both">البانر الرئيسي + الشريط العلوي</option>
                      <option value="top_strip">الشريط العلوي فقط</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ad-audience" className="mb-1 block text-xs font-bold text-slate-700">
                      الفئة المستهدفة
                    </label>
                    <select
                      id="ad-audience"
                      value={adPlacement === 'hero' ? 'customers' : adTargetAudience}
                      disabled={adPlacement === 'hero'}
                      onChange={(e) => setAdTargetAudience(e.target.value as AdTargetAudience)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      <option value="customers">الزبائن فقط</option>
                      <option value="all">الجميع (الزبائن والتجار)</option>
                      <option value="merchants">التجار فقط</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ad-merchant-id" className="mb-1 block text-xs font-bold text-slate-700">
                      حساب التاجر المعلن (يستقبل الطلبات الخاصة)
                    </label>
                    <select
                      id="ad-merchant-id"
                      value={adMerchantId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setAdMerchantId(nextId);
                        const found = merchants.find((m) => m.id === nextId);
                        if (found) {
                          setAdMerchantName(found.shopName);
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="">اختر حساب التاجر...</option>
                      {merchants.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.shopName} ({m.city})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ad-merchant-name" className="mb-1 block text-xs font-bold text-slate-700">
                      اسم المتجر الظاهر بالإعلان
                    </label>
                    <input
                      id="ad-merchant-name"
                      type="text"
                      value={adMerchantName}
                      onChange={(e) => setAdMerchantName(e.target.value)}
                      placeholder="مثال: اسم المتجر أو الورشة المعلنة"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="ad-expires-date" className="text-xs font-bold text-slate-700">
                      تاريخ انتهاء الإعلان
                    </label>
                    {adExpiresDate && (
                      <button
                        type="button"
                        onClick={() => setAdExpiresDate('')}
                        className="text-[10px] font-semibold text-slate-500 hover:text-rose-600"
                      >
                        مسح التاريخ
                      </button>
                    )}
                  </div>
                  <input
                    id="ad-expires-date"
                    type="date"
                    dir="ltr"
                    value={adExpiresDate}
                    onChange={(e) => setAdExpiresDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    محمي بنظام منع التحايل: لا يظهر رقم هاتف التاجر للزبائن وتُوجّه الطلبات عبر زر «اطلب عرض سعر مباشر» فقط.
                  </p>
                </div>

                <div>
                  <label htmlFor="ad-title" className="mb-1 block text-xs font-bold text-slate-700">
                    عنوان الإعلان الرئيسي
                  </label>
                  <input
                    id="ad-title"
                    type="text"
                    value={adTitle}
                    onChange={(e) => setAdTitle(e.target.value)}
                    placeholder="مثال: منظومات طاقة شمسية هجينة مع كفالة 5 سنوات"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ad-desc" className="mb-1 block text-xs font-bold text-slate-700">
                    النص الترويجي المختصر
                  </label>
                  <textarea
                    id="ad-desc"
                    rows={2}
                    value={adDescription}
                    onChange={(e) => setAdDescription(e.target.value)}
                    placeholder="وصف سريع يوضح العرض والميزة للمستخدم..."
                    className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ad-cta" className="mb-1 block text-xs font-bold text-slate-700">
                    نص زر الإجراء (اختياري)
                  </label>
                  <input
                    id="ad-cta"
                    type="text"
                    value={adActionLabel}
                    onChange={(e) => setAdActionLabel(e.target.value)}
                    placeholder="مثال: اطلب عرض سعر مباشر / اطلب تسعيرة من المعلن"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-3">
                  <div>
                    <span className="mb-1.5 block text-xs font-bold text-slate-700">
                      نوع الإعلان (صورة أو فيديو)
                    </span>
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        data-testid="ad-media-type-image"
                        onClick={() => {
                          setAdMediaType('image');
                          setAdFormFeedback(null);
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                          adMediaType === 'image'
                            ? 'bg-white text-emerald-700 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>صورة</span>
                      </button>
                      <button
                        type="button"
                        data-testid="ad-media-type-video"
                        onClick={() => {
                          setAdMediaType('video');
                          setAdFormFeedback(null);
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                          adMediaType === 'video'
                            ? 'bg-white text-emerald-700 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>فيديو (MP4 / WebM)</span>
                      </button>
                    </div>
                  </div>

                  {adMediaType === 'image' ? (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">صورة الإعلان</span>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                          <Upload className="h-3 w-3" />
                          <span>رفع صورة من جهازك</span>
                          <input
                            id="ad-image-upload"
                            type="file"
                            accept="image/*"
                            onChange={handleAdImageUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <input
                        id="ad-image-url"
                        type="url"
                        dir="ltr"
                        value={adImageUrl}
                        onChange={(e) => setAdImageUrl(e.target.value)}
                        placeholder="https://example.com/banner.jpg"
                        className="mb-2 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-left font-mono-tabular text-[11px] text-slate-800 focus:border-emerald-600 focus:outline-none"
                      />

                      {adImageUrl && (
                        <div className="mb-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                          <img
                            src={adImageUrl}
                            alt="معاينة صورة الإعلان"
                            referrerPolicy="no-referrer"
                            className="h-24 w-full object-cover"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        {AD_IMAGE_PRESETS.map((preset) => {
                          const selected = adImageUrl === preset.imageUrl;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setAdImageUrl(preset.imageUrl)}
                              className={`overflow-hidden rounded-xl border text-right transition-colors ${
                                selected
                                  ? 'border-emerald-600 ring-2 ring-emerald-500/30'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <img
                                src={preset.imageUrl}
                                alt={preset.label}
                                referrerPolicy="no-referrer"
                                className="h-14 w-full object-cover"
                              />
                              <div className="truncate bg-slate-50 px-1.5 py-1 text-[10px] font-semibold text-slate-700">
                                {preset.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="ad-video-url" className="text-xs font-bold text-slate-700">
                          رابط أو ملف الفيديو (MP4 / WebM)
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                          <Upload className="h-3 w-3" />
                          <span>رفع فيديو من جهازك</span>
                          <input
                            id="ad-video-upload"
                            data-testid="ad-video-upload-input"
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime,video/*"
                            onChange={handleAdVideoUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <input
                        id="ad-video-url"
                        data-testid="ad-video-url-input"
                        type="url"
                        dir="ltr"
                        value={adVideoUrl.startsWith('data:video/') ? '' : adVideoUrl}
                        onChange={(e) => {
                          setAdVideoUrl(e.target.value);
                          setAdFormFeedback(null);
                        }}
                        placeholder="https://example.com/ad-video.mp4"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />

                      {adVideoUrl.startsWith('data:video/') && (
                        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                          <span>تم إرفاق ملف فيديو من جهازك بنجاح</span>
                          <button
                            type="button"
                            onClick={() => setAdVideoUrl('')}
                            className="text-rose-600 hover:underline"
                          >
                            إزالة
                          </button>
                        </div>
                      )}

                      {adVideoUrl && (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                          <video
                            src={adVideoUrl}
                            autoPlay
                            muted
                            loop
                            playsInline
                            className="h-28 w-full object-cover"
                          />
                        </div>
                      )}

                      <p className="text-[11px] text-slate-500">
                        يتم تشغيل فيديو الإعلان تلقائياً بشكل صامت ومتكرر داخل بطاقة العرض بحد أقصى 15 ميجابايت للملفات المرفوعة.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-slate-800">تفعيل الإعلان فور الحفظ</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={adActive}
                    aria-label="حالة تفعيل الإعلان"
                    onClick={() => setAdActive((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      adActive ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        adActive ? '-translate-x-6' : '-translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="submit"
                  data-testid="submit-admin-ad-btn"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  <span>{editingAdId ? 'حفظ تعديلات الإعلان' : 'إضافة ونشر الإعلان'}</span>
                </button>
              </form>
            </section>

            {/* Existing Ads List with Live Toggles */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    قائمة الإعلانات والبنرات ({adBanners.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    يمكنك تشغيل أو إيقاف أو تعديل أو حذف أي إعلان في البانر الرئيسي أو الشريط العلوي
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setAdListPlacementFilter('all')}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      adListPlacementFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    الكل ({adBanners.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdListPlacementFilter('hero')}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      adListPlacementFilter === 'hero'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    البانر الرئيسي
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdListPlacementFilter('top_strip')}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      adListPlacementFilter === 'top_strip'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    الشريط العلوي
                  </button>
                </div>
              </div>

              {(() => {
                const filteredBanners = adBanners.filter((ad) => {
                  if (adListPlacementFilter === 'all') return true;
                  const p = ad.placement ?? 'top_strip';
                  if (adListPlacementFilter === 'hero') {
                    return p === 'hero' || p === 'both' || Boolean(ad.merchantAdId);
                  }
                  return p === 'top_strip' || p === 'both';
                });

                if (filteredBanners.length === 0) {
                  return (
                    <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                      لا توجد إعلانات مطابقة حالياً. عند إيقاف جميع إعلانات البانر الرئيسي، تظهر صورة مناقصة الترويجية الافتراضية تلقائياً للزبون.
                    </div>
                  );
                }

                return (
                  <div className="space-y-3" data-testid="admin-ads-list">
                    {filteredBanners.map((ad) => {
                      const expired = isAdBannerExpired(ad.expiresAt);
                      const resolvedMedia = resolveAdBannerMedia(ad);
                      const effectivePlacement = ad.placement ?? 'top_strip';
                      const placementLabel =
                        effectivePlacement === 'hero'
                          ? 'البانر الرئيسي (Hero)'
                          : effectivePlacement === 'both'
                            ? 'البانر الرئيسي + الشريط'
                            : 'الشريط العلوي';

                      return (
                        <article
                          key={ad.id}
                          data-testid={`admin-ad-item-${ad.id}`}
                          className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                            ad.active && !ad.cancelled && !expired
                              ? 'border-slate-200 bg-white'
                              : 'border-slate-200 bg-slate-50/75 opacity-85'
                          }`}
                        >
                          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                            <div className="flex items-start gap-3.5">
                              {resolvedMedia.mediaType === 'video' && resolvedMedia.mediaUrl ? (
                                <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                                  <video
                                    src={resolvedMedia.mediaUrl}
                                    muted
                                    loop
                                    playsInline
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                    <Video className="h-2.5 w-2.5" />
                                    فيديو
                                  </span>
                                </div>
                              ) : resolvedMedia.mediaUrl ? (
                                <img
                                  src={resolvedMedia.mediaUrl}
                                  alt={ad.title}
                                  referrerPolicy="no-referrer"
                                  className="h-16 w-24 shrink-0 rounded-xl border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-400">
                                  <ImageIcon className="h-5 w-5" />
                                </div>
                              )}
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                  <span
                                    data-testid={`admin-ad-status-${ad.id}`}
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 ${
                                      ad.cancelled
                                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                                        : !ad.active
                                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                                          : expired
                                            ? 'border-rose-200 bg-rose-50 text-rose-600'
                                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    }`}
                                  >
                                    {ad.cancelled
                                      ? 'ملغي'
                                      : !ad.active
                                        ? 'متوقف مؤقتاً'
                                        : expired
                                          ? 'منتهي الصلاحية'
                                          : 'مفعّل'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800">
                                    {placementLabel}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                                    {resolvedMedia.mediaType === 'video' ? 'فيديو' : 'صورة'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-indigo-700">
                                    {ad.targetAudience === 'customers'
                                      ? 'الزبائن فقط'
                                      : ad.targetAudience === 'merchants'
                                        ? 'التجار فقط'
                                        : 'الجميع'}
                                  </span>
                                </div>
                                <h3 className="text-sm font-bold text-slate-900">{ad.title}</h3>
                                <p className="line-clamp-2 text-xs text-slate-600">{ad.description}</p>
                                {(ad.merchantName || ad.expiresAt) && (
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-slate-500">
                                    {ad.merchantName && (
                                      <span className="font-semibold text-slate-700">
                                        التاجر المعلن: {ad.merchantName}
                                      </span>
                                    )}
                                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                                      طلب عرض سعر داخل التطبيق
                                    </span>
                                    {ad.expiresAt && (
                                      <span className="font-mono-tabular">
                                        ينتهي: {ad.expiresAt.slice(0, 10)}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Explicit Admin Controls: Activate / Pause, Cancel Ad, Edit, Delete */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                data-testid={`toggle-ad-btn-${ad.id}`}
                                aria-label={ad.active ? `إيقاف مؤقت لإعلان ${ad.title}` : `تفعيل إعلان ${ad.title}`}
                                onClick={() => onToggleAdBanner(ad.id)}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                                  ad.active
                                    ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                }`}
                              >
                                {ad.active ? (
                                  <>
                                    <PauseCircle className="h-3.5 w-3.5" />
                                    <span>إيقاف مؤقت</span>
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle className="h-3.5 w-3.5" />
                                    <span>تفعيل</span>
                                  </>
                                )}
                              </button>

                              {!ad.cancelled && (
                                <button
                                  type="button"
                                  data-testid={`cancel-ad-btn-${ad.id}`}
                                  aria-label={`إلغاء إعلان ${ad.title}`}
                                  onClick={() => onCancelAdBanner(ad.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  <span>إلغاء الإعلان</span>
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditAd(ad)}
                                aria-label={`تعديل إعلان ${ad.title}`}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>تعديل</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onDeleteAdBanner(ad.id)}
                                aria-label={`حذف نهائي لإعلان ${ad.title}`}
                                title="حذف نهائي"
                                className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          </div>
        </div>
      )}

      {/* Tab 2: Dynamic Categories & Smart Questions Manager + Tier Costs */}
      {activeTab === 'tiers' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Dynamic Categories & Smart Questions Manager */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  إدارة التصنيفات والأسئلة الذكية
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  أضف أو عدّل التصنيفات والأيقونات والأسئلة الذكية، مع مزامنة فورية لواجهة الزبائن والتجار
                </p>
              </div>
              <button
                type="button"
                data-testid="add-category-btn"
                onClick={openAddCategoryModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة تصنيف جديد</span>
              </button>
            </div>

            {catToast && (
              <div
                data-testid="category-save-toast"
                role="status"
                className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                  catToast.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                <span>{catToast.text}</span>
                <button
                  type="button"
                  onClick={() => setCatToast(null)}
                  className="text-slate-500 hover:text-slate-800"
                  aria-label="إغلاق التنبيه"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Regional Coverage Filter Bar for Merchant Quorum Verification */}
            <div
              data-testid="admin-category-region-filter"
              className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                  <MapPin className="h-4 w-4 text-emerald-700" />
                  <span>عداد التجار والورشات وتصفية التغطية الجغرافية</span>
                </div>
                <span className="font-mono-tabular text-[11px] font-bold text-emerald-800">
                  {catMerchantCityFilter === 'all'
                    ? `إجمالي التجار بالمنصة: ${merchants.length}`
                    : `تجار ${catMerchantCityFilter}${
                        catMerchantDistrictFilter !== 'all' ? ` · ${catMerchantDistrictFilter}` : ''
                      }: ${
                        merchants.filter(
                          (m) =>
                            m.city === catMerchantCityFilter &&
                            (catMerchantDistrictFilter === 'all' ||
                              resolveMerchantDistricts(m).includes(catMerchantDistrictFilter))
                        ).length
                      }`}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  aria-label="تصفية العداد حسب المحافظة"
                  data-testid="admin-cat-city-filter"
                  value={catMerchantCityFilter}
                  onChange={(e) => {
                    setCatMerchantCityFilter(e.target.value);
                    setCatMerchantDistrictFilter('all');
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="all">كل المحافظات (الجميع)</option>
                  {Object.keys(SYRIAN_CITIES).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="تصفية العداد حسب الحي أو المنطقة"
                  data-testid="admin-cat-district-filter"
                  disabled={catMerchantCityFilter === 'all'}
                  value={catMerchantDistrictFilter}
                  onChange={(e) => setCatMerchantDistrictFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="all">
                    {catMerchantCityFilter === 'all'
                      ? 'اختر محافظة لعرض أحيائها'
                      : `كل أحياء ${catMerchantCityFilter}`}
                  </option>
                  {(SYRIAN_CITIES[catMerchantCityFilter] ?? []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                {catMerchantCityFilter !== 'all' ? (
                  <button
                    type="button"
                    data-testid="admin-cat-reset-region-filter"
                    onClick={() => {
                      setCatMerchantCityFilter('all');
                      setCatMerchantDistrictFilter('all');
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    إعادة ضبط الفلتر الجغرافي
                  </button>
                ) : (
                  <div className="flex items-center rounded-xl border border-emerald-200/70 bg-white/80 px-3 py-2 text-[11px] font-medium text-slate-600">
                    راقب عدد التجار بكل تخصص قبل فتح القسم للزبائن
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3" data-testid="admin-categories-list">
              {categories.map((cat) => {
                const catStatus = resolveAvailabilityStatus(cat);
                const isHidden = catStatus === 'hidden';
                const isPreparing = catStatus === 'preparing_for_customer';
                const effectiveCost =
                  cat.defaultPointCost ?? adminSettings.tierCosts[cat.defaultTier];
                const catStats = computeSpecialtyMerchantStats({
                  merchants,
                  categoryId: cat.id,
                  cityFilter: catMerchantCityFilter,
                  districtFilter: catMerchantDistrictFilter,
                });
                const regionBreakdownOpen = expandedRegionStatsCatId === cat.id;

                return (
                  <article
                    key={cat.id}
                    data-testid={`admin-category-card-${cat.id}`}
                    className={`rounded-2xl border p-4 transition-colors ${
                      catStatus === 'active'
                        ? 'border-slate-200 bg-slate-50/60'
                        : isPreparing
                          ? 'border-amber-200 bg-amber-50/35'
                          : 'border-slate-200 bg-slate-100/70 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <CategoryThumbnail
                          category={cat}
                          sizeClassName="h-14 w-14"
                          roundedClassName="rounded-xl"
                          className={isHidden ? 'opacity-70 grayscale' : ''}
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">{cat.name}</h3>
                            <span
                              data-testid={`admin-cat-status-badge-${cat.id}`}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                catStatus === 'active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isPreparing
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {getAvailabilityStatusLabel(catStatus)}
                            </span>
                            {cat.requireVerifiedMerchant && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                <Lock className="h-3 w-3" />
                                <span>موثق إلزامي</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">{cat.description}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
                            <span
                              data-testid={`admin-cat-merchant-count-${cat.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-0.5 font-bold text-emerald-900"
                            >
                              <Users className="h-3.5 w-3.5 text-emerald-700" />
                              <span className="font-mono-tabular">
                                {catStats.totalCount} تاجر/ورشة مسجّلة
                              </span>
                              <span className="text-slate-300">|</span>
                              <span className="font-mono-tabular text-emerald-700">
                                {catStats.verifiedCount} موثق
                              </span>
                              {catMerchantCityFilter !== 'all' &&
                                catStats.allRegionsTotalCount !== catStats.totalCount && (
                                  <span className="font-mono-tabular text-[10px] font-medium text-slate-500">
                                    (من أصل {catStats.allRegionsTotalCount})
                                  </span>
                                )}
                            </span>
                            {catStats.byCity.length > 0 && (
                              <button
                                type="button"
                                data-testid={`admin-cat-regions-toggle-${cat.id}`}
                                onClick={() =>
                                  setExpandedRegionStatsCatId((prev) =>
                                    prev === cat.id ? null : cat.id
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                              >
                                <MapPin className="h-3 w-3 text-slate-500" />
                                <span>توزيع المناطق ({catStats.byCity.length})</span>
                                {regionBreakdownOpen ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                            )}
                            <span>{(cat.subCategories ?? []).length} تخصصات فرعية</span>
                            <span>·</span>
                            <span>{cat.questions.length} أسئلة ذكية</span>
                            <span>·</span>
                            <span className="font-mono-tabular">
                              التكلفة: {effectiveCost} نقطة{' '}
                              {cat.defaultPointCost ? '(مخصص)' : `(حسب ${cat.defaultTier})`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          role="group"
                          aria-label={`حالة التوفر لـ ${cat.name}`}
                          data-testid={`admin-cat-availability-${cat.id}`}
                          className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1"
                        >
                          {(
                            [
                              { id: 'active' as const, label: 'مفعّل للجميع' },
                              {
                                id: 'preparing_for_customer' as const,
                                label: 'قيد التجهيز (للتجار)',
                              },
                              { id: 'hidden' as const, label: 'مخفي' },
                            ] as const
                          ).map((opt) => {
                            const selected = catStatus === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`admin-cat-status-${cat.id}-${opt.id}`}
                                aria-pressed={selected}
                                onClick={() => applyCategoryAvailability(cat, opt.id)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                  selected
                                    ? opt.id === 'active'
                                      ? 'bg-emerald-600 text-white'
                                      : opt.id === 'preparing_for_customer'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-slate-700 text-white'
                                    : 'text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          data-testid={`admin-edit-category-${cat.id}`}
                          onClick={() => openEditCategoryModal(cat)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>تعديل</span>
                        </button>

                        <button
                          type="button"
                          disabled={categories.length <= 1}
                          onClick={() => {
                            if (categories.length <= 1) return;
                            onDeleteCategory(cat.id);
                            setCatToast({
                              type: 'success',
                              text: `تم حذف التصنيف "${cat.name}" وتحديث القوائم فوراً.`,
                            });
                          }}
                          aria-label={`حذف ${cat.name}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>

                    {regionBreakdownOpen && catStats.byCity.length > 0 && (
                      <div
                        data-testid={`admin-cat-regions-panel-${cat.id}`}
                        className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-2 lg:grid-cols-3"
                      >
                        {catStats.byCity.map((bucket) => (
                          <div
                            key={bucket.city}
                            className="rounded-xl border border-slate-200 bg-white p-2.5"
                          >
                            <div className="flex items-center justify-between text-xs font-extrabold text-slate-900">
                              <span>{bucket.city}</span>
                              <span className="font-mono-tabular text-emerald-700">
                                {bucket.total} ({bucket.verified} موثق)
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {bucket.districts.map((dist) => (
                                <span
                                  key={dist.district}
                                  className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                                >
                                  {dist.district}:{' '}
                                  <span className="font-mono-tabular font-bold text-slate-900">
                                    {dist.total}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {(cat.subCategories ?? []).length > 0 && (
                      <div className="mt-3 space-y-2 border-t border-slate-200/80 pt-3">
                        <div className="text-[11px] font-bold text-slate-700">
                          التخصصات الفرعية وحالة التوفر ({(cat.subCategories ?? []).length}):
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {(cat.subCategories ?? []).map((sub) => {
                            const subStatus = resolveAvailabilityStatus(sub);
                            const subStats = computeSpecialtyMerchantStats({
                              merchants,
                              categoryId: cat.id,
                              subCategoryId: sub.id,
                              cityFilter: catMerchantCityFilter,
                              districtFilter: catMerchantDistrictFilter,
                            });
                            return (
                              <div
                                key={sub.id}
                                data-testid={`admin-card-subcat-${cat.id}-${sub.id}`}
                                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                                  subStatus === 'active'
                                    ? 'border-emerald-200 bg-white'
                                    : subStatus === 'preparing_for_customer'
                                      ? 'border-amber-200 bg-amber-50/50'
                                      : 'border-slate-200 bg-slate-100/80 opacity-80'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`truncate text-xs font-bold ${
                                      subStatus === 'hidden'
                                        ? 'text-slate-500 line-through'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {sub.name}
                                  </div>
                                  <div
                                    data-testid={`admin-subcat-merchant-count-${cat.id}-${sub.id}`}
                                    className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-600"
                                  >
                                    <span className="font-mono-tabular font-bold text-emerald-800">
                                      {subStats.totalCount} مسجّل
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="font-mono-tabular text-slate-500">
                                      {subStats.verifiedCount} موثق
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-slate-700">
                                      {sub.defaultPointCost ?? effectiveCost} نقطة
                                    </span>
                                    {catMerchantCityFilter !== 'all' &&
                                      subStats.allRegionsTotalCount !== subStats.totalCount && (
                                        <span className="font-mono-tabular text-slate-400">
                                          / {subStats.allRegionsTotalCount} إجمالاً
                                        </span>
                                      )}
                                  </div>
                                </div>
                                <select
                                  aria-label={`حالة التوفر للتخصص ${sub.name}`}
                                  data-testid={`admin-card-subcat-status-${cat.id}-${sub.id}`}
                                  value={subStatus}
                                  onChange={(e) =>
                                    applySubCategoryAvailability(
                                      cat,
                                      sub,
                                      e.target.value as CategoryAvailabilityStatus
                                    )
                                  }
                                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold focus:outline-none ${
                                    subStatus === 'active'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : subStatus === 'preparing_for_customer'
                                        ? 'border-amber-300 bg-amber-100 text-amber-900'
                                        : 'border-slate-300 bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  <option value="active">مفعّل للجميع</option>
                                  <option value="preparing_for_customer">
                                    قيد التجهيز (للتجار فقط)
                                  </option>
                                  <option value="hidden">مخفي</option>
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {cat.questions.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-3">
                        {cat.questions.map((q, qIdx) => (
                          <div
                            key={q.id}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                          >
                            <div className="text-[11px] font-bold text-slate-800">
                              {qIdx + 1}. {q.label}
                            </div>
                            <div className="mt-1 text-[10px] text-slate-500">
                              {q.options.join(' · ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* Global Tier Costs & Max Bid Cap */}
          <section className="space-y-4 self-start rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-4">
            <h2 className="text-base font-bold text-slate-900">
              تسعير المستويات العام وسقف العروض
            </h2>
            <p className="text-xs text-slate-500">
              يُطبّق تلقائياً على التصنيفات التي لا تملك تكلفة نقاط مخصصة
            </p>

            <div className="space-y-3">
              {(
                [
                  { id: 'tier1' as RequestTier, label: 'المستوى 1 (طلب صغير / سريع)' },
                  { id: 'tier2' as RequestTier, label: 'المستوى 2 (طلب متوسط)' },
                  { id: 'tier3' as RequestTier, label: 'المستوى 3 (طلب كبير أو جملة)' },
                ] as const
              ).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3"
                >
                  <label htmlFor={`tier-${t.id}`} className="text-xs font-bold text-slate-800">
                    {t.label}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`tier-${t.id}`}
                      type="number"
                      min={1}
                      max={200}
                      dir="ltr"
                      value={draftTierCosts[t.id] ?? ''}
                      onChange={(e) =>
                        setDraftTierCosts((prev) => ({
                          ...prev,
                          [t.id]: e.target.value,
                        }))
                      }
                      onBlur={() => commitTierCostDraft(t.id)}
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-center font-mono-tabular text-xs font-bold"
                    />
                    <span className="text-xs text-slate-500">نقطة</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
              <label htmlFor="max-bids-input" className="text-xs font-bold text-slate-800">
                الحد الأقصى للعروض لكل طلب
              </label>
              <input
                id="max-bids-input"
                type="number"
                min={2}
                max={15}
                dir="ltr"
                value={draftMaxBids}
                onChange={(e) => setDraftMaxBids(e.target.value)}
                onBlur={commitMaxBidsDraft}
                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-center font-mono-tabular text-xs font-bold"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
              <div>
                <label htmlFor="max-open-requests-input" className="text-xs font-bold text-slate-800">
                  الحد الأقصى للطلبات المفتوحة لكل زبون في نفس الوقت
                </label>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  يمنع إرسال طلبات عشوائية متتالية قبل إغلاق أو اعتماد الطلبات القائمة
                </p>
              </div>
              <input
                id="max-open-requests-input"
                data-testid="admin-max-open-requests-input"
                type="number"
                min={1}
                max={20}
                dir="ltr"
                value={draftMaxOpenRequests}
                onChange={(e) => setDraftMaxOpenRequests(e.target.value)}
                onBlur={commitMaxOpenRequestsDraft}
                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-center font-mono-tabular text-xs font-bold"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-4 py-3">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  إلزام التوثيق لعروض المستوى 3
                </div>
                <div className="text-[11px] text-slate-500">
                  يسمح فقط للتجار الموثقين بالمنافسة على طلبات الجملة
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={adminSettings.requireVerifiedForTier3}
                aria-label="إلزام التوثيق للمستوى 3"
                onClick={() =>
                  onUpdateSettings({
                    requireVerifiedForTier3: !adminSettings.requireVerifiedForTier3,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  adminSettings.requireVerifiedForTier3 ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    adminSettings.requireVerifiedForTier3 ? '-translate-x-6' : '-translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    التسجيل الصوتي في طلبات الزبائن
                  </div>
                  <div className="text-[11px] text-slate-500">
                    السماح بإرفاق رسالة صوتية مع الاكتفاء بعنوان/وصف مختصر (5 أحرف)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  data-testid="admin-tiers-voice-toggle"
                  aria-checked={adminSettings.voiceNotesEnabled !== false}
                  aria-label="تفعيل التسجيل الصوتي للطلبات"
                  onClick={() =>
                    onUpdateSettings({
                      voiceNotesEnabled: adminSettings.voiceNotesEnabled === false,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    adminSettings.voiceNotesEnabled !== false ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      adminSettings.voiceNotesEnabled !== false ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                <label
                  htmlFor="tiers-max-voice-seconds-input"
                  className="text-xs font-bold text-slate-700"
                >
                  الحد الأقصى للتسجيل الصوتي (ثانية)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="tiers-max-voice-seconds-input"
                    data-testid="admin-tiers-max-voice-seconds-input"
                    type="number"
                    min={MIN_VOICE_NOTE_SECONDS}
                    max={MAX_VOICE_NOTE_SECONDS}
                    dir="ltr"
                    disabled={adminSettings.voiceNotesEnabled === false}
                    value={draftMaxVoiceSeconds}
                    onChange={(e) => setDraftMaxVoiceSeconds(e.target.value)}
                    onBlur={commitMaxVoiceSecondsDraft}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono-tabular text-xs font-bold disabled:opacity-50"
                  />
                  <span className="text-xs text-slate-500">ثانية</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: AI & Security Moderation */}
      {activeTab === 'moderation' && (
        <div className="space-y-5">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  التحكم بميزات الذكاء الاصطناعي في المنصة
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  تفعيل أو إيقاف: تنظيم نص الطلب، تحسين صياغة عرض التاجر، ملخص مقارنة العروض، وفحص التنبيهات
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={adminSettings.aiFeaturesEnabled}
              aria-label="تفعيل ميزات الذكاء الاصطناعي"
              onClick={() =>
                onUpdateSettings({ aiFeaturesEnabled: !adminSettings.aiFeaturesEnabled })
              }
              className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
                adminSettings.aiFeaturesEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  adminSettings.aiFeaturesEnabled ? '-translate-x-7' : '-translate-x-1'
                }`}
              />
            </button>
          </section>

          <section
            data-testid="admin-voice-note-settings"
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Mic className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    التسجيل الصوتي لطلبات الزبائن
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    تفعيل أو إيقاف مسجل الصوت في نموذج إنشاء الطلب وتحديد المدة القصوى بالثواني (الافتراضي 30 ثانية)
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                data-testid="admin-voice-toggle"
                aria-checked={adminSettings.voiceNotesEnabled !== false}
                aria-label="تفعيل التسجيل الصوتي للطلبات"
                onClick={() =>
                  onUpdateSettings({
                    voiceNotesEnabled: adminSettings.voiceNotesEnabled === false,
                  })
                }
                className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
                  adminSettings.voiceNotesEnabled !== false ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    adminSettings.voiceNotesEnabled !== false ? '-translate-x-7' : '-translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <label
                  htmlFor="max-voice-seconds-input"
                  className="text-xs font-bold text-slate-800"
                >
                  الحد الأقصى لمدة التسجيل الصوتي (بالثواني)
                </label>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  المسموح من {MIN_VOICE_NOTE_SECONDS} إلى {MAX_VOICE_NOTE_SECONDS} ثانية — يتوقف التسجيل تلقائياً عند بلوغ المدة المحددة
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="max-voice-seconds-input"
                  data-testid="admin-max-voice-seconds-input"
                  type="number"
                  min={MIN_VOICE_NOTE_SECONDS}
                  max={MAX_VOICE_NOTE_SECONDS}
                  dir="ltr"
                  disabled={adminSettings.voiceNotesEnabled === false}
                  value={draftMaxVoiceSeconds}
                  onChange={(e) => setDraftMaxVoiceSeconds(e.target.value)}
                  onBlur={commitMaxVoiceSecondsDraft}
                  className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-center font-mono-tabular text-xs font-bold disabled:opacity-50"
                />
                <span className="text-xs font-medium text-slate-600">ثانية</span>
              </div>
            </div>
          </section>

          {(() => {
            const customerSummaries = buildCustomerOpenRequestSummaries(
              requests,
              adminSettings.maxOpenRequestsPerCustomer
            );
            const atLimitCount = customerSummaries.filter((c) => c.atLimit).length;
            const otpMerchantsCount = merchants.filter((m) => m.phoneVerified).length;
            return (
              <section
                data-testid="admin-customer-open-requests-monitor"
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      مراقبة جدية الحسابات والطلبات المفتوحة للزبائن
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      الحد المفعّل حالياً:{' '}
                      <strong className="font-mono-tabular text-slate-900">
                        {adminSettings.maxOpenRequestsPerCustomer || DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER}
                      </strong>{' '}
                      طلبات مفتوحة كحد أقصى للزبون · تجار موثقون بالهاتف (OTP):{' '}
                      <strong className="font-mono-tabular text-emerald-700">
                        {otpMerchantsCount} / {merchants.length}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700">
                      حسابات زبائن نشطة: <span className="font-mono-tabular">{customerSummaries.length}</span>
                    </span>
                    <span
                      className={`rounded-xl border px-3 py-1.5 ${
                        atLimitCount > 0
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      عند الحد الأقصى: <span className="font-mono-tabular">{atLimitCount}</span>
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {customerSummaries.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      لا توجد طلبات زبائن مفتوحة للمراقبة حالياً.
                    </div>
                  ) : (
                    customerSummaries.map((c) => {
                      const banStatus = checkAccountBanStatus(bannedAccounts, {
                        userId: c.customerId,
                        phone: c.customerPhone,
                      });
                      return (
                        <div
                          key={c.customerId}
                          data-testid={`admin-customer-monitor-${c.customerId}`}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                            banStatus.banned
                              ? 'border-rose-200 bg-rose-50/40'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900">{c.customerName}</span>
                              {banStatus.banned ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                                  <Ban className="h-3 w-3" />
                                  <span>محظور ومطرود</span>
                                </span>
                              ) : c.phoneVerified ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                  <Phone className="h-3 w-3" />
                                  <span>هاتف موثق</span>
                                </span>
                              ) : (
                                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                  بانتظار توثيق الهاتف
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              <span dir="ltr" className="font-mono-tabular">
                                {c.customerPhone || 'بدون هاتف'}
                              </span>{' '}
                              · {c.city} - {c.district} · إجمالي الطلبات:{' '}
                              <span className="font-mono-tabular font-semibold">{c.totalCount}</span> · مُرساة:{' '}
                              <span className="font-mono-tabular font-semibold">{c.awardedCount}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-extrabold ${
                                c.atLimit
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              مفتوح: {c.openCount} / {c.maxAllowed}
                            </span>
                            {!banStatus.banned && onBanAccount && (
                              <button
                                type="button"
                                data-testid={`admin-ban-customer-security-btn-${c.customerId}`}
                                onClick={() =>
                                  handleOpenBanModal({
                                    role: 'customer',
                                    accountId: c.customerId,
                                    displayName: c.customerName,
                                    phone: c.customerPhone,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                              >
                                <Ban className="h-3 w-3" />
                                <span>طرد / حظر نهائي</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })()}

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">
              طابور مراجعة تنبيهات التحايل والعروض الوهمية
            </h2>

            <div className="space-y-3">
              {flaggedAlerts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  لا توجد تنبيهات أو بلاغات مشبوهة حالياً.
                </div>
              ) : (
                flaggedAlerts.map((flag) => (
                <div
                  key={flag.id}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-red-700">
                          <AlertOctagon className="h-3.5 w-3.5" />
                          <span>
                            {flag.type === 'anti_bypass' ? 'محاولة تواصل خارجي' : 'عرض مشبوه / وهمي'}
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-900">{flag.actorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          الحالة:{' '}
                          {flag.status === 'open'
                            ? 'مفتوح للمراجعة'
                            : flag.status === 'resolved'
                              ? 'تمت المعالجة'
                              : 'تم التجاهل'}
                        </span>
                      </div>
                      <p className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        "{flag.snippet}"
                      </p>
                      <p className="mt-1.5 text-xs text-slate-600">السبب: {flag.reason}</p>
                      {aiAuditResult[flag.id] && (
                        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
                          تقييم الذكاء الاصطناعي: {aiAuditResult[flag.id]}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {adminSettings.aiFeaturesEnabled && (
                        <button
                          type="button"
                          onClick={() => handleRunAiAudit(flag)}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>تحقق ذكي</span>
                        </button>
                      )}
                      {flag.status === 'open' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onResolveFlag(flag.id, 'resolved')}
                            className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            اعتماد التنبيه
                          </button>
                          <button
                            type="button"
                            onClick={() => onResolveFlag(flag.id, 'dismissed')}
                            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            تجاهل
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: Merchants & Verification Management */}
      {activeTab === 'merchants' && (
        <div className="space-y-6">
          {/* Referral System Admin Settings & Overview */}
          <section
            data-testid="admin-referral-settings"
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <Gift className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    نظام دعوة التجار مقابل نقاط
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    تُضاف المكافأة للداعي فقط بعد اعتماد الإدارة لحساب التاجر المدعو وإتمامه أول عملية شحن نقاط.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={adminSettings.referralEnabled !== false}
                data-testid="admin-referral-toggle"
                onClick={() =>
                  onUpdateSettings({
                    referralEnabled: adminSettings.referralEnabled === false,
                  })
                }
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                  adminSettings.referralEnabled !== false
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                {adminSettings.referralEnabled !== false ? (
                  <>
                    <PlayCircle className="h-4 w-4" />
                    <span>النظام مفعّل (اضغط للإيقاف)</span>
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-4 w-4" />
                    <span>النظام متوقف (اضغط للتفعيل)</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-5">
                <label
                  htmlFor="admin-referral-reward-points"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  نقاط المكافأة لكل دعوة مكتملة
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="admin-referral-reward-points"
                    data-testid="admin-referral-reward-input"
                    type="number"
                    min={1}
                    max={500}
                    dir="ltr"
                    value={draftReferralReward}
                    onChange={(e) => setDraftReferralReward(e.target.value)}
                    onBlur={() => {
                      const nextVal = commitNumericDraft(draftReferralReward, {
                        fallback:
                          adminSettings.referralRewardPoints ?? DEFAULT_REFERRAL_REWARD_POINTS,
                        min: 1,
                        max: 500,
                        integer: true,
                      });
                      setDraftReferralReward(String(nextVal));
                      onUpdateSettings({ referralRewardPoints: nextVal });
                    }}
                    className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-left font-mono-tabular text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="admin-referral-save-points-btn"
                    onClick={() => {
                      const nextVal = commitNumericDraft(draftReferralReward, {
                        fallback:
                          adminSettings.referralRewardPoints ?? DEFAULT_REFERRAL_REWARD_POINTS,
                        min: 1,
                        max: 500,
                        integer: true,
                      });
                      setDraftReferralReward(String(nextVal));
                      onUpdateSettings({ referralRewardPoints: nextVal });
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>حفظ</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:col-span-7">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">إجمالي الدعوات</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-extrabold text-slate-900">
                    {referrals.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">مكتملة ومُضافة</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-extrabold text-emerald-700">
                    {referrals.filter((r) => r.status === 'completed_rewarded').length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="text-[11px] text-slate-500">بانتظار التفعيل</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-extrabold text-amber-700">
                    {referrals.filter((r) => r.status !== 'completed_rewarded').length}
                  </div>
                </div>
              </div>
            </div>

            {referrals.length > 0 && (
              <div data-testid="admin-referrals-log" className="space-y-2 border-t border-slate-100 pt-3">
                <div className="text-xs font-bold text-slate-700">سجل دعوات المنصة</div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {referrals.map((ref) => {
                    const inviter = merchants.find((m) => m.id === ref.inviterMerchantId);
                    const statusText =
                      ref.status === 'completed_rewarded'
                        ? 'مكتملة ومُضافة للنقاط'
                        : ref.status === 'activated_and_topped_up'
                          ? 'تم التفعيل والشحن'
                          : 'بانتظار التفعيل';
                    const badgeCls =
                      ref.status === 'completed_rewarded'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : ref.status === 'activated_and_topped_up'
                          ? 'border-sky-200 bg-sky-50 text-sky-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800';
                    return (
                      <div
                        key={ref.id}
                        data-testid={`admin-referral-row-${ref.invitedMerchantId}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900">
                            {ref.invitedShopName}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            بدعوة من: {inviter?.shopName || ref.inviterCode} (
                            <span dir="ltr" className="font-mono-tabular">
                              {ref.inviterCode}
                            </span>
                            )
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <span className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                            {statusText}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-bold text-slate-700">
                            {ref.status === 'completed_rewarded' ? `+${ref.rewardPoints} نقطة` : '0 نقطة'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Merchant Account Verification Review Queue (ID + Real Selfie + Map Location) */}
          <section
            data-testid="admin-verification-requests-section"
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  طلبات توثيق الحسابات ومواقع العمل
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  مراجعة صورة الهوية الشخصية والصورة الحقيقية للتاجر وموقع المتجر على الخريطة قبل منح شارة «حساب موثّق»
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    {
                      id: 'pending',
                      label: `قيد المراجعة (${merchants.filter((m) => m.verificationStatus === 'pending').length})`,
                    },
                    {
                      id: 'verified',
                      label: `موثّق (${merchants.filter((m) => m.verified || m.verificationStatus === 'verified').length})`,
                    },
                    {
                      id: 'rejected',
                      label: `مرفوض (${merchants.filter((m) => m.verificationStatus === 'rejected').length})`,
                    },
                    { id: 'all', label: `الكل (${merchants.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    data-testid={`admin-verify-filter-${f.id}`}
                    onClick={() => setVerificationFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      verificationFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const filtered = merchants.filter((m) => {
                if (verificationFilter === 'pending') return m.verificationStatus === 'pending';
                if (verificationFilter === 'verified')
                  return m.verified || m.verificationStatus === 'verified';
                if (verificationFilter === 'rejected') return m.verificationStatus === 'rejected';
                return true;
              });

              if (filtered.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    لا توجد حسابات مطابقة لهذا التصنيف حالياً.
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  {filtered.map((m) => {
                    const docs = [m.idDocumentImageUrl, m.selfieImageUrl].filter(
                      (u): u is string => Boolean(u)
                    );
                    const fb = verifyFeedback[m.id];
                    const statusBadge =
                      m.verified || m.verificationStatus === 'verified'
                        ? {
                            text: 'حساب موثّق',
                            cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                          }
                        : m.verificationStatus === 'pending'
                          ? {
                              text: 'قيد المراجعة',
                              cls: 'border-sky-200 bg-sky-50 text-sky-800',
                            }
                          : m.verificationStatus === 'rejected'
                            ? {
                                text: 'مرفوض',
                                cls: 'border-rose-200 bg-rose-50 text-rose-800',
                              }
                            : {
                                text: 'غير موثّق',
                                cls: 'border-amber-200 bg-amber-50 text-amber-800',
                              };

                    return (
                      <div
                        key={m.id}
                        data-testid={`admin-verify-card-${m.id}`}
                        className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={m.avatar}
                              alt={m.shopName}
                              referrerPolicy="no-referrer"
                              className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-cover"
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-slate-900">
                                  {m.shopName}
                                </span>
                                <span
                                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}
                                >
                                  {statusBadge.text}
                                </span>
                              </div>
                              <div className="mt-0.5 text-xs text-slate-600">
                                المفوض: <strong>{m.ownerName}</strong> ·{' '}
                                <span dir="ltr" className="font-mono-tabular">
                                  {m.phone || 'بدون رقم'}
                                </span>{' '}
                                · {formatMerchantCoverageLabel(m, SYRIAN_CITIES[m.city]?.length)}
                              </div>
                              {m.commercialRecord && (
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  السجل / الترخيص: {m.commercialRecord}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                          {/* ID & Selfie Previews */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-6">
                            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                              <div className="text-[11px] font-bold text-slate-700">
                                صورة الهوية الشخصية
                              </div>
                              {m.idDocumentImageUrl ? (
                                <button
                                  type="button"
                                  data-testid={`admin-verify-id-preview-${m.id}`}
                                  onClick={() =>
                                    setVerifyLightbox({
                                      images: docs,
                                      index: 0,
                                      title: `وثائق توثيق ${m.shopName}`,
                                    })
                                  }
                                  className="block w-full overflow-hidden rounded-lg border border-slate-200"
                                >
                                  <img
                                    src={m.idDocumentImageUrl}
                                    alt={`هوية ${m.shopName}`}
                                    className="h-32 w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[11px] text-slate-400">
                                  لم يرفع التاجر صورة الهوية
                                </div>
                              )}
                            </div>

                            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                              <div className="text-[11px] font-bold text-slate-700">
                                الصورة الشخصية الحقيقية
                              </div>
                              {m.selfieImageUrl ? (
                                <button
                                  type="button"
                                  data-testid={`admin-verify-selfie-preview-${m.id}`}
                                  onClick={() =>
                                    setVerifyLightbox({
                                      images: docs,
                                      index: m.idDocumentImageUrl ? 1 : 0,
                                      title: `وثائق توثيق ${m.shopName}`,
                                    })
                                  }
                                  className="block w-full overflow-hidden rounded-lg border border-slate-200"
                                >
                                  <img
                                    src={m.selfieImageUrl}
                                    alt={`صورة شخصية ${m.shopName}`}
                                    className="h-32 w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[11px] text-slate-400">
                                  لم يرفع التاجر صورة شخصية
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Simulated Map Pin Read-Only Preview */}
                          <div className="lg:col-span-6">
                            <LocationMapPicker
                              city={m.city}
                              districts={resolveMerchantDistricts(m)}
                              location={resolveMerchantMapLocation(m)}
                              onChange={() => {}}
                              readOnly
                              shopLabel={m.shopName}
                              testId={`admin-verify-map-${m.id}`}
                            />
                          </div>
                        </div>

                        {m.verificationStatus === 'rejected' && m.verificationRejectionReason && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                            آخر سبب رفض مسجّل: {m.verificationRejectionReason}
                          </div>
                        )}

                        {fb && (
                          <div
                            role="status"
                            className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                              fb.type === 'error'
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {fb.text}
                          </div>
                        )}

                        <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-3 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            data-testid={`admin-reject-reason-${m.id}`}
                            value={rejectReasons[m.id] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRejectReasons((prev) => ({ ...prev, [m.id]: val }));
                              setVerifyFeedback((prev) => {
                                const next = { ...prev };
                                delete next[m.id];
                                return next;
                              });
                            }}
                            placeholder="سبب الرفض (مطلوب عند رفض التوثيق مثلاً: الصورة غير واضحة)..."
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              data-testid={`admin-approve-verification-${m.id}`}
                              onClick={() => {
                                const res = onReviewMerchantVerification?.(m.id, true);
                                if (res && typeof res === 'object' && res.error) {
                                  setVerifyFeedback((prev) => ({
                                    ...prev,
                                    [m.id]: { type: 'error', text: res.error! },
                                  }));
                                  return;
                                }
                                setVerifyFeedback((prev) => ({
                                  ...prev,
                                  [m.id]: {
                                    type: 'success',
                                    text: 'تم اعتماد التوثيق ومنح التاجر شارة «حساب موثّق».',
                                  },
                                }));
                              }}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>قبول التوثيق</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`admin-reject-verification-${m.id}`}
                              onClick={() => {
                                const reason = (rejectReasons[m.id] ?? '').trim();
                                const res = onReviewMerchantVerification?.(m.id, false, reason);
                                if (res && typeof res === 'object' && res.error) {
                                  setVerifyFeedback((prev) => ({
                                    ...prev,
                                    [m.id]: { type: 'error', text: res.error! },
                                  }));
                                  return;
                                }
                                setVerifyFeedback((prev) => ({
                                  ...prev,
                                  [m.id]: {
                                    type: 'success',
                                    text: 'تم رفض طلب التوثيق وإرسال السبب للتاجر.',
                                  },
                                }));
                              }}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>رفض التوثيق</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  إدارة التجار والتوثيق وأرصدة النقاط ({merchants.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  تعديل التوثيق وأرصدة النقاط أو الطرد والحظر النهائي للحسابات المخالفة
                </p>
              </div>
            </div>

            {banFeedbackMsg && (
              <div
                role="status"
                data-testid="admin-ban-feedback-toast"
                className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-900"
              >
                <span>{banFeedbackMsg}</span>
                <button
                  type="button"
                  onClick={() => setBanFeedbackMsg('')}
                  aria-label="إغلاق التنبيه"
                  className="rounded-lg p-1 text-rose-700 hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-3">
              {merchants.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  لا يوجد تجار أو ورشات مسجلون حالياً.
                </div>
              ) : (
                merchants.map((m) => {
                  const banStatus = checkAccountBanStatus(
                    bannedAccounts,
                    { userId: m.id, phone: m.phone },
                    merchants
                  );
                  const isBanned = Boolean(m.banned || banStatus.banned);

                  return (
                    <div
                      key={m.id}
                      data-testid={`admin-merchant-row-${m.id}`}
                      className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                        isBanned
                          ? 'border-rose-200 bg-rose-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={m.avatar}
                          alt={m.shopName}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-xl border border-slate-200 object-cover"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{m.shopName}</span>
                            {isBanned && (
                              <span
                                data-testid={`admin-merchant-banned-badge-${m.id}`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-800"
                              >
                                <Ban className="h-3 w-3" />
                                <span>محظور ومطرود نهائياً</span>
                              </span>
                            )}
                            {m.verified ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>حساب موثّق</span>
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-amber-700">غير موثق</span>
                            )}
                            {m.phoneVerified && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                <Phone className="h-3 w-3 text-emerald-700" />
                                <span>OTP موثق</span>
                              </span>
                            )}
                            <span
                              dir="ltr"
                              className="rounded-md bg-amber-50 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-900"
                            >
                              {resolveMerchantReferralCode(m)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            <span dir="ltr" className="font-mono-tabular font-semibold text-slate-700">
                              {m.phone || 'بدون رقم'}
                            </span>{' '}
                            · {formatMerchantCoverageLabel(m, SYRIAN_CITIES[m.city]?.length)} · الرصيد:{' '}
                            <strong className="font-mono-tabular text-slate-900">
                              {m.pointsBalance} نقطة
                            </strong>
                          </div>
                          {isBanned && (m.bannedReason || banStatus.record?.reason) && (
                            <div className="mt-1 text-[11px] font-semibold text-rose-700">
                              سبب الحظر: {m.bannedReason || banStatus.record?.reason}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid={`admin-verify-merchant-btn-${m.id}`}
                          onClick={() => onToggleMerchantVerified(m.id, !m.verified)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                            m.verified
                              ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {m.verified ? 'إلغاء التوثيق' : 'منح شارة موثق'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAdjustMerchantPoints(m.id, 50)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          <Coins className="h-3.5 w-3.5 text-amber-600" />
                          <span>+50 نقطة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onAdjustMerchantPoints(m.id, -25)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700"
                        >
                          -25 نقطة
                        </button>
                        {!isBanned ? (
                          <button
                            type="button"
                            data-testid={`admin-ban-merchant-btn-${m.id}`}
                            onClick={() =>
                              handleOpenBanModal({
                                role: 'merchant',
                                accountId: m.id,
                                displayName: m.shopName || m.ownerName,
                                phone: m.phone,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>طرد / حظر نهائي</span>
                          </button>
                        ) : (
                          banStatus.record &&
                          onUnbanAccount && (
                            <button
                              type="button"
                              data-testid={`admin-unban-merchant-btn-${m.id}`}
                              onClick={() => onUnbanAccount(banStatus.record!.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <RefreshCcw className="h-3.5 w-3.5" />
                              <span>رفع الحظر</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Customer Accounts Directory with Ban / Expel Actions */}
          {(() => {
            const customerDirectory = buildAdminCustomerDirectory({
              requests,
              supportTickets,
              bannedAccounts,
              adminSettings,
              session: {
                isAuthenticated: false,
                role: 'customer',
                phone: '',
                displayName: '',
                city: 'دمشق',
                district: 'المزة',
                activeMerchantId: '',
                activeCustomerId: '',
                onboardingCompleted: false,
              },
            });

            return (
              <section
                data-testid="admin-customers-directory-section"
                className="rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      إدارة حسابات الزبائن ({customerDirectory.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      مراجعة الزبائن المسجلين وإمكانية طرد وحظر أي حساب مخالف نهائياً ومنع رقمه مستقبلاً
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {customerDirectory.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      لا توجد حسابات زبائن مسجلة بطلبات حالياً.
                    </div>
                  ) : (
                    customerDirectory.map((cust) => (
                      <div
                        key={cust.customerId}
                        data-testid={`admin-customer-row-${cust.customerId}`}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                          cust.banned
                            ? 'border-rose-200 bg-rose-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {cust.customerName}
                            </span>
                            {cust.banned && (
                              <span
                                data-testid={`admin-customer-banned-badge-${cust.customerId}`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-800"
                              >
                                <Ban className="h-3 w-3" />
                                <span>محظور ومطرود نهائياً</span>
                              </span>
                            )}
                            {cust.phoneVerified && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                <Phone className="h-3 w-3" />
                                <span>هاتف موثق</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            <span dir="ltr" className="font-mono-tabular font-semibold text-slate-700">
                              {cust.customerPhone || 'بدون رقم'}
                            </span>{' '}
                            · {cust.city} - {cust.district} · الطلبات المفتوحة:{' '}
                            <strong className="font-mono-tabular text-slate-900">
                              {cust.openCount}
                            </strong>{' '}
                            · الإجمالي:{' '}
                            <strong className="font-mono-tabular text-slate-900">
                              {cust.totalCount}
                            </strong>
                          </div>
                          {cust.banned && cust.bannedRecord?.reason && (
                            <div className="text-[11px] font-semibold text-rose-700">
                              سبب الحظر: {cust.bannedRecord.reason}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {!cust.banned ? (
                            <button
                              type="button"
                              data-testid={`admin-ban-customer-btn-${cust.customerId}`}
                              onClick={() =>
                                handleOpenBanModal({
                                  role: 'customer',
                                  accountId: cust.customerId,
                                  displayName: cust.customerName,
                                  phone: cust.customerPhone,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>طرد / حظر نهائي</span>
                            </button>
                          ) : (
                            cust.bannedRecord &&
                            onUnbanAccount && (
                              <button
                                type="button"
                                onClick={() => onUnbanAccount(cust.bannedRecord!.id)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <RefreshCcw className="h-3.5 w-3.5" />
                                <span>رفع الحظر</span>
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            );
          })()}

          {/* Banned Accounts & Blocked Phones Log */}
          {bannedAccounts.length > 0 && (
            <section
              data-testid="admin-banned-accounts-log"
              className="rounded-2xl border border-rose-200 bg-rose-50/35 p-6"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ban className="h-4 w-4 text-rose-700" />
                  <h2 className="text-base font-bold text-rose-950">
                    سجل الحسابات المطرودة وأرقام الهواتف المحظورة ({bannedAccounts.length})
                  </h2>
                </div>
              </div>
              <div className="space-y-2.5">
                {bannedAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    data-testid={`admin-banned-record-${acc.accountId}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-white px-4 py-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{acc.displayName}</span>
                        <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          {acc.role === 'merchant' ? 'تاجر / ورشة' : 'زبون'}
                        </span>
                        {acc.phone && (
                          <span dir="ltr" className="font-mono-tabular font-bold text-rose-700">
                            {acc.phone}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        سبب الحظر: <strong>{acc.reason}</strong>
                      </div>
                    </div>
                    {onUnbanAccount && (
                      <button
                        type="button"
                        onClick={() => onUnbanAccount(acc.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        رفع الحظر
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <ImageLightboxModal
            images={verifyLightbox?.images ?? []}
            activeIndex={verifyLightbox ? verifyLightbox.index : null}
            title={verifyLightbox?.title}
            onClose={() => setVerifyLightbox(null)}
            onSelectIndex={(idx) =>
              setVerifyLightbox((prev) => (prev ? { ...prev, index: idx } : null))
            }
          />
        </div>
      )}

      {/* Tab 5: Complaints, Suggestions & Support Tickets */}
      {activeTab === 'tickets' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                صندوق الشكاوى والاقتراحات والدعم ({supportTickets.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                الرسائل المرسلة من إعدادات الزبائن والتجار مع إمكانية الرد وإغلاق التذكرة
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'all', label: 'الجميع' },
                  { id: 'customer', label: 'الزبائن' },
                  { id: 'merchant', label: 'التجار' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTicketRoleFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    ticketRoleFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {(() => {
              const filteredTickets = supportTickets.filter(
                (t) => ticketRoleFilter === 'all' || t.senderRole === ticketRoleFilter
              );
              if (filteredTickets.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    لا توجد شكاوى أو اقتراحات أو تذاكر دعم حالياً.
                  </div>
                );
              }
              return filteredTickets.map((ticket) => (
                <article
                  key={ticket.id}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            ticket.status === 'resolved'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {ticket.status === 'resolved' ? 'تمت المعالجة' : 'مفتوحة للمراجعة'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-indigo-700">
                          {ticket.senderRole === 'merchant' ? 'تاجر' : 'زبون'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800">{ticket.senderName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          {ticket.city} ·{' '}
                          {ticket.type === 'complaint'
                            ? 'شكوى'
                            : ticket.type === 'suggestion'
                              ? 'اقتراح'
                              : 'استفسار'}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900">{ticket.subject}</h3>
                      <p className="text-xs leading-relaxed text-slate-600">{ticket.message}</p>
                    </div>

                    <div className="text-left font-mono-tabular text-[11px] text-slate-500">
                      <div dir="ltr">{ticket.senderPhone}</div>
                      <div>{ticket.createdAt.slice(0, 10)}</div>
                    </div>
                  </div>

                  {ticket.status === 'resolved' && ticket.adminReply ? (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
                      <strong>رد الإدارة:</strong> {ticket.adminReply}
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <input
                        type="text"
                        value={ticketReplies[ticket.id] ?? ''}
                        onChange={(e) =>
                          setTicketReplies((prev) => ({
                            ...prev,
                            [ticket.id]: e.target.value,
                          }))
                        }
                        placeholder="اكتب رد الإدارة للزبون أو التاجر..."
                        aria-label={`رد الإدارة على ${ticket.subject}`}
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onResolveTicket(ticket.id, ticketReplies[ticket.id]);
                          setTicketReplies((prev) => ({ ...prev, [ticket.id]: '' }));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>إرسال الرد وإغلاق التذكرة</span>
                      </button>
                    </div>
                  )}
                </article>
              ));
            })()}
          </div>
        </section>
      )}

        {/* Add / Edit Category Modal */}
        {categoryModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
          >
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 id="category-modal-title" className="text-base font-extrabold text-slate-900">
                    {catFormId ? 'تعديل التصنيف والأسئلة الذكية' : 'إضافة تصنيف خدمة جديد'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    سيظهر التصنيف المفعّل فوراً في شاشة الزبائن، معالج الطلبات، وقوائم التجار
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  aria-label="إغلاق نافذة التصنيف"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitCategoryForm} className="mt-5 space-y-5">
                {/* Basic Name & Description */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cat-form-name"
                      className="mb-1.5 block text-xs font-bold text-slate-800"
                    >
                      اسم التصنيف <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="cat-form-name"
                      type="text"
                      value={catFormName}
                      onChange={(e) => setCatFormName(e.target.value)}
                      placeholder="مثلاً: سيارات وصيانة أو تجهيز مناسبات"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cat-form-desc"
                      className="mb-1.5 block text-xs font-bold text-slate-800"
                    >
                      وصف مختصر
                    </label>
                    <input
                      id="cat-form-desc"
                      type="text"
                      value={catFormDesc}
                      onChange={(e) => setCatFormDesc(e.target.value)}
                      placeholder="صيانة، قطع غيار، وفحص فني"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Category Realistic Thumbnail Upload & Presets */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        صورة القسم الواقعية (تظهر للزبون)
                      </div>
                      <p className="text-[11px] text-slate-500">
                        ارفع صورة مخصصة أو اختر من المعرض؛ عند الترك فارغاً تُستخدم الصورة الافتراضية تلقائياً.
                      </p>
                    </div>
                    {catFormImageUrl && (
                      <button
                        type="button"
                        data-testid="reset-category-image-btn"
                        onClick={() => setCatFormImageUrl('')}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        العودة للافتراضية
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <CategoryThumbnail
                      category={{
                        id: catFormId ?? 'cat_new_preview',
                        name: catFormName.trim() || 'معاينة القسم',
                        iconName: catFormIcon,
                        imageUrl: catFormImageUrl || undefined,
                      }}
                      sizeClassName="h-20 w-20"
                      roundedClassName="rounded-2xl"
                      testId="category-modal-image-preview"
                    />

                    <div className="flex flex-col gap-2">
                      <label
                        htmlFor="category-image-upload-input"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-3.5 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>رفع صورة من الجهاز</span>
                      </label>
                      <input
                        id="category-image-upload-input"
                        data-testid="category-image-upload-input"
                        type="file"
                        accept="image/*"
                        onChange={handleCategoryImageUpload}
                        className="sr-only"
                      />
                      <span className="text-[11px] text-slate-500">
                        {catFormImageUrl
                          ? 'تم تعيين صورة مخصصة لهذا القسم'
                          : 'تُعرض الصورة الافتراضية الملائمة للقسم تلقائياً'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-[11px] font-bold text-slate-700">
                      أو اختر صورة جاهزة من المعرض:
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {CATEGORY_IMAGE_PRESETS.map((preset) => {
                        const isSelected = catFormImageUrl === preset.imageUrl;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`category-preset-${preset.id}`}
                            onClick={() => setCatFormImageUrl(preset.imageUrl)}
                            aria-pressed={isSelected}
                            className={`group flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition-all ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="h-12 w-12 overflow-hidden rounded-lg bg-slate-100">
                              <img
                                src={preset.imageUrl}
                                alt={preset.label}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <span className="line-clamp-1 w-full text-[10px] font-semibold text-slate-700">
                              {preset.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Icon Selector */}
                <div>
                  <div className="mb-2 text-xs font-bold text-slate-800">أيقونة التصنيف الاحتياطية</div>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {CATEGORY_ICON_OPTIONS.map((opt) => {
                      const selected = catFormIcon === opt.name;
                      return (
                        <button
                          key={opt.name}
                          type="button"
                          onClick={() => setCatFormIcon(opt.name)}
                          aria-pressed={selected}
                          aria-label={`أيقونة ${opt.label}`}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[10px] font-semibold transition-all ${
                            selected
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <CategoryIcon iconName={opt.name} className="h-4 w-4" />
                          <span className="truncate max-w-full">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Categories Builder */}
                <div
                  data-testid="admin-subcategories-builder"
                  className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      التخصصات الفرعية الدقيقة ونقاط الاعتماد ({catFormSubCategories.length})
                    </div>
                    <p className="text-[11px] text-slate-600">
                      يختارها الزبون والتاجر لتوجيه الطلبات بدقة، ويمكنك تخصيص نقاط الاعتماد الأساسية لكل تخصص فرعي.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      data-testid="new-subcategory-name-input"
                      value={newSubCategoryName}
                      onChange={(e) => setNewSubCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubCategory();
                        }
                      }}
                      placeholder="مثلاً: صيانة غسالات وبرادات، ألمنيوم وUPVC..."
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      max={500}
                      dir="ltr"
                      data-testid="new-subcategory-cost-input"
                      value={newSubCategoryCost}
                      onChange={(e) => setNewSubCategoryCost(e.target.value)}
                      placeholder="نقاط (اختياري)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono-tabular text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none sm:w-28"
                    />
                    <button
                      type="button"
                      data-testid="add-subcategory-btn"
                      onClick={handleAddSubCategory}
                      disabled={!newSubCategoryName.trim()}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة تخصص فرعي</span>
                    </button>
                  </div>

                  {catFormSubCategories.length > 0 && (
                    <div className="space-y-2">
                      {catFormSubCategories.map((sub) => {
                        const subStatus = resolveAvailabilityStatus(sub);
                        return (
                          <div
                            key={sub.id}
                            data-testid={`admin-subcat-row-${sub.id}`}
                            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5"
                          >
                            <input
                              type="text"
                              aria-label={`اسم التخصص الفرعي ${sub.name}`}
                              value={sub.name}
                              onChange={(e) => handleUpdateSubCategoryName(sub.id, e.target.value)}
                              className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                            />
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                max={500}
                                dir="ltr"
                                aria-label={`نقاط التخصص ${sub.name}`}
                                data-testid={`admin-modal-subcat-cost-${sub.id}`}
                                value={sub.defaultPointCost ?? ''}
                                onChange={(e) =>
                                  handleUpdateSubCategoryPointCost(sub.id, e.target.value)
                                }
                                placeholder="نقاط"
                                className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono-tabular text-[11px] font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                              />
                              <span className="text-[10px] font-semibold text-slate-500">نقطة</span>
                            </div>
                            <select
                              aria-label={`حالة توفر ${sub.name}`}
                              data-testid={`admin-modal-subcat-status-${sub.id}`}
                              value={subStatus}
                              onChange={(e) =>
                                handleChangeSubCategoryAvailability(
                                  sub.id,
                                  e.target.value as CategoryAvailabilityStatus
                                )
                              }
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold focus:outline-none ${
                                subStatus === 'active'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : subStatus === 'preparing_for_customer'
                                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 bg-slate-100 text-slate-600'
                              }`}
                            >
                              <option value="active">مفعّل للجميع</option>
                              <option value="preparing_for_customer">
                                قيد التجهيز (للتجار فقط)
                              </option>
                              <option value="hidden">مخفي</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRemoveSubCategory(sub.id)}
                              aria-label={`حذف ${sub.name}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Smart Questions Builder (Up to 3) */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        الأسئلة الذكية السريعة ({catFormQuestions.length}/3)
                      </div>
                      <p className="text-[11px] text-slate-500">
                        أدخل نص السؤال ثم افصل الخيارات السريعة بفاصلة (،) لتظهر كأزرار للزبون
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={catFormQuestions.length >= 3}
                      onClick={handleAddDraftQuestion}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة سؤال ({catFormQuestions.length}/3)</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {catFormQuestions.map((q, idx) => {
                      const previewChips = parseCategoryOptionsCsv(q.optionsCsv);
                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-600">
                              السؤال الذكي {idx + 1}
                            </span>
                            {catFormQuestions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftQuestion(q.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>حذف السؤال</span>
                              </button>
                            )}
                          </div>

                          <div className="space-y-2">
                            <input
                              type="text"
                              value={q.label}
                              onChange={(e) =>
                                handleUpdateDraftQuestion(q.id, { label: e.target.value })
                              }
                              aria-label={`نص السؤال ${idx + 1}`}
                              placeholder="مثلاً: نوع الخدمة؟"
                              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={q.optionsCsv}
                              onChange={(e) =>
                                handleUpdateDraftQuestion(q.id, { optionsCsv: e.target.value })
                              }
                              aria-label={`خيارات السؤال ${idx + 1}`}
                              placeholder="الخيارات مفصولة بفاصلة، مثلاً: صيانة، قطع غيار، فحص"
                              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
                            />
                            {previewChips.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {previewChips.map((chip) => (
                                  <span
                                    key={chip}
                                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
                                  >
                                    {chip}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bid Cost, Tier, Verification & Status */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cat-form-point-cost"
                      className="mb-1.5 block text-xs font-bold text-slate-800"
                    >
                      تكلفة النقاط الافتراضية (نقطة)
                    </label>
                    <input
                      id="cat-form-point-cost"
                      type="number"
                      min={1}
                      max={500}
                      dir="ltr"
                      value={catFormPointCost}
                      onChange={(e) => setCatFormPointCost(e.target.value)}
                      onBlur={() =>
                        setCatFormPointCost((prev) =>
                          commitOptionalNumericDraft(prev, {
                            min: 1,
                            max: 500,
                            integer: true,
                          })
                        )
                      }
                      placeholder={`تلقائي (${adminSettings.tierCosts[catFormTier]} نقطة)`}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-right font-mono-tabular text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cat-form-tier"
                      className="mb-1.5 block text-xs font-bold text-slate-800"
                    >
                      المستوى الافتراضي للطلبات
                    </label>
                    <select
                      id="cat-form-tier"
                      value={catFormTier}
                      onChange={(e) => setCatFormTier(e.target.value as RequestTier)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="tier1">المستوى 1 ({adminSettings.tierCosts.tier1} نقطة)</option>
                      <option value="tier2">المستوى 2 ({adminSettings.tierCosts.tier2} نقطة)</option>
                      <option value="tier3">المستوى 3 ({adminSettings.tierCosts.tier3} نقطة)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        إلزام شارة تاجر موثق
                      </div>
                      <div className="text-[11px] text-slate-500">
                        حصر تقديم العروض بالتجار الموثقين فقط
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={catFormRequireVerified}
                      aria-label="إلزام التوثيق لهذا التصنيف"
                      onClick={() => setCatFormRequireVerified((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        catFormRequireVerified ? 'bg-amber-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          catFormRequireVerified ? '-translate-x-6' : '-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5">
                    <label
                      htmlFor="cat-form-availability-select"
                      className="block text-xs font-bold text-slate-800"
                    >
                      حالة التوفر للزبون والتاجر
                    </label>
                    <select
                      id="cat-form-availability-select"
                      data-testid="cat-form-availability-select"
                      value={catFormAvailabilityStatus}
                      onChange={(e) =>
                        setCatFormAvailabilityStatus(e.target.value as CategoryAvailabilityStatus)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="active">مفعّل للجميع (زبون وتاجر)</option>
                      <option value="preparing_for_customer">
                        قيد التجهيز للزبون (متاح للتجار فقط)
                      </option>
                      <option value="hidden">مخفي (عن الزبون والتاجر)</option>
                    </select>
                  </div>
                </div>

                {catFormError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                    {catFormError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    data-testid="save-category-submit-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Save className="h-4 w-4" />
                    <span>{catFormId ? 'حفظ التعديلات' : 'حفظ ونشر التصنيف'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Instant Ban / Expel Confirmation Modal */}
        {banTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-ban-modal-title"
            data-testid="admin-ban-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-2xl">
              <div className="flex items-start justify-between gap-3 border-b border-rose-100 bg-rose-50 px-5 py-4">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                    <Ban className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 id="admin-ban-modal-title" className="text-sm font-extrabold text-rose-950">
                      تأكيد الطرد والحظر النهائي
                    </h3>
                    <p className="mt-0.5 text-xs text-rose-800">
                      {banTarget.displayName} ·{' '}
                      <span>{banTarget.role === 'merchant' ? 'حساب تاجر / ورشة' : 'حساب زبون'}</span>
                      {banTarget.phone ? (
                        <>
                          {' '}
                          ·{' '}
                          <span dir="ltr" className="font-mono-tabular font-bold">
                            {banTarget.phone}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBanTarget(null)}
                  aria-label="إغلاق نافذة الحظر"
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmBanSubmit} className="space-y-4 p-5">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                  عند تنفيذ الحظر سيتم: <strong>إيقاف دخول الحساب فوراً</strong>،{' '}
                  <strong>منع استخدام نفس رقم الهاتف مستقبلاً</strong>،{' '}
                  <strong>وإخفاء جميع طلباته أو عروضه النشطة</strong> عن المنصة.
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-bold text-slate-700">
                    أسباب شائعة للحظر (اختيار سريع):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'تلاعب بالأسعار وعروض وهمية',
                      'تمرير رقم هاتف أو محاولة احتيال',
                      'نشر طلبات وهمية متكررة',
                      'إساءة استخدام ومخالفة سياسة المنصة',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setBanReason(preset);
                          setBanModalError('');
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          banReason === preset
                            ? 'border-rose-500 bg-rose-50 text-rose-800'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-ban-reason" className="mb-1 block text-xs font-bold text-slate-800">
                    سبب الطرد / الحظر (مطلوب)
                  </label>
                  <textarea
                    id="admin-ban-reason"
                    data-testid="admin-ban-reason-input"
                    rows={3}
                    value={banReason}
                    onChange={(e) => {
                      setBanReason(e.target.value);
                      if (banModalError) setBanModalError('');
                    }}
                    placeholder="اكتب سبب الحظر بوضوح ليتم حفظه وإظهاره عند محاولة الدخول..."
                    className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-rose-600 focus:outline-none"
                  />
                </div>

                {banModalError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                  >
                    {banModalError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setBanTarget(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    data-testid="confirm-ban-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-rose-700"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>تأكيد الطرد والحظر النهائي</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  };
