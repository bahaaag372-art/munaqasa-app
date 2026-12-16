import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gift,
  Lock,
  Mail,
  Phone,
  QrCode,
  ShieldCheck,
  Star,
  Store,
  TrendingDown,
  User,
  Zap,
} from 'lucide-react';
import { SYRIAN_CITIES } from '../data/seedData';
import type { BannedAccount, CategoryConfig, Merchant, MerchantMapLocation, Role } from '../types';
import {
  checkAccountBanStatus,
  checkOtpRateLimit,
  extractReferralCodeFromUrl,
  findSavedMerchantSnapshot,
  getCategoriesVisibleToMerchants,
  getCategorySubCategoriesForRole,
  normalizeReferralCode,
  parseOAuthErrorFromUrl,
  resolveMerchantMapLocation,
  validateReferralCodeRegistration,
  validateSyrianPhone,
} from '../utils/marketplaceLogic';
import { LocationMapPicker } from './LocationMapPicker';
import {
  sendPhoneOtpSupabase,
  signInOrRegisterWithEmail,
  signInWithGoogleSupabase,
  signOutSupabase,
  verifyPhoneOtpSupabase,
} from '../services/supabaseMarketplace';
// [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
import { ENABLE_PREVIEW_LOGIN_MODE } from '../utils/previewAuthMock';

interface AuthPageProps {
  categories: CategoryConfig[];
  merchants?: Merchant[];
  bannedAccounts?: BannedAccount[];
  initialBanMessage?: string;
  referralEnabled?: boolean;
  initialRole?: Role;
  initialReferralCode?: string;
  authPromptReason?: string;
  onBackToBrowse?: () => void;
  onCompleteAuth: (payload: {
    userId?: string;
    role: Role;
    phone: string;
    email?: string;
    displayName: string;
    city: string;
    district: string;
    districts?: string[];
    location?: MerchantMapLocation;
    shopName?: string;
    categoryId?: string;
    subCategoryIds?: string[];
    commercialRecord?: string;
    referralCode?: string;
    phoneVerified?: boolean;
    provider: 'phone' | 'email' | 'google' | 'apple';
  }) => void;
  onInstantDemoEnter: (role: Role) => void;
  // [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
  onEnterMerchantPreview?: () => void;
  onEnterCustomerPreview?: () => void;
}

type AuthMethod = 'phone' | 'email' | 'google';

interface SlideItem {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
}

const SLIDES: SlideItem[] = [
  {
    id: 'price',
    kicker: '01 · المنافسة على السعر',
    title: 'عروض تتنافس لتمنحك السعر الأفضل',
    subtitle: 'استلم حتى 5 عروض أسعار حقيقية من مزودين مختصين وقارن السعر والكفالة بوضوح.',
  },
  {
    id: 'speed',
    kicker: '02 · توفير الوقت والجهد',
    title: 'طلب واحد يصل إلى نخبة التجار خلال ثوانٍ',
    subtitle: 'حدّد مواصفات طلبك في دمشق أو حلب أو حمص أو اللاذقية خلال أقل من 60 ثانية.',
  },
  {
    id: 'trust',
    kicker: '03 · ثقة ووضوح للتجار والزبائن',
    title: 'توثيق حقيقي وحماية كاملة لرقم هاتفك',
    subtitle: 'لا يظهر رقمك إلا بعد اعتماد العرض، مع محفظة نقاط ذكية وشحن موثوق عبر شام كاش QR.',
  },
];

export const AuthPage: React.FC<AuthPageProps> = ({
  categories,
  merchants = [],
  bannedAccounts = [],
  initialBanMessage = '',
  referralEnabled = true,
  initialRole = 'customer',
  initialReferralCode = '',
  authPromptReason = '',
  onBackToBrowse,
  onCompleteAuth,
  onInstantDemoEnter,
  onEnterMerchantPreview,
  onEnterCustomerPreview,
}) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [isHoveringShowcase, setIsHoveringShowcase] = useState(false);

  const [authMethod, setAuthMethod] = useState<AuthMethod>('phone');
  const [targetRole, setTargetRole] = useState<Role>(initialRole);
  const [step, setStep] = useState<'credentials' | 'otp' | 'onboarding' | 'admin_pin'>(
    'credentials'
  );

  // Phone + OTP
  const [phonePrefix, setPhonePrefix] = useState('+963');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [otpAttempts, setOtpAttempts] = useState<number[]>([]);

  // Email
  const [emailInput, setEmailInput] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailMagicMode, setEmailMagicMode] = useState(false);

  // Google OAuth Sign-In
  const [googlePending, setGooglePending] = useState(false);
  const [googleAuthUrl, setGoogleAuthUrl] = useState<string | null>(null);

  // Onboarding & Admin
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('دمشق');
  const [district, setDistrict] = useState(SYRIAN_CITIES['دمشق'][0]);
  const [merchantDistricts, setMerchantDistricts] = useState<string[]>([
    SYRIAN_CITIES['دمشق'][0],
  ]);
  const [merchantLocation, setMerchantLocation] = useState<MerchantMapLocation>(() =>
    resolveMerchantMapLocation({ city: 'دمشق', district: SYRIAN_CITIES['دمشق'][0] })
  );
  const [shopName, setShopName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 'cat_solar');
  const [selectedSubCategoryIds, setSelectedSubCategoryIds] = useState<string[]>([]);
  const [commercialRecord, setCommercialRecord] = useState('');
  const detectedUrlReferral =
    normalizeReferralCode(initialReferralCode) ||
    (typeof window !== 'undefined' ? extractReferralCodeFromUrl(window.location.search) : '');
  const [referralCode, setReferralCode] = useState(() => detectedUrlReferral);
  const [adminPin, setAdminPin] = useState('');
  const [customerQuickCode, setCustomerQuickCode] = useState('');
  const [customerPhoneVerified, setCustomerPhoneVerified] = useState(false);

  const [errorMsg, setErrorMsg] = useState(initialBanMessage);
  const [infoMsg, setInfoMsg] = useState('');
  const [activeProvider, setActiveProvider] = useState<'phone' | 'email' | 'google'>('phone');
  const [authUserId, setAuthUserId] = useState<string | undefined>(undefined);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (initialBanMessage) {
      setErrorMsg(initialBanMessage);
      setStep('credentials');
    }
  }, [initialBanMessage]);

  useEffect(() => {
    setTargetRole(initialRole);
    if (initialRole === 'admin') {
      setStep('admin_pin');
    } else if (initialRole === 'merchant') {
      setAuthMethod('phone');
    }
  }, [initialRole]);

  useEffect(() => {
    const resolved =
      normalizeReferralCode(initialReferralCode) ||
      (typeof window !== 'undefined' ? extractReferralCodeFromUrl(window.location.search) : '');
    if (resolved) {
      setReferralCode((prev) => prev || resolved);
    }
  }, [initialReferralCode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const oauthErr = parseOAuthErrorFromUrl(window.location.search, window.location.hash);
    if (oauthErr) {
      setErrorMsg(oauthErr);
      setAuthMethod('google');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Auto-cycle slides every 5 seconds unless hovering
  useEffect(() => {
    if (isHoveringShowcase) return;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isHoveringShowcase]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const currentSlide = SLIDES[slideIndex];
  const districts = SYRIAN_CITIES[city] ?? [];
  const merchantVisibleCategories = getCategoriesVisibleToMerchants(categories);
  const selectableMerchantCategories =
    merchantVisibleCategories.length > 0 ? merchantVisibleCategories : categories;
  const selectedCategoryObj =
    selectableMerchantCategories.find((c) => c.id === categoryId) ??
    selectableMerchantCategories[0];
  const availableSubCategories = selectedCategoryObj
    ? getCategorySubCategoriesForRole(selectedCategoryObj, 'merchant')
    : [];

  const handleSelectRole = (role: Role) => {
    setTargetRole(role);
    setErrorMsg('');
    setInfoMsg('');
    setGoogleAuthUrl(null);
    if (role === 'admin') {
      setStep('admin_pin');
    } else {
      if (role === 'merchant') {
        setAuthMethod('phone');
        setActiveProvider('phone');
      }
      if (step === 'admin_pin') {
        setStep('credentials');
      }
    }
  };

  const handleSelectMethod = (method: AuthMethod) => {
    if (targetRole === 'merchant' && method !== 'phone') {
      return;
    }
    setAuthMethod(method);
    setErrorMsg('');
    setInfoMsg('');
    setGoogleAuthUrl(null);
    if (targetRole === 'admin') {
      setTargetRole('customer');
    }
    setStep('credentials');
  };

  const toE164SyrianPhone = (raw: string) => {
    const clean = raw.replace(/\s+/g, '');
    if (clean.startsWith('+963')) return clean;
    return `+963${clean.replace(/^0+/, '')}`;
  };

  const handleSendOtp = async () => {
    setErrorMsg('');
    const candidate =
      phonePrefix === '+963'
        ? `+963${phoneInput.replace(/^0+/, '')}`
        : phoneInput.startsWith('0')
          ? phoneInput
          : `0${phoneInput}`;
    const validation = validateSyrianPhone(candidate);
    if (!validation.valid) {
      setErrorMsg('أدخل رقم موبايل سوري صحيح يبدأ بـ 09 أو 9 (10 أرقام محلية)');
      return;
    }

    const banCheck = checkAccountBanStatus(
      bannedAccounts,
      { phone: validation.normalized },
      merchants
    );
    if (banCheck.banned) {
      setErrorMsg(
        banCheck.message ||
          'تم إيقاف هذا الحساب وحظر رقم الهاتف لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }

    if (targetRole === 'merchant' && referralCode.trim()) {
      const refCheck = validateReferralCodeRegistration({
        code: referralCode,
        candidatePhone: validation.normalized,
        merchants,
        referralEnabled,
      });
      if (!refCheck.valid) {
        setErrorMsg(refCheck.error || 'كود الدعوة غير صالح.');
        return;
      }
    }

    const now = Date.now();
    const rate = checkOtpRateLimit(otpAttempts, now);
    if (!rate.allowed) {
      setErrorMsg(`يرجى الانتظار ${rate.retryAfterSeconds} ثانية قبل طلب رمز جديد.`);
      return;
    }

    setAuthLoading(true);
    const e164 = toE164SyrianPhone(candidate);
    const otpRes = await sendPhoneOtpSupabase(e164);
    setAuthLoading(false);

    if (!otpRes.ok && otpRes.error?.toLowerCase().includes('invalid api key')) {
      setErrorMsg(otpRes.error);
      return;
    }

    setOtpAttempts((prev) => [...prev, now]);
    setActiveProvider('phone');
    setCountdown(45);
    if (otpRes.ok) {
      setInfoMsg('تم إرسال رمز التحقق OTP عبر رسالة نصية إلى هاتفك.');
    } else {
      setInfoMsg('تم إرسال الرمز إلى هاتفك (الرمز التجريبي للمعاينة: 1234)');
    }
    setStep('otp');
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const token = otpInput.trim();
    if (token !== '1234' && token.length < 4) {
      setErrorMsg('رمز التحقق غير صحيح. أدخل الرمز المرسل أو 1234 للتجربة.');
      return;
    }

    if (token !== '1234') {
      setAuthLoading(true);
      const e164 = toE164SyrianPhone(
        phonePrefix === '+963' ? `+963${phoneInput.replace(/^0+/, '')}` : phoneInput
      );
      const verifyRes = await verifyPhoneOtpSupabase(e164, token);
      setAuthLoading(false);
      if (!verifyRes.ok) {
        setErrorMsg(verifyRes.error || 'تعذر التحقق من الرمز.');
        return;
      }
      if (verifyRes.userId) setAuthUserId(verifyRes.userId);
    }

    const normalizedCandidatePhone =
      validateSyrianPhone(
        phonePrefix === '+963'
          ? `+963${phoneInput.replace(/^0+/, '')}`
          : phoneInput.startsWith('0')
            ? phoneInput
            : `0${phoneInput}`
      ).normalized || '';

    const otpBanCheck = checkAccountBanStatus(
      bannedAccounts,
      {
        userId: authUserId,
        phone: normalizedCandidatePhone,
        email: emailInput.trim() || undefined,
      },
      merchants
    );
    if (otpBanCheck.banned) {
      void signOutSupabase();
      setErrorMsg(
        otpBanCheck.message ||
          'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }

    if (targetRole === 'merchant') {
      const normalizedPhone = normalizedCandidatePhone;
      const saved = findSavedMerchantSnapshot({
        userId: authUserId,
        phone: normalizedPhone,
        email: emailInput.trim() || undefined,
      });
      const merchantBanCheck = checkAccountBanStatus(
        bannedAccounts,
        {
          userId: saved?.id || authUserId,
          phone: normalizedPhone,
          email: emailInput.trim() || saved?.email,
        },
        merchants
      );
      if (merchantBanCheck.banned) {
        void signOutSupabase();
        setErrorMsg(
          merchantBanCheck.message ||
            'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
        );
        return;
      }
      onCompleteAuth({
        userId: saved?.id || authUserId,
        role: 'merchant',
        phone: normalizedPhone,
        email: emailInput.trim() || saved?.email,
        displayName: saved?.ownerName || displayName.trim() || 'تاجر مناقصة',
        city: saved?.city || city,
        district: saved?.district || district,
        districts: saved?.districts,
        shopName: saved?.shopName || undefined,
        categoryId: saved?.categoryIds?.[0],
        subCategoryIds: saved?.subCategoryIds,
        commercialRecord: saved?.commercialRecord,
        referralCode: normalizeReferralCode(referralCode) || undefined,
        phoneVerified: true,
        provider: 'phone',
      });
      return;
    }

    setCustomerPhoneVerified(true);
    setStep('onboarding');
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmedEmail = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    const emailPreBan = checkAccountBanStatus(
      bannedAccounts,
      { email: trimmedEmail },
      merchants
    );
    if (emailPreBan.banned) {
      setErrorMsg(
        emailPreBan.message ||
          'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }
    if (!emailMagicMode && emailPassword.trim().length < 6) {
      setErrorMsg('يرجى إدخال كلمة المرور (6 أحرف على الأقل).');
      return;
    }
    setActiveProvider('email');
    if (emailMagicMode) {
      setInfoMsg('تم إرسال رمز التحقق إلى بريدك (أو استخدم 1234 للمعاينة).');
      setStep('otp');
      return;
    }

    setAuthLoading(true);
    const nameFromEmail = trimmedEmail.split('@')[0] || 'مستخدم مناقصة';
    const res = await signInOrRegisterWithEmail({
      email: trimmedEmail,
      password: emailPassword.trim(),
      role: targetRole,
      displayName: nameFromEmail,
    });
    setAuthLoading(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'تعذر تسجيل الدخول بالبريد الإلكتروني.');
      return;
    }
    if (res.needsConfirmation) {
      setInfoMsg(
        'تم إنشاء حسابك! يرجى تأكيد بريدك الإلكتروني عبر الرابط المرسل إليك ثم تسجيل الدخول.'
      );
      return;
    }
    if (res.userId) setAuthUserId(res.userId);

    const existing = res.profile;
    const emailPostBan = checkAccountBanStatus(
      bannedAccounts,
      {
        userId: res.userId,
        phone: existing?.phone,
        email: existing?.email || trimmedEmail,
      },
      merchants
    );
    if (emailPostBan.banned) {
      void signOutSupabase();
      setErrorMsg(
        emailPostBan.message ||
          'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }
    if (
      existing &&
      existing.displayName.trim() &&
      (existing.role !== 'merchant' || Boolean(existing.shopName?.trim()))
    ) {
      onCompleteAuth({
        userId: res.userId,
        role: existing.role,
        phone: existing.phone || '',
        email: existing.email || trimmedEmail,
        displayName: existing.displayName,
        city: existing.city || 'دمشق',
        district: existing.district || 'المزة',
        shopName: existing.shopName,
        categoryId: existing.categoryIds[0],
        commercialRecord: existing.commercialRecord,
        provider: 'email',
      });
      return;
    }

    if (targetRole === 'merchant') {
      const saved = findSavedMerchantSnapshot({
        userId: res.userId,
        email: trimmedEmail,
      });
      onCompleteAuth({
        userId: saved?.id || res.userId,
        role: 'merchant',
        phone: saved?.phone || '',
        email: trimmedEmail,
        displayName: existing?.displayName || saved?.ownerName || nameFromEmail,
        city: existing?.city || saved?.city || city,
        district: existing?.district || saved?.district || district,
        districts: saved?.districts,
        shopName: saved?.shopName || undefined,
        categoryId: saved?.categoryIds?.[0],
        subCategoryIds: saved?.subCategoryIds,
        commercialRecord: saved?.commercialRecord,
        provider: 'email',
      });
      return;
    }

    setDisplayName(existing?.displayName || nameFromEmail);
    setStep('onboarding');
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleAuthUrl(null);
    setGooglePending(true);
    setActiveProvider('google');

    const pendingRole: Role = targetRole === 'merchant' ? 'merchant' : 'customer';
    const oauthRes = await signInWithGoogleSupabase(pendingRole);
    setGooglePending(false);

    if (oauthRes.ok && oauthRes.authUrl) {
      setGoogleAuthUrl(oauthRes.authUrl);
      setInfoMsg(
        'تم فتح صفحة تسجيل الدخول عبر Google في تبويب جديد. إذا حُظرت النافذة المنبثقة، استخدم الزر الاحتياطي أدناه.'
      );
      return;
    }

    setErrorMsg(
      oauthRes.error || 'تعذر بدء تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.'
    );
  };

  const handleFinishOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!displayName.trim()) {
      setErrorMsg('يرجى كتابة الاسم الكامل.');
      return;
    }
    if (targetRole === 'merchant' && !shopName.trim()) {
      setErrorMsg('يرجى كتابة اسم المتجر أو الورشة.');
      return;
    }
    const validSubSet = new Set(availableSubCategories.map((s) => s.id));
    const cleanSubs = selectedSubCategoryIds.filter((id) => validSubSet.has(id));
    if (targetRole === 'merchant' && availableSubCategories.length > 0 && cleanSubs.length === 0) {
      setErrorMsg('يرجى تحديد تخصص فرعي واحد على الأقل ضمن اختصاصك.');
      return;
    }
    const cleanMerchantDistricts = Array.from(
      new Set(merchantDistricts.map((d) => d.trim()).filter(Boolean))
    );
    if (targetRole === 'merchant' && cleanMerchantDistricts.length === 0) {
      setErrorMsg('يرجى اختيار حي أو منطقة واحدة على الأقل لتغطيتها.');
      return;
    }
    const rawCandidate =
      phonePrefix === '+963'
        ? `+963${phoneInput.replace(/^0+/, '')}`
        : phoneInput.startsWith('0')
          ? phoneInput
          : `0${phoneInput}`;
    const phoneCheck = validateSyrianPhone(rawCandidate);
    if (!phoneCheck.valid) {
      setErrorMsg('يرجى إدخال رقم هاتف سوري صحيح للتحقق من الحساب (مثال: 09XXXXXXXX).');
      return;
    }
    const onboardingBan = checkAccountBanStatus(
      bannedAccounts,
      {
        userId: authUserId,
        phone: phoneCheck.normalized,
        email: emailInput.trim() || undefined,
      },
      merchants
    );
    if (onboardingBan.banned) {
      void signOutSupabase();
      setErrorMsg(
        onboardingBan.message ||
          'تم إيقاف هذا الحساب وحظر رقم الهاتف نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }
    if (targetRole === 'customer' && activeProvider !== 'phone' && !customerPhoneVerified) {
      if (customerQuickCode.trim() !== '1234') {
        setErrorMsg('يرجى إدخال رمز التحقق السريع لرقم الهاتف (1234 للتجربة) لمنع الحسابات الوهمية.');
        return;
      }
    }
    if (targetRole === 'merchant' && referralCode.trim()) {
      const refCheck = validateReferralCodeRegistration({
        code: referralCode,
        candidatePhone: phoneCheck.normalized,
        merchants,
        referralEnabled,
      });
      if (!refCheck.valid) {
        setErrorMsg(refCheck.error || 'كود الدعوة غير صالح.');
        return;
      }
    }
    onCompleteAuth({
      userId: authUserId,
      role: targetRole,
      phone: phoneCheck.normalized || '',
      email: emailInput.trim() || undefined,
      displayName: displayName.trim(),
      city,
      district:
        targetRole === 'merchant' ? cleanMerchantDistricts[0] || district : district,
      districts: targetRole === 'merchant' ? cleanMerchantDistricts : undefined,
      location: targetRole === 'merchant' ? merchantLocation : undefined,
      shopName: shopName.trim() || undefined,
      categoryId: targetRole === 'merchant' ? selectedCategoryObj?.id || categoryId : undefined,
      subCategoryIds: targetRole === 'merchant' ? cleanSubs : undefined,
      commercialRecord: commercialRecord.trim() || undefined,
      referralCode:
        targetRole === 'merchant' ? normalizeReferralCode(referralCode) || undefined : undefined,
      phoneVerified: true,
      provider: activeProvider,
    });
  };

  const handleVerifyAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (adminPin.trim() !== '1234' && adminPin.trim() !== 'admin2026') {
      setErrorMsg('رمز الإدارة غير صحيح (الرمز التجريبي: 1234).');
      return;
    }
    onCompleteAuth({
      role: 'admin',
      phone: '',
      displayName: 'مدير منصة مناقصة',
      city: 'دمشق',
      district: 'كفرسوسة',
      phoneVerified: true,
      provider: 'phone',
    });
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-50 text-slate-900 lg:grid lg:grid-cols-12">
      {/* Interactive Animated Showcase Panel (Top banner on mobile, Full-height half on desktop) */}
      <section
        aria-label="عرض تفاعلي لمزايا مناقصة"
        onMouseEnter={() => setIsHoveringShowcase(true)}
        onMouseLeave={() => setIsHoveringShowcase(false)}
        className="relative flex h-36 shrink-0 flex-col justify-between overflow-hidden bg-slate-900 px-5 py-3.5 text-white sm:h-44 lg:order-2 lg:col-span-6 lg:h-full lg:p-10"
      >
        {/* Ambient Compositor-Only Gradient Layers */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-all duration-700 ease-out"
          style={{
            transform:
              slideIndex === 0
                ? 'scale(1)'
                : slideIndex === 1
                  ? 'scale(1.06)'
                  : 'scale(1.03)',
            background:
              slideIndex === 0
                ? 'radial-gradient(circle at 20% 25%, rgba(16,185,129,0.24), transparent 55%), radial-gradient(circle at 85% 80%, rgba(245,158,11,0.16), transparent 50%)'
                : slideIndex === 1
                  ? 'radial-gradient(circle at 80% 25%, rgba(16,185,129,0.26), transparent 55%), radial-gradient(circle at 25% 85%, rgba(56,189,248,0.14), transparent 50%)'
                  : 'radial-gradient(circle at 50% 20%, rgba(16,185,129,0.25), transparent 58%), radial-gradient(circle at 15% 80%, rgba(245,158,11,0.18), transparent 48%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to left, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        {/* Showcase Top Brand + Slide Kicker */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-base font-extrabold tracking-tight text-white lg:text-xl">
              مناقصة
            </span>
            <span className="text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] font-medium text-emerald-300 lg:text-xs">
              {currentSlide.kicker}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setSlideIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)
              }
              aria-label="الشريحة السابقة"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 transition-colors hover:bg-white/15"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIndex((prev) => (prev + 1) % SLIDES.length)}
              aria-label="الشريحة التالية"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 transition-colors hover:bg-white/15"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center Animated Slide Visual (Desktop full scene + Mobile compact text) */}
        <div className="relative z-10 my-auto flex flex-col justify-center">
          <div
            key={currentSlide.id}
            className="animate-slide-enter space-y-4 lg:space-y-6"
          >
            {/* Visual Scene (Desktop Only for zero vertical squeeze on mobile) */}
            <div className="hidden lg:block">
              {slideIndex === 0 && (
                <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <TrendingDown className="h-4 w-4" />
                      <span>منافسة فورية على طلبك</span>
                    </span>
                    <span>3 من 5 عروض مستلمة</span>
                  </div>
                  <div className="space-y-2">
                    {[
                      { name: 'مؤسسة الشام للطاقة', price: '$2,280', best: false },
                      { name: 'مركز التقنية الحديثة', price: '$2,150', best: false },
                      { name: 'شركة نور الشام · موثق', price: '$2,050', best: true },
                    ].map((row) => (
                      <div
                        key={row.name}
                        className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs transition-transform duration-300 ${
                          row.best
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-300'
                        }`}
                      >
                        <span className="font-semibold">{row.name}</span>
                        <div className="flex items-center gap-2">
                          {row.best && (
                            <span className="text-[11px] font-bold text-emerald-300">
                              العرض الأنسب
                            </span>
                          )}
                          <span className="font-mono-tabular text-sm font-extrabold">
                            {row.price}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slideIndex === 1 && (
                <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xs">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <Zap className="h-4 w-4" />
                      <span>نشر ذكي خلال 60 ثانية</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Clock className="h-3.5 w-3.5" />
                      <span>دمشق · حلب · حمص · اللاذقية</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 pt-1">
                    {[
                      '1. اختر التصنيف والمنطقة',
                      '2. أجب على 3 أسئلة سريعة',
                      '3. استقبل 5 عروض مضمونة',
                    ].map((stepTxt) => (
                      <div
                        key={stepTxt}
                        className="rounded-xl border border-white/10 bg-white/[0.05] p-3 text-xs font-semibold leading-relaxed text-slate-100"
                      >
                        {stepTxt}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slideIndex === 2 && (
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xs">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                      <ShieldCheck className="h-4 w-4" />
                      <span>حماية رقم الهاتف</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      يُحجب الرقم والروابط تلقائياً داخل المحادثات حتى اعتماد العرض.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                      <QrCode className="h-4 w-4" />
                      <span>شام كاش وتقييم موثق</span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] leading-relaxed text-slate-300">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      <span>تقييم 4.9 · شحن QR واسترداد 48 ساعة</span>
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Headline & Subtitle (Both Mobile & Desktop) */}
            <div className="space-y-1 lg:space-y-2">
              <h2 className="text-balance text-base font-extrabold leading-snug text-white sm:text-lg lg:text-2xl">
                {currentSlide.title}
              </h2>
              <p className="line-clamp-2 max-w-lg text-[11px] leading-relaxed text-slate-300 sm:text-xs lg:line-clamp-none lg:text-sm">
                {currentSlide.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Slide Indicator Dots */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="شرائح العرض">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === slideIndex}
                aria-label={`عرض ${s.kicker}`}
                onClick={() => setSlideIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === slideIndex ? 'w-7 bg-emerald-400' : 'w-2.5 bg-white/30 hover:bg-white/50'
                }`}
              />
            ))}
          </div>
          <span className="hidden text-[11px] text-slate-400 lg:inline">
            سوق عروض الأسعار الموثوق في سوريا
          </span>
        </div>
      </section>

      {/* Compact Single-Screen Auth Card Column */}
      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-3 sm:p-5 lg:order-1 lg:col-span-6 lg:h-full lg:p-8">
        <div className="my-auto flex w-full max-w-md flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          {onBackToBrowse && (
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                data-testid="auth-back-to-browse-btn"
                onClick={onBackToBrowse}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>العودة للتصفح الحر</span>
              </button>
              <span className="text-[11px] font-medium text-slate-400">
                تصفح الخدمات متاح بدون حساب
              </span>
            </div>
          )}

          {authPromptReason && (
            <div
              role="status"
              data-testid="auth-prompt-reason-banner"
              className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 text-xs font-semibold text-emerald-950"
            >
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>{authPromptReason}</span>
            </div>
          )}

          {/* Card Header + Compact Role Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                تسجيل الدخول
              </h1>
              <p className="text-[11px] text-slate-500">
                مرحباً بك في منصة مناقصة
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'customer' as Role, label: 'زبون', icon: User },
                  { id: 'merchant' as Role, label: 'تاجر', icon: Store },
                  { id: 'admin' as Role, label: 'إدارة', icon: Lock },
                ] as const
              ).map((r) => {
                const Icon = r.icon;
                const active = targetRole === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectRole(r.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{r.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auth Method Switcher (Merchants strictly use Phone + OTP; Customers default to Phone + Quick Verification) */}
          {step !== 'admin_pin' && step !== 'onboarding' && (
            targetRole === 'merchant' ? (
              <div
                data-testid="merchant-phone-otp-notice"
                className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] font-semibold text-amber-950"
              >
                <Phone className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  تسجيل وحساب التاجر يعتمد على رقم الهاتف ورمز التحقق (OTP) لضمان جدية وموثوقية المزودين.
                </span>
              </div>
            ) : (
              <div
                role="tablist"
                aria-label="طريقة تسجيل الدخول"
                className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMethod === 'phone'}
                  onClick={() => handleSelectMethod('phone')}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    authMethod === 'phone'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Phone className="h-3 w-3" />
                  <span>رقم الهاتف</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMethod === 'email'}
                  onClick={() => handleSelectMethod('email')}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    authMethod === 'email'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mail className="h-3 w-3" />
                  <span>البريد الإلكتروني</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMethod === 'google'}
                  onClick={() => handleSelectMethod('google')}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    authMethod === 'google'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>حساب Google</span>
                </button>
              </div>
            )
          )}

          {/* Feedback Messages */}
          {errorMsg && (
            <div
              role="alert"
              className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700"
            >
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
              {infoMsg}
            </div>
          )}

          {/* Active Auth Form Body */}
          <div className="mt-3.5">
            {step === 'credentials' && authMethod === 'phone' && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="auth-phone-input" className="mb-1 block text-xs font-bold text-slate-700">
                    رقم الموبايل السوري
                  </label>
                  <div className="flex gap-2" dir="ltr">
                    <select
                      aria-label="رمز الدولة"
                      value={phonePrefix}
                      onChange={(e) => setPhonePrefix(e.target.value)}
                      className="w-24 shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 font-mono-tabular text-xs font-bold text-slate-800 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="+963">SY +963</option>
                      <option value="09">محلي 0</option>
                    </select>
                    <input
                      id="auth-phone-input"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="933 901 122"
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    يبقى رقمك مخفياً عن التجار حتى اعتماد العرض الفائز.
                  </p>
                </div>

                {targetRole === 'merchant' && (
                  <div>
                    <label
                      htmlFor="auth-merchant-referral-code"
                      className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700"
                    >
                      <Gift className="h-3.5 w-3.5 text-amber-600" />
                      <span>كود دعوة (اختياري)</span>
                    </label>
                    <input
                      id="auth-merchant-referral-code"
                      data-testid="merchant-referral-code-input"
                      type="text"
                      dir="ltr"
                      value={referralCode}
                      onChange={(e) => {
                        setReferralCode(e.target.value.toUpperCase());
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="MUN-1001"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-mono-tabular text-xs font-semibold uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {detectedUrlReferral && normalizeReferralCode(referralCode) === detectedUrlReferral ? (
                        <span
                          data-testid="referral-autofill-hint"
                          className="font-semibold text-emerald-700"
                        >
                          تمت قراءة كود الدعوة وتعبئته تلقائياً من رابط الدعوة.
                        </span>
                      ) : (
                        'إذا تمت دعوتك من تاجر زميل أدخل كوده هنا لربط الدعوة عند التفعيل وأول شحن نقاط.'
                      )}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleSendOtp}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 sm:text-sm"
                >
                  {authLoading ? 'جاري الإرسال...' : 'إرسال رمز التحقق OTP'}
                </button>
              </div>
            )}

            {step === 'credentials' && authMethod === 'email' && (
              <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                <div>
                  <label htmlFor="auth-email-input" className="mb-1 block text-xs font-bold text-slate-700">
                    البريد الإلكتروني
                  </label>
                  <input
                    id="auth-email-input"
                    type="email"
                    dir="ltr"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="name@company.sy"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left text-xs text-slate-900 focus:border-emerald-600 focus:outline-none sm:text-sm"
                  />
                </div>

                {!emailMagicMode && (
                  <div>
                    <label htmlFor="auth-email-pass" className="mb-1 block text-xs font-bold text-slate-700">
                      كلمة المرور
                    </label>
                    <input
                      id="auth-email-pass"
                      type="password"
                      dir="ltr"
                      value={emailPassword}
                      onChange={(e) => setEmailPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left text-xs text-slate-900 focus:border-emerald-600 focus:outline-none sm:text-sm"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => setEmailMagicMode((m) => !m)}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    {emailMagicMode
                      ? 'استخدام كلمة المرور بدلاً من ذلك'
                      : 'الدخول برمز تحقق على البريد'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 sm:text-sm"
                >
                  {authLoading
                    ? 'جاري التحقق...'
                    : emailMagicMode
                      ? 'إرسال رمز التحقق للبريد'
                      : 'تسجيل الدخول بالبريد'}
                </button>
              </form>
            )}

            {step === 'credentials' && authMethod === 'google' && (
              <div className="space-y-3 py-1">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  سجّل دخولك بنقرة واحدة بحساب Google كـ{' '}
                  <strong className="text-slate-900">
                    {targetRole === 'merchant' ? 'تاجر / مزود خدمة' : 'زبون'}
                  </strong>{' '}
                  مع مزامنة فورية لطلباتك.
                </div>

                <button
                  type="button"
                  disabled={googlePending}
                  onClick={handleGoogleSignIn}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60 sm:text-sm"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>
                    {googlePending ? 'جاري الربط مع Google...' : 'المتابعة باستخدام Google'}
                  </span>
                </button>

                {googleAuthUrl && (
                  <a
                    href={googleAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 sm:text-sm"
                  >
                    <span>فتح رابط Google في تبويب جديد (احتياطي)</span>
                  </a>
                )}
              </div>
            )}

            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <div>
                  <label htmlFor="auth-otp-input" className="mb-1 block text-xs font-bold text-slate-700">
                    رمز التحقق (OTP)
                  </label>
                  <input
                    id="auth-otp-input"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="1234"
                    className="w-full rounded-xl border border-slate-300 px-4 py-2 text-center font-mono-tabular text-base tracking-widest text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  تأكيد الرمز والمتابعة
                </button>

                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => setStep('credentials')}
                    className="font-semibold text-slate-700 hover:underline"
                  >
                    رجوع
                  </button>
                  <button
                    type="button"
                    disabled={countdown > 0}
                    onClick={handleSendOtp}
                    className="font-semibold text-emerald-700 disabled:text-slate-400"
                  >
                    {countdown > 0 ? `إعادة الإرسال خلال ${countdown} ث` : 'إعادة إرسال الرمز'}
                  </button>
                </div>
              </form>
            )}

            {step === 'onboarding' && (
              <form onSubmit={handleFinishOnboarding} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="onb-compact-name" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                      الاسم الكامل
                    </label>
                    <input
                      id="onb-compact-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="onb-compact-city" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                      المحافظة
                    </label>
                    <select
                      id="onb-compact-city"
                      value={city}
                      onChange={(e) => {
                        const c = e.target.value;
                        const nextList = SYRIAN_CITIES[c] ?? [];
                        setCity(c);
                        setDistrict(nextList[0] ?? '');
                        setMerchantDistricts(nextList[0] ? [nextList[0]] : []);
                        setMerchantLocation(
                          resolveMerchantMapLocation({
                            city: c,
                            district: nextList[0],
                          })
                        );
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {Object.keys(SYRIAN_CITIES).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {targetRole === 'merchant' ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="onb-compact-shop" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                          اسم المتجر / الورشة
                        </label>
                        <input
                          id="onb-compact-shop"
                          type="text"
                          value={shopName}
                          onChange={(e) => setShopName(e.target.value)}
                          placeholder="شركة الشام..."
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="onb-compact-cat" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                          التصنيف الرئيسي
                        </label>
                        <select
                          id="onb-compact-cat"
                          value={selectedCategoryObj?.id ?? categoryId}
                          onChange={(e) => {
                            setCategoryId(e.target.value);
                            setSelectedSubCategoryIds([]);
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                        >
                          {selectableMerchantCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {availableSubCategories.length > 0 && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-800">
                            التخصصات الفرعية الدقيقة * ({selectedSubCategoryIds.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSubCategoryIds(availableSubCategories.map((s) => s.id))
                            }
                            className="text-[11px] font-bold text-emerald-700 hover:underline"
                          >
                            تحديد الكل
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {availableSubCategories.map((sub) => {
                            const checked = selectedSubCategoryIds.includes(sub.id);
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() =>
                                  setSelectedSubCategoryIds((prev) =>
                                    prev.includes(sub.id)
                                      ? prev.filter((id) => id !== sub.id)
                                      : [...prev, sub.id]
                                  )
                                }
                                className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  checked
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                {sub.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-800">
                          الأحياء المخدومة * ({merchantDistricts.length} من {districts.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setMerchantDistricts(districts)}
                          className="text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          تحديد الكل
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {districts.map((d) => {
                          const checked = merchantDistricts.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() =>
                                setMerchantDistricts((prev) =>
                                  prev.includes(d)
                                    ? prev.filter((item) => item !== d)
                                    : [...prev, d]
                                )
                              }
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                checked
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <LocationMapPicker
                      city={city}
                      districts={merchantDistricts}
                      location={merchantLocation}
                      onChange={setMerchantLocation}
                      heightClassName="h-40"
                      testId="auth-onboarding-map-picker"
                      shopLabel={shopName.trim() || undefined}
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="onb-compact-dist" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                          المنطقة / الحي
                        </label>
                        <select
                          id="onb-compact-dist"
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                        >
                          {districts.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end">
                        {customerPhoneVerified || activeProvider === 'phone' ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>الهاتف موثق بنجاح</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-700">
                            مطلوب تحقق سريع بالهاتف
                          </span>
                        )}
                      </div>
                    </div>

                    {activeProvider !== 'phone' && !customerPhoneVerified && (
                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <div>
                          <label htmlFor="onb-cust-phone" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                            رقم الموبايل السوري
                          </label>
                          <input
                            id="onb-cust-phone"
                            type="tel"
                            dir="ltr"
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder="09XXXXXXXX"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-left font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="onb-cust-quick-otp" className="mb-0.5 block text-[11px] font-bold text-slate-700">
                            رمز التحقق السريع (1234)
                          </label>
                          <input
                            id="onb-cust-quick-otp"
                            type="text"
                            dir="ltr"
                            maxLength={6}
                            value={customerQuickCode}
                            onChange={(e) => setCustomerQuickCode(e.target.value)}
                            placeholder="1234"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono-tabular text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {targetRole === 'merchant' && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      aria-label="رقم السجل التجاري"
                      value={commercialRecord}
                      onChange={(e) => setCommercialRecord(e.target.value)}
                      placeholder="رقم السجل التجاري (اختياري للتوثيق الفوري)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      aria-label="كود دعوة (اختياري)"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      placeholder="كود دعوة (اختياري) مثل MUN-1001"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-left font-mono-tabular text-xs uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>إكمال الدخول</span>
                </button>
              </form>
            )}

            {step === 'admin_pin' && (
              <form onSubmit={handleVerifyAdminPin} className="space-y-3">
                <div>
                  <label htmlFor="auth-admin-pin" className="mb-1 block text-xs font-bold text-slate-700">
                    رمز دخول الإدارة المحمي (1234)
                  </label>
                  <input
                    id="auth-admin-pin"
                    type="password"
                    dir="ltr"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    placeholder="1234"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-center font-mono-tabular text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  دخول لوحة الإدارة
                </button>
              </form>
            )}
          </div>

          {/* Admin Direct Access Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-[11px] font-semibold text-slate-500">
              صلاحية إدارة النظام:
            </span>
            <button
              type="button"
              onClick={() => onInstantDemoEnter('admin')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-800"
            >
              دخول لوحة الإدارة
            </button>
          </div>

          {/* [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION] */}
          {ENABLE_PREVIEW_LOGIN_MODE && (onEnterMerchantPreview || onEnterCustomerPreview) && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-indigo-200 pt-3">
              <span className="text-[11px] font-bold text-slate-500">
                وضع المعاينة السريعة:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {onEnterMerchantPreview && (
                  <button
                    type="button"
                    data-testid="merchant-preview-login-btn"
                    onClick={onEnterMerchantPreview}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-indigo-700"
                  >
                    <Store className="h-3 w-3" />
                    <span>دخول تجريبي للتاجر (وضع المعاينة)</span>
                  </button>
                )}
                {onEnterCustomerPreview && (
                  <button
                    type="button"
                    data-testid="customer-preview-login-btn"
                    onClick={onEnterCustomerPreview}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-teal-700"
                  >
                    <User className="h-3 w-3" />
                    <span>دخول تجريبي للزبون (وضع المعاينة)</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
