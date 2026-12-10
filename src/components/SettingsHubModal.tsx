import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileText,
  Gift,
  IdCard,
  Image as ImageIcon,
  LifeBuoy,
  Link2,
  Lock,
  MapPin,
  Megaphone,
  Package,
  Plus,
  QrCode,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { AD_IMAGE_PRESETS, SYRIAN_CITIES } from '../data/seedData';
import type {
  AdBanner,
  AdPricingTier,
  AdTargetAudience,
  AdminSettings,
  AuthSession,
  CategoryConfig,
  Merchant,
  MerchantAdBooking,
  MerchantMapLocation,
  MerchantReferral,
  NotificationPreferences,
  PointPackage,
  QuoteTemplate,
  SupportTicket,
  SupportTicketType,
  TopUpRequest,
  WalletLedgerEntry,
} from '../types';
import {
  DEFAULT_REFERRAL_REWARD_POINTS,
  POINTS_GUARANTEE_COPY,
  buildMerchantReferralLink,
  buildReferralWhatsAppUrl,
  formatRemainingCountdown,
  getActivePointPackages,
  getAvailableSubCategoriesForCategories,
  getCategoriesVisibleToMerchants,
  getCategorySubCategoriesForRole,
  getMerchantReferralSummary,
  getPackageDisplayAmounts,
  isAdBannerExpired,
  resolveMerchantDistricts,
  resolveMerchantMapLocation,
  resolveMerchantReferralCode,
  validateAdImageFileSize,
} from '../utils/marketplaceLogic';
import { CategoryIcon } from './CategoryIcon';
import { HeroAdBannerCard } from './HeroAdBannerSlider';
import { LocationMapPicker } from './LocationMapPicker';
import { ShamCashQrSvg } from './ShamCashQrSvg';
import { readImageFileAsDataUrl } from '../utils/imageUpload';

export type MerchantSettingsTab = 'wallet' | 'packages' | 'ads' | 'profile' | 'support';
export type CustomerSettingsTab = 'profile' | 'notifications' | 'support';

interface SettingsHubModalProps {
  isOpen: boolean;
  role: 'customer' | 'merchant';
  initialTab?: string;
  onClose: () => void;
  // Shared
  categories: CategoryConfig[];
  supportTickets: SupportTicket[];
  onSubmitTicket: (payload: {
    type: SupportTicketType;
    subject: string;
    message: string;
  }) => void;
  // Customer props
  session: AuthSession;
  onUpdateCustomerProfile: (partial: {
    displayName: string;
    phone: string;
    email: string;
    city: string;
    district: string;
  }) => void;
  onUpdateNotifications: (prefs: NotificationPreferences) => void;
  // Merchant props
  merchant?: Merchant;
  allMerchants: Merchant[];
  pointPackages: PointPackage[];
  topUpRequests: TopUpRequest[];
  walletLedger: WalletLedgerEntry[];
  referrals?: MerchantReferral[];
  adminSettings: AdminSettings;
  onSwitchMerchant: (merchantId: string) => void;
  onUpdateMerchantProfile: (
    merchantId: string,
    partial: Partial<
      Pick<
        Merchant,
        | 'shopName'
        | 'ownerName'
        | 'phone'
        | 'city'
        | 'district'
        | 'districts'
        | 'location'
        | 'commercialRecord'
        | 'categoryIds'
        | 'subCategoryIds'
        | 'avatar'
      >
    >
  ) => void;
  onSubmitVerification?: (
    merchantId: string,
    payload: {
      idDocumentImageUrl: string;
      selfieImageUrl: string;
      commercialRecord?: string;
      location?: MerchantMapLocation;
    }
  ) => { error?: string } | void;
  onUpdateWeeklyCap: (merchantId: string, cap: number) => void;
  onSubmitTopUp: (payload: {
    merchantId: string;
    packageId: string;
    transactionRef: string;
    receiptNote: string;
    receiptFile?: File;
  }) => Promise<{ error?: string; message?: string } | void> | { error?: string; message?: string } | void;
  onSaveTemplate: (merchantId: string, template: QuoteTemplate) => void;
  onDeleteTemplate: (merchantId: string, templateId: string) => void;
  // Paid Merchant Ads props
  adBanners: AdBanner[];
  adPricingTiers: AdPricingTier[];
  merchantAdBookings: MerchantAdBooking[];
  onBookMerchantAd: (payload: {
    merchantId: string;
    tierId: string;
    transactionRef: string;
    receiptNote: string;
  }) => Promise<{ error?: string } | void> | { error?: string } | void;
  onSubmitMerchantAdCreative: (
    bookingId: string,
    creative: {
      adTitle: string;
      adDescription: string;
      adImageDataUrl: string;
      adActionLabel?: string;
    }
  ) => void;
}

const EMPTY_MERCHANT_FALLBACK: Merchant = {
  id: '',
  shopName: '',
  ownerName: '',
  phone: '',
  city: 'دمشق',
  district: 'المزة',
  categoryIds: [],
  verified: false,
  verificationStatus: 'unverified',
  commercialRecord: '',
  rating: 5.0,
  completedDeals: 0,
  winRatePercent: 0,
  pointsBalance: 0,
  weeklyPointsCap: 150,
  weeklyPointsSpent: 0,
  isAvailable: true,
  onboardingCompleted: false,
  avatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
  savedTemplates: [],
};

export const SettingsHubModal: React.FC<SettingsHubModalProps> = ({
  isOpen,
  role,
  initialTab,
  onClose,
  categories,
  supportTickets,
  onSubmitTicket,
  session,
  onUpdateCustomerProfile,
  onUpdateNotifications,
  merchant: merchantProp,
  allMerchants,
  pointPackages,
  topUpRequests,
  walletLedger,
  referrals = [],
  adminSettings,
  onSwitchMerchant,
  onUpdateMerchantProfile,
  onSubmitVerification,
  onUpdateWeeklyCap,
  onSubmitTopUp,
  onSaveTemplate,
  onDeleteTemplate,
  adBanners,
  adPricingTiers,
  merchantAdBookings,
  onBookMerchantAd,
  onSubmitMerchantAdCreative,
}) => {
  const merchant = merchantProp ?? EMPTY_MERCHANT_FALLBACK;
  const paymentEnabled = adminSettings.shamCashEnabled;
  const [merchantTab, setMerchantTab] = useState<MerchantSettingsTab>(
    paymentEnabled ? 'wallet' : 'profile'
  );
  const [customerTab, setCustomerTab] = useState<CustomerSettingsTab>('profile');

  // Customer Profile state
  const [custName, setCustName] = useState(session.displayName);
  const [custPhone, setCustPhone] = useState(session.phone);
  const [custEmail, setCustEmail] = useState(session.email ?? '');
  const [custCity, setCustCity] = useState(session.city);
  const [custDistrict, setCustDistrict] = useState(session.district);
  const [custSavedMsg, setCustSavedMsg] = useState('');

  // Customer Notifications state
  const notifPrefs: NotificationPreferences = session.notifications ?? {
    newQuotes: true,
    chatMessages: true,
    promos: true,
  };

  // Merchant Profile state
  const [shopName, setShopName] = useState(merchant.shopName);
  const [ownerName, setOwnerName] = useState(merchant.ownerName);
  const [merchPhone, setMerchPhone] = useState(merchant.phone);
  const [merchCity, setMerchCity] = useState(merchant.city);
  const [merchDistricts, setMerchDistricts] = useState<string[]>(() =>
    resolveMerchantDistricts(merchant)
  );
  const [merchDistrictError, setMerchDistrictError] = useState('');
  const [merchSubCategoryIds, setMerchSubCategoryIds] = useState<string[]>(() =>
    Array.isArray(merchant.subCategoryIds)
      ? merchant.subCategoryIds
      : getAvailableSubCategoriesForCategories(categories, merchant.categoryIds).map(
          (item) => item.subCategory.id
        )
  );
  const [merchSubCategoryError, setMerchSubCategoryError] = useState('');
  const [merchLocation, setMerchLocation] = useState<MerchantMapLocation>(() =>
    resolveMerchantMapLocation(merchant)
  );
  const [commercialRecord, setCommercialRecord] = useState(merchant.commercialRecord);
  const [merchAvatar, setMerchAvatar] = useState<string>(merchant.avatar);
  const [merchAvatarError, setMerchAvatarError] = useState('');
  const [merchSavedMsg, setMerchSavedMsg] = useState('');

  // Merchant Account Verification state (ID photo + real selfie)
  const [verifyIdImage, setVerifyIdImage] = useState<string>(merchant.idDocumentImageUrl ?? '');
  const [verifySelfieImage, setVerifySelfieImage] = useState<string>(
    merchant.selfieImageUrl ?? ''
  );
  const [verifyRecordNote, setVerifyRecordNote] = useState(merchant.commercialRecord);
  const [verifyError, setVerifyError] = useState('');
  const [verifySuccess, setVerifySuccess] = useState('');

  // New Quote Template state
  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplWarranty, setNewTplWarranty] = useState('كفالة سنة شاملة');
  const [newTplDelivery, setNewTplDelivery] = useState('خلال 24 ساعة');
  const [newTplNotes, setNewTplNotes] = useState('');

  // Sham Cash Top-Up state
  const [selectedPkgId, setSelectedPkgId] = useState(
    pointPackages[1]?.id ?? pointPackages[0]?.id
  );
  const [txRef, setTxRef] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [copiedWallet, setCopiedWallet] = useState(false);
  const [copiedReferralCode, setCopiedReferralCode] = useState(false);
  const [copiedReferralLink, setCopiedReferralLink] = useState(false);
  const [topUpSuccessMsg, setTopUpSuccessMsg] = useState('');
  const [topUpError, setTopUpError] = useState('');

  // Support Ticket state
  const [ticketType, setTicketType] = useState<SupportTicketType>('suggestion');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketFeedback, setTicketFeedback] = useState('');

  // Paid Merchant Ad Booking & Creative Studio state
  const activeAdTiers = useMemo(
    () => adPricingTiers.filter((t) => t.active),
    [adPricingTiers]
  );
  const [selectedAdTierId, setSelectedAdTierId] = useState(
    adPricingTiers.find((t) => t.active)?.id ?? adPricingTiers[0]?.id ?? ''
  );
  const [adBookingTxRef, setAdBookingTxRef] = useState('');
  const [adBookingNote, setAdBookingNote] = useState('');
  const [adBookingError, setAdBookingError] = useState('');
  const [adBookingSuccess, setAdBookingSuccess] = useState('');
  const [creativeDrafts, setCreativeDrafts] = useState<
    Record<
      string,
      {
        title: string;
        description: string;
        imageUrl: string;
        actionLabel: string;
        error?: string;
        success?: string;
      }
    >
  >({});

  useEffect(() => {
    if (!isOpen) return;
    setCustSavedMsg('');
    setMerchSavedMsg('');
    setTopUpSuccessMsg('');
    setTopUpError('');
    setTicketFeedback('');
    setAdBookingError('');
    setAdBookingSuccess('');
    if (role === 'merchant') {
      if (
        (paymentEnabled && (initialTab === 'wallet' || initialTab === 'packages')) ||
        (initialTab === 'ads' && adminSettings.paidMerchantAdsEnabled) ||
        initialTab === 'profile' ||
        initialTab === 'support'
      ) {
        setMerchantTab(initialTab);
      } else {
        setMerchantTab(paymentEnabled ? 'wallet' : 'profile');
      }
    } else {
      if (
        initialTab === 'profile' ||
        initialTab === 'notifications' ||
        initialTab === 'support'
      ) {
        setCustomerTab(initialTab);
      } else {
        setCustomerTab('profile');
      }
    }
  }, [isOpen, role, initialTab, adminSettings.paidMerchantAdsEnabled, paymentEnabled]);

  useEffect(() => {
    if (!adminSettings.paidMerchantAdsEnabled && merchantTab === 'ads') {
      setMerchantTab(paymentEnabled ? 'wallet' : 'profile');
    }
  }, [adminSettings.paidMerchantAdsEnabled, paymentEnabled, merchantTab]);

  useEffect(() => {
    if (!paymentEnabled && (merchantTab === 'wallet' || merchantTab === 'packages')) {
      setMerchantTab('profile');
    }
  }, [paymentEnabled, merchantTab]);

  useEffect(() => {
    setCustName(session.displayName);
    setCustPhone(session.phone);
    setCustEmail(session.email ?? '');
    setCustCity(session.city);
    setCustDistrict(session.district);
  }, [session]);

  const merchantAvailableCategories = useMemo(
    () => getCategoriesVisibleToMerchants(categories),
    [categories]
  );
  const [merchCategoryIds, setMerchCategoryIds] = useState<string[]>(() =>
    Array.isArray(merchant.categoryIds) ? merchant.categoryIds : []
  );

  const selectedMerchantCategories = useMemo(
    () => merchantAvailableCategories.filter((c) => merchCategoryIds.includes(c.id)),
    [merchantAvailableCategories, merchCategoryIds]
  );

  const registeredSubCategoryPairs = useMemo(
    () => getAvailableSubCategoriesForCategories(categories, merchCategoryIds),
    [categories, merchCategoryIds]
  );

  useEffect(() => {
    setShopName(merchant.shopName);
    setOwnerName(merchant.ownerName);
    setMerchPhone(merchant.phone);
    setMerchCity(merchant.city);
    setMerchDistricts(resolveMerchantDistricts(merchant));
    const visibleIds = new Set(getCategoriesVisibleToMerchants(categories).map((c) => c.id));
    const initialCatIds = merchant.categoryIds.filter((id) => visibleIds.has(id));
    setMerchCategoryIds(initialCatIds);
    setMerchSubCategoryIds(
      Array.isArray(merchant.subCategoryIds)
        ? merchant.subCategoryIds
        : getAvailableSubCategoriesForCategories(categories, initialCatIds).map(
            (item) => item.subCategory.id
          )
    );
    setCommercialRecord(merchant.commercialRecord);
    setMerchAvatar(merchant.avatar);
    setMerchLocation(resolveMerchantMapLocation(merchant));
    setVerifyIdImage(merchant.idDocumentImageUrl ?? '');
    setVerifySelfieImage(merchant.selfieImageUrl ?? '');
    setVerifyRecordNote(merchant.commercialRecord);
  }, [merchant, isOpen, categories]);

  useEffect(() => {
    setMerchAvatarError('');
    setMerchDistrictError('');
    setMerchSubCategoryError('');
    setMerchSavedMsg('');
    setVerifyError('');
    setVerifySuccess('');
  }, [merchant.id, isOpen]);

  const merchDistrictOptions = useMemo(() => {
    const base = SYRIAN_CITIES[merchCity] ?? [];
    if (merchCity !== merchant.city) return base;
    const extras = resolveMerchantDistricts(merchant).filter((d) => !base.includes(d));
    return extras.length > 0 ? [...base, ...extras] : base;
  }, [merchCity, merchant]);

  const myLedger = useMemo(
    () => walletLedger.filter((l) => l.merchantId === merchant.id),
    [walletLedger, merchant.id]
  );

  const myTopUps = useMemo(
    () => topUpRequests.filter((t) => t.merchantId === merchant.id),
    [topUpRequests, merchant.id]
  );

  const merchantReferralCode = useMemo(
    () => resolveMerchantReferralCode(merchant),
    [merchant]
  );

  const referralSummary = useMemo(
    () => getMerchantReferralSummary(referrals, merchant.id),
    [referrals, merchant.id]
  );

  const referralRewardPoints =
    adminSettings.referralRewardPoints && adminSettings.referralRewardPoints > 0
      ? adminSettings.referralRewardPoints
      : DEFAULT_REFERRAL_REWARD_POINTS;

  const merchantReferralLink = useMemo(
    () =>
      buildMerchantReferralLink({
        referralCode: merchantReferralCode,
        baseUrl: typeof window !== 'undefined' ? window.location.href : undefined,
      }),
    [merchantReferralCode]
  );

  const referralWhatsAppUrl = useMemo(
    () =>
      buildReferralWhatsAppUrl({
        shopName: merchant.shopName,
        referralCode: merchantReferralCode,
        referralLink: merchantReferralLink,
        rewardPoints: referralRewardPoints,
      }),
    [merchant.shopName, merchantReferralCode, merchantReferralLink, referralRewardPoints]
  );

  const handleCopyReferralCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(merchantReferralCode).catch(() => {});
    }
    setCopiedReferralCode(true);
    setTimeout(() => setCopiedReferralCode(false), 2000);
  };

  const handleCopyReferralLink = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(merchantReferralLink).catch(() => {});
    }
    setCopiedReferralLink(true);
    setTimeout(() => setCopiedReferralLink(false), 2000);
  };

  const myAdBookings = useMemo(
    () => merchantAdBookings.filter((b) => b.merchantId === merchant.id),
    [merchantAdBookings, merchant.id]
  );

  const awaitingCreativeCount = useMemo(
    () => myAdBookings.filter((b) => b.status === 'awaiting_creative').length,
    [myAdBookings]
  );

  const myTickets = useMemo(() => {
    const actorId = role === 'merchant' ? merchant.id : session.activeCustomerId;
    return supportTickets.filter(
      (t) => t.senderRole === role && t.senderId === actorId
    );
  }, [supportTickets, role, merchant.id, session.activeCustomerId]);

  const activePackages = useMemo(
    () => getActivePointPackages(pointPackages),
    [pointPackages]
  );

  if (!isOpen) return null;

  const selectedPackage =
    activePackages.find((p) => p.id === selectedPkgId) ??
    activePackages[0] ??
    pointPackages[0];
  const selectedPackageAmounts = selectedPackage
    ? getPackageDisplayAmounts(selectedPackage)
    : null;

  const handleCopyWallet = () => {
    navigator.clipboard?.writeText(adminSettings.shamCashWalletId).catch(() => {});
    setCopiedWallet(true);
    setTimeout(() => setCopiedWallet(false), 2000);
  };

  const handleSubmitTopUpForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setTopUpError('');
    setTopUpSuccessMsg('');
    if (!selectedPackage) {
      setTopUpError('لا توجد باقات شحن متاحة حالياً.');
      return;
    }
    if (!txRef.trim()) {
      setTopUpError('يرجى إدخال رقم عملية التحويل (Transaction Reference).');
      return;
    }
    const res = await onSubmitTopUp({
      merchantId: merchant.id,
      packageId: selectedPackage.id,
      transactionRef: txRef.trim(),
      receiptNote: receiptNote.trim() || 'تحويل شام كاش',
      receiptFile: receiptFile ?? undefined,
    });
    if (res && typeof res === 'object' && res.error) {
      setTopUpError(res.error);
      return;
    }
    setTxRef('');
    setReceiptNote('');
    setReceiptFile(null);
    setTopUpSuccessMsg(
      (res && typeof res === 'object' && res.message) ||
        'تم إرسال إثبات الحوالة بنجاح. ستُضاف النقاط فور اعتماد الإدارة.'
    );
  };

  const handleSaveCustomerForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) return;
    onUpdateCustomerProfile({
      displayName: custName.trim(),
      phone: custPhone.trim(),
      email: custEmail.trim(),
      city: custCity,
      district: custDistrict,
    });
    setCustSavedMsg('تم حفظ بيانات الحساب والمنطقة الافتراضية بنجاح.');
  };

  const toggleMerchDistrict = (districtName: string) => {
    setMerchDistrictError('');
    setMerchSavedMsg('');
    setMerchDistricts((prev) =>
      prev.includes(districtName)
        ? prev.filter((item) => item !== districtName)
        : [...prev, districtName]
    );
  };

  const handleSelectAllDistricts = () => {
    setMerchDistrictError('');
    setMerchSavedMsg('');
    setMerchDistricts(merchDistrictOptions);
  };

  const handleClearAllDistricts = () => {
    setMerchDistrictError('');
    setMerchSavedMsg('');
    setMerchDistricts([]);
  };

  const toggleMerchSubCategory = (subId: string) => {
    setMerchSubCategoryError('');
    setMerchSavedMsg('');
    setMerchSubCategoryIds((prev) =>
      prev.includes(subId) ? prev.filter((id) => id !== subId) : [...prev, subId]
    );
  };

  const handleSelectAllSubCategories = () => {
    setMerchSubCategoryError('');
    setMerchSavedMsg('');
    setMerchSubCategoryIds(registeredSubCategoryPairs.map((item) => item.subCategory.id));
  };

  const handleClearAllSubCategories = () => {
    setMerchSubCategoryError('');
    setMerchSavedMsg('');
    setMerchSubCategoryIds([]);
  };

  const toggleMerchCategory = (catId: string) => {
    setMerchSubCategoryError('');
    setMerchSavedMsg('');
    const nextCatIds = merchCategoryIds.includes(catId)
      ? merchCategoryIds.filter((id) => id !== catId)
      : [...merchCategoryIds, catId];
    setMerchCategoryIds(nextCatIds);
    const allowedSubs = new Set(
      getAvailableSubCategoriesForCategories(categories, nextCatIds).map(
        (item) => item.subCategory.id
      )
    );
    setMerchSubCategoryIds((prev) => prev.filter((id) => allowedSubs.has(id)));
  };

  const handleSaveMerchantForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) return;
    const cleanDistricts = Array.from(
      new Set(merchDistricts.map((d) => d.trim()).filter(Boolean))
    );
    if (cleanDistricts.length === 0) {
      setMerchSavedMsg('');
      setMerchDistrictError('يرجى تحديد منطقة أو حي واحد على الأقل ضمن المحافظة المختارة.');
      return;
    }
    const visibleCatIdSet = new Set(merchantAvailableCategories.map((c) => c.id));
    const cleanCategoryIds = Array.from(
      new Set(merchCategoryIds.filter((id) => visibleCatIdSet.has(id)))
    );
    if (cleanCategoryIds.length === 0) {
      setMerchSavedMsg('');
      setMerchSubCategoryError('يرجى تحديد قسم رئيسي واحد على الأقل لتخصص نشاطك.');
      return;
    }
    const validSubIdSet = new Set(registeredSubCategoryPairs.map((item) => item.subCategory.id));
    const cleanSubCategoryIds = Array.from(
      new Set(merchSubCategoryIds.filter((id) => validSubIdSet.has(id)))
    );
    if (registeredSubCategoryPairs.length > 0 && cleanSubCategoryIds.length === 0) {
      setMerchSavedMsg('');
      setMerchSubCategoryError(
        'يرجى تحديد تخصص فرعي واحد على الأقل ضمن اختصاصك لتصلك طلبات الزبائن المطابقة.'
      );
      return;
    }
    setMerchDistrictError('');
    setMerchSubCategoryError('');
    onUpdateMerchantProfile(merchant.id, {
      shopName: shopName.trim(),
      ownerName: ownerName.trim(),
      phone: merchPhone.trim(),
      city: merchCity,
      district: cleanDistricts[0],
      districts: cleanDistricts,
      location: merchLocation,
      commercialRecord: commercialRecord.trim(),
      categoryIds: cleanCategoryIds,
      subCategoryIds: cleanSubCategoryIds,
      avatar: merchAvatar || merchant.avatar,
    });
    setMerchSavedMsg(
      `تم تحديث بيانات النشاط والموقع على الخريطة والتخصصات الفرعية بنجاح (${cleanDistricts.length} ${
        cleanDistricts.length === 1 ? 'منطقة' : 'مناطق'
      } في ${merchCity}).`
    );
  };

  const handleSubmitVerificationForm = (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setVerifySuccess('');
    if (!verifyIdImage) {
      setVerifyError('يرجى رفع صورة الهوية الشخصية أولاً.');
      return;
    }
    if (!verifySelfieImage) {
      setVerifyError('يرجى رفع صورة شخصية حقيقية للتاجر أو المفوض أولاً.');
      return;
    }
    const res = onSubmitVerification?.(merchant.id, {
      idDocumentImageUrl: verifyIdImage,
      selfieImageUrl: verifySelfieImage,
      commercialRecord: verifyRecordNote.trim() || commercialRecord.trim(),
      location: merchLocation,
    });
    if (res && typeof res === 'object' && res.error) {
      setVerifyError(res.error);
      return;
    }
    setVerifySuccess('تم إرسال وثائق توثيق الحساب بنجاح، وطلبك قيد مراجعة الإدارة حالياً.');
  };

  const handleAddTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTplTitle.trim()) return;
    onSaveTemplate(merchant.id, {
      id: `tpl_${Date.now()}`,
      title: newTplTitle.trim(),
      warranty: newTplWarranty.trim() || 'كفالة سنة شاملة',
      deliveryHours: 24,
      deliveryLabel: newTplDelivery.trim() || 'خلال 24 ساعة',
      notes: newTplNotes.trim() || 'توريد وتنفيذ وفق المواصفات القياسية.',
    });
    setNewTplTitle('');
    setNewTplNotes('');
  };

  const selectedAdTier =
    activeAdTiers.find((t) => t.id === selectedAdTierId) ?? activeAdTiers[0];

  const getAudienceLabel = (audience: AdTargetAudience) =>
    audience === 'customers'
      ? 'شريط الزبائن'
      : audience === 'merchants'
        ? 'شريط التجار'
        : 'الزبائن والتجار معاً';

  const formatAdTierPrice = (amount: number, currency: 'USD' | 'SYP') =>
    currency === 'USD'
      ? `$${amount.toLocaleString('en-US')}`
      : `${amount.toLocaleString('en-US')} ل.س`;

  const handleBookAdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdBookingError('');
    setAdBookingSuccess('');
    if (!selectedAdTier) {
      setAdBookingError('لا توجد باقات إعلانية متاحة حالياً.');
      return;
    }
    if (!adBookingTxRef.trim()) {
      setAdBookingError('يرجى إدخال رقم عملية التحويل (Transaction Reference).');
      return;
    }
    const res = await onBookMerchantAd({
      merchantId: merchant.id,
      tierId: selectedAdTier.id,
      transactionRef: adBookingTxRef.trim(),
      receiptNote: adBookingNote.trim() || 'حجز إعلان مموّل عبر شام كاش',
    });
    if (res && typeof res === 'object' && res.error) {
      setAdBookingError(res.error);
      return;
    }
    setAdBookingTxRef('');
    setAdBookingNote('');
    setAdBookingSuccess(
      'تم إرسال طلب حجز الإعلان وإثبات الدفع بنجاح. سنشعرك هنا فور تأكيد الإدارة لرفع الصورة والنص.'
    );
  };

  const getCreativeDraft = (booking: MerchantAdBooking) =>
    creativeDrafts[booking.id] ?? {
      title: booking.adTitle ?? '',
      description: booking.adDescription ?? '',
      imageUrl: booking.adImageDataUrl ?? '',
      actionLabel: booking.adActionLabel ?? '',
    };

  const updateCreativeDraft = (
    bookingId: string,
    partial: Partial<{
      title: string;
      description: string;
      imageUrl: string;
      actionLabel: string;
      error?: string;
      success?: string;
    }>
  ) => {
    setCreativeDrafts((prev) => ({
      ...prev,
      [bookingId]: {
        title: prev[bookingId]?.title ?? '',
        description: prev[bookingId]?.description ?? '',
        imageUrl: prev[bookingId]?.imageUrl ?? '',
        actionLabel: prev[bookingId]?.actionLabel ?? '',
        ...partial,
      },
    }));
  };

  const handleCreativeImageFile = (
    bookingId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateAdImageFileSize(file.size);
    if (!validation.valid) {
      updateCreativeDraft(bookingId, { error: validation.error });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCreativeDraft(bookingId, {
          imageUrl: reader.result,
          error: undefined,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreativeSubmit = (
    booking: MerchantAdBooking,
    e: React.FormEvent
  ) => {
    e.preventDefault();
    const draft = getCreativeDraft(booking);
    if (!draft.imageUrl) {
      updateCreativeDraft(booking.id, {
        error: 'يرجى رفع صورة الإعلان (أو اختيار نموذج أفقي) أولاً.',
      });
      return;
    }
    if (!draft.title.trim() || !draft.description.trim()) {
      updateCreativeDraft(booking.id, {
        error: 'يرجى إدخال عنوان الإعلان والنص الترويجي قبل الإرسال.',
      });
      return;
    }
    onSubmitMerchantAdCreative(booking.id, {
      adTitle: draft.title.trim(),
      adDescription: draft.description.trim(),
      adImageDataUrl: draft.imageUrl,
      adActionLabel: draft.actionLabel.trim() || undefined,
    });
    updateCreativeDraft(booking.id, {
      error: undefined,
      success: 'تم إرسال التصميم الإعلاني للمراجعة النهائية وسيتم نشره فور اعتماد الإدارة.',
    });
  };

  const handleSendTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      setTicketFeedback('يرجى كتابة عنوان الرسالة والتفاصيل قبل الإرسال.');
      return;
    }
    onSubmitTicket({
      type: ticketType,
      subject: ticketSubject.trim(),
      message: ticketMessage.trim(),
    });
    setTicketSubject('');
    setTicketMessage('');
    setTicketFeedback('تم إرسال رسالتك إلى فريق الإدارة بنجاح ويمكنك متابعة حالتها أدناه.');
  };

  const renderSupportSection = () => (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
        <h3 className="text-sm font-bold text-slate-900">
          إرسال شكوى أو اقتراح أو استفسار إلى الإدارة
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          تصل رسالتك مباشرة إلى لوحة إدارة مناقصة وتظهر حالة الرد هنا فور معالجتها
        </p>

        {ticketFeedback && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900"
          >
            {ticketFeedback}
          </div>
        )}

        <form onSubmit={handleSendTicket} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="ticket-type" className="mb-1 block text-xs font-bold text-slate-700">
                نوع الرسالة
              </label>
              <select
                id="ticket-type"
                value={ticketType}
                onChange={(e) => setTicketType(e.target.value as SupportTicketType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="suggestion">اقتراح تطوير</option>
                <option value="complaint">شكوى</option>
                <option value="inquiry">استفسار / دعم فني</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="ticket-subject" className="mb-1 block text-xs font-bold text-slate-700">
                الموضوع
              </label>
              <input
                id="ticket-subject"
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="مثال: اقتراح ميزة أو مشكلة في طلب..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ticket-body" className="mb-1 block text-xs font-bold text-slate-700">
              تفاصيل الرسالة
            </label>
            <textarea
              id="ticket-body"
              rows={3}
              value={ticketMessage}
              onChange={(e) => setTicketMessage(e.target.value)}
              placeholder="اكتب رسالتك بوضوح ليتمكن فريق الإدارة من مساعدتك سريعاً..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
          >
            <Send className="h-3.5 w-3.5" />
            <span>إرسال للإدارة</span>
          </button>
        </form>
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-bold text-slate-700">
          سجل رسائلك وتذاكر الدعم ({myTickets.length})
        </h4>
        {myTickets.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
            لم ترسل أي رسائل أو شكاوى للإدارة حتى الآن.
          </p>
        ) : (
          myTickets.map((t) => (
            <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span>{t.subject}</span>
                </div>
                <span
                  className={`font-semibold ${
                    t.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {t.status === 'resolved' ? 'تمت المعالجة' : 'قيد المراجعة'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{t.message}</p>
              {t.adminReply && (
                <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                  <strong className="font-bold">رد الإدارة:</strong> {t.adminReply}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-hub-title"
    >
      <div className="flex h-full w-full max-w-4xl flex-col bg-white shadow-2xl">
        {/* Drawer Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 id="settings-hub-title" className="text-base font-extrabold text-slate-900">
                {role === 'merchant'
                  ? paymentEnabled
                    ? 'إعدادات التاجر والمحفظة'
                    : 'إعدادات التاجر'
                  : 'إعدادات الحساب والدعم'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {role === 'merchant'
                  ? paymentEnabled
                    ? `${merchant.shopName} · إدارة النقاط، الباقات، الملف التجاري، والتواصل مع الإدارة`
                    : `${merchant.shopName} · إدارة الملف التجاري والتواصل مع الإدارة`
                  : `${session.displayName} · الملف الشخصي، الإشعارات، والشكاوى والاقتراحات`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Navigation Tabs inside Settings Hub */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 sm:px-6">
          {role === 'merchant'
            ? (
                [
                  ...(paymentEnabled
                    ? [
                        { id: 'wallet' as const, label: 'محفظة النقاط والشحن', icon: Wallet, badge: 0 },
                        { id: 'packages' as const, label: 'الباقات والاشتراكات', icon: Package, badge: 0 },
                      ]
                    : []),
                  ...(adminSettings.paidMerchantAdsEnabled
                    ? [
                        {
                          id: 'ads' as const,
                          label: 'أعلن عن متجرك · إعلاناتي',
                          icon: Megaphone,
                          badge: awaitingCreativeCount,
                        },
                      ]
                    : []),
                  { id: 'profile' as const, label: 'الملف التجاري والتوثيق', icon: Store, badge: 0 },
                  { id: 'support' as const, label: 'الشكاوى والاقتراحات', icon: LifeBuoy, badge: 0 },
                ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = merchantTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMerchantTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                    {tab.badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold ${
                          active ? 'bg-emerald-500 text-white' : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })
            : (
                [
                  { id: 'profile', label: 'الملف الشخصي والمنطقة', icon: User },
                  { id: 'notifications', label: 'إعدادات الإشعارات', icon: Bell },
                  { id: 'support', label: 'الشكاوى والاقتراحات', icon: LifeBuoy },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = customerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCustomerTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* MERCHANT: WALLET & SHAM CASH TOP-UP */}
          {role === 'merchant' && paymentEnabled && merchantTab === 'wallet' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-amber-50/40 p-5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span>رصيد محفظة النقاط الحالي</span>
                    <Wallet className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="mt-2 font-mono-tabular text-3xl font-extrabold text-slate-900">
                    {merchant.pointsBalance}{' '}
                    <span className="text-sm font-semibold text-slate-500">نقطة</span>
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-700">
                    {myTopUps.filter((t) => t.status === 'pending').length > 0
                      ? `لديك ${myTopUps.filter((t) => t.status === 'pending').length} طلب شحن قيد مراجعة الإدارة`
                      : 'الرصيد جاهز لتقديم العروض على الطلبات'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>الحد الأسبوعي لصرف النقاط</span>
                    <span className="font-mono-tabular font-bold text-slate-900">
                      {merchant.weeklyPointsSpent} / {merchant.weeklyPointsCap} نقطة
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={500}
                    step={10}
                    aria-label="تحديد الحد الأسبوعي للصرف"
                    value={merchant.weeklyPointsCap}
                    onChange={(e) => onUpdateWeeklyCap(merchant.id, Number(e.target.value))}
                    className="mt-3 w-full accent-emerald-600"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>50 نقطة</span>
                    <span>500 نقطة</span>
                  </div>
                </div>
              </div>

              <div
                data-testid="settings-points-policy-banner"
                className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs leading-relaxed text-emerald-950"
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>{POINTS_GUARANTEE_COPY}</span>
              </div>

              {/* Sham Cash QR Top-Up Section */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  شحن النقاط عبر شام كاش (Sham Cash QR)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  اختر الباقة وحوّل المبلغ ثم أدخل رقم العملية لإضافة النقاط لمحفظتك
                </p>

                {activePackages.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    لا توجد باقات شحن مفعّلة حالياً من قِبل الإدارة.
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {activePackages.map((pkg) => {
                      const active = selectedPackage?.id === pkg.id;
                      const amounts = getPackageDisplayAmounts(pkg);
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => setSelectedPkgId(pkg.id)}
                          className={`flex flex-col items-start justify-between rounded-2xl border p-3.5 text-right transition-colors ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">{pkg.name}</span>
                            {active && <Check className="h-4 w-4 shrink-0 text-emerald-700" />}
                          </div>
                          <div className="mt-1 font-mono-tabular text-lg font-extrabold text-emerald-700">
                            {pkg.points} نقطة
                          </div>
                          <div className="mt-1 text-[11px] font-semibold text-slate-700">
                            <span className="font-mono-tabular">{amounts.primaryFormatted}</span>
                            <span className="text-slate-400"> · </span>
                            <span className="font-mono-tabular text-slate-500">
                              {amounts.secondaryFormatted}
                            </span>
                          </div>
                          {pkg.perks && (
                            <div className="mt-1.5 text-[10px] leading-snug text-slate-500">
                              {pkg.perks}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!adminSettings.shamCashEnabled ? (
                  <div
                    role="alert"
                    className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center"
                  >
                    <AlertTriangle className="mx-auto h-7 w-7 text-amber-600" />
                    <h4 className="mt-2 text-xs font-bold text-amber-950">
                      بوابة شام كاش متوقفة مؤقتاً
                    </h4>
                    <p className="mt-1 text-xs text-amber-900">
                      {adminSettings.shamCashDisabledMessage}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitTopUpForm} className="mt-4 space-y-4">
                    {topUpError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                        {topUpError}
                      </div>
                    )}
                    {topUpSuccessMsg && (
                      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>{topUpSuccessMsg}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12">
                      <div className="flex justify-center sm:col-span-5">
                        <ShamCashQrSvg
                          walletId={adminSettings.shamCashWalletId}
                          customQrDataUrl={adminSettings.shamCashCustomQrDataUrl}
                          size={140}
                        />
                      </div>
                      <div className="space-y-2.5 sm:col-span-7">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <QrCode className="h-4 w-4 text-emerald-700" />
                          <span>امسح رمز QR عبر تطبيق شام كاش</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                          <span dir="ltr" className="font-mono-tabular text-xs font-bold text-slate-900">
                            {adminSettings.shamCashWalletId}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyWallet}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedWallet ? 'تم النسخ' : 'نسخ'}</span>
                          </button>
                        </div>
                        <div className="text-xs text-slate-700">
                          المبلغ المطلوب:{' '}
                          <strong
                            data-testid="shamcash-transfer-amount"
                            className="font-mono-tabular text-emerald-700"
                          >
                            {selectedPackageAmounts ? selectedPackageAmounts.transferSummary : '—'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="settings-tx-ref" className="mb-1 block text-xs font-bold text-slate-700">
                          رقم عملية التحويل (Transaction ID)
                        </label>
                        <input
                          id="settings-tx-ref"
                          type="text"
                          dir="ltr"
                          value={txRef}
                          onChange={(e) => setTxRef(e.target.value)}
                          placeholder="SHAM-9920145"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="settings-tx-note" className="mb-1 block text-xs font-bold text-slate-700">
                          ملاحظة الإيصال (اختياري)
                        </label>
                        <div className="relative">
                          <input
                            id="settings-tx-note"
                            type="text"
                            value={receiptNote}
                            onChange={(e) => setReceiptNote(e.target.value)}
                            placeholder="تم التحويل من حساب..."
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 pl-9 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                          <Upload className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs">
                      <span className="text-slate-600">
                        {receiptFile
                          ? `تم اختيار الإيصال: ${receiptFile.name}`
                          : 'إرفاق صورة إشعار الحوالة (اختياري · يُحفظ بأمان)'}
                      </span>
                      <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-100">
                        <span>{receiptFile ? 'تغيير الصورة' : 'رفع صورة الإيصال'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            setReceiptFile(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>

                    <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600">
                      {adminSettings.paymentVerificationMode === 'api'
                        ? 'وضع التحقق الآلي عبر ShamCash API مفعّل: سيتم فحص الحوالة وإضافة النقاط تلقائياً عند توفر ربط البوابة.'
                        : 'وضع المراجعة السريعة مفعّل: ستُراجع حوالتك وتُعتمد مباشرة من لوحة الإدارة.'}
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      تأكيد إرسال الحوالة
                    </button>
                  </form>
                )}
              </div>

              {/* Merchant Referral Program ("دعوة التجار مقابل نقاط") */}
              <div
                data-testid="merchant-referral-section"
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Gift className="h-4 w-4 text-amber-600" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        دعوة التجار مقابل نقاط
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      تُضاف{' '}
                      <strong className="font-mono-tabular text-emerald-700">
                        {referralRewardPoints} نقطة
                      </strong>{' '}
                      لرصيدك بعد اعتماد حساب التاجر المدعو من الإدارة وإتمامه أول عملية شحن نقاط.
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      adminSettings.referralEnabled !== false
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {adminSettings.referralEnabled !== false ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>البرنامج مفعّل</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>متوقف مؤقتاً من الإدارة</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Personal Referral Code + Direct Referral Link + Copy & WhatsApp Share */}
                <div className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        كود الدعوة الخاص بك
                      </div>
                      <div
                        dir="ltr"
                        data-testid="merchant-referral-code"
                        className="mt-1 font-mono-tabular text-xl font-extrabold tracking-wide text-slate-900"
                      >
                        {merchantReferralCode}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="copy-referral-code-btn"
                        onClick={handleCopyReferralCode}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                      >
                        {copiedReferralCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span className="text-emerald-700">تم نسخ الكود</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-slate-600" />
                            <span>نسخ الكود</span>
                          </>
                        )}
                      </button>

                      <a
                        href={referralWhatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="share-referral-whatsapp-btn"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>مشاركة عبر واتساب</span>
                      </a>
                    </div>
                  </div>

                  {/* Direct Referral Link Row */}
                  <div className="rounded-xl border border-amber-200/80 bg-white/90 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                      <Link2 className="h-3.5 w-3.5 text-emerald-700" />
                      <span>رابط الدعوة المباشر للتطبيق</span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div
                        dir="ltr"
                        data-testid="merchant-referral-link"
                        title={merchantReferralLink}
                        className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-tabular text-[11px] font-medium text-slate-700 select-all"
                      >
                        {merchantReferralLink}
                      </div>
                      <button
                        type="button"
                        data-testid="copy-referral-link-btn"
                        onClick={handleCopyReferralLink}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                      >
                        {copiedReferralLink ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span className="text-emerald-700">تم نسخ الرابط</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-slate-600" />
                            <span>نسخ رابط الدعوة</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      عند فتح التاجر الجديد لهذا الرابط واختيار التسجيل كتاجر، يتم تعبئة كود دعوتك تلقائياً.
                    </p>
                  </div>
                </div>

                {/* Referral KPIs */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      إجمالي النقاط المكتسبة
                    </div>
                    <div
                      data-testid="merchant-referral-earned-points"
                      className="mt-1 font-mono-tabular text-lg font-extrabold text-emerald-700"
                    >
                      {referralSummary.totalEarnedPoints}{' '}
                      <span className="text-xs font-semibold text-slate-600">نقطة</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-medium text-slate-500">دعوات مكتملة</div>
                    <div className="mt-1 font-mono-tabular text-lg font-extrabold text-slate-900">
                      {referralSummary.completedCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] font-medium text-slate-500">بانتظار التفعيل</div>
                    <div className="mt-1 font-mono-tabular text-lg font-extrabold text-amber-700">
                      {referralSummary.pendingCount + referralSummary.activatedCount}
                    </div>
                  </div>
                </div>

                {/* Referral Invites History Log */}
                <div>
                  <h4 className="mb-2 text-xs font-bold text-slate-800">
                    سجل الدعوات ({referralSummary.totalInvites})
                  </h4>
                  {referralSummary.records.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                      لم تقم بدعوة أي تاجر بعد. شارك كودك مع التجار الجدد لكسب نقاط إضافية بعد اعتمادهم وشحن أول باقة.
                    </div>
                  ) : (
                    <div data-testid="merchant-referral-log" className="space-y-2">
                      {referralSummary.records.map((ref) => {
                        const statusMeta =
                          ref.status === 'completed_rewarded'
                            ? {
                                label: 'مكتملة ومُضافة للنقاط',
                                cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                                icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />,
                              }
                            : ref.status === 'activated_and_topped_up'
                              ? {
                                  label: 'تم التفعيل والشحن',
                                  cls: 'border-sky-200 bg-sky-50 text-sky-800',
                                  icon: <Check className="h-3.5 w-3.5 shrink-0" />,
                                }
                              : {
                                  label: 'بانتظار التفعيل',
                                  cls: 'border-amber-200 bg-amber-50 text-amber-800',
                                  icon: <Clock className="h-3.5 w-3.5 shrink-0" />,
                                };

                        const subHint =
                          ref.status === 'pending_activation'
                            ? ref.adminApproved && !ref.hasApprovedTopUp
                              ? 'تم اعتماد الإدارة · بانتظار أول شحن نقاط'
                              : !ref.adminApproved && ref.hasApprovedTopUp
                                ? 'تم أول شحن · بانتظار اعتماد حساب التاجر من الإدارة'
                                : 'بانتظار اعتماد الإدارة وأول عملية شحن نقاط'
                            : ref.status === 'activated_and_topped_up'
                              ? 'استوفى الشروط أثناء إيقاف البرنامج'
                              : `أُضيفت بتاريخ ${(ref.completedAt || ref.createdAt).slice(0, 10)}`;

                        return (
                          <div
                            key={ref.id}
                            data-testid={`referral-log-item-${ref.invitedMerchantId}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-slate-900">
                                  {ref.invitedShopName}
                                </span>
                                <span dir="ltr" className="font-mono-tabular text-[11px] text-slate-500">
                                  {ref.invitedPhone}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">{subHint}</div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${statusMeta.cls}`}
                              >
                                {statusMeta.icon}
                                <span>{statusMeta.label}</span>
                              </span>
                              <span className="font-mono-tabular text-xs font-extrabold text-slate-900">
                                {ref.status === 'completed_rewarded'
                                  ? `+${ref.rewardPoints} نقطة`
                                  : '0 نقطة'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Point Transaction & Refund Ledger */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  سجل حركات المحفظة والاسترداد التلقائي
                </h3>
                {myLedger.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">لا توجد حركات مسجلة بعد.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 font-semibold">العملية</th>
                          <th className="py-2 font-semibold">التفاصيل</th>
                          <th className="py-2 font-semibold">النقاط</th>
                          <th className="py-2 font-semibold">التاريخ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {myLedger.map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2 font-semibold">
                              {entry.type === 'topup'
                                ? 'شحن رصيد'
                                : entry.type === 'refund'
                                  ? 'استرداد نقاط'
                                  : entry.type === 'referral_bonus'
                                    ? 'مكافأة دعوة'
                                    : entry.type === 'admin_adjust'
                                      ? 'تعديل إداري'
                                      : entry.description.includes('دخول')
                                        ? 'رسوم دخول'
                                        : entry.description.includes('اعتماد')
                                          ? 'نقاط اعتماد'
                                          : 'تقديم عرض'}
                            </td>
                            <td className="py-2 text-slate-700">{entry.description}</td>
                            <td
                              className={`py-2 font-mono-tabular font-bold ${
                                entry.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                              }`}
                            >
                              {entry.amount >= 0 ? `+${entry.amount}` : entry.amount}
                            </td>
                            <td className="py-2 font-mono-tabular text-slate-500">
                              {entry.createdAt.slice(0, 10)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MERCHANT: PACKAGES & SUBSCRIPTIONS */}
          {role === 'merchant' && paymentEnabled && merchantTab === 'packages' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                اختر باقة النقاط المناسبة لحجم عملك. تمنحك الباقتان الفضية والذهبية شارة{' '}
                <strong>تاجر موثق</strong> تلقائياً للمنافسة على طلبات الجملة والمستوى الثالث.
              </div>

              {activePackages.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                  لا توجد باقات متاحة حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {activePackages.map((pkg) => {
                    const amounts = getPackageDisplayAmounts(pkg);
                    return (
                      <div
                        key={pkg.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-extrabold text-slate-900">{pkg.name}</h3>
                            {pkg.grantsVerifiedBadge && (
                              <Award className="h-4 w-4 shrink-0 text-emerald-600" />
                            )}
                          </div>
                          <div className="mt-2 font-mono-tabular text-2xl font-extrabold text-emerald-700">
                            {pkg.points} نقطة
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-600">{pkg.perks}</p>
                        </div>

                        <div className="mt-5 border-t border-slate-100 pt-4">
                          <div className="text-xs font-bold text-slate-900">
                            <span className="font-mono-tabular">{amounts.primaryFormatted}</span> ·{' '}
                            <span className="font-mono-tabular text-slate-500">
                              {amounts.secondaryFormatted}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPkgId(pkg.id);
                              setMerchantTab('wallet');
                            }}
                            className="mt-3 w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                          >
                            اشحن عبر شام كاش
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MERCHANT: PAID ADS BOOKING & CREATIVE STUDIO */}
          {role === 'merchant' &&
            merchantTab === 'ads' &&
            adminSettings.paidMerchantAdsEnabled && (
              <div className="space-y-6">
                {/* Post-Payment Notification Banner */}
                {myAdBookings.some(
                  (b) => b.status === 'awaiting_creative' && b.merchantNotified
                ) && (
                  <div
                    role="alert"
                    data-testid="merchant-ad-paid-notification"
                    className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 shadow-xs"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                    <div>
                      <div className="text-xs font-extrabold sm:text-sm">
                        تم تأكيد الدفع وتوثيق طلبك! يرجى رفع الصورة الإعلانية والنص الترويجي الآن
                      </div>
                      <p className="mt-0.5 text-[11px] text-emerald-800">
                        أكمل رفع تصميم الإعلان أدناه لمعاينته مباشرة على شاشة النشر ثم إرساله للاعتماد النهائي من الإدارة.
                      </p>
                    </div>
                  </div>
                )}

                {/* My Ad Bookings & Creative Upload Section */}
                {myAdBookings.length > 0 && (
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          إعلاناتي وطلبات النشر ({myAdBookings.length})
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          تابع حالة الدفع، ارفع تصميم الإعلان، وراقب عداد المدة المتبقية عند النشر
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {myAdBookings.map((booking) => {
                        const draft = getCreativeDraft(booking);
                        const linkedBanner = booking.liveBannerId
                          ? adBanners.find((b) => b.id === booking.liveBannerId)
                          : adBanners.find((b) => b.merchantAdId === booking.id);
                        const bannerCancelled = Boolean(linkedBanner?.cancelled);
                        const bannerPaused = Boolean(
                          linkedBanner && !linkedBanner.active && !linkedBanner.cancelled
                        );
                        const bannerExpired = linkedBanner
                          ? isAdBannerExpired(linkedBanner.expiresAt)
                          : false;

                        const statusLabel =
                          booking.status === 'pending_payment'
                            ? 'بانتظار تأكيد الدفع'
                            : booking.status === 'awaiting_creative'
                              ? 'جاهز لرفع الصورة والنص'
                              : booking.status === 'pending_review'
                                ? 'بانتظار مراجعة الصورة'
                                : booking.status === 'live'
                                  ? bannerCancelled
                                    ? 'ملغي من الإدارة'
                                    : bannerPaused
                                      ? 'متوقف مؤقتاً من الإدارة'
                                      : bannerExpired
                                        ? 'منتهي الصلاحية'
                                        : 'منشور حالياً'
                                  : booking.status === 'expired'
                                    ? 'منتهي الصلاحية'
                                    : 'مرفوض';
                        const statusColor =
                          booking.status === 'live'
                            ? bannerCancelled || bannerExpired
                              ? 'text-rose-700 bg-rose-50 border-rose-200'
                              : bannerPaused
                                ? 'text-amber-700 bg-amber-50 border-amber-200'
                                : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : booking.status === 'awaiting_creative'
                              ? 'text-indigo-700 bg-indigo-50 border-indigo-200'
                              : booking.status === 'pending_review'
                                ? 'text-sky-700 bg-sky-50 border-sky-200'
                                : booking.status === 'rejected'
                                  ? 'text-red-700 bg-red-50 border-red-200'
                                  : booking.status === 'expired'
                                    ? 'text-slate-600 bg-slate-100 border-slate-200'
                                    : 'text-amber-700 bg-amber-50 border-amber-200';

                        return (
                          <article
                            key={booking.id}
                            data-testid={`merchant-ad-booking-${booking.id}`}
                            className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-extrabold text-slate-900">
                                    {booking.tierName}
                                  </span>
                                  <span
                                    className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${statusColor}`}
                                  >
                                    {statusLabel}
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-slate-600">
                                  {getAudienceLabel(booking.targetAudience)} ·{' '}
                                  <strong className="font-mono-tabular text-slate-900">
                                    {formatAdTierPrice(booking.priceAmount, booking.currency)}
                                  </strong>{' '}
                                  · رقم الحوالة:{' '}
                                  <span dir="ltr" className="font-mono-tabular font-semibold">
                                    {booking.transactionRef}
                                  </span>
                                </div>
                              </div>

                              {booking.status === 'live' && booking.expiresAt && (
                                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>{formatRemainingCountdown(booking.expiresAt)}</span>
                                </div>
                              )}
                            </div>

                            {booking.status === 'awaiting_creative' && (
                              <form
                                onSubmit={(e) => handleCreativeSubmit(booking, e)}
                                className="space-y-4 rounded-2xl border border-indigo-200 bg-white p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                  <div>
                                    <h4 className="text-xs font-extrabold text-slate-900">
                                      رفع الصورة الإعلانية والنص الترويجي
                                    </h4>
                                    <p className="mt-0.5 text-[11px] font-semibold text-indigo-700">
                                      المقاس المثالي: 1200×400 بكسل - مستطيل أفقي (الحد الأقصى 2 ميجابايت)
                                    </p>
                                  </div>
                                </div>

                                {draft.error && (
                                  <div
                                    role="alert"
                                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                                  >
                                    {draft.error}
                                  </div>
                                )}

                                {draft.success && (
                                  <div
                                    role="status"
                                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900"
                                  >
                                    {draft.success}
                                  </div>
                                )}

                                {/* Image Upload + Horizontal Presets */}
                                <div className="space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-700">
                                      صورة البنر (نسبة عرضية 3:1)
                                    </span>
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100">
                                      <Upload className="h-3.5 w-3.5" />
                                      <span>رفع صورة (≤ 2MB)</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        aria-label="رفع صورة الإعلان"
                                        onChange={(e) => handleCreativeImageFile(booking.id, e)}
                                        className="hidden"
                                      />
                                    </label>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2">
                                    {AD_IMAGE_PRESETS.map((preset) => {
                                      const selected = draft.imageUrl === preset.imageUrl;
                                      return (
                                        <button
                                          key={preset.id}
                                          type="button"
                                          onClick={() =>
                                            updateCreativeDraft(booking.id, {
                                              imageUrl: preset.imageUrl,
                                              error: undefined,
                                            })
                                          }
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
                                            className="aspect-[3/1] w-full object-cover"
                                          />
                                          <div className="truncate bg-slate-50 px-1.5 py-1 text-[10px] font-semibold text-slate-700">
                                            {preset.label}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Headline, Tagline, Action */}
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <label
                                      htmlFor={`merch-ad-title-${booking.id}`}
                                      className="mb-1 block text-xs font-bold text-slate-700"
                                    >
                                      عنوان الإعلان الرئيسي
                                    </label>
                                    <input
                                      id={`merch-ad-title-${booking.id}`}
                                      type="text"
                                      value={draft.title}
                                      onChange={(e) =>
                                        updateCreativeDraft(booking.id, { title: e.target.value })
                                      }
                                      placeholder="مثال: عروض ألواح الطاقة الشمسية 5KW بدمشق"
                                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label
                                      htmlFor={`merch-ad-cta-${booking.id}`}
                                      className="mb-1 block text-xs font-bold text-slate-700"
                                    >
                                      نص زر الإجراء (اختياري)
                                    </label>
                                    <input
                                      id={`merch-ad-cta-${booking.id}`}
                                      type="text"
                                      value={draft.actionLabel}
                                      onChange={(e) =>
                                        updateCreativeDraft(booking.id, {
                                          actionLabel: e.target.value,
                                        })
                                      }
                                      placeholder="مثال: اطلب عرض سعر الآن"
                                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label
                                    htmlFor={`merch-ad-desc-${booking.id}`}
                                    className="mb-1 block text-xs font-bold text-slate-700"
                                  >
                                    النص الترويجي المختصر
                                  </label>
                                  <textarea
                                    id={`merch-ad-desc-${booking.id}`}
                                    rows={2}
                                    value={draft.description}
                                    onChange={(e) =>
                                      updateCreativeDraft(booking.id, {
                                        description: e.target.value,
                                      })
                                    }
                                    placeholder="اكتب عرضك، الضمان، والمنطقة المخدومة بوضوح لجذب الزبائن..."
                                    className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                                  />
                                </div>

                                {/* Live Exact Customer-Parity Banner Preview */}
                                <div
                                  data-testid={`live-ad-preview-${booking.id}`}
                                  className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
                                    <span className="inline-flex items-center gap-1.5">
                                      <Eye className="h-3.5 w-3.5 text-emerald-700" />
                                      <span>معاينة حية مطابقة لحجم وشكل الإعلان في صفحة الزبون</span>
                                    </span>
                                    <span>{getAudienceLabel(booking.targetAudience)}</span>
                                  </div>

                                  <HeroAdBannerCard
                                    interactive={false}
                                    banner={{
                                      id: `preview_${booking.id}`,
                                      title:
                                        draft.title.trim() ||
                                        'عنوان إعلانك الرئيسي سيظهر هنا',
                                      description:
                                        draft.description.trim() ||
                                        'النص الترويجي وتفاصيل العرض ستظهر هنا بوضوح للزبائن.',
                                      imageUrl: draft.imageUrl,
                                      merchantName: merchant.shopName,
                                      actionLabel:
                                        draft.actionLabel.trim() || 'اطلب عرض سعر مباشر',
                                    }}
                                  />
                                </div>

                                <button
                                  type="submit"
                                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>إرسال التصميم للمراجعة النهائية</span>
                                </button>
                              </form>
                            )}

                            {(booking.status === 'pending_review' || booking.status === 'live') &&
                              booking.adTitle && (
                                <div
                                  className={
                                    bannerCancelled || bannerPaused || bannerExpired
                                      ? 'opacity-65 grayscale-[25%]'
                                      : ''
                                  }
                                >
                                  <HeroAdBannerCard
                                    interactive={false}
                                    testId={`merchant-booking-banner-preview-${booking.id}`}
                                    banner={{
                                      id: linkedBanner?.id ?? booking.id,
                                      title: linkedBanner?.title ?? booking.adTitle,
                                      description:
                                        linkedBanner?.description ?? booking.adDescription ?? '',
                                      imageUrl:
                                        linkedBanner?.imageUrl ?? booking.adImageDataUrl ?? '',
                                      merchantName:
                                        linkedBanner?.merchantName ?? merchant.shopName,
                                      actionLabel:
                                        linkedBanner?.actionLabel ??
                                        booking.adActionLabel ??
                                        'اطلب عرض سعر مباشر',
                                    }}
                                  />
                                </div>
                              )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Step 1 + Step 2: Book a New Paid Ad */}
                <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      حجز مساحة إعلانية جديدة لمتجرك (الخطوة 1 و 2)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      اختر مدة الظهور والموقع، ثم ادفع عبر شام كاش. بعد تأكيد الدفع يمكنك رفع تصميمك فوراً.
                    </p>
                  </div>

                  {activeAdTiers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      لا توجد باقات إعلانات مفعّلة حالياً من قِبل الإدارة.
                    </div>
                  ) : (
                    <>
                      {/* Step 1: Select Ad Tier */}
                      <div>
                        <div className="mb-2 text-xs font-bold text-slate-700">
                          1. اختر مدة الإعلان والموقع
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          {activeAdTiers.map((tier) => {
                            const active = selectedAdTier?.id === tier.id;
                            return (
                              <button
                                key={tier.id}
                                type="button"
                                onClick={() => setSelectedAdTierId(tier.id)}
                                className={`flex flex-col items-start justify-between rounded-2xl border p-3.5 text-right transition-colors ${
                                  active
                                    ? 'border-emerald-600 bg-emerald-50/70'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between gap-2">
                                  <span className="text-xs font-extrabold text-slate-900">
                                    {tier.name}
                                  </span>
                                  {active && <Check className="h-4 w-4 shrink-0 text-emerald-700" />}
                                </div>
                                <div className="mt-1.5 font-mono-tabular text-lg font-extrabold text-emerald-700">
                                  {formatAdTierPrice(tier.priceAmount, tier.currency)}
                                </div>
                                <div className="mt-1 text-[11px] font-semibold text-slate-600">
                                  المدة: {tier.durationDays} يوم · {getAudienceLabel(tier.targetAudience)}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Step 2: Sham Cash QR Payment */}
                      {!adminSettings.shamCashEnabled ? (
                        <div
                          role="alert"
                          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center"
                        >
                          <AlertTriangle className="mx-auto h-7 w-7 text-amber-600" />
                          <h4 className="mt-2 text-xs font-bold text-amber-950">
                            بوابة شام كاش متوقفة مؤقتاً
                          </h4>
                          <p className="mt-1 text-xs text-amber-900">
                            {adminSettings.shamCashDisabledMessage}
                          </p>
                        </div>
                      ) : (
                        <form onSubmit={handleBookAdSubmit} className="space-y-4">
                          <div className="text-xs font-bold text-slate-700">
                            2. تحويل رسوم الإعلان عبر شام كاش QR
                          </div>

                          {adBookingError && (
                            <div
                              role="alert"
                              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700"
                            >
                              {adBookingError}
                            </div>
                          )}
                          {adBookingSuccess && (
                            <div
                              role="status"
                              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900"
                            >
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                              <span>{adBookingSuccess}</span>
                            </div>
                          )}

                          <div className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12">
                            <div className="flex justify-center sm:col-span-5">
                              <ShamCashQrSvg
                                walletId={adminSettings.shamCashWalletId}
                                customQrDataUrl={adminSettings.shamCashCustomQrDataUrl}
                                size={136}
                              />
                            </div>
                            <div className="space-y-2.5 sm:col-span-7">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                <QrCode className="h-4 w-4 text-emerald-700" />
                                <span>امسح رمز QR عبر تطبيق شام كاش</span>
                              </div>
                              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                                <span
                                  dir="ltr"
                                  className="font-mono-tabular text-xs font-bold text-slate-900"
                                >
                                  {adminSettings.shamCashWalletId}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleCopyWallet}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <Copy className="h-3 w-3" />
                                  <span>{copiedWallet ? 'تم النسخ' : 'نسخ'}</span>
                                </button>
                              </div>
                              {selectedAdTier && (
                                <div className="text-xs text-slate-700">
                                  قيمة الإعلان المطلوبة:{' '}
                                  <strong
                                    data-testid="ad-booking-amount"
                                    className="font-mono-tabular text-emerald-700"
                                  >
                                    {formatAdTierPrice(
                                      selectedAdTier.priceAmount,
                                      selectedAdTier.currency
                                    )}
                                  </strong>{' '}
                                  ({selectedAdTier.name})
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="ad-booking-tx-ref"
                                className="mb-1 block text-xs font-bold text-slate-700"
                              >
                                رقم عملية التحويل (Transaction ID)
                              </label>
                              <input
                                id="ad-booking-tx-ref"
                                type="text"
                                dir="ltr"
                                value={adBookingTxRef}
                                onChange={(e) => setAdBookingTxRef(e.target.value)}
                                placeholder="SHAM-7741209"
                                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="ad-booking-note"
                                className="mb-1 block text-xs font-bold text-slate-700"
                              >
                                ملاحظة الإيصال (اختياري)
                              </label>
                              <input
                                id="ad-booking-note"
                                type="text"
                                value={adBookingNote}
                                onChange={(e) => setAdBookingNote(e.target.value)}
                                placeholder="تحويل رسوم إعلان..."
                                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                              />
                            </div>
                          </div>

                          <button
                            type="submit"
                            className="w-full rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                          >
                            تأكيد الدفع وحجز المساحة الإعلانية
                          </button>
                        </form>
                      )}
                    </>
                  )}
                </section>
              </div>
            )}

          {/* MERCHANT: BUSINESS PROFILE, CATEGORIES, VERIFICATION & TEMPLATES */}
          {role === 'merchant' && merchantTab === 'profile' && (
            <div className="space-y-6">
              {/* Merchant Switcher (shown only when multiple merchant profiles are linked) */}
              {allMerchants.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <div className="text-xs font-bold text-slate-900">تبديل حساب التاجر</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600">
                      {merchant.verified ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="font-semibold text-emerald-700">حساب تاجر موثق</span>
                        </>
                      ) : (
                        <span className="font-semibold text-amber-700">حساب قيد التوثيق</span>
                      )}
                    </div>
                  </div>
                  <select
                    aria-label="اختيار حساب التاجر"
                    value={merchant.id}
                    onChange={(e) => onSwitchMerchant(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {allMerchants.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.shopName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Business Details Form */}
              <form
                onSubmit={handleSaveMerchantForm}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  بيانات النشاط التجاري والمناطق المخدومة
                </h3>

                {merchSavedMsg && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900"
                  >
                    {merchSavedMsg}
                  </div>
                )}

                {merchAvatarError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700"
                  >
                    {merchAvatarError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <img
                    src={merchAvatar || merchant.avatar}
                    alt={shopName || merchant.shopName}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200 bg-white object-cover"
                  />
                  <div className="flex-1 space-y-1">
                    <div className="text-xs font-bold text-slate-900">الصورة الشخصية أو شعار المتجر</div>
                    <p className="text-[11px] text-slate-500">تظهر للزبائن في بطاقات عروض الأسعار</p>
                  </div>
                  <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">
                    <span>تغيير الصورة</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setMerchAvatarError('');
                        const res = await readImageFileAsDataUrl(file, 800);
                        if (res.error) {
                          setMerchAvatarError(res.error);
                          return;
                        }
                        if (res.dataUrl) {
                          setMerchAvatar(res.dataUrl);
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">اسم المتجر / الورشة</label>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">اسم المسؤول</label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">رقم الهاتف</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={merchPhone}
                      onChange={(e) => setMerchPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">بيانات السجل / الترخيص</label>
                    <input
                      type="text"
                      value={commercialRecord}
                      onChange={(e) => setCommercialRecord(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Geographic Coverage Editing (Flexible Multi-District Selection) */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                      <span>النطاق الجغرافي المخدوم</span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      حدّد منطقة واحدة، عدة مناطق، أو كامل المحافظة
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="merch-profile-city"
                      className="mb-1 block text-xs font-bold text-slate-700"
                    >
                      المحافظة
                    </label>
                    <select
                      id="merch-profile-city"
                      value={merchCity}
                      onChange={(e) => {
                        const c = e.target.value;
                        setMerchCity(c);
                        setMerchDistrictError('');
                        setMerchSavedMsg('');
                        const firstDistrict = SYRIAN_CITIES[c]?.[0];
                        const nextDistricts = firstDistrict ? [firstDistrict] : [];
                        setMerchDistricts(nextDistricts);
                        setMerchLocation(
                          resolveMerchantMapLocation({
                            city: c,
                            districts: nextDistricts,
                          })
                        );
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none sm:max-w-xs"
                    >
                      {Object.keys(SYRIAN_CITIES).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2.5 border-t border-slate-200/80 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-700">المنطقة والحي</span>
                        <span
                          data-testid="merch-districts-count"
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-emerald-800"
                        >
                          المحدد: {merchDistricts.length} من {merchDistrictOptions.length}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="merch-districts-select-all"
                          onClick={handleSelectAllDistricts}
                          disabled={
                            merchDistrictOptions.length === 0 ||
                            merchDistricts.length === merchDistrictOptions.length
                          }
                          className="min-h-[36px] rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          تحديد الكل
                        </button>
                        <button
                          type="button"
                          data-testid="merch-districts-clear-all"
                          onClick={handleClearAllDistricts}
                          disabled={merchDistricts.length === 0}
                          className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          إلغاء التحديد
                        </button>
                      </div>
                    </div>

                    <div
                      role="group"
                      aria-label="المناطق والأحياء المخدومة"
                      data-testid="merch-districts-grid"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4"
                    >
                      {merchDistrictOptions.map((d) => {
                        const checked = merchDistricts.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            data-testid={`merch-district-opt-${d}`}
                            onClick={() => toggleMerchDistrict(d)}
                            className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs transition-colors ${
                              checked
                                ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-950'
                                : 'border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{d}</span>
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                checked
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Districts Tags / Summary */}
                    <div
                      data-testid="merch-selected-districts-summary"
                      className="rounded-xl border border-slate-200/80 bg-white p-2.5"
                    >
                      {merchDistricts.length > 0 ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
                            <span>
                              {merchDistricts.length === merchDistrictOptions.length
                                ? `تغطية شاملة لجميع مناطق ${merchCity} (${merchDistricts.length})`
                                : `المناطق المختارة في ${merchCity} (${merchDistricts.length}):`}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {merchDistricts.map((d) => (
                              <span
                                key={d}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-semibold text-emerald-900"
                              >
                                <span>{d}</span>
                                <button
                                  type="button"
                                  onClick={() => toggleMerchDistrict(d)}
                                  aria-label={`إزالة ${d}`}
                                  className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-950"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] font-medium text-slate-500">
                          لم يتم تحديد أي منطقة بعد — اختر منطقة واحدة على الأقل أو اضغط «تحديد الكل».
                        </div>
                      )}
                    </div>

                    {merchDistrictError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                      >
                        {merchDistrictError}
                      </div>
                    )}
                  </div>

                  {/* Interactive Map Location Picker */}
                  <div className="border-t border-slate-200/80 pt-3">
                    <LocationMapPicker
                      city={merchCity}
                      districts={merchDistricts}
                      location={merchLocation}
                      onChange={(nextLoc) => {
                        setMerchLocation(nextLoc);
                        setMerchSavedMsg('');
                      }}
                      shopLabel={shopName.trim() || merchant.shopName}
                      testId="settings-map-picker"
                    />
                  </div>
                </div>

                {/* Editable Specialties & Fine-Grained Sub-Categories (includes preparing_for_customer) */}
                <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800">
                      التصنيفات والخدمات التي تغطيها *
                    </div>
                    <span className="font-mono-tabular rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      المختار: {merchCategoryIds.length} أقسام
                    </span>
                  </div>
                  <div
                    data-testid="merchant-profile-categories"
                    className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                  >
                    {merchantAvailableCategories.map((cat) => {
                      const selected = merchCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="checkbox"
                          aria-checked={selected}
                          data-testid={`merchant-profile-cat-${cat.id}`}
                          onClick={() => toggleMerchCategory(cat.id)}
                          className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs font-bold transition-colors ${
                            selected
                              ? 'border-emerald-600 bg-white text-emerald-900 ring-1 ring-emerald-600/20'
                              : 'border-slate-200 bg-white/80 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <CategoryIcon
                              iconName={cat.iconName}
                              className={`h-3.5 w-3.5 shrink-0 ${
                                selected ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          {selected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    يمكنك التسجيل في جميع الأقسام والتخصصات المتاحة للنشاط (بما فيها الأقسام قيد التجهيز قبل إطلاقها للزبائن).
                  </p>

                  {registeredSubCategoryPairs.length > 0 && (
                    <div
                      data-testid="merchant-profile-subcategories"
                      className="space-y-2.5 border-t border-emerald-200/70 pt-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-slate-900">
                            التخصصات الفرعية الدقيقة ضمن اختصاصك *
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600">
                            اختر التخصصات الفرعية التي تنفذها فعلياً لتصلك طلباتها حصراً.
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            data-testid="merchant-profile-subcat-count"
                            className="font-mono-tabular rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800"
                          >
                            المحدد: {merchSubCategoryIds.length} من {registeredSubCategoryPairs.length}
                          </span>
                          <button
                            type="button"
                            data-testid="merchant-profile-subcat-select-all"
                            onClick={handleSelectAllSubCategories}
                            className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            تحديد الكل
                          </button>
                          <button
                            type="button"
                            data-testid="merchant-profile-subcat-clear-all"
                            onClick={handleClearAllSubCategories}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                          >
                            إلغاء التحديد
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {selectedMerchantCategories.map((cat) => {
                          const catSubs = getCategorySubCategoriesForRole(cat, 'merchant');
                          if (catSubs.length === 0) return null;
                          return (
                            <div
                              key={cat.id}
                              className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"
                            >
                              {selectedMerchantCategories.length > 1 && (
                                <div className="text-[11px] font-bold text-slate-700">{cat.name}</div>
                              )}
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {catSubs.map((sub) => {
                                  const checked = merchSubCategoryIds.includes(sub.id);
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      role="checkbox"
                                      aria-checked={checked}
                                      data-testid={`merchant-profile-subcat-${sub.id}`}
                                      onClick={() => toggleMerchSubCategory(sub.id)}
                                      className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs transition-colors ${
                                        checked
                                          ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-950'
                                          : 'border-slate-200 bg-slate-50/70 font-medium text-slate-700 hover:border-slate-300'
                                      }`}
                                    >
                                      <span className="truncate">{sub.name}</span>
                                      {checked && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {merchSubCategoryError && (
                        <div
                          role="alert"
                          data-testid="merchant-profile-subcat-error"
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                        >
                          {merchSubCategoryError}
                        </div>
                      )}
                    </div>
                  )}

                  {registeredSubCategoryPairs.length === 0 && merchSubCategoryError && (
                    <div
                      role="alert"
                      data-testid="merchant-profile-subcat-error"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                    >
                      {merchSubCategoryError}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  data-testid="settings-save-merchant-profile-btn"
                  className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  حفظ التعديلات
                </button>
              </form>

              {/* Account Verification Section ("توثيق الحساب": ID Photo + Real Selfie) */}
              <section
                data-testid="merchant-verification-section"
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-700" />
                      <h3 className="text-sm font-extrabold text-slate-900">توثيق الحساب</h3>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      ارفع صورة الهوية الشخصية مع صورة شخصية حقيقية للتاجر أو المفوض للحصول على شارة «حساب موثّق» وزيادة ثقة الزبائن.
                    </p>
                  </div>

                  <span
                    data-testid="merchant-verification-status-pill"
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 text-xs font-bold ${
                      merchant.verificationStatus === 'verified' || merchant.verified
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : merchant.verificationStatus === 'pending'
                          ? 'border-sky-200 bg-sky-50 text-sky-800'
                          : merchant.verificationStatus === 'rejected'
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {merchant.verificationStatus === 'verified' || merchant.verified
                        ? 'حساب موثّق'
                        : merchant.verificationStatus === 'pending'
                          ? 'بانتظار مراجعة الإدارة'
                          : merchant.verificationStatus === 'rejected'
                            ? 'مرفوض — يرجى إعادة الإرسال'
                            : 'غير موثّق بعد'}
                    </span>
                  </span>
                </div>

                {merchant.verificationStatus === 'rejected' &&
                  merchant.verificationRejectionReason && (
                    <div
                      role="alert"
                      data-testid="merchant-verification-rejection-alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900"
                    >
                      سبب الرفض من الإدارة: {merchant.verificationRejectionReason}
                    </div>
                  )}

                {verifyError && (
                  <div
                    role="alert"
                    data-testid="merchant-verification-error"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700"
                  >
                    {verifyError}
                  </div>
                )}

                {verifySuccess && (
                  <div
                    role="status"
                    data-testid="merchant-verification-success"
                    className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{verifySuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSubmitVerificationForm} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* ID Document Upload */}
                    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <IdCard className="h-4 w-4 text-emerald-700" />
                          <span>صورة الهوية الشخصية *</span>
                        </span>
                        {verifyIdImage && (
                          <span className="text-[10px] font-bold text-emerald-700">تم الرفع ✓</span>
                        )}
                      </div>

                      {verifyIdImage ? (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <img
                            src={verifyIdImage}
                            alt="صورة الهوية الشخصية"
                            data-testid="merchant-verify-id-preview"
                            className="h-32 w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-[11px] text-slate-400">
                          لم يتم رفع صورة الهوية بعد
                        </div>
                      )}

                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{verifyIdImage ? 'تغيير صورة الهوية' : 'رفع صورة الهوية'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/svg+xml"
                          data-testid="merchant-verify-id-input"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setVerifyError('');
                            setVerifySuccess('');
                            const res = await readImageFileAsDataUrl(file, 1000);
                            if (res.error) {
                              setVerifyError(res.error);
                              return;
                            }
                            if (res.dataUrl) {
                              setVerifyIdImage(res.dataUrl);
                            }
                          }}
                        />
                      </label>
                    </div>

                    {/* Real Personal Portrait / Selfie Upload */}
                    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Camera className="h-4 w-4 text-emerald-700" />
                          <span>صورة شخصية حقيقية *</span>
                        </span>
                        {verifySelfieImage && (
                          <span className="text-[10px] font-bold text-emerald-700">تم الرفع ✓</span>
                        )}
                      </div>

                      {verifySelfieImage ? (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <img
                            src={verifySelfieImage}
                            alt="الصورة الشخصية الحقيقية"
                            data-testid="merchant-verify-selfie-preview"
                            className="h-32 w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-[11px] text-slate-400">
                          لم يتم رفع الصورة الشخصية بعد
                        </div>
                      )}

                      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {verifySelfieImage ? 'تغيير الصورة الشخصية' : 'رفع صورة شخصية حقيقية'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/svg+xml"
                          data-testid="merchant-verify-selfie-input"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setVerifyError('');
                            setVerifySuccess('');
                            const res = await readImageFileAsDataUrl(file, 1000);
                            if (res.error) {
                              setVerifyError(res.error);
                              return;
                            }
                            if (res.dataUrl) {
                              setVerifySelfieImage(res.dataUrl);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      ملاحظات أو رقم الترخيص / السجل التجاري (اختياري)
                    </label>
                    <input
                      type="text"
                      value={verifyRecordNote}
                      onChange={(e) => setVerifyRecordNote(e.target.value)}
                      placeholder="مثال: سجل تجاري دمشق رقم 44120 أو بطاقة حرفي..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    data-testid="merchant-verify-submit-btn"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {merchant.verificationStatus === 'pending'
                        ? 'تحديث وثائق التوثيق وإعادة الإرسال'
                        : 'إرسال طلب توثيق الحساب'}
                    </span>
                  </button>
                </form>
              </section>

              {/* Saved Quote Templates */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  قوالب العروض الجاهزة ({merchant.savedTemplates.length})
                </h3>
                {merchant.savedTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <FileText className="h-3.5 w-3.5 text-emerald-700" />
                        <span>{tpl.title}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600">
                        {tpl.deliveryLabel} · {tpl.warranty}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(merchant.id, tpl.id)}
                      aria-label={`حذف قالب ${tpl.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <form onSubmit={handleAddTemplate} className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={newTplTitle}
                      onChange={(e) => setNewTplTitle(e.target.value)}
                      placeholder="اسم القالب الجديد"
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newTplDelivery}
                      onChange={(e) => setNewTplDelivery(e.target.value)}
                      placeholder="مدة التنفيذ"
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newTplWarranty}
                      onChange={(e) => setNewTplWarranty(e.target.value)}
                      placeholder="الكفالة"
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTplNotes}
                      onChange={(e) => setNewTplNotes(e.target.value)}
                      placeholder="ملاحظات فنية افتراضية..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة قالب</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* CUSTOMER: PROFILE & DEFAULT LOCATION */}
          {role === 'customer' && customerTab === 'profile' && (
            <form
              onSubmit={handleSaveCustomerForm}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MapPin className="h-4 w-4 text-emerald-700" />
                <span>البيانات الشخصية والمنطقة الافتراضية</span>
              </div>

              {custSavedMsg && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900"
                >
                  {custSavedMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="cust-name" className="mb-1 block text-xs font-bold text-slate-700">
                    الاسم الكامل
                  </label>
                  <input
                    id="cust-name"
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cust-phone" className="mb-1 block text-xs font-bold text-slate-700">
                    رقم الهاتف
                  </label>
                  <input
                    id="cust-phone"
                    type="text"
                    dir="ltr"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="cust-email" className="mb-1 block text-xs font-bold text-slate-700">
                    البريد الإلكتروني
                  </label>
                  <input
                    id="cust-email"
                    type="email"
                    dir="ltr"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cust-city" className="mb-1 block text-xs font-bold text-slate-700">
                    المحافظة الافتراضية
                  </label>
                  <select
                    id="cust-city"
                    value={custCity}
                    onChange={(e) => {
                      const c = e.target.value;
                      setCustCity(c);
                      setCustDistrict(SYRIAN_CITIES[c]?.[0] ?? '');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    {Object.keys(SYRIAN_CITIES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cust-district" className="mb-1 block text-xs font-bold text-slate-700">
                    الحي / المنطقة
                  </label>
                  <select
                    id="cust-district"
                    value={custDistrict}
                    onChange={(e) => setCustDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    {(SYRIAN_CITIES[custCity] ?? []).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                حفظ التغييرات
              </button>
            </form>
          )}

          {/* CUSTOMER: NOTIFICATIONS */}
          {role === 'customer' && customerTab === 'notifications' && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">تفضيلات التنبيهات والإشعارات</h3>
              {(
                [
                  {
                    key: 'newQuotes' as const,
                    title: 'إشعارات عروض الأسعار الجديدة',
                    desc: 'تنبيه فوري عند وصول عرض سعر جديد من تاجر موثق على طلبك.',
                  },
                  {
                    key: 'chatMessages' as const,
                    title: 'إشعارات الرسائل والمحادثات',
                    desc: 'تنبيه عند إرسال التاجر سؤالاً أو استفساراً عبر المحادثة المحمية.',
                  },
                  {
                    key: 'promos' as const,
                    title: 'العروض الموسمية وإعلانات المنصة',
                    desc: 'تلقي تنبيهات الخصومات الموسمية على الطاقة الشمسية والصيانة.',
                  },
                ] as const
              ).map((item) => {
                const enabled = notifPrefs[item.key];
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{item.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={item.title}
                      onClick={() =>
                        onUpdateNotifications({
                          ...notifPrefs,
                          [item.key]: !enabled,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        enabled ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          enabled ? '-translate-x-6' : '-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* SHARED: SUPPORT & COMPLAINTS / SUGGESTIONS */}
          {((role === 'merchant' && merchantTab === 'support') ||
            (role === 'customer' && customerTab === 'support')) &&
            renderSupportSection()}
        </div>
      </div>
    </div>
  );
};
