import { supabase, STORAGE_BUCKETS } from '../lib/supabaseClient';
import type {
  AdBanner,
  AdBannerPlacement,
  AdPricingTier,
  AdTargetAudience,
  AdminSettings,
  AppState,
  CategoryAvailabilityStatus,
  CategoryConfig,
  ChatMessage,
  Currency,
  FlaggedAlert,
  MarketplaceRequest,
  Merchant,
  MerchantAdBooking,
  MerchantMapLocation,
  NotificationPreferences,
  PaymentProvider,
  PaymentTransaction,
  PaymentTransactionStatus,
  PaymentVerificationMode,
  PointPackage,
  Quote,
  RequestTier,
  Role,
  SupportTicket,
  TopUpRequest,
  WalletLedgerEntry,
} from '../types';
import {
  OAUTH_PENDING_ROLE_KEY,
  normalizeMarketplaceTaxonomyInState,
  resolveAvailabilityStatus,
  resolveOAuthRedirectUrl,
  resolvePendingOAuthRole,
} from '../utils/marketplaceLogic';

export interface SupabaseMutationResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  schemaMissing?: boolean;
}

export function isSchemaNotReadyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; status?: number };
  return (
    e.code === 'PGRST205' ||
    e.code === '42P01' ||
    e.code === '42883' ||
    e.status === 404 ||
    Boolean(e.message?.includes('schema cache')) ||
    Boolean(e.message?.includes('does not exist'))
  );
}

export function isDuplicateTransactionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === '23505' ||
    Boolean(e.message?.includes('duplicate key')) ||
    Boolean(e.message?.includes('transaction_ref'))
  );
}

export function formatSupabaseError(err: unknown, fallbackMsg: string): string {
  if (isDuplicateTransactionError(err)) {
    return 'رقم الحوالة (Transaction Ref) مستخدم مسبقاً! يرجى التحقق وإدخال رقم عملية فريد.';
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const code = String((err as { code?: string }).code ?? '');
    const msg = String((err as { message?: string }).message ?? '');
    const lower = msg.toLowerCase();
    if (code === '42501' || lower.includes('permission denied')) {
      return 'صلاحيات الوصول إلى الجدول غير مفعّلة في Supabase (42501). يرجى التأكد من تنفيذ أوامر GRANT و RLS من ملف supabase/schema.sql.';
    }
    if (lower.includes('invalid api key')) {
      return 'خطأ في مفتاح الاتصال بـ Supabase (Invalid API key): يرجى التحقق من Anon Key الفعّال للمشروع ctwrfyvtfuiswhhsqtyl.';
    }
    if (lower.includes('email not confirmed')) {
      return 'يرجى تأكيد بريدك الإلكتروني من الرسالة المرسلة إليك قبل تسجيل الدخول.';
    }
    if (lower.includes('invalid login credentials')) {
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    }
    if (lower.includes('user already registered')) {
      return 'هذا البريد مسجّل مسبقاً، يرجى التحقق من كلمة المرور.';
    }
    if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
      return 'مزود تسجيل الدخول عبر Google غير مفعّل في لوحة Supabase Authentication.';
    }
    if (lower.includes('redirect') && lower.includes('not allowed')) {
      return 'رابط العودة غير مسموح به في إعدادات Redirect URLs داخل مشروع Supabase.';
    }
    if (msg) return msg;
  }
  return fallbackMsg;
}

// ----------------------------------------------------------------------------
// Row Mappers (PostgreSQL snake_case <-> TypeScript camelCase)
// ----------------------------------------------------------------------------

function mapSettingsFromRow(row: Record<string, unknown>, fallback: AdminSettings): AdminSettings {
  return {
    shamCashEnabled: Boolean(row.sham_cash_enabled ?? fallback.shamCashEnabled),
    shamCashWalletId: String(row.sham_cash_wallet_id ?? fallback.shamCashWalletId),
    shamCashDisabledMessage: String(
      row.sham_cash_disabled_message ?? fallback.shamCashDisabledMessage
    ),
    shamCashCustomQrDataUrl:
      typeof row.sham_cash_custom_qr_url === 'string' && row.sham_cash_custom_qr_url
        ? row.sham_cash_custom_qr_url
        : fallback.shamCashCustomQrDataUrl,
    aiFeaturesEnabled: Boolean(row.ai_features_enabled ?? fallback.aiFeaturesEnabled),
    paidMerchantAdsEnabled: Boolean(
      row.paid_merchant_ads_enabled ?? fallback.paidMerchantAdsEnabled
    ),
    maxBidsPerRequest: Number(row.max_bids_per_request ?? fallback.maxBidsPerRequest),
    maxOpenRequestsPerCustomer: Number(
      row.max_open_requests_per_customer ?? fallback.maxOpenRequestsPerCustomer
    ),
    tierCosts: {
      tier1: Number(row.tier1_cost ?? fallback.tierCosts.tier1),
      tier2: Number(row.tier2_cost ?? fallback.tierCosts.tier2),
      tier3: Number(row.tier3_cost ?? fallback.tierCosts.tier3),
    },
    requireVerifiedForTier3: Boolean(
      row.require_verified_for_tier3 ?? fallback.requireVerifiedForTier3
    ),
    exchangeRateSypPerUsd: Number(
      row.exchange_rate_syp_per_usd ?? fallback.exchangeRateSypPerUsd
    ),
    paymentVerificationMode:
      row.payment_verification_mode === 'api' || row.payment_verification_mode === 'manual'
        ? (row.payment_verification_mode as PaymentVerificationMode)
        : fallback.paymentVerificationMode,
    shamCashApiMerchantCode:
      typeof row.sham_cash_api_merchant_code === 'string'
        ? row.sham_cash_api_merchant_code
        : fallback.shamCashApiMerchantCode,
    referralEnabled:
      typeof row.referral_enabled === 'boolean'
        ? row.referral_enabled
        : (fallback.referralEnabled ?? true),
    referralRewardPoints:
      typeof row.referral_reward_points === 'number' && row.referral_reward_points > 0
        ? row.referral_reward_points
        : (fallback.referralRewardPoints ?? 25),
    voiceNotesEnabled:
      typeof row.voice_notes_enabled === 'boolean'
        ? row.voice_notes_enabled
        : (fallback.voiceNotesEnabled ?? true),
    maxVoiceNoteSeconds:
      typeof row.max_voice_note_seconds === 'number' && row.max_voice_note_seconds > 0
        ? row.max_voice_note_seconds
        : (fallback.maxVoiceNoteSeconds ?? 30),
    performanceTargets:
      row.performance_targets && typeof row.performance_targets === 'object'
        ? {
            monthlyRequests:
              Number((row.performance_targets as Record<string, unknown>).monthlyRequests) ||
              fallback.performanceTargets?.monthlyRequests ||
              8,
            activeMerchants:
              Number((row.performance_targets as Record<string, unknown>).activeMerchants) ||
              fallback.performanceTargets?.activeMerchants ||
              4,
            pointsRevenueUsd:
              Number((row.performance_targets as Record<string, unknown>).pointsRevenueUsd) ||
              fallback.performanceTargets?.pointsRevenueUsd ||
              50,
          }
        : fallback.performanceTargets,
  };
}

const CAT_AVAILABILITY_OVERRIDES_KEY = 'munaqasa_cat_availability_overrides';

function readCategoryAvailabilityOverrides(): Record<string, CategoryAvailabilityStatus> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CAT_AVAILABILITY_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, CategoryAvailabilityStatus> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'active' || v === 'preparing_for_customer' || v === 'hidden') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeCategoryAvailabilityOverride(
  categoryId: string,
  status: CategoryAvailabilityStatus
): void {
  if (typeof window === 'undefined') return;
  try {
    const next = readCategoryAvailabilityOverrides();
    next[categoryId] = status;
    window.localStorage.setItem(CAT_AVAILABILITY_OVERRIDES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function mapCategoryFromRow(row: Record<string, unknown>): CategoryConfig {
  const id = String(row.id);
  const rawAvailability = row.availability_status;
  const overrides = readCategoryAvailabilityOverrides();
  let availabilityStatus: CategoryAvailabilityStatus;
  if (
    rawAvailability === 'active' ||
    rawAvailability === 'preparing_for_customer' ||
    rawAvailability === 'hidden'
  ) {
    availabilityStatus = rawAvailability;
  } else if (row.active === false) {
    availabilityStatus = 'hidden';
  } else if (overrides[id] === 'preparing_for_customer') {
    availabilityStatus = 'preparing_for_customer';
  } else {
    availabilityStatus = 'active';
  }

  const rawSubs = Array.isArray(row.sub_categories)
    ? (row.sub_categories as NonNullable<CategoryConfig['subCategories']>).map((sub) => {
        const subStatus = resolveAvailabilityStatus(sub);
        return {
          ...sub,
          active: subStatus !== 'hidden',
          availabilityStatus: subStatus,
          defaultPointCost:
            typeof sub.defaultPointCost === 'number' && sub.defaultPointCost > 0
              ? Math.round(sub.defaultPointCost)
              : undefined,
        };
      })
    : undefined;

  return {
    id,
    name: String(row.name),
    description: String(row.description ?? ''),
    iconName: String(row.icon_name ?? 'Wrench'),
    imageUrl:
      typeof row.image_url === 'string' && row.image_url.trim().length > 0
        ? row.image_url.trim()
        : undefined,
    defaultTier: (row.default_tier as RequestTier) || 'tier2',
    defaultPointCost:
      typeof row.default_point_cost === 'number' ? row.default_point_cost : undefined,
    requireVerifiedMerchant: Boolean(row.require_verified_merchant),
    active: availabilityStatus !== 'hidden',
    availabilityStatus,
    subCategories: rawSubs,
    questions: Array.isArray(row.questions) ? (row.questions as CategoryConfig['questions']) : [],
  };
}

function mapMerchantFromRow(row: Record<string, unknown>, privateRow?: Record<string, unknown> | null): Merchant {
  const source = privateRow && privateRow.id === row.id ? { ...row, ...privateRow } : row;
  const rawShopName = typeof source.shop_name === 'string' ? source.shop_name.trim() : '';
  const rawCats = Array.isArray(source.category_ids)
    ? (source.category_ids as string[]).filter(Boolean)
    : [];
  const rawSubCats = Array.isArray(source.sub_category_ids)
    ? (source.sub_category_ids as string[]).filter(Boolean)
    : undefined;
  const onboardingCompleted = Boolean(rawShopName && rawCats.length > 0);
  return {
    id: String(source.id),
    shopName: rawShopName || String(source.display_name ?? ''),
    ownerName: String(source.owner_name ?? source.display_name ?? ''),
    phone: String(source.phone ?? ''),
    city: String(source.city ?? 'دمشق'),
    district: String(source.district ?? 'المزة'),
    districts:
      Array.isArray(source.districts) && source.districts.length > 0
        ? (source.districts as string[]).filter(Boolean)
        : [String(source.district ?? 'المزة')],
    location:
      source.location &&
      typeof source.location === 'object' &&
      typeof (source.location as { lat?: unknown }).lat === 'number' &&
      typeof (source.location as { lng?: unknown }).lng === 'number'
        ? {
            lat: Number((source.location as { lat: number }).lat),
            lng: Number((source.location as { lng: number }).lng),
            addressNote:
              typeof (source.location as { addressNote?: unknown }).addressNote === 'string'
                ? (source.location as { addressNote: string }).addressNote
                : undefined,
          }
        : undefined,
    categoryIds: rawCats,
    subCategoryIds: rawSubCats,
    verified: Boolean(source.is_verified),
    verificationStatus:
      (source.verification_status as Merchant['verificationStatus']) || 'unverified',
    commercialRecord: String(source.commercial_record ?? ''),
    idDocumentImageUrl:
      typeof source.id_document_image_url === 'string'
        ? source.id_document_image_url
        : undefined,
    selfieImageUrl:
      typeof source.selfie_image_url === 'string' ? source.selfie_image_url : undefined,
    verificationSubmittedAt:
      typeof source.verification_submitted_at === 'string'
        ? source.verification_submitted_at
        : undefined,
    verificationReviewedAt:
      typeof source.verification_reviewed_at === 'string'
        ? source.verification_reviewed_at
        : undefined,
    verificationRejectionReason:
      typeof source.verification_rejection_reason === 'string'
        ? source.verification_rejection_reason
        : undefined,
    rating: Number(source.rating ?? 5.0),
    completedDeals: Number(source.completed_deals ?? 0),
    winRatePercent: Number(source.win_rate_percent ?? 0),
    pointsBalance: Number(source.points_balance ?? 0),
    weeklyPointsCap: Number(source.weekly_points_cap ?? 150),
    weeklyPointsSpent: Number(source.weekly_points_spent ?? 0),
    isAvailable: source.is_available !== false,
    onboardingCompleted,
    phoneVerified: Boolean(source.phone && String(source.phone).trim().length >= 8),
    referralCode:
      typeof source.referral_code === 'string' && source.referral_code.trim()
        ? source.referral_code.trim().toUpperCase()
        : undefined,
    referredByMerchantId:
      typeof source.referred_by_merchant_id === 'string'
        ? source.referred_by_merchant_id
        : undefined,
    referredByCode:
      typeof source.referred_by_code === 'string' ? source.referred_by_code : undefined,
    avatar: String(
      source.avatar_url || '/src/assets/images/merchant_avatar_solar_1796047049275.jpg'
    ),
    savedTemplates: Array.isArray(source.saved_templates)
      ? (source.saved_templates as Merchant['savedTemplates'])
      : [],
  };
}

function mapRequestFromRow(row: Record<string, unknown>): MarketplaceRequest {
  const urls = Array.isArray(row.image_urls) ? (row.image_urls as string[]) : [];
  const answers = Array.isArray(row.answers)
    ? (row.answers as MarketplaceRequest['answers'])
    : [];

  const workScopeAnswer = answers.find((a) => a.questionId === 'meta_work_scope')?.answer;
  const rawWorkScope =
    typeof row.work_scope === 'string' &&
    (row.work_scope === 'materials_and_labor' ||
      row.work_scope === 'labor_only' ||
      row.work_scope === 'site_inspection')
      ? row.work_scope
      : workScopeAnswer === 'مواد + مصنعية'
        ? 'materials_and_labor'
        : workScopeAnswer === 'مصنعية فقط'
          ? 'labor_only'
          : workScopeAnswer === 'كشف موقع'
            ? 'site_inspection'
            : undefined;
  const rawWorkScopeLabel =
    typeof row.work_scope_label === 'string' && row.work_scope_label
      ? row.work_scope_label
      : workScopeAnswer;

  let rawTransportRoute: MarketplaceRequest['transportRoute'] = undefined;
  if (
    row.transport_route &&
    typeof row.transport_route === 'object' &&
    typeof (row.transport_route as { originCity?: unknown }).originCity === 'string' &&
    typeof (row.transport_route as { destinationCity?: unknown }).destinationCity === 'string'
  ) {
    const tr = row.transport_route as {
      originCity: string;
      originDistrict?: string;
      destinationCity: string;
      destinationDistrict?: string;
    };
    rawTransportRoute = {
      originCity: tr.originCity,
      originDistrict: tr.originDistrict ?? '',
      destinationCity: tr.destinationCity,
      destinationDistrict: tr.destinationDistrict ?? '',
    };
  } else {
    const routeAnswer = answers.find((a) => a.questionId === 'meta_transport_route')?.answer;
    if (routeAnswer) {
      const m = routeAnswer.match(/من\s+([^\s]+)\s*(?:\(([^)]+)\))?\s+إلى\s+([^\s]+)\s*(?:\(([^)]+)\))?/);
      if (m) {
        rawTransportRoute = {
          originCity: m[1] || String(row.city ?? ''),
          originDistrict: m[2] || String(row.district ?? ''),
          destinationCity: m[3] || '',
          destinationDistrict: m[4] || '',
        };
      }
    }
  }

  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone ?? ''),
    categoryId: String(row.category_id),
    categoryName: String(row.category_name),
    subCategoryId: row.sub_category_id ? String(row.sub_category_id) : undefined,
    subCategoryName: row.sub_category_name ? String(row.sub_category_name) : undefined,
    city: String(row.city),
    district: String(row.district),
    title: String(row.title),
    notes: String(row.notes ?? ''),
    answers,
    tier: (row.tier as RequestTier) || 'tier2',
    durationHours: (Number(row.duration_hours) as 2 | 12 | 24) || 24,
    maxBids: Number(row.max_bids ?? 5),
    status: (row.status as MarketplaceRequest['status']) || 'open',
    openedByCustomer: Boolean(row.opened_by_customer),
    awardedQuoteId: row.awarded_quote_id ? String(row.awarded_quote_id) : undefined,
    customerRating: typeof row.customer_rating === 'number' ? row.customer_rating : undefined,
    customerReview: row.customer_review ? String(row.customer_review) : undefined,
    imageUrls: urls,
    attachmentsCount: Number(row.attachments_count ?? urls.length),
    voiceNoteUrl:
      typeof row.voice_note_url === 'string' && row.voice_note_url
        ? row.voice_note_url
        : undefined,
    voiceNoteDurationSec:
      typeof row.voice_note_duration_sec === 'number' && row.voice_note_duration_sec > 0
        ? row.voice_note_duration_sec
        : undefined,
    workScope: rawWorkScope,
    workScopeLabel: rawWorkScopeLabel,
    transportRoute: rawTransportRoute,
    isUrgent: Boolean(row.is_urgent),
    isDirectAdRequest: Boolean(row.is_direct_ad_request),
    targetMerchantId: row.target_merchant_id ? String(row.target_merchant_id) : undefined,
    targetMerchantName: row.target_merchant_name ? String(row.target_merchant_name) : undefined,
    sourceAdId: row.source_ad_id ? String(row.source_ad_id) : undefined,
    sourceAdTitle: row.source_ad_title ? String(row.source_ad_title) : undefined,
    refundStatus:
      row.refund_status === 'pending_review' ||
      row.refund_status === 'approved' ||
      row.refund_status === 'rejected'
        ? row.refund_status
        : undefined,
    awardedAt: row.awarded_at ? String(row.awarded_at) : undefined,
    customerInteractedAfterAward:
      typeof row.customer_interacted_after_award === 'boolean'
        ? row.customer_interacted_after_award
        : undefined,
    refundReason: row.refund_reason ? String(row.refund_reason) : undefined,
    refundRequestedAt: row.refund_requested_at ? String(row.refund_requested_at) : undefined,
    refundRequestedByMerchantId: row.refund_requested_by_merchant_id
      ? String(row.refund_requested_by_merchant_id)
      : undefined,
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
  };
}

function mapQuoteFromRow(row: Record<string, unknown>): Quote {
  const urls = Array.isArray(row.image_urls) ? (row.image_urls as string[]).filter(Boolean) : [];
  return {
    id: String(row.id),
    requestId: String(row.request_id),
    merchantId: String(row.merchant_id),
    merchantName: String(row.merchant_name),
    merchantAvatar: String(
      row.merchant_avatar || '/src/assets/images/merchant_avatar_solar_1796047049275.jpg'
    ),
    merchantVerified: Boolean(row.merchant_verified),
    merchantRating: Number(row.merchant_rating ?? 5.0),
    merchantDealsCount: Number(row.merchant_deals_count ?? 0),
    merchantPhone: String(row.merchant_phone ?? ''),
    merchantLocation: String(row.merchant_location ?? ''),
    price: Number(row.price),
    currency: (row.currency as Currency) || 'USD',
    deliveryHours: Number(row.delivery_hours ?? 24),
    deliveryLabel: String(row.delivery_label ?? ''),
    warranty: String(row.warranty ?? ''),
    notes: String(row.notes ?? ''),
    pointsSpent: Number(row.points_spent ?? 0),
    entryPointsSpent:
      typeof row.entry_points_spent === 'number' ? row.entry_points_spent : undefined,
    awardPointsCost:
      typeof row.award_points_cost === 'number' ? row.award_points_cost : undefined,
    awardPointsSpent:
      typeof row.award_points_spent === 'number' ? row.award_points_spent : undefined,
    imageUrls: urls.length > 0 ? urls : undefined,
    status: (row.status as Quote['status']) || 'pending',
    createdAt: String(row.created_at),
  };
}

function mapMessageFromRow(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    requestId: String(row.request_id),
    quoteId: String(row.quote_id),
    senderRole: (row.sender_role as 'customer' | 'merchant') || 'customer',
    senderName: String(row.sender_name),
    originalText: String(row.original_text),
    text: String(row.text),
    wasMasked: Boolean(row.was_masked),
    createdAt: String(row.created_at),
  };
}

function mapPackageFromRow(row: Record<string, unknown>): PointPackage {
  const rawPoints = Number(row.points ?? 100);
  const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.round(rawPoints) : 100;
  const rawPriceUsd = Number(row.price_usd ?? row.price_amount ?? row.price);
  const rawPriceSyp = Number(row.price_syp);
  const priceUsd =
    Number.isFinite(rawPriceUsd) && rawPriceUsd > 0
      ? rawPriceUsd
      : Number.isFinite(rawPriceSyp) && rawPriceSyp > 0
        ? Number((rawPriceSyp / 14000).toFixed(2))
        : Math.max(1, Math.round(points / 10));
  const priceSyp =
    Number.isFinite(rawPriceSyp) && rawPriceSyp > 0
      ? Math.round(rawPriceSyp)
      : Math.round(priceUsd * 14000);

  return {
    id: String(row.id),
    name: String(row.name ?? 'باقة نقاط'),
    points,
    priceUsd,
    priceSyp,
    primaryCurrency: (row.primary_currency as Currency) || 'USD',
    active: row.active !== false,
    perks: String(row.perks ?? ''),
    grantsVerifiedBadge: Boolean(row.grants_verified_badge),
    priorityAlerts: Boolean(row.priority_alerts),
  };
}

function mapTopUpFromRow(row: Record<string, unknown>): TopUpRequest {
  return {
    id: String(row.id),
    merchantId: String(row.merchant_id),
    merchantName: String(row.merchant_name),
    packageId: String(row.package_id),
    packageName: String(row.package_name),
    points: Number(row.points),
    amountUsd: Number(row.amount_usd),
    amountSyp: Number(row.amount_syp),
    currency: (row.currency as Currency) || 'USD',
    transactionRef: String(row.transaction_ref),
    receiptNote: row.receipt_note ? String(row.receipt_note) : undefined,
    receiptImageUrl: row.receipt_image_url ? String(row.receipt_image_url) : undefined,
    status: (row.status as TopUpRequest['status']) || 'pending',
    createdAt: String(row.created_at),
  };
}

function mapPaymentTransactionFromRow(row: Record<string, unknown>): PaymentTransaction {
  return {
    id: String(row.id),
    merchantId: String(row.merchant_id),
    packageId: String(row.package_id),
    pointsAmount: Number(row.points_amount ?? 0),
    amount: Number(row.amount ?? 0),
    provider: ((row.provider as PaymentProvider) || 'shamcash'),
    providerTransactionId: String(row.provider_transaction_id ?? ''),
    status: ((row.status as PaymentTransactionStatus) || 'pending'),
    rawResponse:
      row.raw_response && typeof row.raw_response === 'object'
        ? (row.raw_response as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapLedgerFromRow(row: Record<string, unknown>): WalletLedgerEntry {
  return {
    id: String(row.id),
    merchantId: String(row.merchant_id),
    type: (row.type as WalletLedgerEntry['type']) || 'spend',
    amount: Number(row.amount),
    description: String(row.description),
    createdAt: String(row.created_at),
  };
}

function mapAdBannerFromRow(row: Record<string, unknown>): AdBanner {
  const rawImageUrl = row.image_url ? String(row.image_url) : '';
  const rawVideoUrl = row.video_url ? String(row.video_url) : undefined;
  const rawMediaType =
    row.media_type === 'video' || row.media_type === 'image'
      ? (row.media_type as 'image' | 'video')
      : rawVideoUrl || /\.(mp4|webm|mov|m4v|ogg)(?:[?#].*)?$/i.test(rawImageUrl) || /^data:video\//i.test(rawImageUrl)
        ? 'video'
        : 'image';

  return {
    id: String(row.id),
    title: row.title ? String(row.title) : '',
    description: row.description ? String(row.description) : '',
    imageUrl: rawImageUrl,
    mediaType: rawMediaType,
    videoUrl:
      rawVideoUrl ??
      (rawMediaType === 'video' && rawImageUrl ? rawImageUrl : undefined),
    targetAudience: (row.target_audience as AdTargetAudience) || 'all',
    placement: row.placement ? (row.placement as AdBannerPlacement) : undefined,
    merchantId: row.merchant_id ? String(row.merchant_id) : undefined,
    merchantName: row.merchant_name ? String(row.merchant_name) : undefined,
    active: row.active !== false,
    cancelled: Boolean(row.cancelled),
    actionLabel: row.action_label ? String(row.action_label) : undefined,
    merchantAdId: row.merchant_ad_id ? String(row.merchant_ad_id) : undefined,
    expiresAt: row.expires_at ? String(row.expires_at) : undefined,
    createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
  };
}

function mapAdTierFromRow(row: Record<string, unknown>): AdPricingTier {
  return {
    id: String(row.id),
    name: String(row.name),
    durationDays: Number(row.duration_days),
    priceAmount: Number(row.price_amount),
    currency: (row.currency as Currency) || 'USD',
    targetAudience: (row.target_audience as AdTargetAudience) || 'all',
    active: row.active !== false,
  };
}

function mapMerchantAdBookingFromRow(row: Record<string, unknown>): MerchantAdBooking {
  return {
    id: String(row.id),
    merchantId: String(row.merchant_id),
    merchantName: String(row.merchant_name),
    merchantPhone: String(row.merchant_phone ?? ''),
    tierId: String(row.tier_id),
    tierName: String(row.tier_name),
    durationDays: Number(row.duration_days),
    priceAmount: Number(row.price_amount),
    currency: (row.currency as Currency) || 'USD',
    targetAudience: (row.target_audience as AdTargetAudience) || 'all',
    transactionRef: String(row.transaction_ref),
    receiptNote: row.receipt_note ? String(row.receipt_note) : undefined,
    status: (row.status as MerchantAdBooking['status']) || 'pending_payment',
    adTitle: row.ad_title ? String(row.ad_title) : undefined,
    adDescription: row.ad_description ? String(row.ad_description) : undefined,
    adImageDataUrl: row.ad_image_url ? String(row.ad_image_url) : undefined,
    adActionLabel: row.ad_action_label ? String(row.ad_action_label) : undefined,
    merchantNotified: Boolean(row.merchant_notified),
    liveBannerId: row.live_banner_id ? String(row.live_banner_id) : undefined,
    createdAt: String(row.created_at),
    paidConfirmedAt: row.paid_confirmed_at ? String(row.paid_confirmed_at) : undefined,
    publishedAt: row.published_at ? String(row.published_at) : undefined,
    expiresAt: row.expires_at ? String(row.expires_at) : undefined,
  };
}

function mapTicketFromRow(row: Record<string, unknown>): SupportTicket {
  return {
    id: String(row.id),
    senderRole: (row.sender_role as 'customer' | 'merchant') || 'customer',
    senderId: String(row.sender_id),
    senderName: String(row.sender_name),
    senderPhone: String(row.sender_phone ?? ''),
    city: String(row.city ?? 'دمشق'),
    type: (row.type as SupportTicket['type']) || 'inquiry',
    subject: String(row.subject),
    message: String(row.message),
    status: (row.status as SupportTicket['status']) || 'open',
    adminReply: row.admin_reply ? String(row.admin_reply) : undefined,
    createdAt: String(row.created_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : undefined,
  };
}

function mapFlagFromRow(row: Record<string, unknown>): FlaggedAlert {
  return {
    id: String(row.id),
    type: (row.type as FlaggedAlert['type']) || 'anti_bypass',
    severity: (row.severity as FlaggedAlert['severity']) || 'medium',
    actorName: String(row.actor_name),
    actorRole: (row.actor_role as 'customer' | 'merchant') || 'merchant',
    requestId: String(row.request_id),
    snippet: String(row.snippet),
    reason: String(row.reason),
    status: (row.status as FlaggedAlert['status']) || 'open',
    createdAt: String(row.created_at),
  };
}

// ----------------------------------------------------------------------------
// Storage Uploads (request-images, ad-banners, payment-receipts)
// ----------------------------------------------------------------------------

export async function uploadToSupabaseBucket(
  bucket: string,
  objectPath: string,
  input: File | string
): Promise<{ url: string; uploadedToStorage: boolean }> {
  try {
    let body: File | Blob;
    let contentType = 'image/png';

    if (typeof input === 'string') {
      if (!input.startsWith('data:')) {
        return { url: input, uploadedToStorage: false };
      }
      const res = await fetch(input);
      body = await res.blob();
      contentType = body.type || 'image/png';
    } else {
      body = input;
      contentType = input.type || 'image/jpeg';
    }

    const { error } = await supabase.storage.from(bucket).upload(objectPath, body, {
      contentType,
      upsert: true,
    });

    if (error) {
      if (typeof input === 'string') {
        return { url: input, uploadedToStorage: false };
      }
      const fallbackDataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(input);
      });
      return { url: fallbackDataUrl, uploadedToStorage: false };
    }

    if (bucket === STORAGE_BUCKETS.PAYMENT_RECEIPTS) {
      const { data: signed } = await supabase.storage
        .from(bucket)
        .createSignedUrl(objectPath, 60 * 60 * 24 * 7);
      return { url: signed?.signedUrl ?? objectPath, uploadedToStorage: true };
    }

    const { data: publicUrlData } = supabase.storage.from(bucket).getPublicUrl(objectPath);
    return { url: publicUrlData.publicUrl, uploadedToStorage: true };
  } catch {
    if (typeof input === 'string') {
      return { url: input, uploadedToStorage: false };
    }
    return { url: '', uploadedToStorage: false };
  }
}

// ----------------------------------------------------------------------------
// Initial Hydration & Realtime
// ----------------------------------------------------------------------------

export async function fetchMarketplaceSnapshot(
  fallbackState: AppState
): Promise<{ state: AppState; schemaReady: boolean }> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const settingsRes = await supabase
      .from('app_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (
      !user &&
      settingsRes.error &&
      (isSchemaNotReadyError(settingsRes.error) ||
        settingsRes.status === 401 ||
        settingsRes.error.code === '42501')
    ) {
      return { state: fallbackState, schemaReady: false };
    }

    const [
      categoriesRes,
      packagesRes,
      adsRes,
      adTiersRes,
      merchantsRes,
      requestsRes,
      quotesRes,
      messagesRes,
      topUpsRes,
      paymentTxRes,
      ledgerRes,
      adBookingsRes,
      ticketsRes,
      flagsRes,
      myProfileRes,
    ] = await Promise.all([
      supabase.from('categories').select('*'),
      supabase.from('point_packages').select('*'),
      supabase.from('ads_and_banners').select('*').order('created_at', { ascending: false }),
      supabase.from('ad_pricing_tiers').select('*'),
      supabase.from('merchant_directory').select('*'),
      supabase.from('requests_safe').select('*').order('created_at', { ascending: false }),
      supabase.from('quotes_safe').select('*').order('created_at', { ascending: false }),
      supabase.from('messages').select('*').order('created_at', { ascending: true }),
      supabase.from('topup_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('payment_transactions').select('*').order('created_at', { ascending: false }),
      supabase.from('point_ledger').select('*').order('created_at', { ascending: false }),
      supabase.from('merchant_ad_bookings').select('*').order('created_at', { ascending: false }),
      supabase.from('support_tickets').select('*').order('created_at', { ascending: false }),
      supabase.from('flagged_alerts').select('*').order('created_at', { ascending: false }),
      user
        ? supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (
      (isSchemaNotReadyError(settingsRes.error) &&
        isSchemaNotReadyError(categoriesRes.error) &&
        !myProfileRes.data) ||
      (isSchemaNotReadyError(requestsRes.error) && isSchemaNotReadyError(quotesRes.error))
    ) {
      return { state: fallbackState, schemaReady: false };
    }

    const myProfile = myProfileRes.data as Record<string, unknown> | null;
    const nextState: AppState = { ...fallbackState };

    if (settingsRes.data) {
      nextState.adminSettings = mapSettingsFromRow(
        settingsRes.data as Record<string, unknown>,
        fallbackState.adminSettings
      );
    }

    if (Array.isArray(categoriesRes.data) && categoriesRes.data.length > 0) {
      const mappedCategories = categoriesRes.data.map((r) => {
        const mapped = mapCategoryFromRow(r as Record<string, unknown>);
        if (mapped.subCategories === undefined) {
          const fallbackCat = fallbackState.categories.find((c) => c.id === mapped.id);
          if (fallbackCat?.subCategories) {
            return { ...mapped, subCategories: fallbackCat.subCategories };
          }
        }
        return mapped;
      });
      nextState.categories = mappedCategories;
    }

    if (Array.isArray(packagesRes.data) && packagesRes.data.length > 0) {
      nextState.pointPackages = packagesRes.data.map((r) =>
        mapPackageFromRow(r as Record<string, unknown>)
      );
    }

    if (!adsRes.error && Array.isArray(adsRes.data)) {
      nextState.adBanners = adsRes.data.map((r) =>
        mapAdBannerFromRow(r as Record<string, unknown>)
      );
    }

    if (Array.isArray(adTiersRes.data) && adTiersRes.data.length > 0) {
      nextState.adPricingTiers = adTiersRes.data.map((r) =>
        mapAdTierFromRow(r as Record<string, unknown>)
      );
    }

    if (!merchantsRes.error && Array.isArray(merchantsRes.data)) {
      if (merchantsRes.data.length > 0) {
        nextState.merchants = merchantsRes.data.map((r) =>
          mapMerchantFromRow(r as Record<string, unknown>, myProfile)
        );
      } else if (myProfile && myProfile.role === 'merchant') {
        nextState.merchants = [mapMerchantFromRow(myProfile, myProfile)];
      } else {
        nextState.merchants = [];
      }
    }

    if (!requestsRes.error && Array.isArray(requestsRes.data)) {
      nextState.requests = requestsRes.data.map((r) =>
        mapRequestFromRow(r as Record<string, unknown>)
      );
    }

    if (!quotesRes.error && Array.isArray(quotesRes.data)) {
      nextState.quotes = quotesRes.data.map((r) =>
        mapQuoteFromRow(r as Record<string, unknown>)
      );
    }

    if (!messagesRes.error && Array.isArray(messagesRes.data)) {
      nextState.messages = messagesRes.data.map((r) =>
        mapMessageFromRow(r as Record<string, unknown>)
      );
    }

    if (!topUpsRes.error && Array.isArray(topUpsRes.data)) {
      nextState.topUpRequests = topUpsRes.data.map((r) =>
        mapTopUpFromRow(r as Record<string, unknown>)
      );
    }

    if (!paymentTxRes.error && Array.isArray(paymentTxRes.data)) {
      nextState.paymentTransactions = paymentTxRes.data.map((r) => {
        const mapped = mapPaymentTransactionFromRow(r as Record<string, unknown>);
        const merch = nextState.merchants.find((m) => m.id === mapped.merchantId);
        const pkg = nextState.pointPackages.find((p) => p.id === mapped.packageId);
        return {
          ...mapped,
          merchantName: merch?.shopName,
          packageName: pkg ? `${pkg.name} (${mapped.pointsAmount} نقطة)` : undefined,
        };
      });
    }

    if (!ledgerRes.error && Array.isArray(ledgerRes.data)) {
      nextState.walletLedger = ledgerRes.data.map((r) =>
        mapLedgerFromRow(r as Record<string, unknown>)
      );
    }

    if (!adBookingsRes.error && Array.isArray(adBookingsRes.data)) {
      nextState.merchantAdBookings = adBookingsRes.data.map((r) =>
        mapMerchantAdBookingFromRow(r as Record<string, unknown>)
      );
    }

    if (!ticketsRes.error && Array.isArray(ticketsRes.data)) {
      nextState.supportTickets = ticketsRes.data.map((r) =>
        mapTicketFromRow(r as Record<string, unknown>)
      );
    }

    if (!flagsRes.error && Array.isArray(flagsRes.data)) {
      nextState.flaggedAlerts = flagsRes.data.map((r) =>
        mapFlagFromRow(r as Record<string, unknown>)
      );
    }

    if (user) {
      const pendingRole =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem(OAUTH_PENDING_ROLE_KEY)
          : null;
      const profileRole = resolvePendingOAuthRole(
        pendingRole,
        myProfile?.role as Role | undefined
      );
      if (typeof window !== 'undefined' && pendingRole) {
        window.sessionStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
      }

      const metaName =
        (user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        user.email?.split('@')[0] ||
        nextState.session.displayName;

      const myMerchInList = nextState.merchants.find((m) => m.id === user.id);
      if (profileRole === 'merchant' && !myMerchInList) {
        const mappedUserMerchant: Merchant = myProfile
          ? mapMerchantFromRow(myProfile, myProfile)
          : {
              id: user.id,
              shopName: '',
              ownerName: metaName,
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
              pointsBalance: 100,
              weeklyPointsCap: 150,
              weeklyPointsSpent: 0,
              isAvailable: true,
              onboardingCompleted: false,
              avatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
              savedTemplates: [],
            };
        nextState.merchants = [mappedUserMerchant, ...nextState.merchants];
      }
      const resolvedMerchant = nextState.merchants.find((m) => m.id === user.id);

      nextState.session = {
        ...nextState.session,
        isAuthenticated: true,
        role: profileRole,
        phone: myProfile?.phone ? String(myProfile.phone) : nextState.session.phone,
        email: myProfile?.email ? String(myProfile.email) : user.email,
        displayName: myProfile?.display_name ? String(myProfile.display_name) : metaName,
        city: myProfile?.city ? String(myProfile.city) : nextState.session.city,
        district: myProfile?.district ? String(myProfile.district) : nextState.session.district,
        activeCustomerId: user.id,
        activeMerchantId:
          profileRole === 'merchant' ? user.id : nextState.session.activeMerchantId,
        onboardingCompleted:
          profileRole === 'merchant'
            ? Boolean(resolvedMerchant?.onboardingCompleted)
            : true,
        authProvider:
          user.app_metadata?.provider === 'google'
            ? 'google'
            : nextState.session.authProvider,
        notifications:
          (myProfile?.notifications as NotificationPreferences | undefined) ??
          nextState.session.notifications,
      };
    }

    return {
      state: normalizeMarketplaceTaxonomyInState(nextState, fallbackState.categories),
      schemaReady: true,
    };
  } catch {
    return { state: fallbackState, schemaReady: false };
  }
}

export function subscribeToMarketplaceChanges(onAnyChange: () => void): () => void {
  let timer: number | undefined;
  const triggerDebounced = () => {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      onAnyChange();
    }, 250);
  };

  const tables = [
    'requests',
    'quotes',
    'messages',
    'topup_requests',
    'payment_transactions',
    'point_ledger',
    'ads_and_banners',
    'merchant_ad_bookings',
    'support_tickets',
    'categories',
    'point_packages',
    'app_settings',
    'profiles',
  ];

  const channel = supabase.channel('munaqasa-realtime');
  for (const table of tables) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      triggerDebounced
    );
  }
  channel.subscribe();

  return () => {
    if (timer) window.clearTimeout(timer);
    supabase.removeChannel(channel).catch(() => {});
  };
}

// ----------------------------------------------------------------------------
// Authentication Helpers
// ----------------------------------------------------------------------------

export interface SupabaseProfileSummary {
  id: string;
  role: Role;
  displayName: string;
  phone: string;
  email?: string;
  city: string;
  district: string;
  shopName?: string;
  categoryIds: string[];
  commercialRecord?: string;
  notifications?: NotificationPreferences;
}

export async function fetchProfileByUserId(userId: string): Promise<{
  profile: SupabaseProfileSummary | null;
  error?: string;
  schemaMissing?: boolean;
}> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    if (isSchemaNotReadyError(error)) {
      return { profile: null, schemaMissing: true };
    }
    return {
      profile: null,
      error: formatSupabaseError(error, 'تعذر قراءة بيانات الملف الشخصي من جدول profiles'),
    };
  }

  if (!data) {
    return { profile: null };
  }

  const row = data as Record<string, unknown>;
  return {
    profile: {
      id: String(row.id),
      role: (row.role as Role) || 'customer',
      displayName: String(row.display_name ?? ''),
      phone: String(row.phone ?? ''),
      email: row.email ? String(row.email) : undefined,
      city: String(row.city ?? 'دمشق'),
      district: String(row.district ?? 'المزة'),
      shopName: row.shop_name ? String(row.shop_name) : undefined,
      categoryIds: Array.isArray(row.category_ids) ? (row.category_ids as string[]) : [],
      commercialRecord: row.commercial_record ? String(row.commercial_record) : undefined,
      notifications: row.notifications as NotificationPreferences | undefined,
    },
  };
}

export async function signInOrRegisterWithEmail(params: {
  email: string;
  password: string;
  role: Role;
  displayName?: string;
}): Promise<{
  ok: boolean;
  userId?: string;
  profile?: SupabaseProfileSummary | null;
  error?: string;
  needsConfirmation?: boolean;
}> {
  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: params.email,
    password: params.password,
  });

  if (!signInError && signInData.user) {
    const profileRes = await fetchProfileByUserId(signInData.user.id);
    if (profileRes.error) {
      return {
        ok: false,
        userId: signInData.user.id,
        error: profileRes.error,
      };
    }
    return { ok: true, userId: signInData.user.id, profile: profileRes.profile };
  }

  const signInMsgLower = (signInError?.message ?? '').toLowerCase();
  if (signInMsgLower.includes('invalid api key')) {
    return { ok: false, error: formatSupabaseError(signInError, 'Invalid API key') };
  }
  if (signInMsgLower.includes('email not confirmed')) {
    return { ok: false, error: formatSupabaseError(signInError, 'Email not confirmed') };
  }

  // Attempt signUp cleanly if user doesn't exist yet
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      data: {
        role: params.role === 'admin' ? 'customer' : params.role,
        display_name: params.displayName || params.email.split('@')[0],
      },
    },
  });

  if (signUpError) {
    const signUpLower = signUpError.message.toLowerCase();
    if (signUpLower.includes('already registered')) {
      return { ok: false, error: 'كلمة المرور غير صحيحة لهذا البريد الإلكتروني.' };
    }
    return { ok: false, error: formatSupabaseError(signUpError, signUpError.message) };
  }

  if (signUpData.user && !signUpData.session) {
    return { ok: true, userId: signUpData.user.id, needsConfirmation: true };
  }

  if (signUpData.user) {
    const profileRes = await fetchProfileByUserId(signUpData.user.id);
    return {
      ok: true,
      userId: signUpData.user.id,
      profile: profileRes.profile,
    };
  }

  return { ok: true };
}

export async function sendPhoneOtpSupabase(e164Phone: string): Promise<{
  ok: boolean;
  providerUnavailable?: boolean;
  error?: string;
}> {
  const { error } = await supabase.auth.signInWithOtp({ phone: e164Phone });
  if (!error) return { ok: true };
  if (
    error.message.toLowerCase().includes('phone') ||
    error.message.toLowerCase().includes('sms') ||
    error.message.toLowerCase().includes('provider')
  ) {
    return { ok: false, providerUnavailable: true, error: error.message };
  }
  return { ok: false, error: formatSupabaseError(error, error.message) };
}

export async function verifyPhoneOtpSupabase(
  e164Phone: string,
  token: string
): Promise<{ ok: boolean; userId?: string; error?: string }> {
  const { data, error } = await supabase.auth.verifyOtp({
    phone: e164Phone,
    token,
    type: 'sms',
  });
  if (error) return { ok: false, error: formatSupabaseError(error, error.message) };
  return { ok: true, userId: data.user?.id };
}

export interface GoogleOAuthResult {
  ok: boolean;
  authUrl?: string;
  error?: string;
}

export async function signInWithGoogleSupabase(pendingRole?: Role): Promise<GoogleOAuthResult> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'بيئة المتصفح غير متاحة للمصادقة.' };
  }

  if (pendingRole === 'merchant' || pendingRole === 'customer') {
    try {
      window.sessionStorage.setItem(OAUTH_PENDING_ROLE_KEY, pendingRole);
    } catch {
      // Ignore storage restriction errors
    }
  }

  const redirectTo = resolveOAuthRedirectUrl(window.location.href);

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    return {
      ok: false,
      error: formatSupabaseError(error, 'تعذر بدء مصادقة Google عبر Supabase.'),
    };
  }

  window.open(data.url, '_blank', 'noopener,noreferrer');

  return { ok: true, authUrl: data.url };
}

export async function upsertSafeProfileInSupabase(payload: {
  userId: string;
  role: Role;
  displayName: string;
  phone: string;
  email?: string;
  city: string;
  district: string;
  districts?: string[];
  location?: MerchantMapLocation;
  shopName?: string;
  categoryIds?: string[];
  subCategoryIds?: string[];
  commercialRecord?: string;
  notifications?: NotificationPreferences;
}): Promise<SupabaseMutationResult> {
  const existing = await fetchProfileByUserId(payload.userId);
  if (existing.schemaMissing) {
    return { ok: false, schemaMissing: true };
  }

  const baseEditableFields = {
    display_name: payload.displayName,
    phone: payload.phone,
    email: payload.email ?? null,
    city: payload.city,
    district: payload.district,
    shop_name: payload.shopName ?? null,
    owner_name: payload.displayName,
    category_ids: payload.categoryIds ?? [],
    commercial_record: payload.commercialRecord ?? null,
    notifications: payload.notifications ?? {
      newQuotes: true,
      chatMessages: true,
      promos: true,
    },
  };

  const extendedEditableFields: Record<string, unknown> = {
    ...baseEditableFields,
    ...(payload.districts !== undefined ? { districts: payload.districts } : {}),
    ...(payload.location !== undefined ? { location: payload.location } : {}),
    ...(payload.subCategoryIds !== undefined ? { sub_category_ids: payload.subCategoryIds } : {}),
  };

  if (existing.profile) {
    // Update only user-editable columns so role, points_balance, and is_verified stay protected
    let { error } = await supabase
      .from('profiles')
      .update(extendedEditableFields)
      .eq('id', payload.userId);

    if (
      error &&
      ((error as { code?: string }).code === 'PGRST204' ||
        (error as { code?: string }).code === '42703' ||
        error.message?.includes('sub_category_ids') ||
        error.message?.includes('districts') ||
        error.message?.includes('location'))
    ) {
      const retry = await supabase
        .from('profiles')
        .update(baseEditableFields)
        .eq('id', payload.userId);
      error = retry.error;
    }

    if (error) {
      if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
      return { ok: false, error: formatSupabaseError(error, 'تعذر تحديث الملف الشخصي') };
    }
    return { ok: true };
  }

  const safeRole = payload.role === 'merchant' ? 'merchant' : 'customer';
  let { error } = await supabase.from('profiles').insert({
    id: payload.userId,
    role: safeRole,
    ...extendedEditableFields,
    points_balance: 0,
    is_verified: false,
  });

  if (
    error &&
    ((error as { code?: string }).code === 'PGRST204' ||
      (error as { code?: string }).code === '42703' ||
      error.message?.includes('sub_category_ids') ||
      error.message?.includes('districts') ||
      error.message?.includes('location'))
  ) {
    const retry = await supabase.from('profiles').insert({
      id: payload.userId,
      role: safeRole,
      ...baseEditableFields,
      points_balance: 0,
      is_verified: false,
    });
    error = retry.error;
  }

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر إنشاء الملف الشخصي') };
  }
  return { ok: true };
}

export async function signOutSupabase(): Promise<void> {
  await supabase.auth.signOut().catch(() => {});
}

// ----------------------------------------------------------------------------
// Marketplace Mutations & Server-Side RPC Calls
// ----------------------------------------------------------------------------

export async function createRequestInSupabase(
  req: MarketplaceRequest,
  imageFiles: File[] = []
): Promise<SupabaseMutationResult<{ imageUrls: string[]; voiceNoteUrl?: string }>> {
  const uploadedUrls: string[] = [];
  for (let i = 0; i < imageFiles.length; i++) {
    const file = imageFiles[i];
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${req.customerId}/${req.id}_${i}.${ext}`;
    const res = await uploadToSupabaseBucket(STORAGE_BUCKETS.REQUEST_IMAGES, path, file);
    if (res.url) uploadedUrls.push(res.url);
  }
  const finalImageUrls =
    uploadedUrls.length > 0 ? uploadedUrls : req.imageUrls ?? [];

  let finalVoiceUrl = req.voiceNoteUrl;
  if (req.voiceNoteUrl && req.voiceNoteUrl.startsWith('data:')) {
    const ext = req.voiceNoteUrl.includes('audio/mp4')
      ? 'm4a'
      : req.voiceNoteUrl.includes('audio/ogg')
        ? 'ogg'
        : req.voiceNoteUrl.includes('audio/wav')
          ? 'wav'
          : 'webm';
    const voiceRes = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.REQUEST_IMAGES,
      `voice/${req.customerId}/${req.id}.${ext}`,
      req.voiceNoteUrl
    );
    if (voiceRes.url) finalVoiceUrl = voiceRes.url;
  }

  const baseRequestRow = {
    id: req.id,
    customer_id: req.customerId,
    customer_name: req.customerName,
    customer_phone: req.customerPhone,
    category_id: req.categoryId,
    category_name: req.categoryName,
    city: req.city,
    district: req.district,
    title: req.title,
    notes: req.notes,
    answers: req.answers,
    tier: req.tier,
    duration_hours: req.durationHours,
    max_bids: req.maxBids,
    status: req.status,
    opened_by_customer: req.openedByCustomer,
    image_urls: finalImageUrls,
    attachments_count: Math.max(req.attachmentsCount, finalImageUrls.length),
    created_at: req.createdAt,
    expires_at: req.expiresAt,
  };

  const extendedRequestRow = {
    ...baseRequestRow,
    sub_category_id: req.subCategoryId ?? null,
    sub_category_name: req.subCategoryName ?? null,
    voice_note_url: finalVoiceUrl ?? null,
    voice_note_duration_sec: finalVoiceUrl ? req.voiceNoteDurationSec ?? null : null,
    is_urgent: Boolean(req.isUrgent),
    is_direct_ad_request: Boolean(req.isDirectAdRequest),
    target_merchant_id: req.targetMerchantId ?? null,
    target_merchant_name: req.targetMerchantName ?? null,
    source_ad_id: req.sourceAdId ?? null,
    source_ad_title: req.sourceAdTitle ?? null,
  };

  let { error } = await supabase.from('requests').insert({
    ...extendedRequestRow,
    work_scope: req.workScope ?? null,
    work_scope_label: req.workScopeLabel ?? null,
    transport_route: req.transportRoute ?? null,
  });

  if (
    error &&
    ((error as { code?: string }).code === 'PGRST204' ||
      (error as { code?: string }).code === '42703' ||
      error.message?.includes('work_scope') ||
      error.message?.includes('transport_route'))
  ) {
    const retryExtended = await supabase.from('requests').insert(extendedRequestRow);
    error = retryExtended.error;
  }

  if (
    error &&
    ((error as { code?: string }).code === 'PGRST204' ||
      (error as { code?: string }).code === '42703' ||
      error.message?.includes('sub_category') ||
      error.message?.includes('voice_note') ||
      error.message?.includes('is_urgent') ||
      error.message?.includes('is_direct_ad_request') ||
      error.message?.includes('target_merchant_id'))
  ) {
    const retry = await supabase.from('requests').insert(baseRequestRow);
    error = retry.error;
  }

  if (error) {
    if (isSchemaNotReadyError(error)) {
      return {
        ok: false,
        schemaMissing: true,
        data: { imageUrls: finalImageUrls, voiceNoteUrl: finalVoiceUrl },
      };
    }
    return {
      ok: false,
      error: formatSupabaseError(error, 'تعذر حفظ الطلب في قاعدة البيانات'),
      data: { imageUrls: finalImageUrls, voiceNoteUrl: finalVoiceUrl },
    };
  }

  return { ok: true, data: { imageUrls: finalImageUrls, voiceNoteUrl: finalVoiceUrl } };
}

export async function submitQuoteViaRpc(payload: {
  requestId: string;
  merchantId: string;
  price: number;
  currency: Currency;
  deliveryHours: number;
  deliveryLabel: string;
  warranty: string;
  notes: string;
  imageUrls?: string[];
}): Promise<SupabaseMutationResult<{ quote_id: string; points_spent: number; new_balance: number }>> {
  const { data, error } = await supabase.rpc('submit_quote_with_points', {
    p_request_id: payload.requestId,
    p_merchant_id: payload.merchantId,
    p_price: payload.price,
    p_currency: payload.currency,
    p_delivery_hours: payload.deliveryHours,
    p_delivery_label: payload.deliveryLabel,
    p_warranty: payload.warranty,
    p_notes: payload.notes,
  });

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return {
      ok: false,
      error: formatSupabaseError(error, 'تعذر تقديم عرض السعر'),
    };
  }

  const rpcData = data as { quote_id: string; points_spent: number; new_balance: number };
  if (rpcData?.quote_id && payload.imageUrls && payload.imageUrls.length > 0) {
    const uploadedUrls: string[] = [];
    for (let i = 0; i < payload.imageUrls.length; i++) {
      const rawUrl = payload.imageUrls[i];
      if (rawUrl.startsWith('data:')) {
        const upload = await uploadToSupabaseBucket(
          STORAGE_BUCKETS.REQUEST_IMAGES,
          `quotes/${payload.merchantId}/${rpcData.quote_id}_${i}.jpg`,
          rawUrl
        );
        if (upload.url) uploadedUrls.push(upload.url);
      } else {
        uploadedUrls.push(rawUrl);
      }
    }
    if (uploadedUrls.length > 0) {
      try {
        await supabase
          .from('quotes')
          .update({ image_urls: uploadedUrls })
          .eq('id', rpcData.quote_id);
      } catch {
        // Best-effort update if quotes.image_urls column is not provisioned yet
      }
    }
  }

  return {
    ok: true,
    data: rpcData,
  };
}

export async function acceptOfferViaRpc(
  requestId: string,
  quoteId: string
): Promise<SupabaseMutationResult<{ merchant_phone?: string }>> {
  const { data, error } = await supabase.rpc('accept_quote_offer', {
    p_request_id: requestId,
    p_quote_id: quoteId,
  });

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر اعتماد العرض') };
  }
  return { ok: true, data: data as { merchant_phone?: string } };
}

export async function sendMessageInSupabase(
  msg: ChatMessage,
  senderId?: string
): Promise<SupabaseMutationResult> {
  const { error } = await supabase.from('messages').insert({
    id: msg.id,
    request_id: msg.requestId,
    quote_id: msg.quoteId,
    sender_id: senderId ?? null,
    sender_role: msg.senderRole,
    sender_name: msg.senderName,
    original_text: msg.originalText,
    text: msg.text,
    was_masked: msg.wasMasked,
    created_at: msg.createdAt,
  });

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر إرسال الرسالة') };
  }
  return { ok: true };
}

export async function submitTopUpInSupabase(
  topUp: TopUpRequest,
  receiptFile?: File
): Promise<SupabaseMutationResult<{ receiptImageUrl?: string }>> {
  let receiptImageUrl = topUp.receiptImageUrl;
  if (receiptFile) {
    const ext = receiptFile.name.split('.').pop() || 'jpg';
    const path = `${topUp.merchantId}/${topUp.id}.${ext}`;
    const upload = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.PAYMENT_RECEIPTS,
      path,
      receiptFile
    );
    if (upload.url) receiptImageUrl = upload.url;
  }

  const { error } = await supabase.from('topup_requests').insert({
    id: topUp.id,
    merchant_id: topUp.merchantId,
    merchant_name: topUp.merchantName,
    package_id: topUp.packageId,
    package_name: topUp.packageName,
    points: topUp.points,
    amount_usd: topUp.amountUsd,
    amount_syp: topUp.amountSyp,
    currency: topUp.currency ?? 'USD',
    transaction_ref: topUp.transactionRef,
    receipt_note: topUp.receiptNote ?? null,
    receipt_image_url: receiptImageUrl ?? null,
    status: 'pending',
    created_at: topUp.createdAt,
  });

  if (error) {
    if (isSchemaNotReadyError(error)) {
      return { ok: false, schemaMissing: true, data: { receiptImageUrl } };
    }
    return {
      ok: false,
      error: formatSupabaseError(error, 'تعذر إرسال طلب شحن النقاط'),
    };
  }
  return { ok: true, data: { receiptImageUrl } };
}

export async function verifyPaymentViaEdgeFunction(payload: {
  merchantId: string;
  packageId: string;
  providerTransactionId: string;
  currency: Currency;
  receiptNote?: string;
  receiptFile?: File;
}): Promise<
  SupabaseMutationResult<{
    mode: 'manual' | 'api' | 'manual_fallback';
    status: PaymentTransactionStatus;
    message?: string;
    newBalance?: number;
    receiptImageUrl?: string;
    transaction?: PaymentTransaction;
  }> & { functionMissing?: boolean }
> {
  let receiptImageUrl: string | undefined;
  if (payload.receiptFile) {
    const ext = payload.receiptFile.name.split('.').pop() || 'jpg';
    const path = `${payload.merchantId}/ptx_${Date.now()}.${ext}`;
    const upload = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.PAYMENT_RECEIPTS,
      path,
      payload.receiptFile
    );
    if (upload.url) receiptImageUrl = upload.url;
  }

  try {
    const { data, error } = await supabase.functions.invoke('verify-payment', {
      body: {
        package_id: payload.packageId,
        provider_transaction_id: payload.providerTransactionId,
        provider: 'shamcash',
        currency: payload.currency,
        receipt_note: payload.receiptNote,
        receipt_image_url: receiptImageUrl,
      },
    });

    if (error) {
      const msg = (error as { message?: string }).message ?? '';
      const status = (error as { context?: { status?: number } }).context?.status;
      if (
        status === 404 ||
        msg.includes('Failed to send a request') ||
        msg.includes('not found') ||
        msg.includes('FunctionsFetchError')
      ) {
        return { ok: false, functionMissing: true, data: { mode: 'manual', status: 'pending', receiptImageUrl } };
      }

      // Extract JSON body error from Edge Function if present
      let serverErrorMsg = '';
      try {
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          const parsed = (await ctx.json()) as { error?: string };
          if (parsed?.error) serverErrorMsg = parsed.error;
        }
      } catch {
        // Ignore parse fallback
      }
      return {
        ok: false,
        error: serverErrorMsg || formatSupabaseError(error, 'تعذر التحقق من الحوالة عبر الخادم'),
      };
    }

    const resObj = (data ?? {}) as {
      ok?: boolean;
      error?: string;
      mode?: 'manual' | 'api' | 'manual_fallback';
      status?: PaymentTransactionStatus;
      message?: string;
      new_balance?: number;
      transaction?: Record<string, unknown>;
    };

    if (resObj.ok === false) {
      return {
        ok: false,
        error: resObj.error || 'تعذر التحقق من الحوالة.',
      };
    }

    return {
      ok: true,
      data: {
        mode: resObj.mode ?? 'manual',
        status: resObj.status ?? 'pending',
        message: resObj.message,
        newBalance: typeof resObj.new_balance === 'number' ? resObj.new_balance : undefined,
        receiptImageUrl,
        transaction: resObj.transaction
          ? mapPaymentTransactionFromRow(resObj.transaction)
          : undefined,
      },
    };
  } catch {
    return { ok: false, functionMissing: true, data: { mode: 'manual', status: 'pending', receiptImageUrl } };
  }
}

export async function processTopUpViaRpc(
  topUpId: string,
  approve: boolean
): Promise<SupabaseMutationResult> {
  const { error } = await supabase.rpc('approve_topup_request', {
    p_topup_id: topUpId,
    p_approve: approve,
  });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر معالجة طلب الشحن') };
  }
  return { ok: true };
}

export async function processPaymentTransactionViaRpc(
  txId: string,
  approve: boolean
): Promise<SupabaseMutationResult> {
  const { error } = await supabase.rpc('process_payment_transaction', {
    p_tx_id: txId,
    p_approve: approve,
  });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر معالجة معاملة الدفع') };
  }
  return { ok: true };
}

export async function refundExpiredRequestsViaRpc(
  requestId: string | null = null
): Promise<SupabaseMutationResult<number>> {
  const { data, error } = await supabase.rpc('refund_expired_request_points', {
    p_request_id: requestId,
  });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر تشغيل الاسترداد التلقائي') };
  }
  return { ok: true, data: typeof data === 'number' ? data : 0 };
}

export async function saveCategoryInSupabase(
  cat: CategoryConfig
): Promise<SupabaseMutationResult> {
  let finalImageUrl = cat.imageUrl?.trim() || null;
  if (finalImageUrl && finalImageUrl.startsWith('data:')) {
    const upload = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.AD_BANNERS,
      `categories/${cat.id}_${Date.now()}.jpg`,
      finalImageUrl
    );
    if (upload.url) {
      finalImageUrl = upload.url;
    }
  }

  const catStatus = resolveAvailabilityStatus(cat);
  writeCategoryAvailabilityOverride(cat.id, catStatus);

  const basePayload = {
    id: cat.id,
    name: cat.name,
    description: cat.description,
    icon_name: cat.iconName,
    default_tier: cat.defaultTier,
    default_point_cost: cat.defaultPointCost ?? null,
    require_verified_merchant: Boolean(cat.requireVerifiedMerchant),
    active: catStatus !== 'hidden',
    questions: cat.questions,
  };

  let { error } = await supabase
    .from('categories')
    .upsert(
      {
        ...basePayload,
        availability_status: catStatus,
        image_url: finalImageUrl,
        ...(cat.subCategories !== undefined ? { sub_categories: cat.subCategories } : {}),
      },
      { onConflict: 'id' }
    );

  if (
    error &&
    (error.message?.toLowerCase().includes('image_url') ||
      error.message?.toLowerCase().includes('sub_categories') ||
      error.message?.toLowerCase().includes('availability_status') ||
      error.code === 'PGRST204' ||
      error.code === '42703')
  ) {
    const retryWithSubs = await supabase
      .from('categories')
      .upsert(
        {
          ...basePayload,
          image_url: finalImageUrl,
          ...(cat.subCategories !== undefined ? { sub_categories: cat.subCategories } : {}),
        },
        { onConflict: 'id' }
      );
    error = retryWithSubs.error;
    if (
      error &&
      (error.message?.toLowerCase().includes('image_url') ||
        error.message?.toLowerCase().includes('sub_categories') ||
        error.code === 'PGRST204' ||
        error.code === '42703')
    ) {
      const retryBase = await supabase.from('categories').upsert(basePayload, { onConflict: 'id' });
      error = retryBase.error;
    }
  }

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حفظ التصنيف') };
  }
  return { ok: true };
}

export async function setCategoryAvailabilityInSupabase(
  categoryId: string,
  availabilityStatus: CategoryAvailabilityStatus
): Promise<SupabaseMutationResult> {
  writeCategoryAvailabilityOverride(categoryId, availabilityStatus);
  const nextActive = availabilityStatus !== 'hidden';
  let { error } = await supabase
    .from('categories')
    .update({ active: nextActive, availability_status: availabilityStatus })
    .eq('id', categoryId);

  if (
    error &&
    (error.message?.toLowerCase().includes('availability_status') ||
      error.code === 'PGRST204' ||
      error.code === '42703')
  ) {
    const retry = await supabase
      .from('categories')
      .update({ active: nextActive })
      .eq('id', categoryId);
    error = retry.error;
  }

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر تحديث حالة التصنيف') };
  }
  return { ok: true };
}

export async function toggleCategoryInSupabase(
  categoryId: string,
  nextActive: boolean
): Promise<SupabaseMutationResult> {
  return setCategoryAvailabilityInSupabase(categoryId, nextActive ? 'active' : 'hidden');
}

export async function deleteCategoryInSupabase(
  categoryId: string
): Promise<SupabaseMutationResult> {
  if (categoryId === 'cat_contracting' && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('munaqasa_deleted_cat_contracting', '1');
    } catch {
      // ignore storage errors
    }
  }
  const { error } = await supabase.from('categories').delete().eq('id', categoryId);
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حذف التصنيف') };
  }
  return { ok: true };
}

export async function savePointPackagesInSupabase(
  packages: PointPackage[]
): Promise<SupabaseMutationResult> {
  const rows = packages.map((pkg, idx) => ({
    id: pkg.id,
    name: pkg.name,
    points: pkg.points,
    price_usd: pkg.priceUsd,
    price_syp: pkg.priceSyp,
    primary_currency: pkg.primaryCurrency ?? 'USD',
    active: pkg.active !== false,
    perks: pkg.perks,
    grants_verified_badge: Boolean(pkg.grantsVerifiedBadge),
    priority_alerts: Boolean(pkg.priorityAlerts),
    sort_order: idx + 1,
  }));
  const { error } = await supabase.from('point_packages').upsert(rows, { onConflict: 'id' });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حفظ باقات النقاط') };
  }
  return { ok: true };
}

export async function updateAppSettingsInSupabase(
  settings: AdminSettings
): Promise<SupabaseMutationResult> {
  const { data: existingRow } = await supabase
    .from('app_settings')
    .select('id')
    .limit(1)
    .maybeSingle();

  const targetId = (existingRow as { id?: string | number } | null)?.id ?? 'default';

  const basePayload = {
    id: targetId,
    sham_cash_enabled: settings.shamCashEnabled,
    sham_cash_wallet_id: settings.shamCashWalletId,
    sham_cash_disabled_message: settings.shamCashDisabledMessage,
    sham_cash_custom_qr_url: settings.shamCashCustomQrDataUrl ?? null,
    ai_features_enabled: settings.aiFeaturesEnabled,
    paid_merchant_ads_enabled: settings.paidMerchantAdsEnabled,
    max_bids_per_request: settings.maxBidsPerRequest,
    tier1_cost: settings.tierCosts.tier1,
    tier2_cost: settings.tierCosts.tier2,
    tier3_cost: settings.tierCosts.tier3,
    require_verified_for_tier3: settings.requireVerifiedForTier3,
    exchange_rate_syp_per_usd: settings.exchangeRateSypPerUsd,
  };

  let { error } = await supabase.from('app_settings').upsert(
    {
      ...basePayload,
      max_open_requests_per_customer: settings.maxOpenRequestsPerCustomer ?? 3,
      payment_verification_mode: settings.paymentVerificationMode ?? 'manual',
      sham_cash_api_merchant_code: settings.shamCashApiMerchantCode ?? '',
      referral_enabled: settings.referralEnabled !== false,
      referral_reward_points: settings.referralRewardPoints ?? 25,
      voice_notes_enabled: settings.voiceNotesEnabled !== false,
      max_voice_note_seconds: settings.maxVoiceNoteSeconds ?? 30,
      performance_targets: settings.performanceTargets ?? {
        monthlyRequests: 8,
        activeMerchants: 4,
        pointsRevenueUsd: 50,
      },
    },
    { onConflict: 'id' }
  );

  // Graceful fallback if remote app_settings hasn't had newer columns added yet
  if (
    error &&
    ((error as { code?: string }).code === 'PGRST204' ||
      (error as { code?: string }).code === '42703' ||
      error.message?.includes('payment_verification_mode') ||
      error.message?.includes('performance_targets') ||
      error.message?.includes('referral_') ||
      error.message?.includes('voice_note') ||
      error.message?.includes('max_open_requests_per_customer'))
  ) {
    const retry = await supabase.from('app_settings').upsert(basePayload, { onConflict: 'id' });
    error = retry.error;
  }

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حفظ الإعدادات') };
  }
  return { ok: true };
}

export async function upsertAdBannerInSupabase(
  banner: AdBanner
): Promise<SupabaseMutationResult> {
  let finalImageUrl = banner.imageUrl;
  if (finalImageUrl.startsWith('data:')) {
    const upload = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.AD_BANNERS,
      `banners/${banner.id}.png`,
      finalImageUrl
    );
    finalImageUrl = upload.url;
  }

  let finalVideoUrl = banner.videoUrl?.trim() || undefined;
  if (finalVideoUrl && finalVideoUrl.startsWith('data:video/')) {
    const ext = finalVideoUrl.includes('webm') ? 'webm' : 'mp4';
    const upload = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.AD_BANNERS,
      `banners/${banner.id}.${ext}`,
      finalVideoUrl
    );
    finalVideoUrl = upload.url;
  }

  const isVideo = banner.mediaType === 'video' || Boolean(finalVideoUrl);
  const fallbackMediaUrl = isVideo ? finalVideoUrl || finalImageUrl : finalImageUrl;

  const basePayload = {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    image_url: fallbackMediaUrl,
    target_audience: banner.targetAudience,
    active: banner.active,
    action_label: banner.actionLabel ?? null,
    merchant_ad_id: banner.merchantAdId ?? null,
    expires_at: banner.expiresAt ?? null,
    created_at: banner.createdAt,
  };

  let { error } = await supabase.from('ads_and_banners').upsert(
    {
      ...basePayload,
      image_url: finalImageUrl,
      media_type: isVideo ? 'video' : 'image',
      video_url: finalVideoUrl ?? null,
      placement: banner.placement ?? 'top_strip',
      merchant_id: banner.merchantId ?? null,
      merchant_name: banner.merchantName ?? null,
      cancelled: Boolean(banner.cancelled),
    },
    { onConflict: 'id' }
  );

  if (
    error &&
    ((error as { code?: string }).code === 'PGRST204' ||
      (error as { code?: string }).code === '42703' ||
      error.message?.includes('placement') ||
      error.message?.includes('merchant_id') ||
      error.message?.includes('merchant_name') ||
      error.message?.includes('cancelled') ||
      error.message?.includes('media_type') ||
      error.message?.includes('video_url'))
  ) {
    const retry = await supabase.from('ads_and_banners').upsert(basePayload, { onConflict: 'id' });
    error = retry.error;
  }

  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حفظ الإعلان') };
  }
  return { ok: true };
}

export async function deleteAdBannerInSupabase(
  adId: string
): Promise<SupabaseMutationResult> {
  const { error } = await supabase.from('ads_and_banners').delete().eq('id', adId);
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حذف الإعلان') };
  }
  return { ok: true };
}

export async function saveAdPricingTiersInSupabase(
  tiers: AdPricingTier[]
): Promise<SupabaseMutationResult> {
  const rows = tiers.map((t, idx) => ({
    id: t.id,
    name: t.name,
    duration_days: t.durationDays,
    price_amount: t.priceAmount,
    currency: t.currency,
    target_audience: t.targetAudience,
    active: t.active,
    sort_order: idx + 1,
  }));
  const { error } = await supabase.from('ad_pricing_tiers').upsert(rows, { onConflict: 'id' });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حفظ باقات الإعلانات') };
  }
  return { ok: true };
}

export async function upsertMerchantAdBookingInSupabase(
  booking: MerchantAdBooking
): Promise<SupabaseMutationResult> {
  let finalImageUrl = booking.adImageDataUrl;
  if (finalImageUrl && finalImageUrl.startsWith('data:')) {
    const upload = await uploadToSupabaseBucket(
      STORAGE_BUCKETS.AD_BANNERS,
      `merchant-ads/${booking.id}.png`,
      finalImageUrl
    );
    finalImageUrl = upload.url;
  }

  const { error } = await supabase.from('merchant_ad_bookings').upsert(
    {
      id: booking.id,
      merchant_id: booking.merchantId,
      merchant_name: booking.merchantName,
      merchant_phone: booking.merchantPhone,
      tier_id: booking.tierId,
      tier_name: booking.tierName,
      duration_days: booking.durationDays,
      price_amount: booking.priceAmount,
      currency: booking.currency,
      target_audience: booking.targetAudience,
      transaction_ref: booking.transactionRef,
      receipt_note: booking.receiptNote ?? null,
      status: booking.status,
      ad_title: booking.adTitle ?? null,
      ad_description: booking.adDescription ?? null,
      ad_image_url: finalImageUrl ?? null,
      ad_action_label: booking.adActionLabel ?? null,
      merchant_notified: Boolean(booking.merchantNotified),
      live_banner_id: booking.liveBannerId ?? null,
      created_at: booking.createdAt,
      paid_confirmed_at: booking.paidConfirmedAt ?? null,
      published_at: booking.publishedAt ?? null,
      expires_at: booking.expiresAt ?? null,
    },
    { onConflict: 'id' }
  );
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر حفظ حجز الإعلان') };
  }
  return { ok: true };
}

export async function createSupportTicketInSupabase(
  ticket: SupportTicket
): Promise<SupabaseMutationResult> {
  const { error } = await supabase.from('support_tickets').insert({
    id: ticket.id,
    sender_role: ticket.senderRole,
    sender_id: ticket.senderId,
    sender_name: ticket.senderName,
    sender_phone: ticket.senderPhone,
    city: ticket.city,
    type: ticket.type,
    subject: ticket.subject,
    message: ticket.message,
    status: ticket.status,
    created_at: ticket.createdAt,
  });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر إرسال التذكرة') };
  }
  return { ok: true };
}

export async function resolveSupportTicketInSupabase(
  ticketId: string,
  adminReply?: string
): Promise<SupabaseMutationResult> {
  const { error } = await supabase
    .from('support_tickets')
    .update({
      status: 'resolved',
      admin_reply: adminReply?.trim() || 'تمت مراجعة رسالتكم ومعالجتها من فريق منصة مناقصة.',
      resolved_at: new Date().toISOString(),
    })
    .eq('id', ticketId);
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر تحديث التذكرة') };
  }
  return { ok: true };
}

export async function updateMerchantSafeProfileInSupabase(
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
      | 'isAvailable'
      | 'weeklyPointsCap'
      | 'savedTemplates'
      | 'idDocumentImageUrl'
      | 'selfieImageUrl'
      | 'verificationStatus'
      | 'verificationSubmittedAt'
      | 'verificationReviewedAt'
      | 'verificationRejectionReason'
    >
  >
): Promise<SupabaseMutationResult> {
  const row: Record<string, unknown> = {};
  if (partial.shopName !== undefined) row.shop_name = partial.shopName;
  if (partial.ownerName !== undefined) row.owner_name = partial.ownerName;
  if (partial.phone !== undefined) row.phone = partial.phone;
  if (partial.city !== undefined) row.city = partial.city;
  if (partial.district !== undefined) row.district = partial.district;
  if (partial.districts !== undefined) {
    row.districts = partial.districts;
    if (row.district === undefined && partial.districts.length > 0) {
      row.district = partial.districts[0];
    }
  }
  if (partial.location !== undefined) row.location = partial.location;
  if (partial.commercialRecord !== undefined) row.commercial_record = partial.commercialRecord;
  if (partial.categoryIds !== undefined) row.category_ids = partial.categoryIds;
  if (partial.subCategoryIds !== undefined) row.sub_category_ids = partial.subCategoryIds;
  if (partial.avatar !== undefined) {
    let avatarUrl = partial.avatar;
    if (avatarUrl.startsWith('data:')) {
      const upload = await uploadToSupabaseBucket(
        STORAGE_BUCKETS.AD_BANNERS,
        `avatars/${merchantId}_${Date.now()}.jpg`,
        avatarUrl
      );
      avatarUrl = upload.url || avatarUrl;
    }
    row.avatar_url = avatarUrl;
  }
  if (partial.isAvailable !== undefined) row.is_available = partial.isAvailable;
  if (partial.weeklyPointsCap !== undefined) row.weekly_points_cap = partial.weeklyPointsCap;
  if (partial.savedTemplates !== undefined) row.saved_templates = partial.savedTemplates;
  if (partial.idDocumentImageUrl !== undefined) row.id_document_image_url = partial.idDocumentImageUrl;
  if (partial.selfieImageUrl !== undefined) row.selfie_image_url = partial.selfieImageUrl;
  if (partial.verificationStatus !== undefined) row.verification_status = partial.verificationStatus;
  if (partial.verificationSubmittedAt !== undefined) {
    row.verification_submitted_at = partial.verificationSubmittedAt;
  }
  if (partial.verificationReviewedAt !== undefined) {
    row.verification_reviewed_at = partial.verificationReviewedAt;
  }
  if (partial.verificationRejectionReason !== undefined) {
    row.verification_rejection_reason = partial.verificationRejectionReason;
  }

  let { error } = await supabase.from('profiles').update(row).eq('id', merchantId);
  if (
    error &&
    ((error as { code?: string }).code === 'PGRST204' ||
      (error as { code?: string }).code === '42703' ||
      (row.avatar_url !== undefined && error.message?.includes('avatar_url')) ||
      (row.districts !== undefined && error.message?.includes('districts')) ||
      (row.location !== undefined && error.message?.includes('location')) ||
      (row.sub_category_ids !== undefined && error.message?.includes('sub_category_ids')) ||
      error.message?.includes('id_document_image_url') ||
      error.message?.includes('selfie_image_url') ||
      error.message?.includes('verification_submitted_at') ||
      error.message?.includes('verification_reviewed_at') ||
      error.message?.includes('verification_rejection_reason'))
  ) {
    const fallbackRow = { ...row };
    delete fallbackRow.avatar_url;
    delete fallbackRow.districts;
    delete fallbackRow.location;
    delete fallbackRow.sub_category_ids;
    delete fallbackRow.id_document_image_url;
    delete fallbackRow.selfie_image_url;
    delete fallbackRow.verification_submitted_at;
    delete fallbackRow.verification_reviewed_at;
    delete fallbackRow.verification_rejection_reason;
    if (Object.keys(fallbackRow).length > 0) {
      const retry = await supabase.from('profiles').update(fallbackRow).eq('id', merchantId);
      error = retry.error;
    } else {
      error = null;
    }
  }
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر تحديث الملف التجاري') };
  }
  return { ok: true };
}

export async function adminAdjustMerchantViaRpc(
  merchantId: string,
  pointsDelta = 0,
  setVerified?: boolean
): Promise<SupabaseMutationResult> {
  const { error } = await supabase.rpc('admin_adjust_merchant', {
    p_merchant_id: merchantId,
    p_points_delta: pointsDelta,
    p_set_verified: setVerified ?? null,
  });
  if (error) {
    if (isSchemaNotReadyError(error)) return { ok: false, schemaMissing: true };
    return { ok: false, error: formatSupabaseError(error, 'تعذر تحديث التاجر') };
  }
  return { ok: true };
}
