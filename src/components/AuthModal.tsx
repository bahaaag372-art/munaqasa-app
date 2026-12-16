import React, { useEffect, useState } from 'react';
import { CheckCircle2, Gift, Lock, Phone, ShieldCheck, Store, User, X } from 'lucide-react';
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
  resolveMerchantMapLocation,
  validateReferralCodeRegistration,
  validateSyrianPhone,
} from '../utils/marketplaceLogic';
import { signInWithGoogleSupabase } from '../services/supabaseMarketplace';
import { LocationMapPicker } from './LocationMapPicker';
// [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
import { ENABLE_PREVIEW_LOGIN_MODE } from '../utils/previewAuthMock';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: CategoryConfig[];
  merchants?: Merchant[];
  bannedAccounts?: BannedAccount[];
  referralEnabled?: boolean;
  initialRole?: Role;
  initialReferralCode?: string;
  onCompleteAuth: (payload: {
    role: Role;
    phone: string;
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
    provider: 'phone' | 'google' | 'apple';
  }) => void;
  // [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
  onEnterMerchantPreview?: () => void;
  onEnterCustomerPreview?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  categories,
  merchants = [],
  bannedAccounts = [],
  referralEnabled = true,
  initialRole = 'customer',
  initialReferralCode = '',
  onCompleteAuth,
  onEnterMerchantPreview,
  onEnterCustomerPreview,
}) => {
  const [step, setStep] = useState<'phone' | 'otp' | 'onboarding' | 'admin_pin'>('phone');
  const [targetRole, setTargetRole] = useState<Role>(initialRole);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [otpAttempts, setOtpAttempts] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [provider, setProvider] = useState<'phone' | 'google'>('phone');
  const [googlePending, setGooglePending] = useState(false);
  const [googleAuthUrl, setGoogleAuthUrl] = useState<string | null>(null);

  // Onboarding fields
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

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    setReferralCode(
      normalizeReferralCode(initialReferralCode) ||
        (typeof window !== 'undefined' ? extractReferralCodeFromUrl(window.location.search) : '')
    );
    setGooglePending(false);
    setGoogleAuthUrl(null);
    setTargetRole(initialRole);
    setStep(initialRole === 'admin' ? 'admin_pin' : 'phone');
  }, [isOpen, initialRole, initialReferralCode]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  if (!isOpen) return null;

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

  const handleSendOtp = () => {
    setErrorMsg('');
    const validation = validateSyrianPhone(phoneInput);
    if (!validation.valid) {
      setErrorMsg('يرجى إدخال رقم هاتف سوري صحيح يبدأ بـ 09 أو +9639');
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
          'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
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
      setErrorMsg(
        `تم تجاوز الحد المسموح لطلب الرمز. يرجى الانتظار ${rate.retryAfterSeconds} ثانية قبل إعادة المحاولة.`
      );
      return;
    }

    setOtpAttempts((prev) => [...prev, now]);
    setPhoneInput(validation.normalized);
    setCountdown(45);
    setProvider('phone');
    setInfoMsg('تم إرسال رمز التحقق (OTP) إلى هاتفك. للتجربة السريعة استخدم الرمز: 1234');
    setStep('otp');
  };

  const handleVerifyOtp = () => {
    setErrorMsg('');
    if (otpInput.trim() !== '1234' && otpInput.trim().length < 4) {
      setErrorMsg('رمز التحقق غير صحيح. أدخل الرمز المكوّن من 4 أرقام (1234).');
      return;
    }
    if (targetRole === 'admin') {
      setStep('admin_pin');
      return;
    }
    const banCheck = checkAccountBanStatus(
      bannedAccounts,
      { phone: phoneInput },
      merchants
    );
    if (banCheck.banned) {
      setErrorMsg(
        banCheck.message ||
          'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }
    if (targetRole === 'merchant') {
      const saved = findSavedMerchantSnapshot({ phone: phoneInput });
      onCompleteAuth({
        role: 'merchant',
        phone: phoneInput,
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
        provider,
      });
      onClose();
      return;
    }
    setStep('onboarding');
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleAuthUrl(null);
    setGooglePending(true);
    setProvider('google');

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
      setErrorMsg('يرجى إدخال الاسم الكامل.');
      return;
    }
    if (targetRole === 'merchant' && !shopName.trim()) {
      setErrorMsg('يرجى إدخال اسم المتجر أو الورشة.');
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
    if (targetRole === 'merchant' && referralCode.trim()) {
      const refCheck = validateReferralCodeRegistration({
        code: referralCode,
        candidatePhone: phoneInput,
        merchants,
        referralEnabled,
      });
      if (!refCheck.valid) {
        setErrorMsg(refCheck.error || 'كود الدعوة غير صالح.');
        return;
      }
    }
    const onboardingBan = checkAccountBanStatus(
      bannedAccounts,
      { phone: phoneInput },
      merchants
    );
    if (onboardingBan.banned) {
      setErrorMsg(
        onboardingBan.message ||
          'تم إيقاف هذا الحساب وحظر رقم الهاتف نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      return;
    }
    onCompleteAuth({
      role: targetRole,
      phone: phoneInput,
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
      phoneVerified: provider === 'phone',
      provider,
    });
    onClose();
  };

  const handleVerifyAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPin.trim() !== '1234' && adminPin.trim() !== 'admin2026') {
      setErrorMsg('رمز دخول الإدارة غير صحيح. للتجربة استخدم 1234.');
      return;
    }
    onCompleteAuth({
      role: 'admin',
      phone: phoneInput,
      displayName: 'مدير منصة مناقصة',
      city: 'دمشق',
      district: 'كفرسوسة',
      provider,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-bold text-slate-900">
              تسجيل الدخول إلى مناقصة
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              دخول آمن برقم الهاتف السوري ورمز التحقق OTP
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة تسجيل الدخول"
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Account type selection */}
        <div className="mb-5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTargetRole('customer');
              setStep('phone');
              setErrorMsg('');
              setInfoMsg('');
              setGoogleAuthUrl(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              targetRole === 'customer'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>زبون</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTargetRole('merchant');
              setStep('phone');
              setErrorMsg('');
              setInfoMsg('');
              setGoogleAuthUrl(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              targetRole === 'merchant'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            <span>تاجر / مزود</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTargetRole('admin');
              setStep('admin_pin');
              setErrorMsg('');
              setInfoMsg('');
              setGoogleAuthUrl(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              targetRole === 'admin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>الإدارة</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {infoMsg}
          </div>
        )}

        {step === 'phone' && (
          <div className="space-y-4">
            <div>
              <label htmlFor="auth-phone" className="mb-1.5 block text-xs font-semibold text-slate-700">
                رقم الموبايل السوري
              </label>
              <div className="relative">
                <input
                  id="auth-phone"
                  type="tel"
                  dir="ltr"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="0933 123 456"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 pl-10 text-left font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                <Phone className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                يبقى رقمك محمياً ومخفياً تماماً عن التجار حتى تعتمد العرض الفائز.
              </p>
            </div>

            {targetRole === 'merchant' && (
              <div>
                <label
                  htmlFor="auth-modal-referral-code"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <Gift className="h-3.5 w-3.5 text-amber-600" />
                  <span>كود دعوة (اختياري)</span>
                </label>
                <input
                  id="auth-modal-referral-code"
                  data-testid="auth-modal-referral-code-input"
                  type="text"
                  dir="ltr"
                  value={referralCode}
                  onChange={(e) => {
                    setReferralCode(e.target.value.toUpperCase());
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="MUN-1001"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-left font-mono-tabular text-xs font-semibold uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                {detectedUrlReferral && normalizeReferralCode(referralCode) === detectedUrlReferral && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                    تمت تعبئة كود الدعوة تلقائياً من رابط الدعوة.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleSendOtp}
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              إرسال رمز التحقق OTP
            </button>

            {targetRole !== 'merchant' && (
              <>
                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white px-3 text-slate-400">أو المتابعة السريعة عبر</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={googlePending}
                    onClick={handleGoogleSignIn}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60"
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
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
                    >
                      <span>فتح رابط Google في تبويب جديد (احتياطي)</span>
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {step === 'otp' && (
          <div className="space-y-4">
            <div>
              <label htmlFor="auth-otp" className="mb-1.5 block text-xs font-semibold text-slate-700">
                أدخل رمز التحقق المرسل إلى <span className="font-mono-tabular">{phoneInput}</span>
              </label>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="1234"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-center font-mono-tabular text-lg tracking-widest text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleVerifyOtp}
              className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              تأكيد الرمز والمتابعة
            </button>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="font-medium text-slate-700 hover:underline"
              >
                تغيير الرقم
              </button>
              <button
                type="button"
                disabled={countdown > 0}
                onClick={handleSendOtp}
                className="font-semibold text-emerald-700 disabled:text-slate-400"
              >
                {countdown > 0
                  ? `إعادة الإرسال خلال ${countdown} ث`
                  : 'إعادة إرسال الرمز'}
              </button>
            </div>
          </div>
        )}

        {step === 'onboarding' && (
          <form onSubmit={handleFinishOnboarding} className="space-y-3.5">
            <div>
              <label htmlFor="onb-name" className="mb-1 block text-xs font-semibold text-slate-700">
                الاسم الكامل
              </label>
              <input
                id="onb-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {targetRole === 'merchant' && (
              <>
                <div>
                  <label htmlFor="onb-shop" className="mb-1 block text-xs font-semibold text-slate-700">
                    اسم المتجر / الشركة / الورشة
                  </label>
                  <input
                    id="onb-shop"
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="مثال: شركة الشام للطاقة البديلة"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="onb-cat" className="mb-1 block text-xs font-semibold text-slate-700">
                    التصنيف الرئيسي
                  </label>
                  <select
                    id="onb-cat"
                    value={selectedCategoryObj?.id ?? categoryId}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setSelectedSubCategoryIds([]);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {selectableMerchantCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                {availableSubCategories.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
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
              </>
            )}

            <div className={targetRole === 'merchant' ? 'space-y-2.5' : 'grid grid-cols-2 gap-3'}>
              <div>
                <label htmlFor="onb-city" className="mb-1 block text-xs font-semibold text-slate-700">
                  المحافظة
                </label>
                <select
                  id="onb-city"
                  value={city}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    const nextList = SYRIAN_CITIES[nextCity] ?? [];
                    setCity(nextCity);
                    setDistrict(nextList[0] ?? '');
                    setMerchantDistricts(nextList[0] ? [nextList[0]] : []);
                    setMerchantLocation(
                      resolveMerchantMapLocation({ city: nextCity, district: nextList[0] })
                    );
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {Object.keys(SYRIAN_CITIES).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              {targetRole === 'merchant' ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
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

                  <LocationMapPicker
                    city={city}
                    districts={merchantDistricts}
                    location={merchantLocation}
                    onChange={setMerchantLocation}
                    heightClassName="h-40"
                    testId="auth-modal-map-picker"
                    shopLabel={shopName.trim() || undefined}
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="onb-dist" className="mb-1 block text-xs font-semibold text-slate-700">
                    المنطقة / الحي
                  </label>
                  <select
                    id="onb-dist"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {districts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {targetRole === 'merchant' && (
              <div>
                <label htmlFor="onb-rec" className="mb-1 block text-xs font-semibold text-slate-700">
                  رقم السجل التجاري أو الحرفي (اختياري للتوثيق الفوري)
                </label>
                <input
                  id="onb-rec"
                  type="text"
                  value={commercialRecord}
                  onChange={(e) => setCommercialRecord(e.target.value)}
                  placeholder="مثال: سجل تجاري #55190 - دمشق"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {targetRole === 'merchant'
                  ? 'إنشاء حساب التاجر والدخول'
                  : 'إكمال الدخول والطلب فوراً'}
              </span>
            </button>
          </form>
        )}

        {step === 'admin_pin' && (
          <form onSubmit={handleVerifyAdminPin} className="space-y-4">
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
              <span>دخول محمي للوحة إدارة منصة مناقصة (الرمز التجريبي: 1234)</span>
            </div>
            <div>
              <label htmlFor="admin-pin" className="mb-1.5 block text-xs font-semibold text-slate-700">
                رمز التحقق الإداري
              </label>
              <input
                id="admin-pin"
                type="password"
                dir="ltr"
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="1234"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center font-mono-tabular text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              دخول لوحة الإدارة
            </button>
          </form>
        )}

        {/* [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION] */}
        {ENABLE_PREVIEW_LOGIN_MODE && (onEnterMerchantPreview || onEnterCustomerPreview) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-indigo-200 pt-3">
            <span className="text-[11px] font-bold text-slate-500">
              وضع المعاينة السريعة:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {onEnterMerchantPreview && (
                <button
                  type="button"
                  data-testid="modal-merchant-preview-login-btn"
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
                  data-testid="modal-customer-preview-login-btn"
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
    </div>
  );
};
