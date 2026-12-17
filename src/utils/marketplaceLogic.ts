import type {
  AdBanner,
  AdPricingTier,
  AdminPerformanceTargets,
  AdminSettings,
  AppState,
  BannedAccount,
  CategoryAvailabilityStatus,
  CategoryConfig,
  Currency,
  MarketplaceRequest,
  Merchant,
  MerchantAdBooking,
  MerchantMapLocation,
  MerchantNotification,
  MerchantReferral,
  PaymentTransaction,
  PointPackage,
  Quote,
  ReferralStatus,
  RequestTier,
  Role,
  SubCategoryConfig,
  SupportTicket,
  SupportTicketType,
  TopUpRequest,
} from '../types';

export const ENTRY_FEE_POINTS = 1;
export const OTHER_SUB_CATEGORY_ID = 'sub_other';
export const OTHER_SUB_CATEGORY_LABEL = 'أخرى / غير متأكد';
export const DEFAULT_REFERRAL_REWARD_POINTS = 25;

export const MAX_QUOTE_PORTFOLIO_IMAGES = 5;
export const MAX_PORTFOLIO_IMAGE_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MERCHANT_AVATAR =
  '/src/assets/images/merchant_avatar_solar_1796047049275.jpg';
export const DEFAULT_CATEGORY_THUMBNAIL =
  '/src/assets/images/cat_thumb_interior_finishing_1796464689364.jpg';
export const ONBOARDED_MERCHANTS_STORAGE_KEY = 'munaqasa_onboarded_merchants_v1';
export const BANNED_ACCOUNTS_STORAGE_KEY = 'munaqasa_banned_accounts_v1';

export const POINTS_GUARANTEE_COPY =
  'نقاطك محمية: تُخصم 1 نقطة اشتراك في المناقصة عند تقديم العرض وهي غير مستردة، بينما تُخصم نقاط الاعتماد (الصفقة) فقط عند اختيار الزبون لعرضك وتُسترد تلقائياً إذا لم يفتح الزبون التواصل خلال 24 ساعة. وبعد فتح التواصل مع الزبون تصبح الفرصة مكتملة ولا تُسترد نقاطها.';

export interface SanitizeResult {
  sanitizedText: string;
  wasMasked: boolean;
  flaggedReasons: string[];
}

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeArabicDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d] ?? d);
}

/**
 * Masks phone numbers (Syrian 09..., +963..., spaced/dashed digit sequences)
 * and external URLs / social handles to enforce Munaqasa anti-bypass rules.
 */
export function sanitizeChatMessage(rawText: string): SanitizeResult {
  const flaggedReasons: string[] = [];
  let working = normalizeArabicDigits(rawText);
  let wasMasked = false;

  // Mask URLs and social/messaging links first
  const urlPattern =
    /(?:https?:\/\/|www\.)[^\s]+|(?:wa\.me|t\.me|telegram\.me|fb\.com|instagram\.com|bit\.ly)\/[^\s]+/gi;
  if (urlPattern.test(working)) {
    wasMasked = true;
    flaggedReasons.push('رابط خارجي محجوب');
    working = working.replace(urlPattern, '[تم إخفاء الرابط لحماية حقوقك]');
  }

  // Mask Syrian & international phone numbers (continuous or separated by spaces/dashes/dots)
  const phonePattern =
    /(?:\+?963|00963|0)?[\s.-]*9[\s.-]*\d(?:[\s.-]*\d){7}\b|\b(?:\+?\d[\s.-]*){8,14}\b/g;
  if (phonePattern.test(working)) {
    wasMasked = true;
    flaggedReasons.push('محاولة تمرير رقم هاتف قبل اعتماد العرض');
    working = working.replace(phonePattern, '[تم إخفاء الرقم لحماية حقوقك]');
  }

  return {
    sanitizedText: working.trim(),
    wasMasked,
    flaggedReasons,
  };
}

export function validateSyrianPhone(rawPhone: string): { valid: boolean; normalized: string } {
  const normalized = normalizeArabicDigits(rawPhone).replace(/[\s()-]/g, '');
  const localMatch = /^09\d{8}$/.test(normalized);
  const intlMatch = /^(?:\+963|00963)9\d{8}$/.test(normalized);

  if (localMatch) {
    return { valid: true, normalized };
  }
  if (intlMatch) {
    const tail = normalized.slice(-9);
    return { valid: true, normalized: `0${tail}` };
  }
  return { valid: false, normalized };
}

export function checkOtpRateLimit(
  attemptsTimestamps: number[],
  nowMs: number,
  windowMs = 5 * 60 * 1000,
  maxAttempts = 3
): { allowed: boolean; remainingAttempts: number; retryAfterSeconds: number } {
  const recent = attemptsTimestamps.filter((ts) => nowMs - ts < windowMs);
  if (recent.length >= maxAttempts) {
    const oldestInWindow = Math.min(...recent);
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (nowMs - oldestInWindow)) / 1000));
    return { allowed: false, remainingAttempts: 0, retryAfterSeconds };
  }
  return {
    allowed: true,
    remainingAttempts: maxAttempts - recent.length,
    retryAfterSeconds: 0,
  };
}

export function getTierPointCost(tier: RequestTier, settings: AdminSettings): number {
  return settings.tierCosts[tier] ?? 18;
}

export function isOtherSubCategory(
  sub?: Pick<SubCategoryConfig, 'id' | 'name'> | null
): boolean {
  if (!sub) return false;
  const id = sub.id?.trim() ?? '';
  const name = sub.name?.trim() ?? '';
  return (
    id === OTHER_SUB_CATEGORY_ID ||
    id.endsWith('_other') ||
    /^أخرى(?:\s|$|\()/u.test(name)
  );
}

export function findRequestSubCategory(
  categories: CategoryConfig[],
  request?: Pick<MarketplaceRequest, 'categoryId' | 'subCategoryId'> | null
): SubCategoryConfig | undefined {
  if (!request?.categoryId || !request?.subCategoryId) return undefined;
  const category = categories.find((c) => c.id === request.categoryId);
  if (!category?.subCategories?.length) return undefined;
  return category.subCategories.find((s) => s.id === request.subCategoryId);
}

export function getEffectiveBidRule(
  requestTier: RequestTier,
  settings: AdminSettings,
  category?: CategoryConfig,
  subCategory?: SubCategoryConfig
): {
  pointCost: number;
  entryPointCost: number;
  awardPointCost: number;
  requireVerified: boolean;
} {
  const pointCost =
    subCategory?.defaultPointCost && subCategory.defaultPointCost > 0
      ? Math.round(subCategory.defaultPointCost)
      : category?.defaultPointCost && category.defaultPointCost > 0
        ? Math.round(category.defaultPointCost)
        : getTierPointCost(requestTier, settings);
  const entryPointCost = Math.min(ENTRY_FEE_POINTS, Math.max(1, pointCost));
  const awardPointCost = Math.max(0, pointCost - entryPointCost);
  const requireVerified =
    Boolean(category?.requireVerifiedMerchant) ||
    (requestTier === 'tier3' && settings.requireVerifiedForTier3);
  return { pointCost, entryPointCost, awardPointCost, requireVerified };
}

export function getQuoteRefundablePoints(quote: Quote): {
  entryFee: number;
  awardPoints: number;
  totalDeducted: number;
} {
  const entryFee = quote.entryPointsSpent ?? ENTRY_FEE_POINTS;
  const awardPoints =
    typeof quote.awardPointsSpent === 'number'
      ? Math.max(0, quote.awardPointsSpent)
      : Math.max(0, quote.pointsSpent - entryFee);
  return {
    entryFee,
    awardPoints,
    totalDeducted: Math.max(quote.pointsSpent, entryFee + awardPoints),
  };
}

export function getTierLabel(tier: RequestTier): string {
  switch (tier) {
    case 'tier1':
      return 'المستوى 1 · طلب صغير';
    case 'tier2':
      return 'المستوى 2 · طلب متوسط';
    case 'tier3':
      return 'المستوى 3 · طلب كبير / جملة';
  }
}

export function classifyRequestTier(
  categoryId: string,
  answersText: string,
  notes: string
): RequestTier {
  const combined = `${categoryId} ${answersText} ${notes}`;
  if (
    /10KW|جملة|\+5000|منشأة تجارية|فاخر|غرفة نوم|مطبخ|إكساء كامل|تسليم مفتاح|أكثر من 150|متعهد إكساء|فيلا|تجهيز مطاعم|تجهيز سوبرماركت|تجهيز ورشات|معدات صناعية|تجهيز مستودعات|مواد البناء|رافعات|معدات ثقيلة/.test(
      combined
    )
  ) {
    return 'tier3';
  }
  if (
    /5KW|500 - 2000|طقم كنب|تركيب جديد|لابتوب|ليثيوم|70 - 150|شقة متوسطة|تدفئة مركزية|جبسمبورد|عزل مائي|إكساء جزئي|نقل أثاث|نقل مكاتب|تفصيل مطابخ|تفصيل غرف|سمكرة/.test(
      combined
    )
  ) {
    return 'tier2';
  }
  return 'tier1';
}

export function normalizePriceToUsd(
  price: number,
  currency: Currency,
  exchangeRateSypPerUsd: number
): number {
  if (currency === 'USD') return price;
  return exchangeRateSypPerUsd > 0 ? price / exchangeRateSypPerUsd : price;
}

export function sortQuotes(
  quotes: Quote[],
  sortBy: 'lowest_price' | 'highest_rating' | 'fastest_delivery',
  exchangeRateSypPerUsd: number
): Quote[] {
  return [...quotes].sort((a, b) => {
    if (sortBy === 'lowest_price') {
      const aUsd = normalizePriceToUsd(a.price, a.currency, exchangeRateSypPerUsd);
      const bUsd = normalizePriceToUsd(b.price, b.currency, exchangeRateSypPerUsd);
      return aUsd - bUsd;
    }
    if (sortBy === 'highest_rating') {
      return b.merchantRating - a.merchantRating || b.merchantDealsCount - a.merchantDealsCount;
    }
    return a.deliveryHours - b.deliveryHours;
  });
}

export function findLowestPriceQuoteIds(
  quotes: Quote[],
  exchangeRateSypPerUsd: number
): string[] {
  if (quotes.length === 0) return [];
  let minUsd = Infinity;
  const normalized = quotes.map((q) => {
    const usd = normalizePriceToUsd(q.price, q.currency, exchangeRateSypPerUsd);
    if (usd < minUsd) minUsd = usd;
    return { id: q.id, usd };
  });
  const epsilon = 1e-6;
  return normalized.filter((item) => Math.abs(item.usd - minUsd) <= epsilon).map((item) => item.id);
}

export function canMerchantBid(params: {
  merchant: Merchant;
  requestTier: RequestTier;
  requestStatus: string;
  currentBidsCount: number;
  maxBids: number;
  alreadyQuoted: boolean;
  settings: AdminSettings;
  category?: CategoryConfig;
  subCategory?: SubCategoryConfig;
  requestTargetMerchantId?: string;
  request?: Pick<
    MarketplaceRequest,
    'categoryId' | 'subCategoryId' | 'city' | 'district' | 'targetMerchantId'
  >;
}): {
  allowed: boolean;
  reason?: string;
  pointCost: number;
  entryPointCost: number;
  awardPointCost: number;
  lowBalanceForAwardWarning?: boolean;
} {
  const {
    merchant,
    requestTier,
    requestStatus,
    currentBidsCount,
    maxBids,
    alreadyQuoted,
    settings,
    category,
    subCategory,
    requestTargetMerchantId,
    request,
  } = params;
  const resolvedSubCategory =
    subCategory ??
    (request?.subCategoryId
      ? category?.subCategories?.find((s) => s.id === request.subCategoryId)
      : undefined);
  const rawRule = getEffectiveBidRule(requestTier, settings, category, resolvedSubCategory);
  const paymentEnabled = settings.shamCashEnabled;
  const pointCost = paymentEnabled ? rawRule.pointCost : 0;
  const entryPointCost = paymentEnabled ? rawRule.entryPointCost : 0;
  const awardPointCost = paymentEnabled ? rawRule.awardPointCost : 0;
  const requireVerified = rawRule.requireVerified;

  if (requestStatus !== 'open') {
    return {
      allowed: false,
      reason: 'تم إغلاق هذا الطلب واعتماد العرض الفائز.',
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  const effectiveTargetMerchantId = requestTargetMerchantId ?? request?.targetMerchantId;
  if (effectiveTargetMerchantId && effectiveTargetMerchantId !== merchant.id) {
    return {
      allowed: false,
      reason: 'هذا الطلب الخاص موجّه حصراً للتاجر المعلن.',
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  const isDirectForMe = Boolean(
    effectiveTargetMerchantId && effectiveTargetMerchantId === merchant.id
  );
  if (request && !isDirectForMe && !doesMerchantMatchRequestRouting(merchant, request)) {
    return {
      allowed: false,
      reason: 'هذا الطلب خارج التخصص الفرعي أو النطاق الجغرافي المسجل لحسابك.',
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  if (alreadyQuoted) {
    return {
      allowed: false,
      reason: 'لقد قدمت عرض سعر مسبقاً على هذا الطلب.',
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  if (currentBidsCount >= maxBids) {
    return {
      allowed: false,
      reason: `اكتمل الحد الأقصى للعروض (${maxBids} من ${maxBids}).`,
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  if (requireVerified && !merchant.verified) {
    return {
      allowed: false,
      reason: category?.requireVerifiedMerchant
        ? `تقديم العروض في قسم "${category.name}" متاح فقط للتجار الموثقين.`
        : 'طلبات المستوى 3 (الكبيرة/الجملة) متاحة فقط للتجار الموثقين.',
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  if (paymentEnabled && merchant.pointsBalance < entryPointCost) {
    return {
      allowed: false,
      reason: `رصيدك الحالي (${merchant.pointsBalance} نقطة) غير كافٍ. رسوم دخول المناقصة المطلوبة: ${entryPointCost} نقطة.`,
      pointCost,
      entryPointCost,
      awardPointCost,
    };
  }
  return {
    allowed: true,
    pointCost,
    entryPointCost,
    awardPointCost,
    lowBalanceForAwardWarning: paymentEnabled ? merchant.pointsBalance < pointCost : false,
  };
}

export function resolveMerchantDistricts(
  merchant: Partial<Pick<Merchant, 'city' | 'district' | 'districts'>>
): string[] {
  if (Array.isArray(merchant.districts) && merchant.districts.length > 0) {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const d of merchant.districts) {
      const clean = d.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
    if (result.length > 0) return result;
  }
  const single = merchant.district?.trim();
  return single ? [single] : [];
}

export function formatMerchantCoverageLabel(
  merchant: Pick<Merchant, 'city' | 'district' | 'districts'>,
  cityDistrictCount?: number
): string {
  const list = resolveMerchantDistricts(merchant);
  if (list.length === 0) return merchant.city;
  if (list.length === 1) return `${merchant.city} - ${list[0]}`;
  if (cityDistrictCount && list.length >= cityDistrictCount) {
    return `${merchant.city} · جميع المناطق (${list.length})`;
  }
  if (list.length <= 3) {
    return `${merchant.city} · ${list.join('، ')}`;
  }
  return `${merchant.city} · ${list.slice(0, 2).join('، ')} (+${list.length - 2} مناطق)`;
}

export function resolveAvailabilityStatus(
  item?: { availabilityStatus?: CategoryAvailabilityStatus; active?: boolean } | null
): CategoryAvailabilityStatus {
  if (!item) return 'hidden';
  if (
    item.availabilityStatus === 'active' ||
    item.availabilityStatus === 'preparing_for_customer' ||
    item.availabilityStatus === 'hidden'
  ) {
    return item.availabilityStatus;
  }
  return item.active === false ? 'hidden' : 'active';
}

export function getAvailabilityStatusLabel(status: CategoryAvailabilityStatus): string {
  switch (status) {
    case 'active':
      return 'مفعّل للجميع';
    case 'preparing_for_customer':
      return 'قيد التجهيز للزبون (متاح للتجار فقط)';
    case 'hidden':
      return 'مخفي';
  }
}

export function getCategorySubCategoriesForRole(
  category: CategoryConfig | null | undefined,
  role: 'customer' | 'merchant'
): SubCategoryConfig[] {
  if (!category?.subCategories?.length) return [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const result: SubCategoryConfig[] = [];
  for (const sub of category.subCategories) {
    const id = sub.id?.trim();
    const name = sub.name?.trim();
    const normName = name?.replace(/\s+/g, ' ').toLowerCase();
    const status = resolveAvailabilityStatus(sub);
    if (!id || !name || status === 'hidden' || seenIds.has(id) || seenNames.has(normName)) continue;
    if (role === 'customer' || role === 'merchant') {
      seenIds.add(id);
      seenNames.add(normName);
      result.push({
        id,
        name,
        active: true,
        availabilityStatus: status,
        defaultPointCost:
          typeof sub.defaultPointCost === 'number' && sub.defaultPointCost > 0
            ? Math.round(sub.defaultPointCost)
            : undefined,
      });
    }
  }
  return result;
}

export function getCategorySubCategories(
  category?: CategoryConfig | null
): SubCategoryConfig[] {
  if (!category?.subCategories?.length) return [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const result: SubCategoryConfig[] = [];
  for (const sub of category.subCategories) {
    const id = sub.id?.trim();
    const name = sub.name?.trim();
    const normName = name?.replace(/\s+/g, ' ').toLowerCase();
    const status = resolveAvailabilityStatus(sub);
    if (!id || !name || status !== 'active' || seenIds.has(id) || seenNames.has(normName)) continue;
    seenIds.add(id);
    seenNames.add(normName);
    result.push({
      id,
      name,
      active: true,
      availabilityStatus: 'active',
      defaultPointCost:
        typeof sub.defaultPointCost === 'number' && sub.defaultPointCost > 0
          ? Math.round(sub.defaultPointCost)
          : undefined,
    });
  }
  return result;
}

export function getAvailableSubCategoriesForCategories(
  categories: CategoryConfig[],
  categoryIds: string[]
): Array<{ category: CategoryConfig; subCategory: SubCategoryConfig }> {
  const allowedCatIds = new Set(categoryIds.map((id) => id.trim()).filter(Boolean));
  const result: Array<{ category: CategoryConfig; subCategory: SubCategoryConfig }> = [];
  for (const cat of categories) {
    if (!allowedCatIds.has(cat.id) || resolveAvailabilityStatus(cat) === 'hidden') continue;
    for (const sub of getCategorySubCategoriesForRole(cat, 'merchant')) {
      result.push({ category: cat, subCategory: sub });
    }
  }
  return result;
}

export function doesMerchantMatchRequestSubCategory(
  merchant: Pick<Merchant, 'categoryIds'> & Partial<Pick<Merchant, 'subCategoryIds'>>,
  request: Pick<MarketplaceRequest, 'categoryId' | 'subCategoryId'>
): boolean {
  const allowedCats = new Set(
    (merchant.categoryIds ?? []).map((id) => id.trim()).filter(Boolean)
  );
  if (!allowedCats.has(request.categoryId)) return false;

  const reqSubId = request.subCategoryId?.trim();
  if (!reqSubId || reqSubId === OTHER_SUB_CATEGORY_ID || reqSubId.endsWith('_other')) {
    return true;
  }

  // Backward-compatible for minimal synthetic merchant mocks without subCategoryIds defined
  if (merchant.subCategoryIds === undefined) {
    return true;
  }

  const allowedSubIds = new Set(
    merchant.subCategoryIds.map((id) => id.trim()).filter(Boolean)
  );
  return allowedSubIds.has(reqSubId);
}

export function doesMerchantMatchRequestRouting(
  merchant: Pick<Merchant, 'id' | 'categoryIds'> &
    Partial<Pick<Merchant, 'city' | 'district' | 'districts' | 'subCategoryIds'>>,
  request: Pick<
    MarketplaceRequest,
    'categoryId' | 'subCategoryId' | 'city' | 'district' | 'targetMerchantId'
  >
): boolean {
  if (request.targetMerchantId && request.targetMerchantId !== merchant.id) {
    return false;
  }
  if (request.targetMerchantId && request.targetMerchantId === merchant.id) {
    return true;
  }
  if (!doesMerchantMatchRequestSubCategory(merchant, request)) {
    return false;
  }
  const merchantCity = merchant.city?.trim() || '';
  if (merchantCity && request.city !== merchantCity) {
    return false;
  }
  const coveredDistricts = resolveMerchantDistricts(merchant);
  if (coveredDistricts.length > 0 && !coveredDistricts.includes(request.district)) {
    return false;
  }
  return true;
}

export type UrgentRequestFilter = 'all' | 'urgent_only';

export function getAvailableRequestsForMerchant(params: {
  requests: MarketplaceRequest[];
  merchant: Pick<Merchant, 'id' | 'categoryIds'> &
    Partial<Pick<Merchant, 'city' | 'district' | 'districts' | 'subCategoryIds' | 'banned'>>;
  bannedAccounts?: BannedAccount[];
  cityFilter?: string;
  districtFilter?: string;
  urgentFilter?: UrgentRequestFilter;
  prioritizeUrgent?: boolean;
}): MarketplaceRequest[] {
  const {
    requests,
    merchant,
    bannedAccounts = [],
    cityFilter = 'all',
    districtFilter = 'all',
    urgentFilter = 'all',
    prioritizeUrgent = false,
  } = params;

  if (merchant.banned) {
    return [];
  }

  const filtered = requests.filter((r) => {
    if (r.status !== 'open') return false;
    if (isRequestHiddenByBan(r, bannedAccounts)) return false;
    if (!doesMerchantMatchRequestRouting(merchant, r)) return false;
    if (cityFilter !== 'all' && r.city !== cityFilter) return false;
    if (districtFilter !== 'all' && r.district !== districtFilter) return false;
    if (urgentFilter === 'urgent_only' && !r.isUrgent) return false;
    return true;
  });

  if (!prioritizeUrgent) {
    return filtered;
  }

  return [...filtered].sort((a, b) => (b.isUrgent ? 1 : 0) - (a.isUrgent ? 1 : 0));
}

export function formatMoney(amount: number, currency: Currency): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US')}`;
  }
  return `${amount.toLocaleString('en-US')} ل.س`;
}

export function validatePortfolioImageFiles(
  existingCount: number,
  incomingSizes: number[]
): { valid: boolean; error?: string; allowedCount: number } {
  const remaining = Math.max(0, MAX_QUOTE_PORTFOLIO_IMAGES - existingCount);
  if (remaining === 0) {
    return {
      valid: false,
      error: `الحد الأقصى هو ${MAX_QUOTE_PORTFOLIO_IMAGES} صور من أعمالك لكل عرض سعر.`,
      allowedCount: 0,
    };
  }
  const oversized = incomingSizes.some((size) => size > MAX_PORTFOLIO_IMAGE_BYTES);
  if (oversized) {
    return {
      valid: false,
      error: 'حجم إحدى الصور يتجاوز 5 ميغابايت. يرجى اختيار صورة أصغر.',
      allowedCount: Math.min(remaining, incomingSizes.length),
    };
  }
  return {
    valid: true,
    allowedCount: Math.min(remaining, incomingSizes.length),
  };
}

export function submitQuoteToState(
  state: AppState,
  payload: {
    requestId: string;
    merchantId: string;
    price: number;
    currency: Currency;
    deliveryHours: number;
    deliveryLabel: string;
    warranty: string;
    notes: string;
    imageUrls?: string[];
  }
): { nextState: AppState; error?: string; quote?: Quote } {
  const request = state.requests.find((r) => r.id === payload.requestId);
  const merchant = state.merchants.find((m) => m.id === payload.merchantId);
  if (!request || !merchant) {
    return { nextState: state, error: 'تعذر العثور على الطلب أو حساب التاجر.' };
  }

  const merchantBanCheck = checkAccountBanStatus(
    state.bannedAccounts,
    { userId: merchant.id, phone: merchant.phone },
    state.merchants
  );
  if (merchant.banned || merchantBanCheck.banned) {
    return {
      nextState: state,
      error:
        merchantBanCheck.message ||
        'تم إيقاف حسابك وحظر رقم الهاتف لمخالفة سياسة منصة مناقصة.',
    };
  }
  if (isRequestHiddenByBan(request, state.bannedAccounts)) {
    return {
      nextState: state,
      error: 'هذا الطلب لم يعد متاحاً بسبب إيقاف حساب صاحبه لمخالفة سياسة المنصة.',
    };
  }

  const existingQuotes = state.quotes.filter((q) => q.requestId === request.id);
  const alreadyQuoted = existingQuotes.some((q) => q.merchantId === merchant.id);
  const requestCategory = state.categories.find((c) => c.id === request.categoryId);
  const requestSubCategory = findRequestSubCategory(state.categories, request);

  const check = canMerchantBid({
    merchant,
    requestTier: request.tier,
    requestStatus: request.status,
    currentBidsCount: existingQuotes.length,
    maxBids: request.maxBids,
    alreadyQuoted,
    settings: state.adminSettings,
    category: requestCategory,
    subCategory: requestSubCategory,
    requestTargetMerchantId: request.targetMerchantId,
  });

  if (!check.allowed) {
    return { nextState: state, error: check.reason };
  }

  const nowIso = new Date().toISOString();
  const paymentEnabled = state.adminSettings.shamCashEnabled;
  const entryCost = paymentEnabled ? check.entryPointCost : 0;
  const awardCost = paymentEnabled ? check.awardPointCost : 0;
  const sanitizedImages = Array.isArray(payload.imageUrls)
    ? payload.imageUrls
        .map((url) => url.trim())
        .filter((url) => url.length > 0)
        .slice(0, MAX_QUOTE_PORTFOLIO_IMAGES)
    : [];

  const newQuote: Quote = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    requestId: request.id,
    merchantId: merchant.id,
    merchantName: merchant.shopName,
    merchantAvatar: merchant.avatar,
    merchantVerified: merchant.verified,
    merchantRating: merchant.rating,
    merchantDealsCount: merchant.completedDeals,
    merchantPhone: merchant.phone,
    merchantLocation: `${merchant.city} - ${merchant.district}`,
    price: payload.price,
    currency: payload.currency,
    deliveryHours: payload.deliveryHours,
    deliveryLabel: payload.deliveryLabel,
    warranty: payload.warranty,
    notes: payload.notes,
    pointsSpent: entryCost,
    entryPointsSpent: entryCost,
    awardPointsCost: awardCost,
    awardPointsSpent: 0,
    imageUrls: sanitizedImages.length > 0 ? sanitizedImages : undefined,
    status: 'pending',
    createdAt: nowIso,
  };

  const nextMerchants =
    paymentEnabled && entryCost > 0
      ? state.merchants.map((m) =>
          m.id === merchant.id
            ? {
                ...m,
                pointsBalance: m.pointsBalance - entryCost,
                weeklyPointsSpent: m.weeklyPointsSpent + entryCost,
              }
            : m
        )
      : state.merchants;

  const nextLedger =
    paymentEnabled && entryCost > 0
      ? [
          {
            id: `led_${Date.now()}`,
            merchantId: merchant.id,
            type: 'spend' as const,
            amount: -entryCost,
            description: `رسوم دخول مناقصة (${entryCost} نقطة - غير مستردة) على طلب: ${request.title}`,
            createdAt: nowIso,
          },
          ...state.walletLedger,
        ]
      : state.walletLedger;

  return {
    quote: newQuote,
    nextState: {
      ...state,
      merchants: nextMerchants,
      quotes: [newQuote, ...state.quotes],
      walletLedger: nextLedger,
    },
  };
}

export function acceptOfferWithValidationInState(
  state: AppState,
  requestId: string,
  quoteId: string,
  nowIso: string = new Date().toISOString()
): { nextState: AppState; error?: string; awardPointsCharged: number } {
  const request = state.requests.find((r) => r.id === requestId);
  const quote = state.quotes.find((q) => q.id === quoteId && q.requestId === requestId);
  if (!request || !quote) {
    return { nextState: state, error: 'تعذر العثور على الطلب أو العرض المحدد.', awardPointsCharged: 0 };
  }
  if (request.status !== 'open') {
    return { nextState: state, error: 'هذا الطلب لم يعد مفتوحاً للاعتماد.', awardPointsCharged: 0 };
  }
  if (isQuoteHiddenByBan(quote, state.bannedAccounts, state.merchants)) {
    return {
      nextState: state,
      error: 'لا يمكن اعتماد عرض من حساب تم إيقافه لمخالفة سياسة المنصة.',
      awardPointsCharged: 0,
    };
  }

  const merchant = state.merchants.find((m) => m.id === quote.merchantId);
  const requestCategory = state.categories.find((c) => c.id === request.categoryId);
  const requestSubCategory = findRequestSubCategory(state.categories, request);
  const fallbackRule = getEffectiveBidRule(
    request.tier,
    state.adminSettings,
    requestCategory,
    requestSubCategory
  );
  const paymentEnabled = state.adminSettings.shamCashEnabled;
  const entryPaid = quote.entryPointsSpent ?? (paymentEnabled ? ENTRY_FEE_POINTS : 0);
  const expectedAwardCost = paymentEnabled
    ? typeof quote.awardPointsCost === 'number'
      ? Math.max(0, quote.awardPointsCost)
      : fallbackRule.awardPointCost
    : 0;
  const alreadyChargedAward = quote.awardPointsSpent ?? 0;
  const awardToCharge = paymentEnabled
    ? alreadyChargedAward > 0
      ? 0
      : expectedAwardCost
    : 0;

  if (paymentEnabled && merchant && awardToCharge > 0 && merchant.pointsBalance < awardToCharge) {
    return {
      nextState: state,
      error: `رصيد نقاط التاجر غير كافٍ حالياً لإتمام خصم نقاط الاعتماد (${awardToCharge} نقطة). يرجى إعلام التاجر بشحن محفظته أو اختيار عرض آخر.`,
      awardPointsCharged: 0,
    };
  }

  const finalAwardSpent = alreadyChargedAward > 0 ? alreadyChargedAward : awardToCharge;
  const nextLedger =
    awardToCharge > 0
      ? [
          {
            id: `led_awd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            merchantId: quote.merchantId,
            type: 'spend' as const,
            amount: -awardToCharge,
            description: `خصم نقاط اعتماد العرض (${awardToCharge} نقطة) على طلب: ${request.title}`,
            createdAt: nowIso,
          },
          ...state.walletLedger,
        ]
      : state.walletLedger;

  const nextState: AppState = {
    ...state,
    requests: state.requests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: 'awarded',
            openedByCustomer: true,
            awardedQuoteId: quoteId,
            awardedAt: nowIso,
            customerInteractedAfterAward: false,
          }
        : r
    ),
    quotes: state.quotes.map((q) => {
      if (q.requestId !== requestId) return q;
      if (q.id !== quoteId) {
        return { ...q, status: 'rejected' };
      }
      return {
        ...q,
        status: 'accepted',
        entryPointsSpent: entryPaid,
        awardPointsCost: expectedAwardCost,
        awardPointsSpent: finalAwardSpent,
        pointsSpent: entryPaid + finalAwardSpent,
      };
    }),
    merchants: state.merchants.map((m) =>
      m.id === quote.merchantId
        ? {
            ...m,
            pointsBalance: Math.max(0, m.pointsBalance - awardToCharge),
            weeklyPointsSpent: m.weeklyPointsSpent + awardToCharge,
            completedDeals: m.completedDeals + 1,
          }
        : m
    ),
    walletLedger: nextLedger,
  };

  return { nextState, awardPointsCharged: awardToCharge };
}

export function acceptOfferInState(
  state: AppState,
  requestId: string,
  quoteId: string,
  nowIso: string = new Date().toISOString()
): AppState {
  const request = state.requests.find((r) => r.id === requestId);
  const quote = state.quotes.find((q) => q.id === quoteId && q.requestId === requestId);
  if (!request || !quote) return state;

  const validated = acceptOfferWithValidationInState(state, requestId, quoteId, nowIso);
  if (!validated.error) {
    return validated.nextState;
  }

  // Fallback deduction clamped at 0 if called without pre-validation
  const requestCategory = state.categories.find((c) => c.id === request.categoryId);
  const requestSubCategory = findRequestSubCategory(state.categories, request);
  const fallbackRule = getEffectiveBidRule(
    request.tier,
    state.adminSettings,
    requestCategory,
    requestSubCategory
  );
  const entryPaid = quote.entryPointsSpent ?? ENTRY_FEE_POINTS;
  const expectedAwardCost =
    typeof quote.awardPointsCost === 'number'
      ? Math.max(0, quote.awardPointsCost)
      : fallbackRule.awardPointCost;
  const merchant = state.merchants.find((m) => m.id === quote.merchantId);
  const actualCharged = merchant ? Math.min(merchant.pointsBalance, expectedAwardCost) : expectedAwardCost;

  return {
    ...state,
    requests: state.requests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: 'awarded',
            openedByCustomer: true,
            awardedQuoteId: quoteId,
            awardedAt: nowIso,
            customerInteractedAfterAward: false,
          }
        : r
    ),
    quotes: state.quotes.map((q) =>
      q.requestId !== requestId
        ? q
        : q.id === quoteId
          ? {
              ...q,
              status: 'accepted',
              entryPointsSpent: entryPaid,
              awardPointsCost: expectedAwardCost,
              awardPointsSpent: actualCharged,
              pointsSpent: entryPaid + actualCharged,
            }
          : { ...q, status: 'rejected' }
    ),
    merchants: state.merchants.map((m) =>
      m.id === quote.merchantId
        ? {
            ...m,
            pointsBalance: Math.max(0, m.pointsBalance - actualCharged),
            weeklyPointsSpent: m.weeklyPointsSpent + actualCharged,
            completedDeals: m.completedDeals + 1,
          }
        : m
    ),
    walletLedger:
      actualCharged > 0
        ? [
            {
              id: `led_awd_${Date.now()}`,
              merchantId: quote.merchantId,
              type: 'spend' as const,
              amount: -actualCharged,
              description: `خصم نقاط اعتماد العرض (${actualCharged} نقطة) على طلب: ${request.title}`,
              createdAt: nowIso,
            },
            ...state.walletLedger,
          ]
        : state.walletLedger,
  };
}

export function markCustomerPostAwardInteractionInState(
  state: AppState,
  requestId: string
): AppState {
  const target = state.requests.find((r) => r.id === requestId);
  if (!target) return state;
  const needsAwardFlag = target.status === 'awarded' && !target.customerInteractedAfterAward;
  const needsOpenFlag = !target.openedByCustomer;
  if (!needsAwardFlag && !needsOpenFlag) return state;

  return {
    ...state,
    requests: state.requests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            openedByCustomer: true,
            customerInteractedAfterAward:
              r.status === 'awarded' ? true : r.customerInteractedAfterAward,
          }
        : r
    ),
  };
}

export function approveTopUpInState(
  state: AppState,
  topUpId: string,
  approve: boolean
): AppState {
  const target = state.topUpRequests.find((t) => t.id === topUpId);
  if (!target || target.status !== 'pending') return state;

  const nowIso = new Date().toISOString();
  const pkg: PointPackage | undefined = state.pointPackages.find(
    (p) => p.id === target.packageId
  );

  const nextTopUps = state.topUpRequests.map((t) =>
    t.id === topUpId
      ? { ...t, status: approve ? ('approved' as const) : ('rejected' as const) }
      : t
  );

  const normalizedRef = target.transactionRef.trim().toLowerCase();
  const nextPaymentTransactions = state.paymentTransactions.map((tx) =>
    tx.providerTransactionId.trim().toLowerCase() === normalizedRef && tx.status === 'pending'
      ? {
          ...tx,
          status: approve ? ('completed' as const) : ('rejected' as const),
          rawResponse: {
            ...tx.rawResponse,
            reviewed_at: nowIso,
            review_decision: approve ? 'completed' : 'rejected',
          },
        }
      : tx
  );

  if (!approve) {
    return {
      ...state,
      topUpRequests: nextTopUps,
      paymentTransactions: nextPaymentTransactions,
    };
  }

  const nextMerchants = state.merchants.map((m) =>
    m.id === target.merchantId
      ? {
          ...m,
          pointsBalance: m.pointsBalance + target.points,
          verified: pkg?.grantsVerifiedBadge ? true : m.verified,
          verificationStatus: pkg?.grantsVerifiedBadge ? 'verified' : m.verificationStatus,
        }
      : m
  );

  const nextLedger = [
    {
      id: `led_${Date.now()}`,
      merchantId: target.merchantId,
      type: 'topup' as const,
      amount: target.points,
      description: `شحن رصيد (${target.packageName}) · حوّالة #${target.transactionRef}`,
      createdAt: nowIso,
    },
    ...state.walletLedger,
  ];

  return evaluateMerchantReferralsInState(
    {
      ...state,
      topUpRequests: nextTopUps,
      paymentTransactions: nextPaymentTransactions,
      merchants: nextMerchants,
      walletLedger: nextLedger,
    },
    nowIso
  );
}

export function refundUnopenedRequestInState(
  state: AppState,
  requestId: string,
  options?: {
    mode?: 'auto_24h' | 'admin_manual';
    nowIso?: string;
  }
): AppState {
  const request = state.requests.find((r) => r.id === requestId);
  if (!request || request.status === 'expired' || request.refundStatus === 'approved') {
    return state;
  }

  const mode =
    options?.mode ??
    (request.refundStatus === 'pending_review' || request.status === 'awarded'
      ? 'admin_manual'
      : 'auto_24h');

  const isEligible =
    mode === 'admin_manual'
      ? true
      : request.refundStatus === 'pending_review' ||
        (request.status === 'awarded' && !request.customerInteractedAfterAward) ||
        (request.status === 'open' && (!request.openedByCustomer || Boolean(request.isDirectAdRequest)));

  if (!isEligible) {
    return state;
  }

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const affectedQuotes = state.quotes.filter((q) => q.requestId === requestId);

  const refundsByMerchant = new Map<string, number>();
  for (const q of affectedQuotes) {
    const { awardPoints } = getQuoteRefundablePoints(q);
    if (awardPoints > 0) {
      refundsByMerchant.set(
        q.merchantId,
        (refundsByMerchant.get(q.merchantId) ?? 0) + awardPoints
      );
    } else if (!refundsByMerchant.has(q.merchantId)) {
      refundsByMerchant.set(q.merchantId, 0);
    }
  }

  const nextMerchants = state.merchants.map((m) => {
    const refund = refundsByMerchant.get(m.id) ?? 0;
    return refund > 0 ? { ...m, pointsBalance: m.pointsBalance + refund } : m;
  });

  const newLedgerEntries = Array.from(refundsByMerchant.entries())
    .filter(([, amount]) => amount > 0)
    .map(([merchantId, amount]) => ({
      id: `led_ref_${Date.now()}_${merchantId}_${Math.random().toString(36).slice(2, 5)}`,
      merchantId,
      type: 'refund' as const,
      amount,
      description:
        mode === 'auto_24h'
          ? `استرداد تلقائي لنقاط الاعتماد (24 ساعة بدون تفاعل الزبون - مع إبقاء 1 نقطة دخول): ${request.title}`
          : `استرداد استثنائي لنقاط الاعتماد بعد تدخل الإدارة (مع إبقاء 1 نقطة رسوم الدخول): ${request.title}`,
      createdAt: nowIso,
    }));

  const newNotifications: MerchantNotification[] = Array.from(
    refundsByMerchant.entries()
  )
    .filter(([, amount]) => amount > 0 || mode === 'auto_24h')
    .map(([merchantId, amount]) => ({
      id: `mnot_${Date.now()}_${merchantId}_${Math.random().toString(36).slice(2, 5)}`,
      merchantId,
      requestId: request.id,
      type: mode === 'auto_24h' ? ('auto_refund_24h' as const) : ('manual_refund_approved' as const),
      title:
        mode === 'auto_24h'
          ? 'إغلاق تلقائي وإرجاع نقاط الاعتماد (24 ساعة)'
          : 'استرداد استثنائي لنقاط الاعتماد من الإدارة',
      message:
        mode === 'auto_24h'
          ? amount > 0
            ? `تم إغلاق الطلب "${request.title}" تلقائياً لعدم فتح/تفاعل الزبون خلال 24 ساعة، وإرجاع ${amount} نقطة اعتماد إلى رصيدك (تبقى 1 نقطة الدخول ثابتة).`
            : `تم إغلاق الطلب "${request.title}" تلقائياً لعدم تفاعل الزبون خلال 24 ساعة (تبقى 1 نقطة الدخول غير مستردة).`
          : `قررت الإدارة إرجاع ${amount} نقطة اعتماد للطلب "${request.title}" كحالة استثنائية (مع بقاء 1 نقطة الدخول غير مستردة).`,
      refundedPoints: amount,
      read: false,
      createdAt: nowIso,
    }));

  return {
    ...state,
    requests: state.requests.map((r) =>
      r.id === requestId
        ? { ...r, status: 'expired', refundStatus: 'approved' as const }
        : r
    ),
    merchants: nextMerchants,
    walletLedger: [...newLedgerEntries, ...state.walletLedger],
    merchantNotifications: [...newNotifications, ...state.merchantNotifications],
  };
}

export function sweepUnopened24hRefundsInState(
  state: AppState,
  nowMs: number = Date.now()
): { nextState: AppState; refundedCount: number } {
  const cutoffMs = 24 * 3600 * 1000;
  const nowIso = new Date(nowMs).toISOString();
  let working = state;
  let refundedCount = 0;

  for (const req of state.requests) {
    if (req.status === 'expired' || req.refundStatus === 'approved' || req.refundStatus === 'rejected') {
      continue;
    }

    const reqQuotes = working.quotes.filter((q) => q.requestId === req.id);
    if (reqQuotes.length === 0) continue;

    // 1. Awarded deal where customer never opened/interacted within 24h after awarding
    if (req.status === 'awarded' && !req.customerInteractedAfterAward) {
      const refTimeMs = Date.parse(req.awardedAt ?? req.createdAt);
      if (Number.isFinite(refTimeMs) && nowMs - refTimeMs >= cutoffMs) {
        const next = refundUnopenedRequestInState(working, req.id, {
          mode: 'auto_24h',
          nowIso,
        });
        if (next !== working) {
          working = next;
          refundedCount += 1;
        }
      }
      continue;
    }

    // 2. Direct sponsored-ad request sent by customer, responded to by merchant, unopened by customer for 24h
    if (req.status === 'open' && req.isDirectAdRequest && !req.openedByCustomer) {
      const latestQuoteTs = Math.max(
        ...reqQuotes.map((q) => Date.parse(q.createdAt)).filter(Number.isFinite)
      );
      const refTimeMs = Number.isFinite(latestQuoteTs) ? latestQuoteTs : Date.parse(req.createdAt);
      if (Number.isFinite(refTimeMs) && nowMs - refTimeMs >= cutoffMs) {
        const next = refundUnopenedRequestInState(working, req.id, {
          mode: 'auto_24h',
          nowIso,
        });
        if (next !== working) {
          working = next;
          refundedCount += 1;
        }
      }
    }
  }

  return { nextState: working, refundedCount };
}

export function rejectRefundRequestInState(
  state: AppState,
  requestId: string
): AppState {
  const request = state.requests.find((r) => r.id === requestId);
  if (!request || request.refundStatus === 'rejected' || request.refundStatus === 'approved') {
    return state;
  }
  const canReject =
    request.refundStatus === 'pending_review' ||
    (request.status === 'open' && !request.openedByCustomer) ||
    (request.status === 'awarded' && !request.customerInteractedAfterAward);
  if (!canReject) {
    return state;
  }

  const nowIso = new Date().toISOString();
  const targetMerchantId =
    request.refundRequestedByMerchantId ??
    state.quotes.find(
      (q) => q.requestId === request.id && (q.id === request.awardedQuoteId || q.status === 'accepted')
    )?.merchantId;

  const extraNotif: MerchantNotification[] =
    request.refundStatus === 'pending_review' && targetMerchantId
      ? [
          {
            id: `mnot_rej_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            merchantId: targetMerchantId,
            requestId: request.id,
            type: 'manual_refund_rejected',
            title: 'نتيجة مراجعة طلب استرداد النقاط',
            message: `تمت مراجعة طلب استرداد النقاط على الطلب "${request.title}" من قبل الإدارة وتقرر عدم استيفائه لشروط الاسترداد.`,
            refundedPoints: 0,
            read: false,
            createdAt: nowIso,
          },
        ]
      : [];

  return {
    ...state,
    requests: state.requests.map((r) =>
      r.id === requestId ? { ...r, refundStatus: 'rejected' as const } : r
    ),
    merchantNotifications: [...extraNotif, ...state.merchantNotifications],
  };
}

export function dismissMerchantNotificationInState(
  state: AppState,
  notificationId: string
): AppState {
  return {
    ...state,
    merchantNotifications: state.merchantNotifications.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n
    ),
  };
}

export function resolveBannerTargetMerchant(
  banner: AdBanner,
  merchants: Pick<Merchant, 'id' | 'shopName' | 'verified' | 'city' | 'categoryIds'>[]
): Pick<Merchant, 'id' | 'shopName' | 'verified' | 'city' | 'categoryIds'> | undefined {
  if (banner.merchantId) {
    const byId = merchants.find((m) => m.id === banner.merchantId);
    if (byId) return byId;
  }
  if (banner.merchantName) {
    const normalized = banner.merchantName.trim().toLowerCase();
    const byName = merchants.find((m) => m.shopName.trim().toLowerCase() === normalized);
    if (byName) return byName;
  }
  return undefined;
}

export function resolveMerchantPrimaryCategory(
  banner: AdBanner,
  merchants: Pick<Merchant, 'id' | 'shopName' | 'verified' | 'city' | 'categoryIds'>[],
  categories: CategoryConfig[]
): CategoryConfig | undefined {
  const matchedMerchant = resolveBannerTargetMerchant(banner, merchants);
  if (matchedMerchant && matchedMerchant.categoryIds.length > 0) {
    for (const cid of matchedMerchant.categoryIds) {
      const activeMatch = categories.find((c) => c.id === cid && c.active);
      if (activeMatch) return activeMatch;
    }
    for (const cid of matchedMerchant.categoryIds) {
      const anyMatch = categories.find((c) => c.id === cid);
      if (anyMatch) return anyMatch;
    }
  }
  return categories.find((c) => c.active) ?? categories[0];
}

export function createDirectAdRequestPayload(params: {
  banner: AdBanner;
  customerId: string;
  customerName: string;
  customerPhone: string;
  category: CategoryConfig;
  city: string;
  district: string;
  title: string;
  notes: string;
  targetMerchantId?: string;
  targetMerchantName?: string;
  nowMs?: number;
}): MarketplaceRequest {
  const nowMs = params.nowMs ?? Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + 24 * 3600 * 1000).toISOString();
  const cleanTitle = params.title.trim() || `طلب تسعيرة خاص: ${params.banner.title}`;
  const cleanNotes =
    params.notes.trim() || 'يرجى تزويدي بسعر ومواصفات هذا العرض وتفاصيل الكفالة.';
  const merchantDisplayName =
    params.targetMerchantName?.trim() || params.banner.merchantName?.trim() || 'التاجر المعلن';

  return {
    id: `req_ad_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    customerId: params.customerId,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    categoryId: params.category.id,
    categoryName: params.category.name,
    city: params.city,
    district: params.district,
    title: cleanTitle,
    notes: cleanNotes,
    answers: [
      {
        questionId: 'direct_ad_source',
        questionLabel: 'مصدر الطلب',
        answer: `طلب تسعيرة خاص من الإعلان الممول (${merchantDisplayName})`,
      },
    ],
    tier: params.category.defaultTier,
    durationHours: 24,
    maxBids: 1,
    status: 'open',
    openedByCustomer: false,
    attachmentsCount: 0,
    isDirectAdRequest: true,
    targetMerchantId: params.targetMerchantId ?? params.banner.merchantId,
    targetMerchantName: merchantDisplayName,
    sourceAdId: params.banner.id,
    sourceAdTitle: params.banner.title,
    createdAt,
    expiresAt,
  };
}

export function getPendingDirectAdRequestsForMerchant(
  requests: MarketplaceRequest[],
  quotes: Quote[],
  merchantId: string
): MarketplaceRequest[] {
  const quotedRequestIds = new Set(
    quotes.filter((q) => q.merchantId === merchantId).map((q) => q.requestId)
  );
  return requests.filter(
    (r) =>
      r.status === 'open' &&
      Boolean(r.isDirectAdRequest) &&
      r.targetMerchantId === merchantId &&
      !quotedRequestIds.has(r.id)
  );
}

export function isAdBannerExpired(
  expiresAt: string | undefined,
  nowMs = Date.now()
): boolean {
  if (!expiresAt) return false;
  const trimmed = expiresAt.trim();
  if (!trimmed) return false;
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T23:59:59.999Z`
    : trimmed;
  const expMs = new Date(isoCandidate).getTime();
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs;
}

export function getActiveBannersForRole(
  banners: AdBanner[],
  role: 'customer' | 'merchant',
  dismissedIds: string[] = [],
  nowMs = Date.now()
): AdBanner[] {
  const targetForRole = role === 'customer' ? 'customers' : 'merchants';
  return banners.filter(
    (ad) =>
      ad.active &&
      !ad.cancelled &&
      ad.placement !== 'hero' &&
      !dismissedIds.includes(ad.id) &&
      (ad.targetAudience === 'all' || ad.targetAudience === targetForRole) &&
      !isAdBannerExpired(ad.expiresAt, nowMs)
  );
}

export function getActiveHeroBanners(
  banners: AdBanner[],
  nowMs = Date.now()
): AdBanner[] {
  return banners.filter(
    (ad) =>
      ad.active &&
      !ad.cancelled &&
      (ad.targetAudience === 'customers' || ad.targetAudience === 'all') &&
      (ad.placement === 'hero' || ad.placement === 'both' || Boolean(ad.merchantAdId)) &&
      !isAdBannerExpired(ad.expiresAt, nowMs)
  );
}

export function toggleAdBannerActiveInState(
  state: AppState,
  adId: string
): AppState {
  const target = state.adBanners.find((ad) => ad.id === adId);
  if (!target) return state;
  const nextActive = !target.active;

  return {
    ...state,
    adBanners: state.adBanners.map((ad) =>
      ad.id === adId
        ? {
            ...ad,
            active: nextActive,
            cancelled: nextActive ? false : ad.cancelled,
          }
        : ad
    ),
    merchantAdBookings: target.merchantAdId
      ? state.merchantAdBookings.map((b) =>
          b.id === target.merchantAdId
            ? {
                ...b,
                status: nextActive
                  ? isAdBannerExpired(target.expiresAt)
                    ? ('expired' as const)
                    : ('live' as const)
                  : b.status,
              }
            : b
        )
      : state.merchantAdBookings,
  };
}

export function cancelAdBannerInState(
  state: AppState,
  adId: string
): AppState {
  const target = state.adBanners.find((ad) => ad.id === adId);
  if (!target) return state;

  return {
    ...state,
    adBanners: state.adBanners.map((ad) =>
      ad.id === adId ? { ...ad, active: false, cancelled: true } : ad
    ),
  };
}

export function createSupportTicketInState(
  state: AppState,
  payload: {
    senderRole: 'customer' | 'merchant';
    senderId: string;
    senderName: string;
    senderPhone: string;
    city: string;
    type: SupportTicketType;
    subject: string;
    message: string;
  }
): AppState {
  const ticket: SupportTicket = {
    id: `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    senderRole: payload.senderRole,
    senderId: payload.senderId,
    senderName: payload.senderName,
    senderPhone: payload.senderPhone,
    city: payload.city,
    type: payload.type,
    subject: payload.subject.trim(),
    message: payload.message.trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
  };

  return {
    ...state,
    supportTickets: [ticket, ...state.supportTickets],
  };
}

export function resolveSupportTicketInState(
  state: AppState,
  ticketId: string,
  adminReply?: string
): AppState {
  const nowIso = new Date().toISOString();
  return {
    ...state,
    supportTickets: state.supportTickets.map((t) =>
      t.id === ticketId
        ? {
            ...t,
            status: 'resolved' as const,
            adminReply: adminReply?.trim() || t.adminReply || 'تمت معالجة رسالتك من قبل فريق الإدارة.',
            resolvedAt: nowIso,
          }
        : t
    ),
  };
}

export function formatRemainingCountdown(expiresAtIso: string, nowMs = Date.now()): string {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return 'منتهي';
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `متبقي ${days} يوم و ${remHours} ساعة`;
  }
  if (hours > 0) {
    return `متبقي ${hours} ساعة و ${minutes} دقيقة`;
  }
  return `متبقي ${Math.max(1, minutes)} دقيقة`;
}

export type DeliveryUnit = 'hours' | 'days' | 'weeks' | 'months';

const DELIVERY_UNIT_MULTIPLIERS: Record<DeliveryUnit, number> = {
  hours: 1,
  days: 24,
  weeks: 24 * 7,
  months: 24 * 30,
};

function formatArabicUnitCount(value: number, unit: DeliveryUnit): string {
  if (unit === 'hours') {
    if (value === 1) return 'ساعة واحدة';
    if (value === 2) return 'ساعتان';
    if (value <= 10) return `${value} ساعات`;
    return `${value} ساعة`;
  }
  if (unit === 'days') {
    if (value === 1) return 'يوم واحد';
    if (value === 2) return 'يومان';
    if (value <= 10) return `${value} أيام`;
    return `${value} يوماً`;
  }
  if (unit === 'weeks') {
    if (value === 1) return 'أسبوع واحد';
    if (value === 2) return 'أسبوعان';
    if (value <= 10) return `${value} أسابيع`;
    return `${value} أسبوعاً`;
  }
  if (value === 1) return 'شهر واحد';
  if (value === 2) return 'شهران';
  if (value <= 10) return `${value} أشهر`;
  return `${value} شهراً`;
}

export function computeCustomDelivery(
  rawValue: number,
  unit: DeliveryUnit,
  customNote?: string
): { deliveryHours: number; deliveryLabel: string } {
  const safeValue = Number.isFinite(rawValue) && rawValue >= 1 ? Math.round(rawValue) : 1;
  const deliveryHours = safeValue * DELIVERY_UNIT_MULTIPLIERS[unit];
  const basePhrase = `خلال ${formatArabicUnitCount(safeValue, unit)}`;
  const trimmedNote = customNote?.trim() ?? '';

  if (!trimmedNote) {
    return { deliveryHours, deliveryLabel: basePhrase };
  }

  if (/^(?:خلال|وقت|مرن|حسب|خارج)/.test(trimmedNote)) {
    return { deliveryHours, deliveryLabel: trimmedNote };
  }

  return { deliveryHours, deliveryLabel: `${basePhrase} (${trimmedNote})` };
}

export function parseDeliveryHoursToCustom(hours: number): {
  value: number;
  unit: DeliveryUnit;
} {
  const safeHours = Number.isFinite(hours) && hours >= 1 ? Math.round(hours) : 24;
  if (safeHours >= 720 && safeHours % 720 === 0) {
    return { value: safeHours / 720, unit: 'months' };
  }
  if (safeHours >= 168 && safeHours % 168 === 0) {
    return { value: safeHours / 168, unit: 'weeks' };
  }
  if (safeHours >= 24 && safeHours % 24 === 0) {
    return { value: safeHours / 24, unit: 'days' };
  }
  return { value: safeHours, unit: 'hours' };
}

export function resolvePackageAmounts(
  rawPriceAmount: number,
  currency: Currency,
  exchangeRateSypPerUsd: number
): { priceUsd: number; priceSyp: number; primaryCurrency: Currency } {
  const safeRate = exchangeRateSypPerUsd > 0 ? exchangeRateSypPerUsd : 14000;
  const safeAmount = Number.isFinite(rawPriceAmount) && rawPriceAmount > 0 ? rawPriceAmount : 1;

  if (currency === 'SYP') {
    const priceSyp = Math.round(safeAmount);
    const priceUsd = Number((priceSyp / safeRate).toFixed(2));
    return { priceUsd, priceSyp, primaryCurrency: 'SYP' };
  }

  const priceUsd = Number(safeAmount.toFixed(2));
  const priceSyp = Math.round(priceUsd * safeRate);
  return { priceUsd, priceSyp, primaryCurrency: 'USD' };
}

export function getPackageDisplayAmounts(pkg: PointPackage): {
  primaryCurrency: Currency;
  primaryAmount: number;
  primaryFormatted: string;
  secondaryFormatted: string;
  transferSummary: string;
} {
  const primaryCurrency: Currency = pkg.primaryCurrency ?? 'USD';
  if (primaryCurrency === 'SYP') {
    const primaryFormatted = `${pkg.priceSyp.toLocaleString('en-US')} ل.س`;
    const secondaryFormatted = `≈ $${pkg.priceUsd.toLocaleString('en-US')}`;
    return {
      primaryCurrency,
      primaryAmount: pkg.priceSyp,
      primaryFormatted,
      secondaryFormatted,
      transferSummary: `${primaryFormatted} (${secondaryFormatted})`,
    };
  }

  const primaryFormatted = `$${pkg.priceUsd.toLocaleString('en-US')}`;
  const secondaryFormatted = `${pkg.priceSyp.toLocaleString('en-US')} ل.س`;
  return {
    primaryCurrency,
    primaryAmount: pkg.priceUsd,
    primaryFormatted,
    secondaryFormatted,
    transferSummary: `${primaryFormatted} (${secondaryFormatted})`,
  };
}

export function getActivePointPackages(packages: PointPackage[]): PointPackage[] {
  return packages.filter((pkg) => pkg.active !== false);
}

export function savePointPackagesInState(
  state: AppState,
  nextPackages: PointPackage[]
): AppState {
  return {
    ...state,
    pointPackages: nextPackages.map((pkg) => ({
      ...pkg,
      active: pkg.active !== false,
      primaryCurrency: pkg.primaryCurrency ?? 'USD',
    })),
  };
}

export const MAX_AD_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_AD_VIDEO_BYTES = 15 * 1024 * 1024;

export function validateAdImageFileSize(fileSizeBytes: number): {
  valid: boolean;
  error?: string;
} {
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { valid: false, error: 'تعذر قراءة حجم الصورة المختارة.' };
  }
  if (fileSizeBytes > MAX_AD_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'حجم الصورة يتجاوز الحد الأقصى المسموح (2 ميجابايت). يرجى اختيار صورة أصغر.',
    };
  }
  return { valid: true };
}

export function isLikelyVideoUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:video\//i.test(trimmed)) return true;
  if (/^blob:/i.test(trimmed)) return true;
  return /\.(mp4|webm|mov|m4v|ogg)(?:[?#].*)?$/i.test(trimmed);
}

export function isValidAdVideoUrlInput(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:video\//i.test(trimmed) || /^blob:/i.test(trimmed)) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateAdVideoFile(file: {
  size: number;
  type?: string;
  name?: string;
}): { valid: boolean; error?: string } {
  const mime = (file.type ?? '').toLowerCase();
  const name = (file.name ?? '').toLowerCase();
  const isVideoMime = mime.startsWith('video/');
  const isVideoExt = /\.(mp4|webm|mov|m4v|ogg)$/i.test(name);
  if (!isVideoMime && !isVideoExt) {
    return {
      valid: false,
      error: 'يرجى اختيار ملف فيديو صالح بصيغة MP4 أو WebM.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'تعذر قراءة حجم ملف الفيديو المختار.' };
  }
  if (file.size > MAX_AD_VIDEO_BYTES) {
    return {
      valid: false,
      error: 'حجم الفيديو يتجاوز الحد الأقصى المسموح (15 ميجابايت). يرجى اختيار فيديو أصغر أو استخدام رابط مباشر.',
    };
  }
  return { valid: true };
}

export function resolveAdBannerMedia(banner: {
  mediaType?: 'image' | 'video';
  videoUrl?: string;
  imageUrl?: string;
}): { mediaType: 'image' | 'video'; mediaUrl: string; posterImageUrl?: string } {
  const cleanVideoUrl = (banner.videoUrl ?? '').trim();
  const cleanImageUrl = (banner.imageUrl ?? '').trim();

  if (banner.mediaType === 'video') {
    const resolvedVideo = cleanVideoUrl || cleanImageUrl;
    if (resolvedVideo) {
      return {
        mediaType: 'video',
        mediaUrl: resolvedVideo,
        posterImageUrl:
          cleanImageUrl && cleanImageUrl !== resolvedVideo && !isLikelyVideoUrl(cleanImageUrl)
            ? cleanImageUrl
            : undefined,
      };
    }
  }

  if (cleanVideoUrl) {
    return {
      mediaType: 'video',
      mediaUrl: cleanVideoUrl,
      posterImageUrl:
        cleanImageUrl && !isLikelyVideoUrl(cleanImageUrl) ? cleanImageUrl : undefined,
    };
  }

  if (isLikelyVideoUrl(cleanImageUrl)) {
    return {
      mediaType: 'video',
      mediaUrl: cleanImageUrl,
    };
  }

  return {
    mediaType: 'image',
    mediaUrl: cleanImageUrl,
  };
}

export function createMerchantAdBookingInState(
  state: AppState,
  payload: {
    merchantId: string;
    tier: AdPricingTier;
    transactionRef: string;
    receiptNote?: string;
  }
): AppState {
  const merchant = state.merchants.find((m) => m.id === payload.merchantId);
  if (!merchant) return state;

  const booking: MerchantAdBooking = {
    id: `mad_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    merchantId: merchant.id,
    merchantName: merchant.shopName,
    merchantPhone: merchant.phone,
    tierId: payload.tier.id,
    tierName: payload.tier.name,
    durationDays: payload.tier.durationDays,
    priceAmount: payload.tier.priceAmount,
    currency: payload.tier.currency,
    targetAudience: payload.tier.targetAudience,
    transactionRef: payload.transactionRef.trim(),
    receiptNote: payload.receiptNote?.trim() || undefined,
    status: 'pending_payment',
    createdAt: new Date().toISOString(),
  };

  return {
    ...state,
    merchantAdBookings: [booking, ...state.merchantAdBookings],
  };
}

export function confirmMerchantAdPaymentInState(
  state: AppState,
  bookingId: string
): AppState {
  const nowIso = new Date().toISOString();
  return {
    ...state,
    merchantAdBookings: state.merchantAdBookings.map((b) =>
      b.id === bookingId && b.status === 'pending_payment'
        ? {
            ...b,
            status: 'awaiting_creative' as const,
            merchantNotified: true,
            paidConfirmedAt: nowIso,
          }
        : b
    ),
  };
}

export function submitMerchantAdCreativeInState(
  state: AppState,
  bookingId: string,
  creative: {
    adTitle: string;
    adDescription: string;
    adImageDataUrl: string;
    adActionLabel?: string;
  }
): AppState {
  return {
    ...state,
    merchantAdBookings: state.merchantAdBookings.map((b) =>
      b.id === bookingId && b.status === 'awaiting_creative'
        ? {
            ...b,
            status: 'pending_review' as const,
            adTitle: creative.adTitle.trim(),
            adDescription: creative.adDescription.trim(),
            adImageDataUrl: creative.adImageDataUrl,
            adActionLabel: creative.adActionLabel?.trim() || undefined,
            merchantNotified: false,
          }
        : b
    ),
  };
}

export function publishMerchantAdInState(
  state: AppState,
  bookingId: string,
  nowMs = Date.now()
): AppState {
  const booking = state.merchantAdBookings.find((b) => b.id === bookingId);
  if (!booking || !booking.adTitle || !booking.adDescription) return state;

  const publishedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(
    nowMs + Math.max(1, booking.durationDays) * 24 * 3600 * 1000
  ).toISOString();
  const bannerId = `ad_merch_${booking.id}`;

  const newBanner: AdBanner = {
    id: bannerId,
    title: booking.adTitle,
    description: booking.adDescription,
    imageUrl: booking.adImageDataUrl ?? '',
    targetAudience: booking.targetAudience,
    placement: booking.targetAudience === 'merchants' ? 'top_strip' : 'both',
    merchantId: booking.merchantId,
    merchantName: booking.merchantName,
    active: true,
    cancelled: false,
    actionLabel: booking.adActionLabel || 'اطلب عرض سعر مباشر',
    createdAt: publishedAt,
    expiresAt,
    merchantAdId: booking.id,
  };

  return {
    ...state,
    adBanners: [
      newBanner,
      ...state.adBanners.filter((b) => b.id !== bannerId),
    ],
    merchantAdBookings: state.merchantAdBookings.map((b) =>
      b.id === bookingId
        ? {
            ...b,
            status: 'live' as const,
            liveBannerId: bannerId,
            publishedAt,
            expiresAt,
          }
        : b
    ),
  };
}

export function rejectMerchantAdInState(
  state: AppState,
  bookingId: string
): AppState {
  const target = state.merchantAdBookings.find((b) => b.id === bookingId);
  if (!target) return state;
  return {
    ...state,
    adBanners: target.liveBannerId
      ? state.adBanners.map((b) =>
          b.id === target.liveBannerId ? { ...b, active: false } : b
        )
      : state.adBanners,
    merchantAdBookings: state.merchantAdBookings.map((b) =>
      b.id === bookingId ? { ...b, status: 'rejected' as const, merchantNotified: false } : b
    ),
  };
}

export function sweepExpiredMerchantAdsInState(
  state: AppState,
  nowMs = Date.now()
): AppState {
  const expiredIds = new Set(
    state.merchantAdBookings
      .filter(
        (b) =>
          b.status === 'live' &&
          b.expiresAt &&
          new Date(b.expiresAt).getTime() <= nowMs
      )
      .map((b) => b.id)
  );
  if (expiredIds.size === 0) return state;

  const expiredBannerIds = new Set(
    state.merchantAdBookings
      .filter((b) => expiredIds.has(b.id) && b.liveBannerId)
      .map((b) => b.liveBannerId as string)
  );

  return {
    ...state,
    merchantAdBookings: state.merchantAdBookings.map((b) =>
      expiredIds.has(b.id) ? { ...b, status: 'expired' as const } : b
    ),
    adBanners: state.adBanners.map((ad) =>
      expiredBannerIds.has(ad.id) ? { ...ad, active: false } : ad
    ),
  };
}

export function getActiveCategories(categories: CategoryConfig[]): CategoryConfig[] {
  return categories.filter((c) => resolveAvailabilityStatus(c) === 'active');
}

export function getCategoriesVisibleToCustomers(categories: CategoryConfig[]): CategoryConfig[] {
  return categories.filter((c) => resolveAvailabilityStatus(c) !== 'hidden');
}

export function getOpenCategoriesForCustomerRequests(
  categories: CategoryConfig[]
): CategoryConfig[] {
  return categories.filter((c) => resolveAvailabilityStatus(c) === 'active');
}

export function getCategoriesVisibleToMerchants(categories: CategoryConfig[]): CategoryConfig[] {
  return categories.filter((c) => resolveAvailabilityStatus(c) !== 'hidden');
}

export interface MerchantDistrictCount {
  district: string;
  total: number;
  verified: number;
}

export interface MerchantRegionalBucket {
  city: string;
  total: number;
  verified: number;
  districts: MerchantDistrictCount[];
}

export interface SpecialtyMerchantStats {
  totalCount: number;
  verifiedCount: number;
  allRegionsTotalCount: number;
  allRegionsVerifiedCount: number;
  byCity: MerchantRegionalBucket[];
}

export function computeSpecialtyMerchantStats(params: {
  merchants: Array<
    Pick<Merchant, 'id' | 'city' | 'district' | 'districts' | 'categoryIds' | 'subCategoryIds' | 'verified'>
  >;
  categoryId: string;
  subCategoryId?: string;
  cityFilter?: string;
  districtFilter?: string;
}): SpecialtyMerchantStats {
  const { merchants, categoryId, subCategoryId, cityFilter, districtFilter } = params;
  const matchedAllRegions = merchants.filter((m) => {
    if (!m.categoryIds.includes(categoryId)) return false;
    if (!subCategoryId) return true;
    return Array.isArray(m.subCategoryIds) && m.subCategoryIds.includes(subCategoryId);
  });

  const cleanCity = cityFilter && cityFilter !== 'all' ? cityFilter : '';
  const cleanDistrict = districtFilter && districtFilter !== 'all' ? districtFilter : '';

  const filtered = matchedAllRegions.filter((m) => {
    if (cleanCity && m.city !== cleanCity) return false;
    if (cleanDistrict && !resolveMerchantDistricts(m).includes(cleanDistrict)) return false;
    return true;
  });

  const cityMap = new Map<
    string,
    {
      total: number;
      verified: number;
      districtMap: Map<string, { total: number; verified: number }>;
    }
  >();

  for (const m of matchedAllRegions) {
    const city = m.city || 'غير محدد';
    let entry = cityMap.get(city);
    if (!entry) {
      entry = { total: 0, verified: 0, districtMap: new Map() };
      cityMap.set(city, entry);
    }
    entry.total += 1;
    if (m.verified) entry.verified += 1;
    for (const d of resolveMerchantDistricts(m)) {
      const prev = entry.districtMap.get(d) ?? { total: 0, verified: 0 };
      prev.total += 1;
      if (m.verified) prev.verified += 1;
      entry.districtMap.set(d, prev);
    }
  }

  const byCity: MerchantRegionalBucket[] = Array.from(cityMap.entries())
    .map(([city, entry]) => ({
      city,
      total: entry.total,
      verified: entry.verified,
      districts: Array.from(entry.districtMap.entries())
        .map(([district, counts]) => ({
          district,
          total: counts.total,
          verified: counts.verified,
        }))
        .sort((a, b) => b.total - a.total || a.district.localeCompare(b.district, 'ar')),
    }))
    .sort((a, b) => b.total - a.total || a.city.localeCompare(b.city, 'ar'));

  return {
    totalCount: filtered.length,
    verifiedCount: filtered.filter((m) => m.verified).length,
    allRegionsTotalCount: matchedAllRegions.length,
    allRegionsVerifiedCount: matchedAllRegions.filter((m) => m.verified).length,
    byCity,
  };
}

export function parseCategoryOptionsCsv(csv: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of csv.split(/[،,]/)) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

const DEFAULT_CATEGORY_THUMBNAILS_BY_ID: Record<string, string> = {
  cat_maintenance: '/src/assets/images/cat_thumb_maintenance_1796464686073.jpg',
  cat_contracting: '/src/assets/images/cat_thumb_interior_finishing_1796464689364.jpg',
  cat_purchases: '/src/assets/images/cat_thumb_electronics_1796464686000.jpg',
  cat_interiors_doors: '/src/assets/images/cat_thumb_furniture_1796464686880.jpg',
  cat_transport: '/src/assets/images/cat_thumb_transport_1796855324714.jpg',
  cat_business_setup: '/src/assets/images/cat_thumb_projects_equip_1796855324477.jpg',
  cat_vehicles: '/src/assets/images/cat_thumb_vehicles_1796855325004.jpg',
  cat_solar: '/src/assets/images/cat_thumb_solar_1796464685664.jpg',
  // Legacy fallback mappings
  cat_electronics: '/src/assets/images/cat_thumb_electronics_1796464686000.jpg',
  cat_furniture: '/src/assets/images/cat_thumb_furniture_1796464686880.jpg',
  cat_printing: '/src/assets/images/cat_thumb_printing_1796464686956.jpg',
};

const DEFAULT_CATEGORY_THUMBNAILS_BY_ICON: Record<string, string> = {
  Sun: '/src/assets/images/cat_thumb_solar_1796464685664.jpg',
  Wrench: '/src/assets/images/cat_thumb_maintenance_1796464686073.jpg',
  Hammer: '/src/assets/images/cat_thumb_interior_finishing_1796464689364.jpg',
  ShoppingBag: '/src/assets/images/cat_thumb_electronics_1796464686000.jpg',
  Armchair: '/src/assets/images/cat_thumb_furniture_1796464686880.jpg',
  Truck: '/src/assets/images/cat_thumb_transport_1796855324714.jpg',
  Building2: '/src/assets/images/cat_thumb_projects_equip_1796855324477.jpg',
  Car: '/src/assets/images/cat_thumb_vehicles_1796855325004.jpg',
  Smartphone: '/src/assets/images/cat_thumb_electronics_1796464686000.jpg',
  Laptop: '/src/assets/images/cat_thumb_electronics_1796464686000.jpg',
  Printer: '/src/assets/images/cat_thumb_printing_1796464686956.jpg',
};

export function resolveCategoryImageUrl(
  category: Pick<CategoryConfig, 'id' | 'iconName' | 'imageUrl'>
): string {
  const explicit = category.imageUrl?.trim();
  if (explicit) return explicit;
  if (category.id && DEFAULT_CATEGORY_THUMBNAILS_BY_ID[category.id]) {
    return DEFAULT_CATEGORY_THUMBNAILS_BY_ID[category.id];
  }
  if (category.iconName && DEFAULT_CATEGORY_THUMBNAILS_BY_ICON[category.iconName]) {
    return DEFAULT_CATEGORY_THUMBNAILS_BY_ICON[category.iconName];
  }
  return DEFAULT_CATEGORY_THUMBNAIL;
}

function normalizeSubCategoriesList(subs: SubCategoryConfig[] | undefined): SubCategoryConfig[] {
  if (!subs?.length) return [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const regularSubs: SubCategoryConfig[] = [];
  let otherSub: SubCategoryConfig | null = null;

  for (const sub of subs) {
    const cleanName = sub.name?.trim();
    const cleanId = sub.id?.trim();
    if (!cleanName || !cleanId) continue;
    const normName = cleanName.replace(/\s+/g, ' ').toLowerCase();
    if (seenIds.has(cleanId) || seenNames.has(normName)) continue;

    seenIds.add(cleanId);
    seenNames.add(normName);
    const subStatus = resolveAvailabilityStatus(sub);
    const item: SubCategoryConfig = {
      id: cleanId,
      name: cleanName,
      active: subStatus !== 'hidden',
      availabilityStatus: subStatus,
      defaultPointCost:
        typeof sub.defaultPointCost === 'number' && sub.defaultPointCost > 0
          ? Math.round(sub.defaultPointCost)
          : undefined,
    };

    if (isOtherSubCategory(item)) {
      if (!otherSub) {
        otherSub = item;
      }
    } else {
      regularSubs.push(item);
    }
  }

  return otherSub ? [...regularSubs, otherSub] : regularSubs;
}

export const LEGACY_REMOVED_CATEGORY_IDS = new Set([
  'cat_electronics',
  'cat_furniture',
  'cat_printing',
]);

export const LEGACY_CATEGORY_ID_MAP: Record<string, string> = {
  cat_electronics: 'cat_purchases',
  cat_printing: 'cat_purchases',
  cat_furniture: 'cat_interiors_doors',
};

export const LEGACY_SUBCATEGORY_ID_MAP: Record<
  string,
  { categoryId: string; subCategoryId: string }
> = {
  sub_maint_paint: { categoryId: 'cat_contracting', subCategoryId: 'sub_cont_paint' },
  sub_cont_metal: { categoryId: 'cat_contracting', subCategoryId: 'sub_cont_aluminum' },
  sub_solar_full: { categoryId: 'cat_solar', subCategoryId: 'sub_solar_install' },
  sub_solar_inverter: { categoryId: 'cat_solar', subCategoryId: 'sub_solar_maint' },
  sub_solar_panels: { categoryId: 'cat_solar', subCategoryId: 'sub_solar_supply' },
  sub_elec_laptop: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_computers' },
  sub_elec_mobile: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_electronics' },
  sub_elec_tv: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_electronics' },
  sub_elec_parts: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_computers' },
  sub_furn_sofa: { categoryId: 'cat_interiors_doors', subCategoryId: 'sub_inter_upholstery' },
  sub_furn_kitchen: { categoryId: 'cat_interiors_doors', subCategoryId: 'sub_inter_kitchens' },
  sub_furn_bedroom: { categoryId: 'cat_interiors_doors', subCategoryId: 'sub_inter_bedrooms' },
  sub_furn_office: { categoryId: 'cat_interiors_doors', subCategoryId: 'sub_inter_office' },
  sub_print_cards: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_corp' },
  sub_print_banners: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_corp' },
  sub_print_packaging: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_corp' },
  sub_print_promo: { categoryId: 'cat_purchases', subCategoryId: 'sub_purch_corp' },
};

export function normalizeMarketplaceTaxonomyInState(
  state: AppState,
  canonicalCategories: CategoryConfig[]
): AppState {
  const existingById = new Map(state.categories.map((c) => [c.id, c]));
  const canonicalIds = new Set(canonicalCategories.map((c) => c.id));
  const canonicalNormNames = new Set(
    canonicalCategories.map((c) => c.name.trim().replace(/\s+/g, ' ').toLowerCase())
  );

  const mergedCanonical: CategoryConfig[] = canonicalCategories.map((canon) => {
    const existing = existingById.get(canon.id);
    if (!existing) {
      return {
        ...canon,
        subCategories: normalizeSubCategoriesList(canon.subCategories),
      };
    }

    const existingSubById = new Map(
      (existing.subCategories ?? []).map((s) => [s.id.trim(), s])
    );
    const canonSubIds = new Set((canon.subCategories ?? []).map((s) => s.id));
    const canonSubNormNames = new Set(
      (canon.subCategories ?? []).map((s) => s.name.trim().replace(/\s+/g, ' ').toLowerCase())
    );

    const updatedCanonicalSubs: SubCategoryConfig[] = (canon.subCategories ?? []).map((sub) => {
      const prev = existingSubById.get(sub.id);
      if (!prev) return sub;
      const status = resolveAvailabilityStatus(prev);
      return {
        ...sub,
        active: status !== 'hidden',
        availabilityStatus: status,
        defaultPointCost:
          typeof prev.defaultPointCost === 'number' && prev.defaultPointCost > 0
            ? Math.round(prev.defaultPointCost)
            : sub.defaultPointCost,
      };
    });

    const extraCustomSubs: SubCategoryConfig[] = (existing.subCategories ?? []).filter((sub) => {
      const cleanId = sub.id?.trim() ?? '';
      const cleanName = sub.name?.trim() ?? '';
      const normName = cleanName.replace(/\s+/g, ' ').toLowerCase();
      if (!cleanId || !cleanName) return false;
      if (canonSubIds.has(cleanId) || canonSubNormNames.has(normName)) return false;
      if (LEGACY_SUBCATEGORY_ID_MAP[cleanId]) return false;
      if (isOtherSubCategory(sub)) return false;
      return true;
    });

    const mergedSubs = normalizeSubCategoriesList([...updatedCanonicalSubs, ...extraCustomSubs]);
    const catStatus = resolveAvailabilityStatus(existing);

    return {
      ...canon,
      description: existing.description?.trim() || canon.description,
      imageUrl: existing.imageUrl?.trim() || canon.imageUrl,
      active: catStatus !== 'hidden',
      availabilityStatus: catStatus,
      requireVerifiedMerchant:
        existing.requireVerifiedMerchant !== undefined
          ? Boolean(existing.requireVerifiedMerchant)
          : canon.requireVerifiedMerchant,
      defaultPointCost:
        existing.defaultPointCost && existing.defaultPointCost > 0
          ? Math.round(existing.defaultPointCost)
          : canon.defaultPointCost,
      subCategories: mergedSubs,
      questions:
        existing.questions && existing.questions.length > 0
          ? existing.questions
          : canon.questions,
    };
  });

  const extraCustomCategories = state.categories
    .filter((c) => {
      if (canonicalIds.has(c.id) || LEGACY_REMOVED_CATEGORY_IDS.has(c.id)) return false;
      const normName = c.name.trim().replace(/\s+/g, ' ').toLowerCase();
      if (canonicalNormNames.has(normName)) return false;
      return true;
    })
    .map((c) => ({
      ...c,
      subCategories: normalizeSubCategoriesList(c.subCategories),
    }));

  const normalizedCategories = [...mergedCanonical, ...extraCustomCategories];
  const categoryById = new Map(normalizedCategories.map((c) => [c.id, c]));
  const subInfoById = new Map<string, { category: CategoryConfig; sub: SubCategoryConfig }>();
  for (const cat of normalizedCategories) {
    for (const sub of cat.subCategories ?? []) {
      subInfoById.set(sub.id, { category: cat, sub });
    }
  }

  const normalizedRequests = state.requests.map((req) => {
    const rawSubId = req.subCategoryId?.trim();
    const mappedFromSub = rawSubId ? LEGACY_SUBCATEGORY_ID_MAP[rawSubId] : undefined;
    const nextCatId =
      mappedFromSub?.categoryId ?? LEGACY_CATEGORY_ID_MAP[req.categoryId] ?? req.categoryId;
    const nextSubId = mappedFromSub?.subCategoryId ?? rawSubId;
    const matchedCat = categoryById.get(nextCatId);
    const matchedSub = nextSubId ? subInfoById.get(nextSubId) : undefined;

    return {
      ...req,
      categoryId: matchedCat?.id ?? nextCatId,
      categoryName: matchedCat?.name ?? req.categoryName,
      subCategoryId: matchedSub?.sub.id ?? nextSubId,
      subCategoryName: matchedSub?.sub.name ?? req.subCategoryName,
    };
  });

  const normalizedMerchants = state.merchants.map((merchant) => {
    const nextCatIds = new Set<string>();
    for (const cid of merchant.categoryIds ?? []) {
      const mapped = LEGACY_CATEGORY_ID_MAP[cid] ?? cid;
      if (categoryById.has(mapped)) {
        nextCatIds.add(mapped);
      }
    }

    let nextSubIds: string[] | undefined = merchant.subCategoryIds;
    if (Array.isArray(merchant.subCategoryIds)) {
      const subSet = new Set<string>();
      for (const sid of merchant.subCategoryIds) {
        const mapped = LEGACY_SUBCATEGORY_ID_MAP[sid];
        if (mapped) {
          subSet.add(mapped.subCategoryId);
          if (categoryById.has(mapped.categoryId)) {
            nextCatIds.add(mapped.categoryId);
          }
        } else if (subInfoById.has(sid)) {
          const info = subInfoById.get(sid)!;
          subSet.add(sid);
          nextCatIds.add(info.category.id);
        }
      }
      nextSubIds = Array.from(subSet);
    }

    return {
      ...merchant,
      categoryIds: Array.from(nextCatIds),
      subCategoryIds: nextSubIds,
    };
  });

  return {
    ...state,
    categories: normalizedCategories,
    requests: normalizedRequests,
    merchants: normalizedMerchants,
  };
}

export function saveCategoryInState(
  state: AppState,
  category: CategoryConfig
): AppState {
  const normalizedSubCategories = normalizeSubCategoriesList(category.subCategories);

  const catStatus = resolveAvailabilityStatus(category);
  const normalized: CategoryConfig = {
    ...category,
    name: category.name.trim(),
    description: category.description.trim() || 'خدمات وعروض أسعار متخصصة',
    imageUrl: category.imageUrl?.trim() || undefined,
    active: catStatus !== 'hidden',
    availabilityStatus: catStatus,
    requireVerifiedMerchant: Boolean(category.requireVerifiedMerchant),
    defaultPointCost:
      category.defaultPointCost && category.defaultPointCost > 0
        ? Math.round(category.defaultPointCost)
        : undefined,
    subCategories: normalizedSubCategories,
    questions: category.questions
      .slice(0, 3)
      .filter((q) => q.label.trim().length > 0)
      .map((q) => ({
        id: q.id,
        label: q.label.trim(),
        options: q.options.length > 0 ? q.options : ['نعم', 'لا', 'حسب الاتفاق'],
      })),
  };

  const exists = state.categories.some((c) => c.id === normalized.id);
  return {
    ...state,
    categories: exists
      ? state.categories.map((c) => (c.id === normalized.id ? normalized : c))
      : [...state.categories, normalized],
  };
}

export function setCategoryAvailabilityInState(
  state: AppState,
  categoryId: string,
  availabilityStatus: CategoryAvailabilityStatus
): AppState {
  return {
    ...state,
    categories: state.categories.map((c) =>
      c.id === categoryId
        ? {
            ...c,
            availabilityStatus,
            active: availabilityStatus !== 'hidden',
          }
        : c
    ),
  };
}

export function setSubCategoryAvailabilityInState(
  state: AppState,
  categoryId: string,
  subCategoryId: string,
  availabilityStatus: CategoryAvailabilityStatus
): AppState {
  return {
    ...state,
    categories: state.categories.map((c) => {
      if (c.id !== categoryId) return c;
      return {
        ...c,
        subCategories: (c.subCategories ?? []).map((sub) =>
          sub.id === subCategoryId
            ? {
                ...sub,
                availabilityStatus,
                active: availabilityStatus !== 'hidden',
              }
            : sub
        ),
      };
    }),
  };
}

export function toggleCategoryActiveInState(
  state: AppState,
  categoryId: string
): AppState {
  return {
    ...state,
    categories: state.categories.map((c) => {
      if (c.id !== categoryId) return c;
      const current = resolveAvailabilityStatus(c);
      const nextStatus: CategoryAvailabilityStatus = current === 'hidden' ? 'active' : 'hidden';
      return { ...c, active: nextStatus !== 'hidden', availabilityStatus: nextStatus };
    }),
  };
}

export function deleteCategoryInState(
  state: AppState,
  categoryId: string
): AppState {
  if (state.categories.length <= 1) return state;
  const removedCat = state.categories.find((c) => c.id === categoryId);
  const removedSubIds = new Set(
    (removedCat?.subCategories ?? []).map((s) => s.id)
  );
  return {
    ...state,
    categories: state.categories.filter((c) => c.id !== categoryId),
    merchants: state.merchants.map((m) => ({
      ...m,
      categoryIds: m.categoryIds.filter((id) => id !== categoryId),
      subCategoryIds: m.subCategoryIds
        ? m.subCategoryIds.filter((id) => !removedSubIds.has(id))
        : undefined,
    })),
  };
}

export const OAUTH_PENDING_ROLE_KEY = 'munaqasa_pending_oauth_role';

export function resolvePendingOAuthRole(
  storedRole: string | null | undefined,
  profileRole?: Role
): Role {
  if (profileRole === 'admin' || profileRole === 'merchant') {
    return profileRole;
  }
  if (storedRole === 'merchant') {
    return 'merchant';
  }
  return 'customer';
}

export function parseOAuthErrorFromUrl(search: string, hash: string): string | null {
  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const searchParams = new URLSearchParams(cleanSearch);
  const hashParams = new URLSearchParams(cleanHash);

  const errorCode = searchParams.get('error') || hashParams.get('error') || '';
  const errorDesc =
    searchParams.get('error_description') || hashParams.get('error_description') || '';

  if (!errorCode && !errorDesc) return null;

  const lower = `${errorCode} ${errorDesc}`.toLowerCase();
  if (lower.includes('access_denied')) {
    return 'تم إلغاء تسجيل الدخول عبر حساب Google.';
  }
  if (lower.includes('redirect') || lower.includes('uri')) {
    return 'رابط العودة (Redirect URL) غير مضبوط في إعدادات مصادقة Supabase.';
  }
  return errorDesc ? `تعذر إتمام تسجيل الدخول عبر Google: ${errorDesc}` : 'تعذر تسجيل الدخول عبر حساب Google.';
}

export const DEFAULT_APP_PREVIEW_URL =
  'https://ais-dev-jdgtxzb5i3olplpoxdzfb6-686843437591.us-west2.run.app';

const OAUTH_TRANSIENT_PARAMS = ['code', 'state', 'error', 'error_description', 'error_code'];

export function stripOAuthParamsFromUrl(currentHref: string): string {
  try {
    const parsed = new URL(currentHref);
    for (const param of OAUTH_TRANSIENT_PARAMS) {
      parsed.searchParams.delete(param);
    }
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return currentHref.split('#')[0] || DEFAULT_APP_PREVIEW_URL;
  }
}

export function resolveOAuthRedirectUrl(
  currentHref: string | undefined,
  fallbackUrl = DEFAULT_APP_PREVIEW_URL
): string {
  if (!currentHref) return fallbackUrl;
  try {
    const cleaned = stripOAuthParamsFromUrl(currentHref);
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}

export interface CommitNumericDraftOptions {
  fallback: number;
  min?: number;
  max?: number;
  integer?: boolean;
}

/**
 * Parses and clamps a user-edited numeric draft string strictly at commit time
 * (onBlur or Save/Submit), allowing "" during active typing in onChange.
 */
export function commitNumericDraft(
  rawValue: string,
  options: CommitNumericDraftOptions
): number {
  const { fallback, min, max, integer = false } = options;
  const trimmed = normalizeArabicDigits(rawValue).trim();
  if (trimmed === '') {
    let fb = integer ? Math.round(fallback) : fallback;
    if (min !== undefined) fb = Math.max(min, fb);
    if (max !== undefined) fb = Math.min(max, fb);
    return fb;
  }

  const parsed = Number(trimmed);
  let value = Number.isFinite(parsed) ? parsed : fallback;
  if (integer) {
    value = Math.round(value);
  }
  if (min !== undefined) {
    value = Math.max(min, value);
  }
  if (max !== undefined) {
    value = Math.min(max, value);
  }
  return value;
}

/**
 * Normalizes an optional numeric draft on blur while preserving "" when intentionally cleared.
 */
export function commitOptionalNumericDraft(
  rawValue: string,
  options: Omit<CommitNumericDraftOptions, 'fallback'> & { fallback?: number }
): string {
  const trimmed = normalizeArabicDigits(rawValue).trim();
  if (trimmed === '') {
    return '';
  }
  return String(
    commitNumericDraft(trimmed, {
      fallback: options.fallback ?? options.min ?? 1,
      min: options.min,
      max: options.max,
      integer: options.integer,
    })
  );
}

export interface ShamCashGatewayCheckInput {
  verified: boolean;
  paidAmount: number;
  expectedAmount: number;
  paidCurrency?: Currency;
  expectedCurrency: Currency;
}

export function evaluateShamCashVerification(input: ShamCashGatewayCheckInput): {
  matched: boolean;
  reason?: string;
} {
  if (!input.verified) {
    return { matched: false, reason: 'لم تؤكد بوابة ShamCash نجاح العملية.' };
  }
  if (input.paidCurrency && input.paidCurrency !== input.expectedCurrency) {
    return { matched: false, reason: 'عملة الحوالة لا تطابق عملة الباقة المطلوبة.' };
  }
  if (!Number.isFinite(input.paidAmount) || Math.abs(input.paidAmount - input.expectedAmount) > 0.01) {
    return { matched: false, reason: 'المبلغ المدفوع لا يطابق قيمة الباقة المطلوبة.' };
  }
  return { matched: true };
}

export function submitPaymentTransactionInState(
  state: AppState,
  payload: {
    merchantId: string;
    packageId: string;
    providerTransactionId: string;
    receiptNote?: string;
    receiptImageUrl?: string;
    gatewaySimulation?: {
      verified: boolean;
      paidAmount: number;
      paidCurrency?: Currency;
      rawPayload?: Record<string, unknown>;
    };
  }
): {
  nextState: AppState;
  transaction?: PaymentTransaction;
  error?: string;
  modeUsed?: 'manual' | 'api' | 'manual_fallback';
} {
  if (!state.adminSettings.shamCashEnabled) {
    return {
      nextState: state,
      error: state.adminSettings.shamCashDisabledMessage || 'الدفع عبر شام كاش متوقف مؤقتاً.',
    };
  }

  const trimmedRef = payload.providerTransactionId.trim();
  if (trimmedRef.length < 4) {
    return {
      nextState: state,
      error: 'يرجى إدخال رقم عملية تحويل صالح (4 محارف على الأقل).',
    };
  }

  const normalizedRef = trimmedRef.toLowerCase();
  const isDuplicate =
    state.paymentTransactions.some(
      (tx) => tx.providerTransactionId.trim().toLowerCase() === normalizedRef
    ) ||
    state.topUpRequests.some(
      (t) => t.transactionRef.trim().toLowerCase() === normalizedRef
    );

  if (isDuplicate) {
    return {
      nextState: state,
      error: 'رقم الحوالة (Transaction Ref) مستخدم مسبقاً! يرجى التحقق وإدخال رقم عملية فريد.',
    };
  }

  const merchant = state.merchants.find((m) => m.id === payload.merchantId);
  const pkg = state.pointPackages.find((p) => p.id === payload.packageId);
  if (!merchant || !pkg || pkg.active === false) {
    return {
      nextState: state,
      error: 'تعذر العثور على بيانات الباقة أو التاجر.',
    };
  }

  const nowIso = new Date().toISOString();
  const currency: Currency = pkg.primaryCurrency ?? 'USD';
  const expectedAmount = currency === 'SYP' ? pkg.priceSyp : pkg.priceUsd;
  const packageName = `${pkg.name} (${pkg.points} نقطة)`;
  const txId = `ptx_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const topUpId = `topup_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  // Automated ShamCash API branch when admin switched mode to 'api' and gateway response is provided
  if (state.adminSettings.paymentVerificationMode === 'api' && payload.gatewaySimulation) {
    const check = evaluateShamCashVerification({
      verified: payload.gatewaySimulation.verified,
      paidAmount: payload.gatewaySimulation.paidAmount,
      expectedAmount,
      paidCurrency: payload.gatewaySimulation.paidCurrency,
      expectedCurrency: currency,
    });

    if (!check.matched) {
      const failedTx: PaymentTransaction = {
        id: txId,
        merchantId: merchant.id,
        merchantName: merchant.shopName,
        packageId: pkg.id,
        packageName,
        pointsAmount: pkg.points,
        amount: expectedAmount,
        provider: 'shamcash',
        providerTransactionId: trimmedRef,
        status: 'failed',
        rawResponse: {
          mode: 'api',
          expected_amount: expectedAmount,
          currency,
          reason: check.reason,
          ...(payload.gatewaySimulation.rawPayload ?? {}),
        },
        createdAt: nowIso,
      };
      return {
        nextState: {
          ...state,
          paymentTransactions: [failedTx, ...state.paymentTransactions],
        },
        transaction: failedTx,
        error: check.reason,
        modeUsed: 'api',
      };
    }

    const completedTx: PaymentTransaction = {
      id: txId,
      merchantId: merchant.id,
      merchantName: merchant.shopName,
      packageId: pkg.id,
      packageName,
      pointsAmount: pkg.points,
      amount: expectedAmount,
      provider: 'shamcash',
      providerTransactionId: trimmedRef,
      status: 'completed',
      rawResponse: {
        mode: 'api',
        expected_amount: expectedAmount,
        currency,
        verified_at: nowIso,
        ...(payload.gatewaySimulation.rawPayload ?? {}),
      },
      createdAt: nowIso,
    };

    const approvedTopUp: TopUpRequest = {
      id: topUpId,
      merchantId: merchant.id,
      merchantName: merchant.shopName,
      packageId: pkg.id,
      packageName,
      points: pkg.points,
      amountUsd: pkg.priceUsd,
      amountSyp: pkg.priceSyp,
      currency,
      transactionRef: trimmedRef,
      receiptNote: payload.receiptNote || 'تأكيد تلقائي عبر ShamCash API',
      receiptImageUrl: payload.receiptImageUrl,
      status: 'approved',
      createdAt: nowIso,
    };

    return {
      nextState: {
        ...state,
        paymentTransactions: [completedTx, ...state.paymentTransactions],
        topUpRequests: [approvedTopUp, ...state.topUpRequests],
        merchants: state.merchants.map((m) =>
          m.id === merchant.id
            ? {
                ...m,
                pointsBalance: m.pointsBalance + pkg.points,
                verified: pkg.grantsVerifiedBadge ? true : m.verified,
                verificationStatus: pkg.grantsVerifiedBadge ? 'verified' : m.verificationStatus,
              }
            : m
        ),
        walletLedger: [
          {
            id: `led_${Date.now()}`,
            merchantId: merchant.id,
            type: 'topup',
            amount: pkg.points,
            description: `شحن تلقائي (${packageName}) · ShamCash #${trimmedRef}`,
            createdAt: nowIso,
          },
          ...state.walletLedger,
        ],
      },
      transaction: completedTx,
      modeUsed: 'api',
    };
  }

  // Manual Admin Review mode (or 'api' fallback when server gateway keys aren't connected yet)
  const modeUsed =
    state.adminSettings.paymentVerificationMode === 'api' ? 'manual_fallback' : 'manual';

  const pendingTx: PaymentTransaction = {
    id: txId,
    merchantId: merchant.id,
    merchantName: merchant.shopName,
    packageId: pkg.id,
    packageName,
    pointsAmount: pkg.points,
    amount: expectedAmount,
    provider: 'shamcash',
    providerTransactionId: trimmedRef,
    status: 'pending',
    rawResponse: {
      mode: modeUsed === 'manual' ? 'manual' : 'api_awaiting_secrets',
      currency,
      expected_amount: expectedAmount,
      receipt_note: payload.receiptNote || 'تحويل شام كاش',
      submitted_at: nowIso,
    },
    createdAt: nowIso,
  };

  const pendingTopUp: TopUpRequest = {
    id: topUpId,
    merchantId: merchant.id,
    merchantName: merchant.shopName,
    packageId: pkg.id,
    packageName,
    points: pkg.points,
    amountUsd: pkg.priceUsd,
    amountSyp: pkg.priceSyp,
    currency,
    transactionRef: trimmedRef,
    receiptNote: payload.receiptNote || 'تحويل شام كاش',
    receiptImageUrl: payload.receiptImageUrl,
    status: 'pending',
    createdAt: nowIso,
  };

  return {
    nextState: {
      ...state,
      paymentTransactions: [pendingTx, ...state.paymentTransactions],
      topUpRequests: [pendingTopUp, ...state.topUpRequests],
    },
    transaction: pendingTx,
    modeUsed,
  };
}

export function processPaymentTransactionInState(
  state: AppState,
  txId: string,
  approve: boolean
): AppState {
  const tx = state.paymentTransactions.find((item) => item.id === txId);
  if (!tx || tx.status !== 'pending') return state;

  const nowIso = new Date().toISOString();
  const normalizedRef = tx.providerTransactionId.trim().toLowerCase();
  const linkedTopUp = state.topUpRequests.find(
    (t) => t.transactionRef.trim().toLowerCase() === normalizedRef && t.status === 'pending'
  );

  if (linkedTopUp) {
    return approveTopUpInState(state, linkedTopUp.id, approve);
  }

  const pkg = state.pointPackages.find((p) => p.id === tx.packageId);
  const nextTransactions = state.paymentTransactions.map((item) =>
    item.id === txId
      ? {
          ...item,
          status: approve ? ('completed' as const) : ('rejected' as const),
          rawResponse: {
            ...item.rawResponse,
            reviewed_at: nowIso,
            review_decision: approve ? 'completed' : 'rejected',
          },
        }
      : item
  );

  if (!approve) {
    return {
      ...state,
      paymentTransactions: nextTransactions,
    };
  }

  return evaluateMerchantReferralsInState(
    {
      ...state,
      paymentTransactions: nextTransactions,
      merchants: state.merchants.map((m) =>
        m.id === tx.merchantId
          ? {
              ...m,
              pointsBalance: m.pointsBalance + tx.pointsAmount,
              verified: pkg?.grantsVerifiedBadge ? true : m.verified,
              verificationStatus: pkg?.grantsVerifiedBadge ? 'verified' : m.verificationStatus,
            }
          : m
      ),
      walletLedger: [
        {
          id: `led_${Date.now()}`,
          merchantId: tx.merchantId,
          type: 'topup',
          amount: tx.pointsAmount,
          description: `شحن رصيد (${tx.packageName ?? pkg?.name ?? tx.packageId}) · حوّالة #${tx.providerTransactionId}`,
          createdAt: nowIso,
        },
        ...state.walletLedger,
      ],
    },
    nowIso
  );
}

export interface AdminAnalyticsSummary {
  totalRequests: number;
  dailyRequestsAvg: number;
  requestsLast24h: number;
  requestsLast30d: number;
  requestsWithQuotesCount: number;
  requestsWithQuotesRate: number;
  totalQuotes: number;
  avgQuotesPerRequest: number;
  avgFirstQuoteMinutes: number | null;
  awardedRequestsCount: number;
  offerSelectionRate: number;
  awardedFromQuotedRate: number;
  totalUniqueBuyers: number;
  repeatBuyersCount: number;
  repeatBuyersRate: number;
  payingMerchantsCount: number;
  repeatTopUpMerchantsCount: number;
  repeatTopUpRate: number;
  activeMerchantsCount: number;
  totalConfirmedRevenueUsd: number;
  avgRevenuePerActiveMerchantUsd: number;
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) {
    return '—';
  }
  const rounded = Math.round(minutes);
  if (rounded < 60) {
    return `${rounded} دقيقة`;
  }
  const hours = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `${hours} س ${rem} د` : `${hours} ساعة`;
}

export function computeAdminAnalytics(
  input: {
    requests: MarketplaceRequest[];
    quotes: Quote[];
    merchants: Merchant[];
    topUpRequests: TopUpRequest[];
    paymentTransactions: PaymentTransaction[];
    pointPackages?: PointPackage[];
    exchangeRateSypPerUsd?: number;
  },
  nowMs: number = Date.now()
): AdminAnalyticsSummary {
  const {
    requests,
    quotes,
    merchants,
    topUpRequests,
    paymentTransactions,
    pointPackages = [],
    exchangeRateSypPerUsd = 14000,
  } = input;

  const totalRequests = requests.length;
  const totalQuotes = quotes.length;
  const safeFx = exchangeRateSypPerUsd > 0 ? exchangeRateSypPerUsd : 14000;

  // 1. الطلبات اليومية (المتوسط اليومي على الأيام النشطة + آخر 24 ساعة + آخر 30 يوماً)
  const requestDays = new Set<string>();
  let requestsLast24h = 0;
  let requestsLast30d = 0;
  for (const r of requests) {
    const ts = Date.parse(r.createdAt);
    if (Number.isFinite(ts)) {
      requestDays.add(new Date(ts).toISOString().slice(0, 10));
      const ageMs = nowMs - ts;
      if (ageMs >= 0 && ageMs <= 24 * 3600 * 1000) {
        requestsLast24h += 1;
      }
      if (ageMs >= -24 * 3600 * 1000 && ageMs <= 30 * 24 * 3600 * 1000) {
        requestsLast30d += 1;
      }
    }
  }
  const dailyRequestsAvg =
    totalRequests > 0
      ? Number((totalRequests / Math.max(1, requestDays.size)).toFixed(1))
      : 0;

  // 2 & 3 & 4. الطلبات الحاصلة على عرض واحد على الأقل، متوسط العروض، ومتوسط وقت أول عرض
  const quotesByRequest = new Map<string, Quote[]>();
  for (const q of quotes) {
    const list = quotesByRequest.get(q.requestId) ?? [];
    list.push(q);
    quotesByRequest.set(q.requestId, list);
  }

  let requestsWithQuotesCount = 0;
  const firstQuoteWaitMins: number[] = [];
  for (const r of requests) {
    const reqQuotes = quotesByRequest.get(r.id) ?? [];
    if (reqQuotes.length > 0) {
      requestsWithQuotesCount += 1;
      const reqTs = Date.parse(r.createdAt);
      if (Number.isFinite(reqTs)) {
        let earliestQuoteTs = Infinity;
        for (const q of reqQuotes) {
          const qTs = Date.parse(q.createdAt);
          if (Number.isFinite(qTs) && qTs >= reqTs && qTs < earliestQuoteTs) {
            earliestQuoteTs = qTs;
          }
        }
        if (Number.isFinite(earliestQuoteTs) && earliestQuoteTs < Infinity) {
          firstQuoteWaitMins.push((earliestQuoteTs - reqTs) / 60000);
        }
      }
    }
  }

  const requestsWithQuotesRate =
    totalRequests > 0 ? Math.round((requestsWithQuotesCount / totalRequests) * 100) : 0;

  const avgQuotesPerRequest =
    totalRequests > 0 ? Number((totalQuotes / totalRequests).toFixed(1)) : 0;

  const avgFirstQuoteMinutes =
    firstQuoteWaitMins.length > 0
      ? Math.round(
          firstQuoteWaitMins.reduce((sum, m) => sum + m, 0) / firstQuoteWaitMins.length
        )
      : null;

  // 5. نسبة اختيار العروض
  const awardedRequestsCount = requests.filter(
    (r) => r.status === 'awarded' || Boolean(r.awardedQuoteId)
  ).length;
  const offerSelectionRate =
    totalRequests > 0 ? Math.round((awardedRequestsCount / totalRequests) * 100) : 0;
  const awardedFromQuotedRate =
    requestsWithQuotesCount > 0
      ? Math.round((awardedRequestsCount / requestsWithQuotesCount) * 100)
      : 0;

  // 6. نسبة عودة المشترين (المشترون أصحاب طلبين فأكثر)
  const requestsPerBuyer = new Map<string, number>();
  for (const r of requests) {
    const key = (r.customerId || r.customerPhone || r.customerName || '').trim();
    if (!key) continue;
    requestsPerBuyer.set(key, (requestsPerBuyer.get(key) ?? 0) + 1);
  }
  const totalUniqueBuyers = requestsPerBuyer.size;
  let repeatBuyersCount = 0;
  for (const count of requestsPerBuyer.values()) {
    if (count >= 2) repeatBuyersCount += 1;
  }
  const repeatBuyersRate =
    totalUniqueBuyers > 0 ? Math.round((repeatBuyersCount / totalUniqueBuyers) * 100) : 0;

  // 7 & 8. التجار مكررو الشحن + متوسط الإيراد لكل تاجر نشط (مع منع التكرار بين payment_transactions و topup_requests)
  const confirmedByRef = new Map<string, { merchantId: string; amountUsd: number }>();

  for (const t of topUpRequests) {
    if (t.status !== 'approved') continue;
    const refKey = (t.transactionRef || t.id).trim().toLowerCase();
    const usd =
      Number.isFinite(t.amountUsd) && t.amountUsd > 0
        ? t.amountUsd
        : Number((t.amountSyp / safeFx).toFixed(2));
    confirmedByRef.set(refKey, { merchantId: t.merchantId, amountUsd: usd });
  }

  for (const tx of paymentTransactions) {
    if (tx.status !== 'completed') continue;
    const refKey = (tx.providerTransactionId || tx.id).trim().toLowerCase();
    if (confirmedByRef.has(refKey)) continue;
    const pkg = pointPackages.find((p) => p.id === tx.packageId);
    let usd = 0;
    if (pkg && Number.isFinite(pkg.priceUsd) && pkg.priceUsd > 0) {
      usd = pkg.priceUsd;
    } else if (tx.rawResponse?.currency === 'SYP') {
      usd = Number((tx.amount / safeFx).toFixed(2));
    } else {
      usd = Number.isFinite(tx.amount) ? tx.amount : 0;
    }
    confirmedByRef.set(refKey, { merchantId: tx.merchantId, amountUsd: usd });
  }

  const topUpsPerMerchant = new Map<string, number>();
  let totalConfirmedRevenueUsd = 0;
  for (const item of confirmedByRef.values()) {
    totalConfirmedRevenueUsd += item.amountUsd;
    topUpsPerMerchant.set(
      item.merchantId,
      (topUpsPerMerchant.get(item.merchantId) ?? 0) + 1
    );
  }
  totalConfirmedRevenueUsd = Number(totalConfirmedRevenueUsd.toFixed(2));

  const payingMerchantsCount = topUpsPerMerchant.size;
  let repeatTopUpMerchantsCount = 0;
  for (const count of topUpsPerMerchant.values()) {
    if (count >= 2) repeatTopUpMerchantsCount += 1;
  }
  const repeatTopUpRate =
    payingMerchantsCount > 0
      ? Math.round((repeatTopUpMerchantsCount / payingMerchantsCount) * 100)
      : 0;

  const activeMerchantIds = new Set<string>(
    merchants.filter((m) => m.isAvailable !== false).map((m) => m.id)
  );
  for (const q of quotes) {
    activeMerchantIds.add(q.merchantId);
  }
  for (const merchantId of topUpsPerMerchant.keys()) {
    activeMerchantIds.add(merchantId);
  }
  const activeMerchantsCount = activeMerchantIds.size;

  const avgRevenuePerActiveMerchantUsd =
    activeMerchantsCount > 0
      ? Number((totalConfirmedRevenueUsd / activeMerchantsCount).toFixed(2))
      : 0;

  return {
    totalRequests,
    dailyRequestsAvg,
    requestsLast24h,
    requestsLast30d,
    requestsWithQuotesCount,
    requestsWithQuotesRate,
    totalQuotes,
    avgQuotesPerRequest,
    avgFirstQuoteMinutes,
    awardedRequestsCount,
    offerSelectionRate,
    awardedFromQuotedRate,
    totalUniqueBuyers,
    repeatBuyersCount,
    repeatBuyersRate,
    payingMerchantsCount,
    repeatTopUpMerchantsCount,
    repeatTopUpRate,
    activeMerchantsCount,
    totalConfirmedRevenueUsd,
    avgRevenuePerActiveMerchantUsd,
  };
}

export const DEFAULT_PERFORMANCE_TARGETS: AdminPerformanceTargets = {
  monthlyRequests: 8,
  activeMerchants: 4,
  pointsRevenueUsd: 50,
};

export type PerformanceStatus = 'achieved' | 'slight_deviation' | 'significant_decline';

export interface PerformanceComparisonRow {
  id: 'monthly_requests' | 'active_merchants' | 'points_revenue';
  label: string;
  unitLabel: string;
  isCurrency: boolean;
  expected: number;
  actual: number;
  variance: number;
  variancePercent: number;
  achievementPercent: number;
  status: PerformanceStatus;
  statusLabel: string;
}

function resolvePositiveTarget(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Number(value.toFixed(2));
}

function classifyPerformanceStatus(
  actual: number,
  expected: number
): { status: PerformanceStatus; statusLabel: string } {
  if (expected <= 0 || actual >= expected) {
    return { status: 'achieved', statusLabel: 'محقق للهدف' };
  }
  const ratio = actual / expected;
  if (ratio >= 0.7) {
    return { status: 'slight_deviation', statusLabel: 'انحراف بسيط' };
  }
  return { status: 'significant_decline', statusLabel: 'تراجع ملحوظ' };
}

export function formatPerformanceMetricValue(value: number, isCurrency: boolean): string {
  const clean = Number.isInteger(value) ? value : Number(value.toFixed(2));
  if (isCurrency) {
    return `$${clean.toLocaleString('en-US')}`;
  }
  return clean.toLocaleString('en-US');
}

export function formatPerformanceVariance(variance: number, isCurrency: boolean): string {
  const clean = Number.isInteger(variance) ? variance : Number(variance.toFixed(2));
  if (clean === 0) {
    return isCurrency ? '$0' : '0';
  }
  const absFormatted = Math.abs(clean).toLocaleString('en-US');
  const sign = clean > 0 ? '+' : '-';
  return isCurrency ? `${sign}$${absFormatted}` : `${sign}${absFormatted}`;
}

export function computePerformanceComparison(
  analytics: AdminAnalyticsSummary,
  targets?: Partial<AdminPerformanceTargets>
): PerformanceComparisonRow[] {
  const monthlyRequestsExpected = resolvePositiveTarget(
    targets?.monthlyRequests,
    DEFAULT_PERFORMANCE_TARGETS.monthlyRequests
  );
  const activeMerchantsExpected = resolvePositiveTarget(
    targets?.activeMerchants,
    DEFAULT_PERFORMANCE_TARGETS.activeMerchants
  );
  const pointsRevenueExpected = resolvePositiveTarget(
    targets?.pointsRevenueUsd,
    DEFAULT_PERFORMANCE_TARGETS.pointsRevenueUsd
  );

  const specs: Array<{
    id: PerformanceComparisonRow['id'];
    label: string;
    unitLabel: string;
    isCurrency: boolean;
    expected: number;
    actual: number;
  }> = [
    {
      id: 'monthly_requests',
      label: 'الطلبات الشهرية',
      unitLabel: 'طلب / شهر',
      isCurrency: false,
      expected: monthlyRequestsExpected,
      actual: analytics.requestsLast30d,
    },
    {
      id: 'active_merchants',
      label: 'التجار النشطون',
      unitLabel: 'تاجر نشط',
      isCurrency: false,
      expected: activeMerchantsExpected,
      actual: analytics.activeMerchantsCount,
    },
    {
      id: 'points_revenue',
      label: 'إيرادات النقاط',
      unitLabel: 'دولار ($)',
      isCurrency: true,
      expected: pointsRevenueExpected,
      actual: analytics.totalConfirmedRevenueUsd,
    },
  ];

  return specs.map((item) => {
    const variance = Number((item.actual - item.expected).toFixed(2));
    const achievementPercent =
      item.expected > 0 ? Math.round((item.actual / item.expected) * 100) : 100;
    const variancePercent =
      item.expected > 0
        ? Math.round(((item.actual - item.expected) / item.expected) * 100)
        : 0;
    const { status, statusLabel } = classifyPerformanceStatus(item.actual, item.expected);

    return {
      ...item,
      variance,
      variancePercent,
      achievementPercent,
      status,
      statusLabel,
    };
  });
}

export interface SalesLedgerSummary {
  completedSalesCount: number;
  incompleteSalesCount: number;
  openIncompleteCount: number;
  expiredOrRefundedCount: number;
  autoRefund24hCount: number;
  autoRefund24hRate: number;
  totalDealsCount: number;
  completionRate: number;
  exceptionalTicketIds: string[];
}

export interface SalesVerificationCase {
  matchedBy: 'request' | 'quote' | 'ticket';
  request?: MarketplaceRequest;
  quotes: Quote[];
  ticket?: SupportTicket;
  refundablePointsTotal: number;
  canApproveExceptionalRefund: boolean;
  canCloseExceptionalCase: boolean;
}

export interface SalesCompletedListItem {
  requestId: string;
  title: string;
  categoryName: string;
  createdAt: string;
  quotesCount: number;
  acceptedPriceLabel?: string;
  statusLabel: string;
}

export type SalesIncompleteCategory = 'incomplete' | 'cancelled_refunded' | 'no_agreement';

export interface SalesIncompleteListItem {
  requestId: string;
  title: string;
  categoryName: string;
  createdAt: string;
  quotesCount: number;
  incompleteCategory: SalesIncompleteCategory;
  statusLabel: string;
}

export interface SalesAutoRefundListItem {
  requestId: string;
  title: string;
  categoryName: string;
  createdAt: string;
  quotesCount: number;
  refundedAwardPoints: number;
  statusLabel: string;
}

export interface SalesLedgerLists {
  completedItems: SalesCompletedListItem[];
  incompleteItems: SalesIncompleteListItem[];
  autoRefundItems: SalesAutoRefundListItem[];
}

function isExceptionalSupportTicket(t: SupportTicket): boolean {
  return (
    t.status === 'open' &&
    /وهمي|خلل|تقني|عطل|بلاغ|شكوى|استثنائي/i.test(`${t.subject} ${t.message}`)
  );
}

function getRequestRefundablePointsTotal(reqQuotes: Quote[]): number {
  return reqQuotes.reduce(
    (sum, q) => sum + getQuoteRefundablePoints(q).awardPoints,
    0
  );
}

function canAdminInterveneOnRequest(
  req: MarketplaceRequest,
  reqQuotes: Quote[]
): boolean {
  if (req.refundStatus === 'approved' || req.status === 'expired') {
    return false;
  }
  return getRequestRefundablePointsTotal(reqQuotes) > 0;
}

export function computeSalesLedgerSummary(
  requests: MarketplaceRequest[],
  quotes: Quote[],
  supportTickets: SupportTicket[] = []
): SalesLedgerSummary {
  let completedSalesCount = 0;
  let openIncompleteCount = 0;
  let expiredOrRefundedCount = 0;
  let autoRefund24hCount = 0;

  for (const req of requests) {
    const isCompleted = req.status === 'awarded';
    if (isCompleted) {
      completedSalesCount += 1;
    } else if (req.status === 'expired') {
      expiredOrRefundedCount += 1;
      if (req.refundStatus === 'approved') {
        autoRefund24hCount += 1;
      }
    } else {
      openIncompleteCount += 1;
    }
  }

  const incompleteSalesCount = openIncompleteCount + expiredOrRefundedCount;
  const totalDealsCount = requests.length;
  const completionRate =
    totalDealsCount > 0 ? Math.round((completedSalesCount / totalDealsCount) * 100) : 0;
  const autoRefund24hRate =
    totalDealsCount > 0 ? Math.round((autoRefund24hCount / totalDealsCount) * 100) : 0;

  const exceptionalTicketIds = supportTickets
    .filter(isExceptionalSupportTicket)
    .map((t) => t.id);

  return {
    completedSalesCount,
    incompleteSalesCount,
    openIncompleteCount,
    expiredOrRefundedCount,
    autoRefund24hCount,
    autoRefund24hRate,
    totalDealsCount,
    completionRate,
    exceptionalTicketIds,
  };
}

export function lookupSalesVerificationCase(
  rawRef: string,
  data: {
    requests: MarketplaceRequest[];
    quotes: Quote[];
    supportTickets?: SupportTicket[];
  }
): SalesVerificationCase | null {
  const query = rawRef.trim().replace(/^#/, '').toLowerCase();
  if (!query) return null;

  const { requests, quotes, supportTickets = [] } = data;

  const directReq =
    requests.find((r) => r.id.toLowerCase() === query) ??
    requests.find((r) => r.id.toLowerCase().includes(query));
  if (directReq) {
    const reqQuotes = quotes.filter((q) => q.requestId === directReq.id);
    const refundablePointsTotal = getRequestRefundablePointsTotal(reqQuotes);
    const canApproveExceptionalRefund = canAdminInterveneOnRequest(directReq, reqQuotes);
    const canCloseExceptionalCase =
      directReq.status !== 'expired' &&
      directReq.refundStatus !== 'approved' &&
      directReq.refundStatus !== 'rejected' &&
      ((directReq.status === 'open' && !directReq.openedByCustomer) ||
        (directReq.status === 'awarded' && !directReq.customerInteractedAfterAward));
    return {
      matchedBy: 'request',
      request: directReq,
      quotes: reqQuotes,
      refundablePointsTotal,
      canApproveExceptionalRefund,
      canCloseExceptionalCase,
    };
  }

  const matchedQuote = quotes.find((q) => q.id.toLowerCase() === query);
  if (matchedQuote) {
    const linkedReq = requests.find((r) => r.id === matchedQuote.requestId);
    const reqQuotes = linkedReq
      ? quotes.filter((q) => q.requestId === linkedReq.id)
      : [matchedQuote];
    const refundablePointsTotal = getRequestRefundablePointsTotal(reqQuotes);
    const canApproveExceptionalRefund = Boolean(
      linkedReq && canAdminInterveneOnRequest(linkedReq, reqQuotes)
    );
    const canCloseExceptionalCase = Boolean(
      linkedReq &&
        linkedReq.status !== 'expired' &&
        linkedReq.refundStatus !== 'approved' &&
        linkedReq.refundStatus !== 'rejected' &&
        ((linkedReq.status === 'open' && !linkedReq.openedByCustomer) ||
          (linkedReq.status === 'awarded' && !linkedReq.customerInteractedAfterAward))
    );
    return {
      matchedBy: 'quote',
      request: linkedReq,
      quotes: reqQuotes,
      refundablePointsTotal,
      canApproveExceptionalRefund,
      canCloseExceptionalCase,
    };
  }

  const matchedTicket = supportTickets.find((t) => t.id.toLowerCase() === query);
  if (matchedTicket) {
    const relatedReq = requests.find(
      (r) =>
        matchedTicket.subject.includes(r.id) ||
        matchedTicket.message.includes(r.id) ||
        (matchedTicket.senderRole === 'customer' && r.customerId === matchedTicket.senderId)
    );
    const reqQuotes = relatedReq
      ? quotes.filter((q) => q.requestId === relatedReq.id)
      : [];
    const refundablePointsTotal = getRequestRefundablePointsTotal(reqQuotes);
    const canApproveExceptionalRefund = Boolean(
      relatedReq && canAdminInterveneOnRequest(relatedReq, reqQuotes)
    );
    const canCloseExceptionalCase = matchedTicket.status === 'open';
    return {
      matchedBy: 'ticket',
      request: relatedReq,
      quotes: reqQuotes,
      ticket: matchedTicket,
      refundablePointsTotal,
      canApproveExceptionalRefund,
      canCloseExceptionalCase,
    };
  }

  return null;
}

export function buildSalesLedgerLists(
  requests: MarketplaceRequest[],
  quotes: Quote[]
): SalesLedgerLists {
  const quotesByReq = new Map<string, Quote[]>();
  for (const q of quotes) {
    const arr = quotesByReq.get(q.requestId) ?? [];
    arr.push(q);
    quotesByReq.set(q.requestId, arr);
  }

  const completedItems: SalesCompletedListItem[] = [];
  const incompleteItems: SalesIncompleteListItem[] = [];
  const autoRefundItems: SalesAutoRefundListItem[] = [];

  const sortedRequests = [...requests].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );

  for (const req of sortedRequests) {
    const reqQuotes = quotesByReq.get(req.id) ?? [];
    const isCompleted = req.status === 'awarded';
    const refundablePointsTotal = getRequestRefundablePointsTotal(reqQuotes);

    if (isCompleted) {
      const acceptedQuote =
        reqQuotes.find((q) => q.id === req.awardedQuoteId) ??
        reqQuotes.find((q) => q.status === 'accepted');
      completedItems.push({
        requestId: req.id,
        title: req.title,
        categoryName: req.categoryName,
        createdAt: req.createdAt,
        quotesCount: reqQuotes.length,
        acceptedPriceLabel: acceptedQuote
          ? formatMoney(acceptedQuote.price, acceptedQuote.currency)
          : undefined,
        statusLabel: req.customerInteractedAfterAward
          ? 'فرصة مكتملة · تم فتح التواصل'
          : 'بيعة معتمدة · بانتظار فتح التواصل',
      });
    } else {
      let incompleteCategory: SalesIncompleteCategory;
      let statusLabel: string;

      if (req.status === 'expired' && req.refundStatus === 'approved') {
        incompleteCategory = 'cancelled_refunded';
        statusLabel = 'مستردة تلقائياً (24 ساعة بدون تفاعل)';
        autoRefundItems.push({
          requestId: req.id,
          title: req.title,
          categoryName: req.categoryName,
          createdAt: req.createdAt,
          quotesCount: reqQuotes.length,
          refundedAwardPoints: refundablePointsTotal,
          statusLabel: 'استرداد تلقائي لنقاط الاعتماد (بقاء 1 نقطة دخول)',
        });
      } else if (req.status === 'expired') {
        incompleteCategory = 'no_agreement';
        statusLabel = 'لم يتم الاتفاق · منتهية';
      } else if (!req.openedByCustomer) {
        incompleteCategory = 'incomplete';
        statusLabel = 'غير مكتملة · لم يُفتح من المشتري';
      } else if (reqQuotes.length === 0) {
        incompleteCategory = 'incomplete';
        statusLabel = 'غير مكتملة · بانتظار العروض';
      } else {
        incompleteCategory = 'no_agreement';
        statusLabel = 'لم يتم الاتفاق بعد';
      }

      incompleteItems.push({
        requestId: req.id,
        title: req.title,
        categoryName: req.categoryName,
        createdAt: req.createdAt,
        quotesCount: reqQuotes.length,
        incompleteCategory,
        statusLabel,
      });
    }
  }

  return {
    completedItems,
    incompleteItems,
    autoRefundItems,
  };
}

// ----------------------------------------------------------------------------
// First-Time Merchant Onboarding Validation, State & Persistence Helpers
// ----------------------------------------------------------------------------

export interface SavedMerchantProfileSnapshot {
  id: string;
  phone?: string;
  email?: string;
  shopName: string;
  ownerName: string;
  city: string;
  district: string;
  districts?: string[];
  location?: MerchantMapLocation;
  categoryIds: string[];
  subCategoryIds?: string[];
  avatar: string;
  commercialRecord?: string;
  onboardingCompleted: boolean;
}

export function validateMerchantOnboardingStep(
  step: 1 | 2 | 3,
  data: {
    categoryIds: string[];
    subCategoryIds?: string[];
    availableSubCategoriesCount?: number;
    shopName: string;
    districts?: string[];
  }
): { valid: boolean; error?: string } {
  if (step === 1) {
    return { valid: true };
  }
  if (step === 2) {
    if (!Array.isArray(data.categoryIds) || data.categoryIds.length === 0) {
      return {
        valid: false,
        error: 'يرجى اختيار تصنيف واحد على الأقل للمتابعة إلى الخطوة التالية.',
      };
    }
    if (
      (data.availableSubCategoriesCount ?? 0) > 0 &&
      (!Array.isArray(data.subCategoryIds) || data.subCategoryIds.length === 0)
    ) {
      return {
        valid: false,
        error: 'يرجى اختيار تخصص فرعي واحد على الأقل ضمن الأقسام المختارة للمتابعة.',
      };
    }
    return { valid: true };
  }
  if (!data.shopName.trim()) {
    return {
      valid: false,
      error: 'يرجى إدخال اسم الشركة أو المحل أو الورشة للمتابعة.',
    };
  }
  if (Array.isArray(data.districts) && data.districts.length === 0) {
    return {
      valid: false,
      error: 'يرجى تحديد منطقة أو حي واحد على الأقل ضمن الأحياء المخدومة.',
    };
  }
  return { valid: true };
}

export function completeMerchantOnboardingInState(
  state: AppState,
  payload: {
    merchantId: string;
    avatar?: string;
    categoryIds: string[];
    subCategoryIds?: string[];
    shopName: string;
    city?: string;
    district?: string;
    districts?: string[];
    location?: MerchantMapLocation;
    phoneVerified?: boolean;
  }
): { nextState: AppState; error?: string; updatedMerchant?: Merchant } {
  const uniqueCategoryIds = Array.from(
    new Set(payload.categoryIds.map((id) => id.trim()).filter(Boolean))
  );
  const availableSubs = getAvailableSubCategoriesForCategories(
    state.categories,
    uniqueCategoryIds
  );
  const resolvedSubIds = Array.isArray(payload.subCategoryIds)
    ? Array.from(new Set(payload.subCategoryIds.map((id) => id.trim()).filter(Boolean)))
    : undefined;

  const step2Check = validateMerchantOnboardingStep(2, {
    categoryIds: payload.categoryIds,
    subCategoryIds: resolvedSubIds,
    availableSubCategoriesCount:
      resolvedSubIds !== undefined ? availableSubs.length : 0,
    shopName: payload.shopName,
  });
  if (!step2Check.valid) {
    return { nextState: state, error: step2Check.error };
  }
  const step3Check = validateMerchantOnboardingStep(3, {
    categoryIds: payload.categoryIds,
    shopName: payload.shopName,
    districts: payload.districts,
  });
  if (!step3Check.valid) {
    return { nextState: state, error: step3Check.error };
  }

  const target = state.merchants.find((m) => m.id === payload.merchantId);
  if (!target) {
    return { nextState: state, error: 'تعذر العثور على حساب التاجر.' };
  }

  const cleanShopName = payload.shopName.trim();
  const resolvedAvatar = payload.avatar?.trim() || target.avatar || DEFAULT_MERCHANT_AVATAR;

  const incomingDistricts = Array.isArray(payload.districts)
    ? Array.from(new Set(payload.districts.map((d) => d.trim()).filter(Boolean)))
    : [];
  const resolvedDistrict =
    incomingDistricts[0] || payload.district?.trim() || target.district;
  const resolvedDistricts =
    incomingDistricts.length > 0
      ? incomingDistricts
      : target.districts && target.districts.length > 0
        ? target.districts
        : resolvedDistrict
          ? [resolvedDistrict]
          : [];

  const finalSubCategoryIds =
    resolvedSubIds !== undefined
      ? resolvedSubIds
      : target.subCategoryIds !== undefined
        ? target.subCategoryIds
        : availableSubs.map((item) => item.subCategory.id);

  const nextCity = payload.city?.trim() || target.city;
  const updatedMerchant: Merchant = {
    ...target,
    shopName: cleanShopName,
    categoryIds: uniqueCategoryIds,
    subCategoryIds: finalSubCategoryIds,
    avatar: resolvedAvatar,
    city: nextCity,
    district: resolvedDistrict,
    districts: resolvedDistricts,
    location: payload.location ?? target.location ?? resolveMerchantMapLocation({ city: nextCity }),
    onboardingCompleted: true,
    phoneVerified:
      payload.phoneVerified ?? target.phoneVerified ?? Boolean(validateSyrianPhone(target.phone).valid),
  };

  return {
    updatedMerchant,
    nextState: {
      ...state,
      merchants: state.merchants.map((m) =>
        m.id === payload.merchantId ? updatedMerchant : m
      ),
      session: {
        ...state.session,
        activeMerchantId: updatedMerchant.id,
        onboardingCompleted: true,
      },
    },
  };
}

export function buildMerchantLookupKeys(params: {
  userId?: string;
  phone?: string;
  email?: string;
}): string[] {
  const keys: string[] = [];
  if (params.userId?.trim()) {
    keys.push(`id:${params.userId.trim()}`);
  }
  if (params.email?.trim()) {
    keys.push(`email:${params.email.trim().toLowerCase()}`);
  }
  if (params.phone?.trim()) {
    const validated = validateSyrianPhone(params.phone);
    const cleanPhone = validated.normalized || params.phone.trim();
    if (cleanPhone) {
      keys.push(`phone:${cleanPhone}`);
    }
  }
  return keys;
}

const LEGACY_SEED_MERCHANT_IDS = new Set(['merch_1', 'merch_2', 'merch_3', 'merch_4']);

export function loadSavedMerchantProfiles(
  storage?: Pick<Storage, 'getItem'> | null
): Record<string, SavedMerchantProfileSnapshot> {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!targetStorage) return {};
  try {
    const raw = targetStorage.getItem(ONBOARDED_MERCHANTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const sanitized: Record<string, SavedMerchantProfileSnapshot> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, SavedMerchantProfileSnapshot>)) {
      if (v && typeof v === 'object' && !LEGACY_SEED_MERCHANT_IDS.has(v.id)) {
        sanitized[k] = v;
      }
    }
    return sanitized;
  } catch {
    return {};
  }
}

export function saveMerchantOnboardingSnapshot(
  snapshot: SavedMerchantProfileSnapshot,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): void {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!targetStorage) return;
  try {
    const current = loadSavedMerchantProfiles(targetStorage);
    const keys = buildMerchantLookupKeys({
      userId: snapshot.id,
      phone: snapshot.phone,
      email: snapshot.email,
    });
    const next = { ...current };
    for (const k of keys) {
      next[k] = snapshot;
    }
    targetStorage.setItem(ONBOARDED_MERCHANTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / security errors
  }
}

export function findSavedMerchantSnapshot(
  params: { userId?: string; phone?: string; email?: string },
  storage?: Pick<Storage, 'getItem'> | null
): SavedMerchantProfileSnapshot | null {
  const map = loadSavedMerchantProfiles(storage);
  const keys = buildMerchantLookupKeys(params);
  for (const k of keys) {
    const found = map[k];
    if (found && found.onboardingCompleted) {
      return found;
    }
  }
  return null;
}

export function getMerchantRegisteredCategories(
  categories: CategoryConfig[],
  merchant: Pick<Merchant, 'categoryIds'>
): CategoryConfig[] {
  if (!merchant.categoryIds?.length) return [];
  const byId = new Map(categories.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const result: CategoryConfig[] = [];
  for (const id of merchant.categoryIds) {
    if (seen.has(id)) continue;
    const match = byId.get(id);
    if (match) {
      seen.add(id);
      result.push(match);
    }
  }
  return result;
}

// ----------------------------------------------------------------------------
// Customer Request Anti-Spam Quality Validation & Open Request Cap
// ----------------------------------------------------------------------------

export const MIN_REQUEST_DESCRIPTION_LENGTH = 15;
export const MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA = 5;
export const MAX_REQUEST_DESCRIPTION_LENGTH = 500;
export const DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER = 3;
export const DEFAULT_MAX_VOICE_NOTE_SECONDS = 30;
export const MIN_VOICE_NOTE_SECONDS = 5;
export const MAX_VOICE_NOTE_SECONDS = 120;

export function resolveMaxVoiceNoteSeconds(settings?: Partial<AdminSettings> | null): number {
  const raw = Number(settings?.maxVoiceNoteSeconds);
  if (!Number.isFinite(raw) || raw <= 0) {
    return DEFAULT_MAX_VOICE_NOTE_SECONDS;
  }
  return Math.min(MAX_VOICE_NOTE_SECONDS, Math.max(MIN_VOICE_NOTE_SECONDS, Math.round(raw)));
}

export function countMeaningfulDescriptionChars(text: string): number {
  return text.trim().replace(/\s+/g, '').length;
}

export function hasRepeatedOrRandomChars(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) return false;
  // 4+ identical consecutive characters (e.g. اااا, ههههه, aaaa, 1111)
  if (/(.)\1{3,}/u.test(normalized)) {
    return true;
  }
  const compact = normalized.replace(/\s+/g, '');
  // Low distinct character variety across >= 10 chars (e.g. ضصضصضصضصضص or ababababab)
  if (compact.length >= 10 && new Set(compact).size <= 4) {
    return true;
  }
  // Low distinct character variety across 5-9 chars (e.g. ضصضصض, ababa, 12121)
  if (compact.length >= 5 && new Set(compact).size <= 2) {
    return true;
  }
  // Same token repeated 3+ times consecutively
  if (/\b(\S+)(?:\s+\1){2,}\b/iu.test(normalized)) {
    return true;
  }
  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length >= 3 && new Set(words).size === 1) {
    return true;
  }
  return false;
}

export function validateRequestTextQuality(
  text: string,
  options?: { hasMediaAttachment?: boolean }
): {
  valid: boolean;
  error?: string;
  compactLength: number;
} {
  const hasMedia = Boolean(options?.hasMediaAttachment);
  const minRequired = hasMedia
    ? MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA
    : MIN_REQUEST_DESCRIPTION_LENGTH;
  const normalized = text.trim().replace(/\s+/g, ' ');
  const compact = normalized.replace(/\s+/g, '');
  const compactLength = compact.length;

  if (compactLength < minRequired) {
    return {
      valid: false,
      compactLength,
      error: hasMedia
        ? `يرجى كتابة عنوان أو وصف مختصر للطلب (${MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA} أحرف على الأقل) لتوضيح المرفق الصوتي أو الصورة.`
        : `يرجى كتابة وصف واضح ومختصر للطلب (${MIN_REQUEST_DESCRIPTION_LENGTH} حرفاً على الأقل بدون فراغات) لمنع الطلبات العشوائية.`,
    };
  }

  if (normalized.length > MAX_REQUEST_DESCRIPTION_LENGTH) {
    return {
      valid: false,
      compactLength,
      error: `وصف الطلب طويل جداً؛ يرجى كتابة وصف واضح ومختصر لا يتجاوز ${MAX_REQUEST_DESCRIPTION_LENGTH} حرفاً.`,
    };
  }

  if (hasRepeatedOrRandomChars(normalized)) {
    return {
      valid: false,
      compactLength,
      error:
        'يحتوي الوصف على أحرف أو كلمات عشوائية متكررة. يرجى كتابة وصف واضح يوضح الخدمة المطلوبة.',
    };
  }

  const letters = compact.match(/[\u0600-\u06FFa-zA-Z]/g) ?? [];
  const minLetters = hasMedia ? 4 : 8;
  if (letters.length < minLetters || letters.length / compactLength < 0.45) {
    return {
      valid: false,
      compactLength,
      error: 'يرجى توضيح الطلب بكلمات مفهومة بدلاً من الأرقام أو الرموز فقط.',
    };
  }

  if (!hasMedia) {
    const words = normalized.split(/\s+/).filter((w) => w.length >= 2);
    if (words.length < 2) {
      return {
        valid: false,
        compactLength,
        error: 'يرجى كتابة كلمتين واضحتين على الأقل لوصف طلبك بدقة.',
      };
    }
  }

  return { valid: true, compactLength };
}

export function validateCustomerRequestSubmission(params: {
  city: string;
  district: string;
  title?: string;
  description: string;
  validCities: Record<string, string[]>;
  hasVoiceNote?: boolean;
  attachmentsCount?: number;
  hasMediaAttachment?: boolean;
}): { valid: boolean; error?: string } {
  const cleanCity = params.city.trim();
  const cleanDistrict = params.district.trim();
  const allowedDistricts = params.validCities[cleanCity];

  if (!cleanCity || !allowedDistricts || !cleanDistrict) {
    return {
      valid: false,
      error: 'يرجى تحديد المحافظة والحي أو المنطقة للمتابعة.',
    };
  }

  const cleanTitle = params.title?.trim() ?? '';
  if (cleanTitle && hasRepeatedOrRandomChars(cleanTitle)) {
    return {
      valid: false,
      error: 'عنوان الطلب يحتوي على أحرف متكررة أو غير واضحة. يرجى تعديله.',
    };
  }

  const hasMedia = Boolean(
    params.hasMediaAttachment ||
      params.hasVoiceNote ||
      (typeof params.attachmentsCount === 'number' && params.attachmentsCount > 0)
  );

  if (hasMedia) {
    const descTrimmed = params.description.trim();
    if (descTrimmed.length > 0) {
      const descCheck = validateRequestTextQuality(params.description, {
        hasMediaAttachment: true,
      });
      if (!descCheck.valid) {
        return { valid: false, error: descCheck.error };
      }
      return { valid: true };
    }
    if (cleanTitle.length > 0) {
      const titleCheck = validateRequestTextQuality(cleanTitle, {
        hasMediaAttachment: true,
      });
      if (!titleCheck.valid) {
        return { valid: false, error: titleCheck.error };
      }
      return { valid: true };
    }
    return {
      valid: false,
      error: `يرجى كتابة عنوان مختصر للطلب (${MIN_REQUEST_SHORT_LENGTH_WITH_MEDIA} أحرف على الأقل) مع المرفق الصوتي أو الصورة.`,
    };
  }

  const descCheck = validateRequestTextQuality(params.description, {
    hasMediaAttachment: false,
  });
  if (!descCheck.valid) {
    return { valid: false, error: descCheck.error };
  }

  return { valid: true };
}

export function canCustomerCreateOpenRequest(params: {
  requests: MarketplaceRequest[];
  customerId: string;
  maxOpenRequestsPerCustomer: number;
}): {
  allowed: boolean;
  openCount: number;
  maxAllowed: number;
  error?: string;
} {
  const maxAllowed = Math.max(
    1,
    Math.round(
      Number.isFinite(params.maxOpenRequestsPerCustomer) &&
        params.maxOpenRequestsPerCustomer > 0
        ? params.maxOpenRequestsPerCustomer
        : DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER
    )
  );
  const openCount = params.requests.filter(
    (r) => r.customerId === params.customerId && r.status === 'open'
  ).length;

  if (openCount >= maxAllowed) {
    return {
      allowed: false,
      openCount,
      maxAllowed,
      error: `وصلت إلى الحد الأقصى للطلبات المفتوحة في الوقت نفسه (${openCount} من ${maxAllowed}). يرجى اعتماد عرض أو انتظار إغلاق طلب مفتوح قبل إرسال طلب جديد.`,
    };
  }

  return { allowed: true, openCount, maxAllowed };
}

export interface CustomerOpenRequestSummary {
  customerId: string;
  customerName: string;
  customerPhone: string;
  phoneVerified: boolean;
  city: string;
  district: string;
  openCount: number;
  awardedCount: number;
  totalCount: number;
  maxAllowed: number;
  atLimit: boolean;
}

export function buildCustomerOpenRequestSummaries(
  requests: MarketplaceRequest[],
  maxOpenRequestsPerCustomer: number
): CustomerOpenRequestSummary[] {
  const maxAllowed = Math.max(
    1,
    Math.round(
      Number.isFinite(maxOpenRequestsPerCustomer) &&
        maxOpenRequestsPerCustomer > 0
        ? maxOpenRequestsPerCustomer
        : DEFAULT_MAX_OPEN_REQUESTS_PER_CUSTOMER
    )
  );
  const map = new Map<string, CustomerOpenRequestSummary>();

  for (const req of requests) {
    const existing = map.get(req.customerId);
    const isPhoneVerified = Boolean(validateSyrianPhone(req.customerPhone).valid);
    if (!existing) {
      map.set(req.customerId, {
        customerId: req.customerId,
        customerName: req.customerName,
        customerPhone: req.customerPhone,
        phoneVerified: isPhoneVerified,
        city: req.city,
        district: req.district,
        openCount: req.status === 'open' ? 1 : 0,
        awardedCount: req.status === 'awarded' ? 1 : 0,
        totalCount: 1,
        maxAllowed,
        atLimit: req.status === 'open' && 1 >= maxAllowed,
      });
    } else {
      existing.totalCount += 1;
      if (req.status === 'open') existing.openCount += 1;
      if (req.status === 'awarded') existing.awardedCount += 1;
      if (isPhoneVerified) existing.phoneVerified = true;
      existing.atLimit = existing.openCount >= maxAllowed;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.openCount - a.openCount || b.totalCount - a.totalCount
  );
}

// ----------------------------------------------------------------------------
// Merchant Referral System ("نظام دعوة التجار مقابل نقاط")
// ----------------------------------------------------------------------------

export function normalizeReferralCode(code: string): string {
  return normalizeArabicDigits(code ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function deriveFallbackReferralCode(merchantId: string): string {
  let hash = 0;
  for (let i = 0; i < merchantId.length; i += 1) {
    hash = (hash * 31 + merchantId.charCodeAt(i)) % 9000;
  }
  const num = 1000 + Math.abs(hash);
  return `MUN-${num}`;
}

export function generateUniqueReferralCode(
  existingMerchants: Array<Pick<Merchant, 'referralCode'>>,
  seedHint?: string
): string {
  const taken = new Set(
    existingMerchants
      .map((m) => (m.referralCode ? normalizeReferralCode(m.referralCode) : ''))
      .filter(Boolean)
  );

  if (seedHint) {
    const candidate = deriveFallbackReferralCode(seedHint);
    if (!taken.has(candidate)) return candidate;
  }

  for (let i = 0; i < 100; i += 1) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const code = `MUN-${num}`;
    if (!taken.has(code)) return code;
  }

  const tail = String(Date.now()).slice(-4);
  return `MUN-${tail}`;
}

export function resolveMerchantReferralCode(
  merchant: Pick<Merchant, 'id' | 'referralCode'>
): string {
  const normalized = merchant.referralCode ? normalizeReferralCode(merchant.referralCode) : '';
  return normalized || deriveFallbackReferralCode(merchant.id);
}

export function validateReferralCodeRegistration(params: {
  code?: string;
  candidateMerchantId?: string;
  candidatePhone?: string;
  merchants: Merchant[];
  referralEnabled?: boolean;
}): {
  valid: boolean;
  normalizedCode?: string;
  inviter?: Merchant;
  error?: string;
} {
  const normalizedCode = normalizeReferralCode(params.code ?? '');
  if (!normalizedCode) {
    return { valid: true };
  }

  if (params.referralEnabled === false) {
    return {
      valid: false,
      error: 'نظام دعوة التجار متوقف حالياً من الإدارة. يرجى ترك خانة كود الدعوة فارغة للمتابعة.',
    };
  }

  const inviter = params.merchants.find(
    (m) => resolveMerchantReferralCode(m) === normalizedCode
  );
  if (!inviter) {
    return {
      valid: false,
      error: 'كود الدعوة غير موجود. تأكد من كتابته مثل MUN-1001 أو اترك الخانة فارغة.',
    };
  }

  if (params.candidateMerchantId && inviter.id === params.candidateMerchantId) {
    return {
      valid: false,
      error: 'لا يمكنك استخدام كود الدعوة الخاص بحسابك لنفسك.',
    };
  }

  const inviterPhoneNorm = validateSyrianPhone(inviter.phone).normalized;
  const candidatePhoneNorm = params.candidatePhone
    ? validateSyrianPhone(params.candidatePhone).normalized
    : '';
  if (inviterPhoneNorm && candidatePhoneNorm && inviterPhoneNorm === candidatePhoneNorm) {
    return {
      valid: false,
      error: 'لا يمكن استخدام كود دعوة مرتبط بنفس رقم الهاتف المسجل للداعي.',
    };
  }

  return {
    valid: true,
    normalizedCode,
    inviter,
  };
}

export function registerMerchantReferralInState(
  state: AppState,
  params: {
    invitedMerchant: Merchant;
    referralCode?: string;
    nowIso?: string;
  }
): { nextState: AppState; error?: string; referral?: MerchantReferral } {
  const { invitedMerchant, referralCode } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();
  const normalized = normalizeReferralCode(referralCode ?? '');

  if (!normalized) {
    return { nextState: state };
  }

  // Prevent duplicate referral link for the same invited merchant
  if (
    invitedMerchant.referredByMerchantId ||
    (state.referrals ?? []).some((r) => r.invitedMerchantId === invitedMerchant.id)
  ) {
    return { nextState: state };
  }

  const check = validateReferralCodeRegistration({
    code: normalized,
    candidateMerchantId: invitedMerchant.id,
    candidatePhone: invitedMerchant.phone,
    merchants: state.merchants,
    referralEnabled: state.adminSettings.referralEnabled,
  });

  if (!check.valid || !check.inviter || !check.normalizedCode) {
    return { nextState: state, error: check.error };
  }

  const inviter = check.inviter;
  const referral: MerchantReferral = {
    id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    inviterMerchantId: inviter.id,
    inviterCode: check.normalizedCode,
    invitedMerchantId: invitedMerchant.id,
    invitedShopName: invitedMerchant.shopName.trim() || invitedMerchant.ownerName || 'تاجر جديد',
    invitedPhone: invitedMerchant.phone,
    status: 'pending_activation',
    adminApproved: false,
    hasApprovedTopUp: false,
    rewardPoints: 0,
    createdAt: nowIso,
  };

  return {
    referral,
    nextState: {
      ...state,
      merchants: state.merchants.map((m) =>
        m.id === invitedMerchant.id
          ? {
              ...m,
              referredByMerchantId: inviter.id,
              referredByCode: check.normalizedCode,
            }
          : m
      ),
      referrals: [referral, ...(state.referrals ?? [])],
    },
  };
}

export function merchantHasCompletedTopUp(
  state: Pick<AppState, 'topUpRequests' | 'paymentTransactions'>,
  merchantId: string
): boolean {
  const approvedManual = (state.topUpRequests ?? []).some(
    (t) => t.merchantId === merchantId && t.status === 'approved'
  );
  if (approvedManual) return true;
  return (state.paymentTransactions ?? []).some(
    (tx) => tx.merchantId === merchantId && tx.status === 'completed'
  );
}

/**
 * Evaluates all merchant referral records.
 * Anti-fraud rule: Bonus points are credited to the inviter ONLY after BOTH:
 * 1) Invited merchant is verified/approved by Admin (`verified === true`), AND
 * 2) Invited merchant completed at least one approved points top-up.
 * Idempotent: each referral can be rewarded at most once.
 */
export function evaluateMerchantReferralsInState(
  state: AppState,
  nowIso: string = new Date().toISOString()
): AppState {
  const currentReferrals = state.referrals ?? [];
  if (currentReferrals.length === 0) return state;

  const referralEnabled = state.adminSettings.referralEnabled !== false;
  const configuredPoints = Math.max(
    1,
    Math.round(
      Number.isFinite(state.adminSettings.referralRewardPoints) &&
        (state.adminSettings.referralRewardPoints ?? 0) > 0
        ? (state.adminSettings.referralRewardPoints as number)
        : DEFAULT_REFERRAL_REWARD_POINTS
    )
  );

  let changed = false;
  let nextMerchants = [...state.merchants];
  let nextLedger = [...state.walletLedger];

  const nextReferrals: MerchantReferral[] = currentReferrals.map((ref) => {
    if (ref.status === 'completed_rewarded') {
      return ref;
    }

    const invited = nextMerchants.find((m) => m.id === ref.invitedMerchantId);
    if (!invited) return ref;

    const latestShopName = invited.shopName.trim() || ref.invitedShopName;
    const adminApproved = Boolean(invited.verified);
    const hasTopUp = merchantHasCompletedTopUp(state, invited.id);

    if (!adminApproved || !hasTopUp) {
      if (
        ref.adminApproved !== adminApproved ||
        ref.hasApprovedTopUp !== hasTopUp ||
        ref.invitedShopName !== latestShopName
      ) {
        changed = true;
        return {
          ...ref,
          invitedShopName: latestShopName,
          adminApproved,
          hasApprovedTopUp: hasTopUp,
          status: 'pending_activation' as ReferralStatus,
        };
      }
      return ref;
    }

    // Both conditions satisfied!
    if (!referralEnabled) {
      if (
        ref.status !== 'activated_and_topped_up' ||
        !ref.adminApproved ||
        !ref.hasApprovedTopUp
      ) {
        changed = true;
        return {
          ...ref,
          invitedShopName: latestShopName,
          adminApproved: true,
          hasApprovedTopUp: true,
          status: 'activated_and_topped_up' as ReferralStatus,
          rewardPoints: 0,
        };
      }
      return ref;
    }

    const inviterIndex = nextMerchants.findIndex((m) => m.id === ref.inviterMerchantId);
    if (inviterIndex === -1) return ref;

    const inviter = nextMerchants[inviterIndex];
    changed = true;
    nextMerchants[inviterIndex] = {
      ...inviter,
      pointsBalance: inviter.pointsBalance + configuredPoints,
    };

    nextLedger = [
      {
        id: `led_ref_${ref.id}`,
        merchantId: inviter.id,
        type: 'referral_bonus',
        amount: configuredPoints,
        description: `مكافأة دعوة تاجر (${latestShopName}) بعد اعتماد الإدارة وأول شحن نقاط`,
        createdAt: nowIso,
      },
      ...nextLedger,
    ];

    return {
      ...ref,
      invitedShopName: latestShopName,
      adminApproved: true,
      hasApprovedTopUp: true,
      status: 'completed_rewarded' as ReferralStatus,
      rewardPoints: configuredPoints,
      completedAt: nowIso,
    };
  });

  if (!changed) return state;

  return {
    ...state,
    merchants: nextMerchants,
    walletLedger: nextLedger,
    referrals: nextReferrals,
  };
}

export const SYRIAN_CITY_COORDINATES: Record<
  string,
  { lat: number; lng: number }
> = {
  دمشق: { lat: 33.5138, lng: 36.2765 },
  'ريف دمشق': { lat: 33.485, lng: 36.32 },
  حلب: { lat: 36.2021, lng: 37.1343 },
  حمص: { lat: 34.7324, lng: 36.7137 },
  حماة: { lat: 35.1318, lng: 36.7578 },
  اللاذقية: { lat: 35.5317, lng: 35.7901 },
  طرطوس: { lat: 34.889, lng: 35.8866 },
};

export function resolveMerchantMapLocation(
  merchantOrCity?: Partial<Pick<Merchant, 'city' | 'district' | 'districts' | 'location'>> | string
): MerchantMapLocation {
  if (
    merchantOrCity &&
    typeof merchantOrCity === 'object' &&
    merchantOrCity.location &&
    Number.isFinite(merchantOrCity.location.lat) &&
    Number.isFinite(merchantOrCity.location.lng)
  ) {
    return merchantOrCity.location;
  }
  const cityName =
    typeof merchantOrCity === 'string'
      ? merchantOrCity
      : merchantOrCity?.city || 'دمشق';
  const base = SYRIAN_CITY_COORDINATES[cityName] ?? SYRIAN_CITY_COORDINATES['دمشق'];
  const firstDistrict =
    merchantOrCity && typeof merchantOrCity === 'object'
      ? merchantOrCity.district || merchantOrCity.districts?.[0]
      : undefined;
  const districtNote = firstDistrict ? `${cityName} - ${firstDistrict}` : cityName;
  return {
    lat: base.lat,
    lng: base.lng,
    addressNote: districtNote,
  };
}

export function submitMerchantVerificationInState(
  state: AppState,
  payload: {
    merchantId: string;
    idDocumentImageUrl: string;
    selfieImageUrl: string;
    commercialRecord?: string;
    location?: MerchantMapLocation;
    nowIso?: string;
  }
): { nextState: AppState; error?: string; updatedMerchant?: Merchant } {
  const idDoc = payload.idDocumentImageUrl?.trim();
  const selfie = payload.selfieImageUrl?.trim();
  if (!idDoc) {
    return {
      nextState: state,
      error: 'يرجى إرفاق صورة الهوية الشخصية للمفوض أو التاجر.',
    };
  }
  if (!selfie) {
    return {
      nextState: state,
      error: 'يرجى إرفاق صورة شخصية حقيقية للتاجر / المفوض.',
    };
  }
  const target = state.merchants.find((m) => m.id === payload.merchantId);
  if (!target) {
    return { nextState: state, error: 'تعذر العثور على حساب التاجر.' };
  }

  const submittedAt = payload.nowIso || new Date().toISOString();
  const updatedMerchant: Merchant = {
    ...target,
    verified: false,
    verificationStatus: 'pending',
    idDocumentImageUrl: idDoc,
    selfieImageUrl: selfie,
    commercialRecord:
      payload.commercialRecord !== undefined
        ? payload.commercialRecord.trim() || target.commercialRecord
        : target.commercialRecord,
    location: payload.location ?? target.location,
    verificationSubmittedAt: submittedAt,
    verificationReviewedAt: undefined,
    verificationRejectionReason: undefined,
  };

  return {
    updatedMerchant,
    nextState: {
      ...state,
      merchants: state.merchants.map((m) =>
        m.id === payload.merchantId ? updatedMerchant : m
      ),
      quotes: state.quotes.map((q) =>
        q.merchantId === payload.merchantId ? { ...q, merchantVerified: false } : q
      ),
    },
  };
}

export function reviewMerchantVerificationInState(
  state: AppState,
  payload: {
    merchantId: string;
    approve: boolean;
    rejectionReason?: string;
    nowIso?: string;
  }
): { nextState: AppState; error?: string; updatedMerchant?: Merchant } {
  const target = state.merchants.find((m) => m.id === payload.merchantId);
  if (!target) {
    return { nextState: state, error: 'تعذر العثور على حساب التاجر.' };
  }
  const cleanReason = payload.rejectionReason?.trim() ?? '';
  if (!payload.approve && !cleanReason) {
    return {
      nextState: state,
      error: 'يرجى كتابة سبب رفض التوثيق ليظهر للتاجر ويتمكن من تصحيحه.',
    };
  }
  const reviewedAt = payload.nowIso || new Date().toISOString();
  const updatedMerchant: Merchant = {
    ...target,
    verified: payload.approve,
    verificationStatus: payload.approve ? 'verified' : 'rejected',
    verificationReviewedAt: reviewedAt,
    verificationRejectionReason: payload.approve ? undefined : cleanReason,
  };

  const updatedState: AppState = {
    ...state,
    merchants: state.merchants.map((m) =>
      m.id === payload.merchantId ? updatedMerchant : m
    ),
    quotes: state.quotes.map((q) =>
      q.merchantId === payload.merchantId
        ? { ...q, merchantVerified: payload.approve }
        : q
    ),
  };

  const evaluatedState = payload.approve
    ? evaluateMerchantReferralsInState(updatedState, reviewedAt)
    : updatedState;

  return {
    updatedMerchant:
      evaluatedState.merchants.find((m) => m.id === payload.merchantId) ??
      updatedMerchant,
    nextState: evaluatedState,
  };
}

export function verifyMerchantInState(
  state: AppState,
  merchantId: string,
  verified: boolean,
  nowIso: string = new Date().toISOString()
): AppState {
  const updated: AppState = {
    ...state,
    merchants: state.merchants.map((m) =>
      m.id === merchantId
        ? {
            ...m,
            verified,
            verificationStatus: verified ? 'verified' : 'unverified',
            verificationReviewedAt: nowIso,
            verificationRejectionReason: verified ? undefined : m.verificationRejectionReason,
          }
        : m
    ),
    quotes: state.quotes.map((q) =>
      q.merchantId === merchantId ? { ...q, merchantVerified: verified } : q
    ),
  };
  return evaluateMerchantReferralsInState(updated, nowIso);
}

export interface MerchantReferralSummary {
  totalInvites: number;
  pendingCount: number;
  activatedCount: number;
  completedCount: number;
  totalEarnedPoints: number;
  records: MerchantReferral[];
}

export function getMerchantReferralSummary(
  referrals: MerchantReferral[] | undefined,
  merchantId: string
): MerchantReferralSummary {
  const records = (referrals ?? [])
    .filter((r) => r.inviterMerchantId === merchantId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  let pendingCount = 0;
  let activatedCount = 0;
  let completedCount = 0;
  let totalEarnedPoints = 0;

  for (const r of records) {
    if (r.status === 'completed_rewarded') {
      completedCount += 1;
      totalEarnedPoints += r.rewardPoints || 0;
    } else if (r.status === 'activated_and_topped_up') {
      activatedCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  return {
    totalInvites: records.length,
    pendingCount,
    activatedCount,
    completedCount,
    totalEarnedPoints,
    records,
  };
}

export const REFERRAL_QUERY_PARAM = 'ref';

export function extractReferralCodeFromUrl(searchOrUrl?: string): string {
  if (!searchOrUrl) return '';
  try {
    let searchPart = searchOrUrl.trim();
    if (!searchPart) return '';
    if (/^https?:\/\//i.test(searchPart)) {
      searchPart = new URL(searchPart).search;
    } else if (searchPart.includes('?')) {
      searchPart = searchPart.slice(searchPart.indexOf('?'));
    }
    const clean = searchPart.startsWith('?') ? searchPart.slice(1) : searchPart;
    const params = new URLSearchParams(clean);
    const rawRef = params.get(REFERRAL_QUERY_PARAM) || params.get('REF') || '';
    const normalized = normalizeReferralCode(rawRef).replace(/[^A-Z0-9-]/g, '');
    return normalized.slice(0, 24);
  } catch {
    return '';
  }
}

export function buildMerchantReferralLink(params: {
  referralCode: string;
  baseUrl?: string;
}): string {
  const normalizedCode = normalizeReferralCode(params.referralCode).replace(/[^A-Z0-9-]/g, '');
  const fallbackBase = DEFAULT_APP_PREVIEW_URL;
  let parsed: URL;
  try {
    const candidate = params.baseUrl?.trim() || fallbackBase;
    const attempt = new URL(candidate);
    if (attempt.protocol !== 'http:' && attempt.protocol !== 'https:') {
      parsed = new URL(fallbackBase);
    } else {
      parsed = new URL(attempt.origin + attempt.pathname);
    }
  } catch {
    parsed = new URL(fallbackBase);
  }
  if (normalizedCode) {
    parsed.searchParams.set(REFERRAL_QUERY_PARAM, normalizedCode);
  }
  return parsed.toString();
}

export function buildReferralWhatsAppUrl(params: {
  shopName: string;
  referralCode: string;
  referralLink?: string;
  baseUrl?: string;
  rewardPoints?: number;
}): string {
  const pts =
    params.rewardPoints && params.rewardPoints > 0
      ? params.rewardPoints
      : DEFAULT_REFERRAL_REWARD_POINTS;
  const directLink =
    params.referralLink && /^https?:\/\//i.test(params.referralLink)
      ? params.referralLink
      : buildMerchantReferralLink({
          referralCode: params.referralCode,
          baseUrl: params.baseUrl,
        });
  const message = [
    `مرحباً، أدعوك للانضمام إلى منصة مناقصة كتاجر/مزود خدمة وتقديم عروض أسعار لطلبات الزبائن.`,
    `سجّل الآن عبر رابط الدعوة المباشر (يتم تعبئة كود الدعوة تلقائياً):`,
    directLink,
    `كود الدعوة الخاص بي: ${params.referralCode}`,
    `(من ${params.shopName} · مكافأة التفعيل والشحن ${pts} نقطة)`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

// ----------------------------------------------------------------------------
// Account Ban / Expel System ("نظام الحظر والطرد الفوري")
// ----------------------------------------------------------------------------

export function normalizeAccountPhoneForBan(rawPhone?: string): string {
  if (!rawPhone) return '';
  const validated = validateSyrianPhone(rawPhone);
  if (validated.valid) return validated.normalized;
  return normalizeArabicDigits(rawPhone).replace(/[\s()-]/g, '').trim();
}

export function loadBannedAccountsFromStorage(): BannedAccount[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(BANNED_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BannedAccount =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.accountId === 'string'
    );
  } catch {
    return [];
  }
}

export function saveBannedAccountsToStorage(bannedAccounts: BannedAccount[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!bannedAccounts || bannedAccounts.length === 0) {
      window.localStorage.removeItem(BANNED_ACCOUNTS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      BANNED_ACCOUNTS_STORAGE_KEY,
      JSON.stringify(bannedAccounts)
    );
  } catch {
    // ignore quota errors
  }
}

export function formatBannedAccountMessage(
  record?: Pick<BannedAccount, 'reason' | 'phone'>
): string {
  const cleanReason = record?.reason?.trim();
  if (cleanReason) {
    return `تم إيقاف حسابك وحظره نهائياً لمخالفة سياسة منصة مناقصة (السبب: ${cleanReason}). يُمنع استخدام نفس رقم الهاتف مستقبلاً.`;
  }
  return 'تم إيقاف حسابك وحظره نهائياً لمخالفة سياسة منصة مناقصة. يُمنع استخدام نفس رقم الهاتف مستقبلاً.';
}

export function checkAccountBanStatus(
  bannedAccounts: BannedAccount[] | undefined,
  query: { userId?: string; phone?: string; email?: string },
  merchants?: Array<Pick<Merchant, 'id' | 'phone' | 'banned' | 'bannedReason' | 'bannedAt' | 'shopName'>>
): { banned: boolean; record?: BannedAccount; message?: string } {
  const normPhone = normalizeAccountPhoneForBan(query.phone);
  const normEmail = query.email?.trim().toLowerCase() || '';
  const userId = query.userId?.trim() || '';

  const matched = (bannedAccounts ?? []).find((acc) => {
    if (userId && acc.accountId === userId) return true;
    const accPhone = normalizeAccountPhoneForBan(acc.phone);
    if (normPhone && accPhone && accPhone === normPhone) return true;
    if (normEmail && acc.email && acc.email.trim().toLowerCase() === normEmail) return true;
    return false;
  });

  if (matched) {
    return {
      banned: true,
      record: matched,
      message: formatBannedAccountMessage(matched),
    };
  }

  if (merchants && merchants.length > 0) {
    const matchedMerch = merchants.find((m) => {
      if (!m.banned) return false;
      if (userId && m.id === userId) return true;
      const mPhone = normalizeAccountPhoneForBan(m.phone);
      if (normPhone && mPhone && mPhone === normPhone) return true;
      return false;
    });
    if (matchedMerch) {
      const synth: BannedAccount = {
        id: `ban_${matchedMerch.id}`,
        role: 'merchant',
        accountId: matchedMerch.id,
        displayName: matchedMerch.shopName,
        phone: matchedMerch.phone,
        reason: matchedMerch.bannedReason || 'مخالفة سياسة المنصة',
        bannedAt: matchedMerch.bannedAt || new Date().toISOString(),
      };
      return {
        banned: true,
        record: synth,
        message: formatBannedAccountMessage(synth),
      };
    }
  }

  return { banned: false };
}

export function isRequestHiddenByBan(
  req: MarketplaceRequest,
  bannedAccounts?: BannedAccount[]
): boolean {
  if (!bannedAccounts || bannedAccounts.length === 0) return false;
  // Hide open/active requests owned by a banned user
  if (req.status !== 'open') return false;
  const reqPhone = normalizeAccountPhoneForBan(req.customerPhone);
  return bannedAccounts.some((acc) => {
    if (req.customerId && acc.accountId === req.customerId) return true;
    const accPhone = normalizeAccountPhoneForBan(acc.phone);
    if (reqPhone && accPhone && accPhone === reqPhone) return true;
    return false;
  });
}

export function isQuoteHiddenByBan(
  quote: Quote,
  bannedAccounts?: BannedAccount[],
  merchants?: Array<Pick<Merchant, 'id' | 'phone' | 'banned'>>
): boolean {
  // Never show pending/active quotes from a banned merchant
  if (quote.status === 'accepted') return false;
  const merch = merchants?.find((m) => m.id === quote.merchantId);
  if (merch?.banned) return true;
  if (!bannedAccounts || bannedAccounts.length === 0) return false;
  const qPhone = normalizeAccountPhoneForBan(quote.merchantPhone);
  return bannedAccounts.some((acc) => {
    if (acc.accountId === quote.merchantId) return true;
    const accPhone = normalizeAccountPhoneForBan(acc.phone);
    if (qPhone && accPhone && accPhone === qPhone) return true;
    return false;
  });
}

export function filterVisibleRequestsForMarketplace(
  requests: MarketplaceRequest[],
  bannedAccounts?: BannedAccount[]
): MarketplaceRequest[] {
  if (!bannedAccounts || bannedAccounts.length === 0) return requests;
  return requests.filter((req) => !isRequestHiddenByBan(req, bannedAccounts));
}

export function filterVisibleQuotesForMarketplace(
  quotes: Quote[],
  bannedAccounts?: BannedAccount[],
  merchants?: Array<Pick<Merchant, 'id' | 'phone' | 'banned'>>
): Quote[] {
  return quotes.filter((q) => !isQuoteHiddenByBan(q, bannedAccounts, merchants));
}

export function banAccountInState(
  state: AppState,
  payload: {
    role: 'customer' | 'merchant';
    accountId: string;
    displayName: string;
    phone?: string;
    email?: string;
    reason?: string;
    nowIso?: string;
  }
): { nextState: AppState; record: BannedAccount } {
  const nowIso = payload.nowIso ?? new Date().toISOString();
  const normalizedPhone = normalizeAccountPhoneForBan(payload.phone);
  const cleanReason =
    payload.reason?.trim() || 'مخالفة سياسة منصة مناقصة وتلاعب في الطلبات أو العروض';

  const existingBanned = state.bannedAccounts ?? [];
  const filteredExisting = existingBanned.filter((acc) => {
    if (acc.accountId === payload.accountId) return false;
    const accPhone = normalizeAccountPhoneForBan(acc.phone);
    if (normalizedPhone && accPhone && accPhone === normalizedPhone) return false;
    return true;
  });

  const record: BannedAccount = {
    id: `ban_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role: payload.role,
    accountId: payload.accountId,
    displayName: payload.displayName.trim() || 'حساب موقوف',
    phone: normalizedPhone || payload.phone?.trim() || '',
    email: payload.email?.trim() || undefined,
    reason: cleanReason,
    bannedAt: nowIso,
  };

  const bannedMerchantIds = new Set<string>();
  const nextMerchants = state.merchants.map((m) => {
    const mPhone = normalizeAccountPhoneForBan(m.phone);
    const matchesMerchant =
      m.id === payload.accountId ||
      (normalizedPhone && mPhone && mPhone === normalizedPhone);
    if (matchesMerchant) {
      bannedMerchantIds.add(m.id);
      return {
        ...m,
        banned: true,
        bannedReason: cleanReason,
        bannedAt: nowIso,
        isAvailable: false,
      };
    }
    return m;
  });

  const nextAdBanners = state.adBanners.map((ad) =>
    ad.merchantId && bannedMerchantIds.has(ad.merchantId)
      ? { ...ad, active: false, cancelled: true }
      : ad
  );

  const nextBookings = state.merchantAdBookings.map((b) =>
    bannedMerchantIds.has(b.merchantId) && b.status !== 'expired'
      ? { ...b, status: 'rejected' as const }
      : b
  );

  return {
    record,
    nextState: {
      ...state,
      merchants: nextMerchants,
      bannedAccounts: [record, ...filteredExisting],
      adBanners: nextAdBanners,
      merchantAdBookings: nextBookings,
    },
  };
}

export function unbanAccountInState(state: AppState, bannedId: string): AppState {
  const target = (state.bannedAccounts ?? []).find((b) => b.id === bannedId);
  if (!target) return state;
  const targetPhone = normalizeAccountPhoneForBan(target.phone);

  return {
    ...state,
    bannedAccounts: (state.bannedAccounts ?? []).filter((b) => b.id !== bannedId),
    merchants: state.merchants.map((m) => {
      const mPhone = normalizeAccountPhoneForBan(m.phone);
      const matches =
        m.id === target.accountId ||
        (targetPhone && mPhone && mPhone === targetPhone);
      return matches
        ? {
            ...m,
            banned: false,
            bannedReason: undefined,
            bannedAt: undefined,
          }
        : m;
    }),
  };
}

export interface AdminCustomerDirectoryItem {
  customerId: string;
  customerName: string;
  customerPhone: string;
  city: string;
  district: string;
  openCount: number;
  awardedCount: number;
  totalCount: number;
  phoneVerified: boolean;
  banned: boolean;
  bannedRecord?: BannedAccount;
}

export function buildAdminCustomerDirectory(
  state: Pick<AppState, 'requests' | 'supportTickets' | 'bannedAccounts' | 'adminSettings' | 'session'>
): AdminCustomerDirectoryItem[] {
  const map = new Map<string, AdminCustomerDirectoryItem>();

  const upsertEntry = (item: {
    customerId: string;
    customerName: string;
    customerPhone: string;
    city: string;
    district: string;
    status?: MarketplaceRequest['status'];
    countAsRequest?: boolean;
  }) => {
    const normPhone = normalizeAccountPhoneForBan(item.customerPhone);
    const key = normPhone || item.customerId;
    if (!key) return;
    const existing = map.get(key);
    const phoneVerified = Boolean(validateSyrianPhone(item.customerPhone).valid);
    if (!existing) {
      map.set(key, {
        customerId: item.customerId || key,
        customerName: item.customerName || 'زبون مناقصة',
        customerPhone: normPhone || item.customerPhone || '',
        city: item.city || 'دمشق',
        district: item.district || 'المزة',
        openCount: item.countAsRequest && item.status === 'open' ? 1 : 0,
        awardedCount: item.countAsRequest && item.status === 'awarded' ? 1 : 0,
        totalCount: item.countAsRequest ? 1 : 0,
        phoneVerified,
        banned: false,
      });
    } else {
      if (item.countAsRequest) {
        existing.totalCount += 1;
        if (item.status === 'open') existing.openCount += 1;
        if (item.status === 'awarded') existing.awardedCount += 1;
      }
      if (phoneVerified) existing.phoneVerified = true;
      if (item.customerName && (!existing.customerName || existing.customerName === 'زبون مناقصة')) {
        existing.customerName = item.customerName;
      }
    }
  };

  for (const req of state.requests) {
    upsertEntry({
      customerId: req.customerId,
      customerName: req.customerName,
      customerPhone: req.customerPhone,
      city: req.city,
      district: req.district,
      status: req.status,
      countAsRequest: true,
    });
  }

  for (const ticket of state.supportTickets) {
    if (ticket.senderRole === 'customer') {
      upsertEntry({
        customerId: ticket.senderId,
        customerName: ticket.senderName,
        customerPhone: ticket.senderPhone,
        city: ticket.city,
        district: 'المركز',
        countAsRequest: false,
      });
    }
  }

  if (
    state.session.isAuthenticated &&
    state.session.role === 'customer' &&
    (state.session.activeCustomerId || state.session.phone)
  ) {
    upsertEntry({
      customerId: state.session.activeCustomerId || state.session.phone,
      customerName: state.session.displayName,
      customerPhone: state.session.phone,
      city: state.session.city,
      district: state.session.district,
      countAsRequest: false,
    });
  }

  for (const banned of state.bannedAccounts ?? []) {
    if (banned.role === 'customer') {
      upsertEntry({
        customerId: banned.accountId,
        customerName: banned.displayName,
        customerPhone: banned.phone,
        city: 'دمشق',
        district: 'المركز',
        countAsRequest: false,
      });
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      const banStatus = checkAccountBanStatus(state.bannedAccounts, {
        userId: entry.customerId,
        phone: entry.customerPhone,
      });
      return {
        ...entry,
        banned: banStatus.banned,
        bannedRecord: banStatus.record,
      };
    })
    .sort((a, b) => Number(a.banned) - Number(b.banned) || b.openCount - a.openCount || b.totalCount - a.totalCount);
}



