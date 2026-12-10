import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mic,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { SYRIAN_CITIES } from '../data/seedData';
import type {
  AdminSettings,
  CategoryConfig,
  MarketplaceRequest,
  RequestAnswer,
  RequestTier,
} from '../types';
import {
  classifyRequestTier,
  countMeaningfulDescriptionChars,
  DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER,
  getCategoriesVisibleToCustomers,
  getCategorySubCategoriesForRole,
  getOpenCategoriesForCustomerRequests,
  getTierLabel,
  isOtherSubCategory,
  MAX_REQUEST_DESCRIPTION_LENGTH,
  MIN_REQUEST_DESCRIPTION_LENGTH,
  MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA,
  OTHER_SUB_CATEGORY_ID,
  OTHER_SUB_CATEGORY_LABEL,
  resolveAvailabilityStatus,
  resolveMaxVoiceNoteSeconds,
  validateCustomerRequestSubmission,
} from '../utils/marketplaceLogic';
import { readImageFileAsDataUrl } from '../utils/imageUpload';
import { CategoryThumbnail } from './CategoryThumbnail';
import { VoiceNoteRecorder } from './VoiceNoteRecorder';

const WORK_SCOPE_CATEGORY_IDS = new Set([
  'cat_maintenance',
  'cat_contracting',
  'cat_interiors_doors',
  'cat_solar',
  'cat_business_setup',
  'cat_vehicles',
]);

type WorkScopeOptionId = 'materials_and_labor' | 'labor_only' | 'site_inspection';

const WORK_SCOPE_OPTIONS: Array<{
  id: WorkScopeOptionId;
  label: string;
  desc: string;
}> = [
  { id: 'materials_and_labor', label: 'مواد + مصنعية', desc: 'تنفيذ شامل مع تأمين المواد' },
  { id: 'labor_only', label: 'مصنعية فقط', desc: 'الأجرة والتركيب (المواد متوفرة)' },
  { id: 'site_inspection', label: 'كشف موقع', desc: 'معاينة وتقدير التكلفة بالموقع' },
];

interface RequestWizardModalProps {
  isOpen: boolean;
  initialCategoryId?: string;
  categories: CategoryConfig[];
  adminSettings: AdminSettings;
  customerId: string;
  customerName: string;
  customerPhone: string;
  defaultCity: string;
  defaultDistrict: string;
  openRequestsCount?: number;
  onClose: () => void;
  onCreateRequest: (req: MarketplaceRequest, imageFiles?: File[]) => void;
}

export const RequestWizardModal: React.FC<RequestWizardModalProps> = ({
  isOpen,
  initialCategoryId,
  categories,
  adminSettings,
  customerId,
  customerName,
  customerPhone,
  defaultCity,
  defaultDistrict,
  openRequestsCount = 0,
  onClose,
  onCreateRequest,
}) => {
  const visibleCategories = React.useMemo(() => {
    const visible = getCategoriesVisibleToCustomers(categories);
    return visible.length > 0 ? visible : categories;
  }, [categories]);

  const openCategories = React.useMemo(
    () => getOpenCategoriesForCustomerRequests(visibleCategories),
    [visibleCategories]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [categoryView, setCategoryView] = useState<'categories' | 'subcategories'>('categories');
  const [categoryId, setCategoryId] = useState(
    initialCategoryId || openCategories[0]?.id || visibleCategories[0]?.id || 'cat_solar'
  );
  const [subCategoryId, setSubCategoryId] = useState('');
  const [city, setCity] = useState(defaultCity || 'دمشق');
  const [district, setDistrict] = useState(defaultDistrict || SYRIAN_CITIES['دمشق'][0]);
  const [destCity, setDestCity] = useState(defaultCity || 'دمشق');
  const [destDistrict, setDestDistrict] = useState(SYRIAN_CITIES['دمشق'][0]);
  const [workScope, setWorkScope] = useState<WorkScopeOptionId>('materials_and_labor');
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imageError, setImageError] = useState('');
  const [voiceNoteUrl, setVoiceNoteUrl] = useState<string | null>(null);
  const [voiceNoteDurationSec, setVoiceNoteDurationSec] = useState(0);
  const [tier, setTier] = useState<RequestTier>('tier2');
  const [durationHours, setDurationHours] = useState<2 | 12 | 24>(24);
  const [isUrgent, setIsUrgent] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiMessage, setAiMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [preparingNotice, setPreparingNotice] = useState('');

  const selectedCategory =
    visibleCategories.find((c) => c.id === categoryId) ??
    openCategories[0] ??
    visibleCategories[0];

  const categorySubCategories = React.useMemo(
    () => (selectedCategory ? getCategorySubCategoriesForRole(selectedCategory, 'customer') : []),
    [selectedCategory]
  );

  const hasBuiltInOther = React.useMemo(
    () => categorySubCategories.some((s) => isOtherSubCategory(s)),
    [categorySubCategories]
  );

  const selectedSubCategory = categorySubCategories.find((s) => s.id === subCategoryId);
  const selectedIsOther =
    subCategoryId === OTHER_SUB_CATEGORY_ID || isOtherSubCategory(selectedSubCategory);

  const selectedSubCategoryName =
    subCategoryId === OTHER_SUB_CATEGORY_ID
      ? OTHER_SUB_CATEGORY_LABEL
      : selectedSubCategory?.name ?? '';

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    const preferredValid =
      Boolean(initialCategoryId && openCategories.some((c) => c.id === initialCategoryId));
    const catId = preferredValid
      ? initialCategoryId!
      : openCategories[0]?.id || visibleCategories[0]?.id || 'cat_solar';
    setCategoryId(catId);
    setCategoryView(preferredValid ? 'subcategories' : 'categories');
    setSubCategoryId('');
    const fallbackCity = defaultCity && SYRIAN_CITIES[defaultCity] ? defaultCity : 'دمشق';
    const cityDistricts = SYRIAN_CITIES[fallbackCity] ?? [];
    const fallbackDistrict =
      defaultDistrict && cityDistricts.includes(defaultDistrict)
        ? defaultDistrict
        : cityDistricts[0] ?? '';
    setCity(fallbackCity);
    setDistrict(fallbackDistrict);
    setDestCity(fallbackCity);
    setDestDistrict(cityDistricts[0] ?? '');
    setWorkScope('materials_and_labor');
    const cat = visibleCategories.find((c) => c.id === catId) ?? visibleCategories[0];
    const initialAnswers: Record<string, string> = {};
    cat?.questions.forEach((q) => {
      if (q.options[0]) initialAnswers[q.id] = q.options[0];
    });
    setAnswersMap(initialAnswers);
    setTier(cat?.defaultTier ?? 'tier2');
    setTitle('');
    setNotes('');
    setImageFiles([]);
    setImagePreviews([]);
    setImageError('');
    setVoiceNoteUrl(null);
    setVoiceNoteDurationSec(0);
    setIsUrgent(false);
    setAiError('');
    setAiMessage('');
    setFormError('');
    setPreparingNotice('');
  }, [isOpen, initialCategoryId, openCategories, visibleCategories, defaultCity, defaultDistrict]);

  if (!isOpen || !selectedCategory) return null;

  const districts = SYRIAN_CITIES[city] ?? [];
  const destDistricts = SYRIAN_CITIES[destCity] ?? [];
  const supportsWorkScope = WORK_SCOPE_CATEGORY_IDS.has(selectedCategory.id);
  const isTransportCategory = selectedCategory.id === 'cat_transport';
  const workScopeLabel =
    WORK_SCOPE_OPTIONS.find((w) => w.id === workScope)?.label ?? 'مواد + مصنعية';
  const maxOpenLimit = Math.max(
    1,
    adminSettings.maxOpenRequestsPerCustomer || DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER
  );
  const isAtOpenRequestsLimit = openRequestsCount >= maxOpenLimit;
  const voiceNotesEnabled = adminSettings.voiceNotesEnabled !== false;
  const maxVoiceSeconds = resolveMaxVoiceNoteSeconds(adminSettings);
  const attachmentsCount = imagePreviews.length;
  const hasMediaAttachment = Boolean(voiceNoteUrl || attachmentsCount > 0);
  const meaningfulNotesLength = countMeaningfulDescriptionChars(notes);
  const meaningfulTitleLength = countMeaningfulDescriptionChars(title);
  const effectiveTextLength =
    meaningfulNotesLength > 0 ? meaningfulNotesLength : meaningfulTitleLength;
  const requiredTextMinLength = hasMediaAttachment
    ? MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA
    : MIN_REQUEST_DESCRIPTION_LENGTH;

  const handleSelectMainCategory = (nextCatId: string) => {
    const nextCat = visibleCategories.find((c) => c.id === nextCatId);
    if (nextCat && resolveAvailabilityStatus(nextCat) === 'preparing_for_customer') {
      setPreparingNotice(
        `قسم «${nextCat.name}» قيد التجهيز حالياً لتوفير نخبة المختصين والورشات في منطقتك، وسيتم إطلاقه قريباً.`
      );
      return;
    }
    setPreparingNotice('');
    setCategoryId(nextCatId);
    setSubCategoryId('');
    setWorkScope('materials_and_labor');
    if (formError) setFormError('');
    const nextAnswers: Record<string, string> = {};
    nextCat?.questions.forEach((q) => {
      if (q.options[0]) nextAnswers[q.id] = q.options[0];
    });
    setAnswersMap(nextAnswers);
    setTier(nextCat?.defaultTier ?? 'tier2');
    setCategoryView('subcategories');
  };

  const handleSelectSubCategory = (nextSubId: string) => {
    if (nextSubId !== OTHER_SUB_CATEGORY_ID) {
      const pickedSub = categorySubCategories.find((s) => s.id === nextSubId);
      if (pickedSub && resolveAvailabilityStatus(pickedSub) !== 'active') {
        setPreparingNotice(
          `التخصص «${pickedSub.name}» قيد التجهيز حالياً لتوفير نخبة المختصين والورشات، وسيتم إطلاقه قريباً.`
        );
        return;
      }
    }
    setPreparingNotice('');
    setFormError('');
    setSubCategoryId(nextSubId);
    if (!isAtOpenRequestsLimit) {
      setStep(2);
    }
  };

  const handleAddImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 5 - imagePreviews.length);
    e.target.value = '';
    if (files.length === 0) return;

    setImageError('');
    const nextFiles: File[] = [];
    const nextPreviews: string[] = [];

    for (const file of files) {
      const res = await readImageFileAsDataUrl(file, 1280);
      if (res.error) {
        setImageError(res.error);
        continue;
      }
      if (res.dataUrl) {
        nextFiles.push(file);
        nextPreviews.push(res.dataUrl);
      }
    }

    if (nextPreviews.length > 0) {
      setImageFiles((prev) => [...prev, ...nextFiles].slice(0, 5));
      setImagePreviews((prev) => [...prev, ...nextPreviews].slice(0, 5));
      if (formError) setFormError('');
    }
  };

  const handleRemoveImage = (index: number) => {
    setImageError('');
    setImageFiles((prev) => prev.filter((_, idx) => idx !== index));
    setImagePreviews((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAiParse = async () => {
    if (!notes.trim()) {
      setAiError('اكتب وصفاً مختصراً لطلبك في حقل الملاحظات أولاً لتنظيمه تلقائياً.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    setAiMessage('');
    try {
      const res = await fetch('/api/ai/parse-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: notes,
          categories: categories.map((c) => ({
            id: c.id,
            name: c.name,
            questions: c.questions,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'تعذر تنظيم النص عبر الذكاء الاصطناعي.');
        return;
      }
      if (data.title) setTitle(data.title);
      if (data.cleanNotes) setNotes(data.cleanNotes);
      if (data.suggestedTier && ['tier1', 'tier2', 'tier3'].includes(data.suggestedTier)) {
        setTier(data.suggestedTier as RequestTier);
      }
      if (Array.isArray(data.answers)) {
        const mapped: Record<string, string> = { ...answersMap };
        for (const item of data.answers) {
          if (item.questionId && item.answer) {
            mapped[item.questionId] = item.answer;
          }
        }
        setAnswersMap(mapped);
      }
      setAiMessage('تم تنظيم تفاصيل طلبك واقتراح المستوى الأنسب تلقائياً.');
    } catch {
      setAiError('تعذر الاتصال بخدمة الذكاء الاصطناعي.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleNextStep = () => {
    setFormError('');
    if (isAtOpenRequestsLimit) {
      setFormError(
        `وصلت إلى الحد الأقصى للطلبات المفتوحة في الوقت نفسه (${openRequestsCount} من ${maxOpenLimit}). يرجى اعتماد عرض أو انتظار إغلاق طلب مفتوح قبل إرسال طلب جديد.`
      );
      return;
    }
    if (step === 1) {
      if (resolveAvailabilityStatus(selectedCategory) !== 'active') {
        setFormError(
          `قسم «${selectedCategory.name}» قيد التجهيز حالياً لتوفير نخبة المختصين، وسيتم إطلاقه قريباً.`
        );
        return;
      }
      const pickedSub = categorySubCategories.find((s) => s.id === subCategoryId);
      if (pickedSub && resolveAvailabilityStatus(pickedSub) !== 'active') {
        setFormError(
          `التخصص «${pickedSub.name}» قيد التجهيز حالياً وسيتم إطلاقه قريباً.`
        );
        return;
      }
      if (!categoryId || !subCategoryId) {
        setFormError('يرجى اختيار التخصص الفرعي الدقيق (أو "أخرى / غير متأكد") للمتابعة.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const qualityCheck = validateCustomerRequestSubmission({
        city,
        district,
        title,
        description: notes,
        validCities: SYRIAN_CITIES,
        hasVoiceNote: Boolean(voiceNoteUrl),
        attachmentsCount,
      });
      if (!qualityCheck.valid) {
        setFormError(qualityCheck.error || 'يرجى كتابة وصف أو عنوان مختصر للطلب.');
        return;
      }
      const combinedAnswers = Object.values(answersMap).join(' ');
      const builtinIds = new Set([
        'cat_maintenance',
        'cat_contracting',
        'cat_purchases',
        'cat_interiors_doors',
        'cat_transport',
        'cat_business_setup',
        'cat_vehicles',
        'cat_solar',
      ]);
      const autoTier = builtinIds.has(categoryId)
        ? classifyRequestTier(categoryId, combinedAnswers, notes)
        : selectedCategory.defaultTier;
      setTier(autoTier);
      if (!title.trim()) {
        if (notes.trim() && notes.trim().length <= 70) {
          setTitle(notes.trim());
        } else {
          const firstAns = answersMap[selectedCategory.questions[0]?.id ?? ''] ?? '';
          const subPrefix =
            selectedSubCategoryName && !selectedIsOther
              ? selectedSubCategoryName
              : selectedCategory.name;
          setTitle(firstAns ? `${subPrefix} - ${firstAns}`.trim() : subPrefix);
        }
      }
      setStep(3);
    }
  };

  const handleSubmit = () => {
    setFormError('');
    if (isAtOpenRequestsLimit) {
      setFormError(
        `وصلت إلى الحد الأقصى للطلبات المفتوحة في الوقت نفسه (${openRequestsCount} من ${maxOpenLimit}). يرجى اعتماد عرض أو انتظار إغلاق طلب مفتوح قبل إرسال طلب جديد.`
      );
      return;
    }
    const qualityCheck = validateCustomerRequestSubmission({
      city,
      district,
      title,
      description: notes,
      validCities: SYRIAN_CITIES,
      hasVoiceNote: Boolean(voiceNoteUrl),
      attachmentsCount,
    });
    if (!qualityCheck.valid) {
      setFormError(qualityCheck.error || 'يرجى كتابة وصف أو عنوان مختصر للطلب.');
      setStep(2);
      return;
    }

    const finalTitle =
      title.trim() ||
      notes.trim().slice(0, 70) ||
      `${selectedCategory.name} (${answersMap[selectedCategory.questions[0]?.id ?? ''] ?? district})`;
    const finalNotes = notes.trim() || finalTitle;

    const structuredAnswers: RequestAnswer[] = selectedCategory.questions.map((q) => ({
      questionId: q.id,
      questionLabel: q.label,
      answer: answersMap[q.id] ?? q.options[0] ?? '',
    }));

    if (supportsWorkScope) {
      structuredAnswers.push({
        questionId: 'meta_work_scope',
        questionLabel: 'طبيعة التنفيذ المطلوبة',
        answer: workScopeLabel,
      });
    }

    if (isTransportCategory) {
      structuredAnswers.push({
        questionId: 'meta_transport_route',
        questionLabel: 'خط السير (من / إلى)',
        answer: `من ${city} (${district}) إلى ${destCity} (${destDistrict})`,
      });
    }

    const now = new Date();
    const expires = new Date(now.getTime() + durationHours * 3600 * 1000);

    const resolvedSubCategoryId = subCategoryId || OTHER_SUB_CATEGORY_ID;
    const resolvedSubCategoryName = selectedSubCategoryName || OTHER_SUB_CATEGORY_LABEL;

    const newReq: MarketplaceRequest = {
      id: `req_${Date.now()}`,
      customerId,
      customerName,
      customerPhone,
      categoryId: selectedCategory.id,
      categoryName: selectedCategory.name,
      subCategoryId: resolvedSubCategoryId,
      subCategoryName: resolvedSubCategoryName,
      city,
      district,
      title: finalTitle,
      notes: finalNotes,
      answers: structuredAnswers,
      tier,
      durationHours,
      maxBids: adminSettings.maxBidsPerRequest,
      status: 'open',
      openedByCustomer: true,
      isUrgent,
      workScope: supportsWorkScope ? workScope : undefined,
      workScopeLabel: supportsWorkScope ? workScopeLabel : undefined,
      transportRoute: isTransportCategory
        ? {
            originCity: city,
            originDistrict: district,
            destinationCity: destCity,
            destinationDistrict: destDistrict,
          }
        : undefined,
      imageUrls: imagePreviews.length > 0 ? imagePreviews : undefined,
      attachmentsCount,
      voiceNoteUrl: voiceNoteUrl ?? undefined,
      voiceNoteDurationSec: voiceNoteUrl ? voiceNoteDurationSec : undefined,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };

    onCreateRequest(newReq, imageFiles);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          {step === 1 && categoryView === 'subcategories' ? (
            <div className="flex min-w-0 items-center gap-3">
              <CategoryThumbnail
                category={selectedCategory}
                sizeClassName="h-11 w-11"
                roundedClassName="rounded-xl"
              />
              <div className="min-w-0">
                <h2
                  id="wizard-title"
                  data-testid="wizard-pinned-category"
                  className="truncate text-base font-extrabold text-slate-900 sm:text-lg"
                >
                  {selectedCategory.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  اختر التخصص الفرعي المطلوب · بدون كشف رقم هاتفك
                </p>
              </div>
            </div>
          ) : (
            <div>
              <h2 id="wizard-title" className="text-lg font-bold text-slate-900">
                اطلب تسعيرة جديدة خلال 60 ثانية
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                الخطوة <span className="font-mono-tabular font-semibold">{step}</span> من 3 · بدون كشف رقم هاتفك
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق معالج الطلب"
            className="shrink-0 rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 border-b border-slate-100 bg-slate-50 px-6 py-2.5 text-xs font-semibold">
          <div className={step >= 1 ? 'text-emerald-700' : 'text-slate-400'}>
            {categoryView === 'subcategories' ? '1. التخصص الفرعي' : '1. القسم والتخصص'}
          </div>
          <div className={step >= 2 ? 'text-emerald-700' : 'text-slate-400'}>
            2. الموقع والتفاصيل
          </div>
          <div className={step >= 3 ? 'text-emerald-700' : 'text-slate-400'}>
            3. الحجم والمدة
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div
            data-testid="wizard-open-limit-bar"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              isAtOpenRequestsLimit
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <span className="font-semibold">
              {isAtOpenRequestsLimit
                ? `وصلت إلى الحد الأقصى للطلبات المفتوحة في الوقت نفسه (${openRequestsCount} من ${maxOpenLimit})`
                : 'الطلبات المفتوحة حالياً في حسابك'}
            </span>
            <span className="font-mono-tabular font-bold">
              {openRequestsCount} / {maxOpenLimit}
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              data-testid="wizard-form-error"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
            >
              {formError}
            </div>
          )}

          {preparingNotice && (
            <div
              role="status"
              data-testid="wizard-preparing-notice"
              className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950"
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

          {/* Step 1A: Main Categories Screen ONLY (no inline subcategories below it) */}
          {step === 1 && categoryView === 'categories' && (
            <div className="space-y-4" data-testid="wizard-step-1">
              <div data-testid="wizard-category-screen">
                <div className="mb-3">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    اختر القسم الرئيسي المطلوب
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    بمجرد الضغط على القسم، ستظهر لك قائمة التخصصات الفرعية التابعة له في شاشة مستقلة.
                  </p>
                </div>
                <div
                  data-testid="wizard-category-picker"
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {visibleCategories.map((cat) => {
                    const isCatPreparing =
                      resolveAvailabilityStatus(cat) === 'preparing_for_customer';
                    const subCount = getCategorySubCategoriesForRole(cat, 'customer').length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleSelectMainCategory(cat.id)}
                        data-preparing={isCatPreparing ? 'true' : undefined}
                        data-testid={`wizard-cat-${cat.id}`}
                        className={`group flex items-center gap-3 rounded-xl border p-3.5 text-right transition-colors ${
                          isCatPreparing
                            ? 'border-amber-200 bg-amber-50/40 text-slate-600 opacity-85 hover:border-amber-300'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50/35'
                        }`}
                      >
                        <CategoryThumbnail
                          category={cat}
                          sizeClassName="h-12 w-12"
                          roundedClassName="rounded-xl"
                          className={isCatPreparing ? 'opacity-75 grayscale-[25%]' : ''}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                            <span className="text-sm font-bold">{cat.name}</span>
                            {isCatPreparing ? (
                              <span
                                data-testid={`wizard-cat-preparing-badge-${cat.id}`}
                                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900"
                              >
                                <Clock className="h-3 w-3" />
                                <span>قيد التجهيز قريباً</span>
                              </span>
                            ) : (
                              <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-x-0.5 group-hover:text-emerald-700" />
                            )}
                          </div>
                          <span className="mt-1 line-clamp-1 block text-xs text-slate-500">
                            {cat.description}
                          </span>
                          {!isCatPreparing && subCount > 0 && (
                            <span className="mt-1 inline-block text-[11px] font-semibold text-emerald-700">
                              {subCount} تخصصات فرعية
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Step 1B: Dedicated Independent Sub-Categories Screen */}
          {step === 1 && categoryView === 'subcategories' && (
            <div className="space-y-4" data-testid="wizard-subcategory-screen">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <CategoryThumbnail
                    category={selectedCategory}
                    sizeClassName="h-11 w-11"
                    roundedClassName="rounded-xl"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-emerald-800">القسم المختار</div>
                    <div
                      data-testid="wizard-selected-category-name"
                      className="truncate text-sm font-extrabold text-slate-900"
                    >
                      {selectedCategory.name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="wizard-change-category-btn"
                  onClick={() => {
                    setPreparingNotice('');
                    setFormError('');
                    setCategoryView('categories');
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 shadow-2xs transition-colors hover:bg-emerald-100/70"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>تغيير القسم</span>
                </button>
              </div>

              <div
                data-testid="wizard-subcategory-picker"
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="mb-3">
                  <span className="block text-xs font-extrabold text-slate-900">
                    اختر التخصص الفرعي المطلوب ضمن «{selectedCategory.name}»
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500">
                    بمجرد اختيار التخصص ستنتقل مباشرة لتعبئة موقعك وتفاصيل الطلب.
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {categorySubCategories.map((sub) => {
                    const active = subCategoryId === sub.id;
                    const isSubPreparing =
                      resolveAvailabilityStatus(sub) === 'preparing_for_customer';
                    const isOtherBtn = isOtherSubCategory(sub);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={`wizard-subcategory-${sub.id}`}
                        data-preparing={isSubPreparing ? 'true' : undefined}
                        onClick={() => handleSelectSubCategory(sub.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-right text-xs font-bold transition-colors ${
                          isOtherBtn ? 'border-dashed' : ''
                        } ${
                          isSubPreparing
                            ? 'border-amber-200 bg-amber-50/45 text-amber-900/90 hover:border-amber-300'
                            : active
                              ? isOtherBtn
                                ? 'border-amber-500 bg-amber-50 text-amber-950 shadow-xs'
                                : 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
                              : isOtherBtn
                                ? 'border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:bg-amber-50/30'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-500 hover:bg-emerald-50/30'
                        }`}
                      >
                        <span className="truncate">{sub.name}</span>
                        {isSubPreparing ? (
                          <span
                            data-testid={`wizard-subcat-preparing-badge-${sub.id}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900"
                          >
                            <Clock className="h-3 w-3" />
                            <span>قيد التجهيز قريباً</span>
                          </span>
                        ) : active ? (
                          <Check
                            className={`h-4 w-4 shrink-0 ${
                              isOtherBtn ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          />
                        ) : (
                          <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                      </button>
                    );
                  })}
                  {!hasBuiltInOther && (
                    <button
                      type="button"
                      data-testid={`wizard-subcategory-${OTHER_SUB_CATEGORY_ID}`}
                      onClick={() => handleSelectSubCategory(OTHER_SUB_CATEGORY_ID)}
                      className={`flex items-center justify-between gap-2 rounded-xl border border-dashed px-3.5 py-3 text-right text-xs font-bold transition-colors ${
                        subCategoryId === OTHER_SUB_CATEGORY_ID
                          ? 'border-amber-500 bg-amber-50 text-amber-950'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:bg-amber-50/30'
                      }`}
                    >
                      <span>{OTHER_SUB_CATEGORY_LABEL}</span>
                      {subCategoryId === OTHER_SUB_CATEGORY_ID ? (
                        <Check className="h-4 w-4 shrink-0 text-amber-700" />
                      ) : (
                        <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Location, Questions, Voice Note, Images & Text */}
          {step === 2 && (
            <div className="space-y-5" data-testid="wizard-step-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                <div className="font-bold text-emerald-950">
                  {selectedCategory.name}
                  {selectedSubCategoryName ? ` · ${selectedSubCategoryName}` : ''}
                </div>
                <button
                  type="button"
                  data-testid="wizard-step2-change-subcat-btn"
                  onClick={() => {
                    setStep(1);
                    setCategoryView('subcategories');
                  }}
                  className="font-bold text-emerald-800 underline hover:text-emerald-950"
                >
                  تغيير التخصص
                </button>
              </div>

              <div data-testid="wizard-location-fields" className="space-y-3">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900">
                    {isTransportCategory
                      ? 'تحديد منطقة الانطلاق (من) ومنطقة الوصول (إلى) *'
                      : 'تحديد الموقع *'}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isTransportCategory
                      ? 'حدّد نقطة التحميل ونقطة التسليم ليصل طلبك إلى شركات النقل المختصة بالمسار.'
                      : 'حدّد المحافظة والحي ليصل طلبك إلى التجار المختصين في منطقتك.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wiz-city" className="mb-1.5 block text-xs font-bold text-slate-700">
                      {isTransportCategory ? 'من: المحافظة' : 'المحافظة'}
                    </label>
                    <select
                      id="wiz-city"
                      value={city}
                      onChange={(e) => {
                        const c = e.target.value;
                        setCity(c);
                        setDistrict(SYRIAN_CITIES[c]?.[0] ?? '');
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {Object.keys(SYRIAN_CITIES).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="wiz-district" className="mb-1.5 block text-xs font-bold text-slate-700">
                      {isTransportCategory ? 'من: الحي أو المنطقة' : 'الحي أو المنطقة'}
                    </label>
                    <select
                      id="wiz-district"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {districts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {isTransportCategory && (
                  <div
                    data-testid="wizard-transport-route-fields"
                    className="grid grid-cols-1 gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 sm:grid-cols-2"
                  >
                    <div>
                      <label htmlFor="wiz-dest-city" className="mb-1.5 block text-xs font-bold text-emerald-950">
                        إلى: المحافظة
                      </label>
                      <select
                        id="wiz-dest-city"
                        value={destCity}
                        onChange={(e) => {
                          const c = e.target.value;
                          setDestCity(c);
                          setDestDistrict(SYRIAN_CITIES[c]?.[0] ?? '');
                        }}
                        className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                      >
                        {Object.keys(SYRIAN_CITIES).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="wiz-dest-district" className="mb-1.5 block text-xs font-bold text-emerald-950">
                        إلى: الحي أو المنطقة
                      </label>
                      <select
                        id="wiz-dest-district"
                        value={destDistrict}
                        onChange={(e) => setDestDistrict(e.target.value)}
                        className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                      >
                        {destDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {supportsWorkScope && (
                <div data-testid="wizard-work-scope-picker">
                  <span className="mb-2 block text-xs font-bold text-slate-700">
                    طبيعة التنفيذ المطلوبة
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {WORK_SCOPE_OPTIONS.map((opt) => {
                      const active = workScope === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`wizard-work-scope-${opt.id}`}
                          onClick={() => setWorkScope(opt.id)}
                          className={`rounded-xl border px-3 py-2.5 text-right transition-colors ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedCategory.questions.map((q) => (
                <div key={q.id}>
                  <span className="mb-2 block text-xs font-bold text-slate-700">
                    {q.label}
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {q.options.map((opt) => {
                      const selected = answersMap[q.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setAnswersMap((prev) => ({ ...prev, [q.id]: opt }))
                          }
                          className={`rounded-xl border px-3 py-2.5 text-right text-xs font-semibold transition-colors ${
                            selected
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Voice Note Recorder (Controlled by Admin Settings) */}
              {voiceNotesEnabled && (
                <VoiceNoteRecorder
                  maxSeconds={maxVoiceSeconds}
                  value={voiceNoteUrl}
                  durationSec={voiceNoteDurationSec}
                  onChange={({ url, durationSec }) => {
                    setVoiceNoteUrl(url);
                    setVoiceNoteDurationSec(durationSec);
                    if (formError) setFormError('');
                  }}
                />
              )}

              {/* Photos Attachment + Previews */}
              <div className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-xs text-slate-600">
                    <Camera className="h-4 w-4 text-slate-500" />
                    <span>
                      إرفاق صور توضيحية ({attachmentsCount} صور مرفقة · حتى 5 صور)
                    </span>
                  </div>
                  {imagePreviews.length < 5 && (
                    <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      <span>+ إضافة صورة</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        data-testid="wizard-image-input"
                        className="sr-only"
                        onChange={handleAddImages}
                      />
                    </label>
                  )}
                </div>

                {imageError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {imageError}
                  </p>
                )}

                {imagePreviews.length > 0 && (
                  <div
                    data-testid="wizard-image-previews"
                    className="grid grid-cols-3 gap-2.5 sm:grid-cols-5"
                  >
                    {imagePreviews.map((src, idx) => (
                      <div
                        key={`${idx}-${src.slice(0, 20)}`}
                        className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-white"
                      >
                        <img
                          src={src}
                          alt={`صورة مرفقة ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          data-testid={`wizard-remove-image-${idx}`}
                          aria-label={`حذف الصورة ${idx + 1}`}
                          onClick={() => handleRemoveImage(idx)}
                          className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="wiz-title" className="mb-1.5 block text-xs font-bold text-slate-700">
                  {hasMediaAttachment
                    ? 'عنوان مختصر للطلب (يكفي 5 أحرف فأكثر لوجود مرفق)'
                    : 'عنوان مختصر للطلب (اختياري)'}
                </label>
                <input
                  id="wiz-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder={`مثال: ${selectedSubCategoryName || selectedCategory.name} في ${district}`}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="wiz-notes"
                    data-testid="wiz-notes-requirement-label"
                    className="text-xs font-bold text-slate-700"
                  >
                    {hasMediaAttachment
                      ? `وصف أو عنوان مختصر (${MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA} أحرف فأكثر لوجود تسجيل صوتي أو صورة)`
                      : `وصف واضح ومختصر للطلب (مطلوب · ${MIN_REQUEST_DESCRIPTION_LENGTH} حرفاً على الأقل)`}
                  </label>
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="wiz-notes-char-counter"
                      className={`font-mono-tabular text-[11px] font-bold ${
                        effectiveTextLength >= requiredTextMinLength
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {effectiveTextLength} / {requiredTextMinLength} حرفاً
                    </span>
                    {adminSettings.aiFeaturesEnabled && (
                      <button
                        type="button"
                        onClick={handleAiParse}
                        disabled={aiLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{aiLoading ? 'جاري التنظيم...' : 'تنظيم النص تلقائياً'}</span>
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  id="wiz-notes"
                  rows={3}
                  maxLength={MAX_REQUEST_DESCRIPTION_LENGTH}
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder={
                    hasMediaAttachment
                      ? 'اكتب عنواناً أو توضيحاً مختصراً من 5 أحرف فأكثر يكمل المرفق...'
                      : 'صف احتياجك بوضوح وباختصار (مثلاً: المساحة، نوع الجهاز أو المشكلة، وموعد التنفيذ المطلوب)...'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                {aiError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{aiError}</p>
                )}
                {aiMessage && (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">{aiMessage}</p>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <span className="mb-2 block text-xs font-bold text-slate-700">
                  تأكيد حجم ومستوى الطلب
                </span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: 'tier1' as RequestTier,
                        title: 'طلب صغير / سريع',
                        desc: 'صيانة خفيفة أو قطعة واحدة',
                      },
                      {
                        id: 'tier2' as RequestTier,
                        title: 'طلب متوسط',
                        desc: 'تركيب منزلي أو جهاز متكامل',
                      },
                      {
                        id: 'tier3' as RequestTier,
                        title: 'طلب كبير أو جملة',
                        desc: 'مشاريع تجارية أو كميات كبيرة',
                      },
                    ] as const
                  ).map((item) => {
                    const active = tier === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTier(item.id)}
                        className={`rounded-xl border p-3.5 text-right transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-bold">{item.title}</div>
                        <div className="mt-1 text-xs text-slate-500">{item.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-xs font-bold text-slate-700">
                  مدة استقبال العروض (الحد الأقصى {adminSettings.maxBidsPerRequest} عروض فقط)
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {([2, 12, 24] as const).map((hrs) => {
                    const active = durationHours === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setDurationHours(hrs)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{hrs} ساعة</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isUrgent}
                  data-testid="wizard-urgent-toggle"
                  onClick={() => setIsUrgent((prev) => !prev)}
                  className={`flex min-h-[56px] w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-right transition-colors ${
                    isUrgent
                      ? 'border-rose-300 bg-rose-50/75'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isUrgent
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Zap className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          طلب مستعجل (حاجة فورية / طارئة)
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            isUrgent
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isUrgent ? 'مستعجل' : 'عادي'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                        يُميّز هذا الطلب بشارة واضحة للتجار المتاحين ويظهر في مقدمة طلباتهم لتسريع تلقي العروض دون أي رسوم إضافية.
                      </p>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      isUrgent ? 'justify-end bg-rose-600' : 'justify-start bg-slate-300'
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              </div>

              {/* Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">{title}</div>
                  <span
                    data-testid="wizard-preview-urgency"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      isUrgent
                        ? 'bg-rose-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {isUrgent && <Zap className="h-3 w-3" />}
                    <span>حالة الطلب: {isUrgent ? 'مستعجل' : 'عادي'}</span>
                  </span>
                </div>
                <div className="mt-1 text-slate-600">
                  {selectedCategory.name}
                  {selectedSubCategoryName ? ` · ${selectedSubCategoryName}` : ''} ·{' '}
                  {isTransportCategory
                    ? `من ${city} (${district}) إلى ${destCity} (${destDistrict})`
                    : `${city} - ${district}`}{' '}
                  · {getTierLabel(tier)}
                </div>
                {supportsWorkScope && (
                  <div className="mt-1.5 inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                    طبيعة التنفيذ: {workScopeLabel}
                  </div>
                )}
                {(voiceNoteUrl || attachmentsCount > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {voiceNoteUrl && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        <Mic className="h-3 w-3" />
                        <span>رسالة صوتية ({voiceNoteDurationSec} ثانية)</span>
                      </span>
                    )}
                    {attachmentsCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700">
                        <Camera className="h-3 w-3" />
                        <span>{attachmentsCount} صور مرفقة</span>
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-2 text-slate-600">
                  يصل هذا الطلب للتجار المطابقين في {city} - {district}
                  {selectedSubCategoryName && !selectedIsOther
                    ? ` (اختصاص: ${selectedSubCategoryName})`
                    : ''}{' '}
                  ويُغلق تلقائياً فور استلام {adminSettings.maxBidsPerRequest} عروض.
                </div>
                {selectedCategory.requireVerifiedMerchant && (
                  <div className="mt-2 font-semibold text-emerald-700">
                    ملاحظة: تقديم العروض في قسم &quot;{selectedCategory.name}&quot; مقتصر على التجار الموثقين فقط.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 3) {
                  setStep(2);
                } else {
                  setStep(1);
                  setCategoryView('subcategories');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
              <span>السابق</span>
            </button>
          ) : categoryView === 'subcategories' ? (
            <button
              type="button"
              onClick={() => {
                setPreparingNotice('');
                setFormError('');
                setCategoryView('categories');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
              <span>تغيير القسم</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500">مجاناً تماماً للزبائن</span>
          )}

          {step === 1 ? (
            categoryView === 'subcategories' && subCategoryId ? (
              <button
                type="button"
                onClick={handleNextStep}
                disabled={isAtOpenRequestsLimit}
                data-testid="wizard-next-btn"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <span>التالي</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            ) : (
              <span className="text-xs font-semibold text-slate-500">
                {categoryView === 'categories'
                  ? 'اختر القسم للانتقال للتخصصات'
                  : 'اختر التخصص للمتابعة مباشرة'}
              </span>
            )
          ) : step === 2 ? (
            <button
              type="button"
              onClick={handleNextStep}
              disabled={isAtOpenRequestsLimit}
              data-testid="wizard-next-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <span>التالي</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isAtOpenRequestsLimit}
              data-testid="wizard-submit-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Check className="h-4 w-4" />
              <span>نشر الطلب واستقبال العروض</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
