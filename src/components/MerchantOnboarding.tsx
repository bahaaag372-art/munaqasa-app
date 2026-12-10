import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  LogOut,
  MapPin,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { SYRIAN_CITIES } from '../data/seedData';
import type { CategoryConfig, Merchant, MerchantMapLocation } from '../types';
import {
  DEFAULT_MERCHANT_AVATAR,
  extractReferralCodeFromUrl,
  getAvailableSubCategoriesForCategories,
  getCategoriesVisibleToMerchants,
  getCategorySubCategoriesForRole,
  normalizeReferralCode,
  resolveMerchantDistricts,
  resolveMerchantMapLocation,
  validateMerchantOnboardingStep,
  validateReferralCodeRegistration,
} from '../utils/marketplaceLogic';
import { readImageFileAsDataUrl } from '../utils/imageUpload';
import { CategoryIcon } from './CategoryIcon';
import { LocationMapPicker } from './LocationMapPicker';

interface MerchantOnboardingProps {
  merchant: Merchant;
  merchants?: Merchant[];
  referralEnabled?: boolean;
  initialReferralCode?: string;
  categories: CategoryConfig[];
  onComplete: (payload: {
    merchantId: string;
    avatar?: string;
    categoryIds: string[];
    subCategoryIds: string[];
    shopName: string;
    city: string;
    district: string;
    districts: string[];
    location?: MerchantMapLocation;
    referralCode?: string;
  }) => void;
  onLogout: () => void;
}

export const MerchantOnboarding: React.FC<MerchantOnboardingProps> = ({
  merchant,
  merchants = [],
  referralEnabled = true,
  initialReferralCode = '',
  categories,
  onComplete,
  onLogout,
}) => {
  const activeCategories = useMemo(() => {
    const visible = getCategoriesVisibleToMerchants(categories);
    return visible.length > 0 ? visible : categories;
  }, [categories]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>(
    merchant.avatar && merchant.avatar !== DEFAULT_MERCHANT_AVATAR ? merchant.avatar : ''
  );
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    merchant.categoryIds.filter((id) => activeCategories.some((c) => c.id === id))
  );
  const [selectedSubCategoryIds, setSelectedSubCategoryIds] = useState<string[]>(() =>
    Array.isArray(merchant.subCategoryIds) ? merchant.subCategoryIds : []
  );
  const [shopName, setShopName] = useState(merchant.shopName || '');
  const [city, setCity] = useState(merchant.city || 'دمشق');
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>(() => {
    const initial = resolveMerchantDistricts(merchant);
    if (initial.length > 0) return initial;
    const first = SYRIAN_CITIES[merchant.city || 'دمشق']?.[0];
    return first ? [first] : [];
  });
  const [merchantLocation, setMerchantLocation] = useState<MerchantMapLocation>(() =>
    resolveMerchantMapLocation(merchant)
  );
  const detectedUrlReferral =
    normalizeReferralCode(initialReferralCode) ||
    (typeof window !== 'undefined' ? extractReferralCodeFromUrl(window.location.search) : '');
  const [referralCode, setReferralCode] = useState(
    () => merchant.referredByCode || detectedUrlReferral
  );
  const [stepError, setStepError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const districts = SYRIAN_CITIES[city] ?? [];

  const availableSubCategoryPairs = useMemo(
    () => getAvailableSubCategoriesForCategories(activeCategories, selectedCategoryIds),
    [activeCategories, selectedCategoryIds]
  );

  const availableSubIdSet = useMemo(
    () => new Set(availableSubCategoryPairs.map((item) => item.subCategory.id)),
    [availableSubCategoryPairs]
  );

  const effectiveSelectedSubCategoryIds = useMemo(
    () => selectedSubCategoryIds.filter((id) => availableSubIdSet.has(id)),
    [selectedSubCategoryIds, availableSubIdSet]
  );

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStepError('');
    setUploadingPhoto(true);
    const res = await readImageFileAsDataUrl(file, 800);
    setUploadingPhoto(false);
    if (res.error) {
      setStepError(res.error);
      return;
    }
    if (res.dataUrl) {
      setCustomAvatarUrl(res.dataUrl);
    }
  };

  const toggleCategory = (catId: string) => {
    setStepError('');
    const nextCatIds = selectedCategoryIds.includes(catId)
      ? selectedCategoryIds.filter((id) => id !== catId)
      : [...selectedCategoryIds, catId];
    setSelectedCategoryIds(nextCatIds);
    const allowedSubs = new Set(
      getAvailableSubCategoriesForCategories(activeCategories, nextCatIds).map(
        (item) => item.subCategory.id
      )
    );
    setSelectedSubCategoryIds((prev) => prev.filter((id) => allowedSubs.has(id)));
  };

  const toggleSubCategory = (subId: string) => {
    setStepError('');
    setSelectedSubCategoryIds((prev) =>
      prev.includes(subId) ? prev.filter((id) => id !== subId) : [...prev, subId]
    );
  };

  const handleSelectAllSubsForCategory = (cat: CategoryConfig) => {
    setStepError('');
    const catSubIds = getCategorySubCategoriesForRole(cat, 'merchant').map((s) => s.id);
    setSelectedSubCategoryIds((prev) => Array.from(new Set([...prev, ...catSubIds])));
  };

  const handleClearSubsForCategory = (cat: CategoryConfig) => {
    setStepError('');
    const catSubIds = new Set(getCategorySubCategoriesForRole(cat, 'merchant').map((s) => s.id));
    setSelectedSubCategoryIds((prev) => prev.filter((id) => !catSubIds.has(id)));
  };

  const handleGoStep2 = () => {
    setStepError('');
    setStep(2);
  };

  const handleGoStep3 = () => {
    const validation = validateMerchantOnboardingStep(2, {
      categoryIds: selectedCategoryIds,
      subCategoryIds: effectiveSelectedSubCategoryIds,
      availableSubCategoriesCount: availableSubCategoryPairs.length,
      shopName,
    });
    if (!validation.valid) {
      setStepError(validation.error || 'يرجى اختيار تصنيف وتخصص فرعي واحد على الأقل للمتابعة.');
      return;
    }
    setStepError('');
    setStep(3);
  };

  const toggleDistrict = (districtName: string) => {
    setStepError('');
    setSelectedDistricts((prev) =>
      prev.includes(districtName)
        ? prev.filter((item) => item !== districtName)
        : [...prev, districtName]
    );
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDistricts = Array.from(
      new Set(selectedDistricts.map((d) => d.trim()).filter(Boolean))
    );
    const validation = validateMerchantOnboardingStep(3, {
      categoryIds: selectedCategoryIds,
      subCategoryIds: effectiveSelectedSubCategoryIds,
      availableSubCategoriesCount: availableSubCategoryPairs.length,
      shopName,
      districts: cleanDistricts,
    });
    if (!validation.valid) {
      setStepError(validation.error || 'يرجى إكمال بيانات النشاط والأحياء المخدومة.');
      return;
    }
    setStepError('');
    const normalizedReferral = normalizeReferralCode(referralCode);
    if (!merchant.referredByMerchantId && normalizedReferral) {
      const refCheck = validateReferralCodeRegistration({
        code: normalizedReferral,
        candidateMerchantId: merchant.id,
        candidatePhone: merchant.phone,
        merchants,
        referralEnabled,
      });
      if (!refCheck.valid) {
        setStepError(refCheck.error || 'كود الدعوة غير صالح.');
        return;
      }
    }
    onComplete({
      merchantId: merchant.id,
      avatar: customAvatarUrl || DEFAULT_MERCHANT_AVATAR,
      categoryIds: selectedCategoryIds,
      subCategoryIds: effectiveSelectedSubCategoryIds,
      shopName: shopName.trim(),
      city,
      district: cleanDistricts[0],
      districts: cleanDistricts,
      location: merchantLocation,
      referralCode: !merchant.referredByMerchantId ? normalizedReferral || undefined : undefined,
    });
  };

  return (
    <div
      data-role-theme="merchant"
      data-testid="merchant-onboarding-screen"
      className="min-h-screen bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/40 to-[#F8FAFC] px-4 py-6 text-slate-900 sm:px-6 sm:py-10"
    >
      <div className="mx-auto max-w-xl space-y-5">
        {/* Clean Minimal Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl font-extrabold tracking-tight text-slate-900">مناقصة</span>
            <span className="text-xs font-semibold text-slate-500">· تجهيز حساب التاجر</span>
            {merchant.phone && (
              <span
                data-testid="onboarding-phone-verified-badge"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800"
              >
                <ShieldCheck className="h-3 w-3" />
                <span className="font-mono-tabular" dir="ltr">
                  {merchant.phone}
                </span>
                <span>موثق بـ OTP</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>خروج</span>
          </button>
        </div>

        {/* Main Onboarding Card */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          {/* Progress Header */}
          <div className="border-b border-slate-100 bg-slate-50/80 px-6 py-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>إعداد ملفك التجاري للمرة الأولى</span>
              <span className="font-mono-tabular text-emerald-700" data-testid="onboarding-step-indicator">
                الخطوة {step} من 3
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {([1, 2, 3] as const).map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-colors ${
                    step >= idx ? 'bg-emerald-600' : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {stepError && (
              <div
                role="alert"
                data-testid="merchant-onboarding-error"
                className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
              >
                {stepError}
              </div>
            )}

            {/* STEP 1: Profile Photo or Logo */}
            {step === 1 && (
              <div className="space-y-6" data-testid="onboarding-step-1">
                <div className="text-center">
                  <h1 className="text-xl font-extrabold text-slate-900">
                    أضف صورتك الشخصية أو شعار نشاطك
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    ظهور شعار متجرك أو صورتك الشخصية يزيد من ثقة الزبائن عند مقارنة عروض الأسعار. يمكنك الرفع الآن أو المتابعة والتعديل لاحقاً.
                  </p>
                </div>

                <div className="flex flex-col items-center gap-4 py-2">
                  <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50">
                    {customAvatarUrl ? (
                      <img
                        src={customAvatarUrl}
                        alt="شعار التاجر"
                        referrerPolicy="no-referrer"
                        data-testid="onboarding-avatar-preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-slate-400">
                        <Store className="h-9 w-9" />
                        <span className="text-[11px] font-semibold">شعار النشاط</span>
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    data-testid="onboarding-avatar-input"
                    className="sr-only"
                    onChange={handleAvatarSelected}
                  />

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      data-testid="onboarding-upload-avatar-btn"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
                    >
                      {customAvatarUrl ? (
                        <>
                          <Camera className="h-4 w-4 text-emerald-700" />
                          <span>تغيير الصورة</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-4 w-4 text-emerald-700" />
                          <span>{uploadingPhoto ? 'جاري التحميل...' : 'رفع صورة أو شعار'}</span>
                        </>
                      )}
                    </button>

                    {customAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomAvatarUrl('')}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>إزالة</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={handleGoStep2}
                    data-testid="onboarding-skip-step1-btn"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    تخطي الآن والمتابعة
                  </button>
                  <button
                    type="button"
                    onClick={handleGoStep2}
                    data-testid="onboarding-next-step1-btn"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                  >
                    <span>المتابعة</span>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Category Selection */}
            {step === 2 && (
              <div className="space-y-5" data-testid="onboarding-step-2">
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">في أي مجال تعمل؟</h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    اختر تصنيفاً واحداً أو أكثر من مجالات العمل المتاحة في التطبيق لتصلك طلبات الزبائن المناسبة.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeCategories.map((cat) => {
                    const selected = selectedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`onboarding-category-${cat.id}`}
                        aria-pressed={selected}
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex items-start gap-3 rounded-2xl border p-3.5 text-right transition-colors ${
                          selected
                            ? 'border-emerald-600 bg-emerald-50/75 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            selected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <CategoryIcon iconName={cat.iconName} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold">{cat.name}</span>
                            {selected && <Check className="h-4 w-4 shrink-0 text-emerald-700" />}
                          </div>
                          <span className="mt-1 block line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                            {cat.description}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                  <span>
                    التصنيفات الرئيسية المختارة:{' '}
                    <span className="font-mono-tabular text-emerald-700">
                      {selectedCategoryIds.length}
                    </span>
                  </span>
                  {availableSubCategoryPairs.length > 0 && (
                    <span>
                      التخصصات الفرعية المختارة:{' '}
                      <span className="font-mono-tabular text-emerald-700">
                        {effectiveSelectedSubCategoryIds.length} / {availableSubCategoryPairs.length}
                      </span>
                    </span>
                  )}
                </div>

                {selectedCategoryIds.length > 0 && availableSubCategoryPairs.length > 0 && (
                  <div
                    data-testid="onboarding-subcategories-section"
                    className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4"
                  >
                    <div>
                      <h2 className="text-xs font-extrabold text-slate-900">
                        حدّد التخصصات الفرعية الدقيقة التي تعمل بها فعلياً *
                      </h2>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        ستصلك حصراً الطلبات المطابقة لهذه التخصصات ضمن الأحياء التي تغطيها.
                      </p>
                    </div>

                    {activeCategories
                      .filter((c) => selectedCategoryIds.includes(c.id))
                      .map((cat) => {
                        const catSubs = getCategorySubCategoriesForRole(cat, 'merchant');
                        if (catSubs.length === 0) return null;
                        return (
                          <div key={cat.id} className="space-y-2 rounded-xl border border-emerald-200/70 bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900">{cat.name}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid={`onboarding-subs-select-all-${cat.id}`}
                                  onClick={() => handleSelectAllSubsForCategory(cat)}
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                                >
                                  تحديد الكل
                                </button>
                                <button
                                  type="button"
                                  data-testid={`onboarding-subs-clear-${cat.id}`}
                                  onClick={() => handleClearSubsForCategory(cat)}
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                                >
                                  إلغاء التحديد
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {catSubs.map((sub) => {
                                const checked = effectiveSelectedSubCategoryIds.includes(sub.id);
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    data-testid={`onboarding-subcategory-${sub.id}`}
                                    onClick={() => toggleSubCategory(sub.id)}
                                    className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs transition-colors ${
                                      checked
                                        ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-950'
                                        : 'border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-300'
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
                )}

                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setStepError('');
                      setStep(1);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span>السابق</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGoStep3}
                    data-testid="onboarding-next-step2-btn"
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-6 py-2.5 text-xs font-bold text-white transition-colors ${
                      selectedCategoryIds.length > 0 &&
                      (availableSubCategoryPairs.length === 0 || effectiveSelectedSubCategoryIds.length > 0)
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-slate-400 hover:bg-slate-500'
                    }`}
                  >
                    <span>التالي</span>
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Business Name */}
            {step === 3 && (
              <form onSubmit={handleFinish} className="space-y-5" data-testid="onboarding-step-3">
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">ما اسم شركتكم؟</h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    أدخل اسم الشركة أو المحل أو الورشة كما سيظهر للزبائن عند إرسال عروض الأسعار.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="onboarding-shop-name"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    اسم الشركة / المحل / الورشة
                  </label>
                  <input
                    id="onboarding-shop-name"
                    data-testid="onboarding-shop-name-input"
                    type="text"
                    autoFocus
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      if (stepError) setStepError('');
                    }}
                    placeholder="مثال: شركة النور للطاقة الشمسية أو ورشة الأمل"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                      <span>المحافظة والأحياء المخدومة</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] font-bold text-emerald-800">
                      المحدد: {selectedDistricts.length} من {districts.length}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-city"
                      className="mb-1 block text-xs font-bold text-slate-700"
                    >
                      المحافظة
                    </label>
                    <select
                      id="onboarding-city"
                      value={city}
                      onChange={(e) => {
                        const nextCity = e.target.value;
                        setCity(nextCity);
                        setStepError('');
                        const firstDist = SYRIAN_CITIES[nextCity]?.[0];
                        setSelectedDistricts(firstDist ? [firstDist] : []);
                        setMerchantLocation(
                          resolveMerchantMapLocation({
                            city: nextCity,
                            district: firstDist,
                          })
                        );
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                    >
                      {Object.keys(SYRIAN_CITIES).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">الأحياء والمناطق المخدومة</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="onboarding-districts-select-all"
                          onClick={() => {
                            setStepError('');
                            setSelectedDistricts(districts);
                          }}
                          className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"
                        >
                          تحديد الكل
                        </button>
                        <button
                          type="button"
                          data-testid="onboarding-districts-clear-all"
                          onClick={() => {
                            setStepError('');
                            setSelectedDistricts([]);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                        >
                          إلغاء التحديد
                        </button>
                      </div>
                    </div>

                    <div
                      role="group"
                      aria-label="الأحياء والمناطق المخدومة"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                    >
                      {districts.map((d) => {
                        const checked = selectedDistricts.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            data-testid={`onboarding-district-${d}`}
                            onClick={() => toggleDistrict(d)}
                            className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs transition-colors ${
                              checked
                                ? 'border-emerald-600 bg-emerald-50 font-bold text-emerald-950'
                                : 'border-slate-200 bg-white font-medium text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <span className="truncate">{d}</span>
                            {checked && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-slate-200/80 pt-3">
                    <LocationMapPicker
                      city={city}
                      districts={selectedDistricts}
                      location={merchantLocation}
                      onChange={setMerchantLocation}
                      testId="onboarding-map-picker"
                      shopLabel={shopName.trim() || undefined}
                    />
                  </div>
                </div>

                <div
                  data-testid="onboarding-deferred-verification-note"
                  className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs leading-relaxed text-emerald-950"
                >
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    توثيق الحساب (صورة الهوية + صورة شخصية للتاجر) متاح داخل{' '}
                    <strong>إعدادات التاجر ← الملف التجاري والتوثيق</strong>، ويمكنك إكماله لاحقاً دون تأخير بدء حسابك الآن.
                  </span>
                </div>

                {!merchant.referredByMerchantId && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <label
                      htmlFor="onboarding-referral-code"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800"
                    >
                      <Gift className="h-3.5 w-3.5 text-amber-600" />
                      <span>كود دعوة (اختياري)</span>
                    </label>
                    <input
                      id="onboarding-referral-code"
                      data-testid="onboarding-referral-code-input"
                      type="text"
                      dir="ltr"
                      value={referralCode}
                      onChange={(e) => {
                        setReferralCode(e.target.value.toUpperCase());
                        if (stepError) setStepError('');
                      }}
                      placeholder="MUN-1001"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left font-mono-tabular text-xs font-semibold uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {detectedUrlReferral && normalizeReferralCode(referralCode) === detectedUrlReferral ? (
                        <span className="font-semibold text-emerald-700">
                          تمت تعبئة كود الدعوة تلقائياً من رابط الدعوة (تُحتسب مكافأته بعد اعتماد حسابك من الإدارة وأول شحن نقاط).
                        </span>
                      ) : (
                        'أدخل كود التاجر الذي دعاك إن وُجد (تُحتسب مكافأته بعد اعتماد حسابك من الإدارة وأول شحن نقاط).'
                      )}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setStepError('');
                      setStep(2);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span>السابق</span>
                  </button>

                  <button
                    type="submit"
                    data-testid="onboarding-finish-btn"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>حفظ والانتقال إلى حسابي</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
