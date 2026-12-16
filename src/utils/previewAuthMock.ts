/**
 * ============================================================================
 * [TEMP PREVIEW MODE - SAFE TO REMOVE BEFORE PRODUCTION]
 * ملف معزول لبيانات المعاينة التجريبية للتاجر والزبون (AI Studio Testing Only).
 *
 * لإزالة أزرار الدخول التجريبي بالكامل قبل النشر:
 * 1) غيّر قيمة ENABLE_PREVIEW_LOGIN_MODE إلى false، أو احذف هذا الملف.
 * 2) احذف الأسطر المعلّمة بـ [TEMP PREVIEW MODE] من:
 *    - src/App.tsx
 *    - src/components/AuthPage.tsx
 *    - src/components/AuthModal.tsx
 * ============================================================================
 */

import { CATEGORIES } from '../data/seedData';
import type {
  AdBanner,
  AppState,
  AuthSession,
  ChatMessage,
  MarketplaceRequest,
  Merchant,
  MerchantAdBooking,
  MerchantNotification,
  MerchantReferral,
  Quote,
  SupportTicket,
  TopUpRequest,
  WalletLedgerEntry,
} from '../types';
import { resolveMerchantMapLocation } from './marketplaceLogic';

export const ENABLE_PREVIEW_LOGIN_MODE = true;

export const PREVIEW_MERCHANT_ID = 'merch_preview_1';
export const PREVIEW_SECOND_MERCHANT_ID = 'merch_preview_2';
export const PREVIEW_CUSTOMER_ID = 'cust_preview_1';
export const PREVIEW_OTHER_CUSTOMER_ID = 'cust_preview_other_1';

export function isPreviewMockId(id: string | undefined | null): boolean {
  return Boolean(id && id.includes('preview_'));
}

export function isPreviewSessionActive(session: AuthSession): boolean {
  return Boolean(
    session.isAuthenticated &&
      session.authProvider === 'demo' &&
      (session.activeMerchantId === PREVIEW_MERCHANT_ID ||
        session.activeCustomerId === PREVIEW_CUSTOMER_ID)
  );
}

export function stripPreviewMockDataFromState(prev: AppState): AppState {
  const nextActiveMerchantId = isPreviewMockId(prev.session.activeMerchantId)
    ? ''
    : prev.session.activeMerchantId;
  const nextActiveCustomerId = isPreviewMockId(prev.session.activeCustomerId)
    ? ''
    : prev.session.activeCustomerId;

  return {
    ...prev,
    merchants: prev.merchants.filter((m) => !isPreviewMockId(m.id)),
    requests: prev.requests.filter((r) => !isPreviewMockId(r.id)),
    quotes: prev.quotes.filter((q) => !isPreviewMockId(q.id)),
    messages: prev.messages.filter((m) => !isPreviewMockId(m.id)),
    walletLedger: prev.walletLedger.filter((l) => !isPreviewMockId(l.id)),
    topUpRequests: prev.topUpRequests.filter((t) => !isPreviewMockId(t.id)),
    paymentTransactions: prev.paymentTransactions.filter((p) => !isPreviewMockId(p.id)),
    adBanners: prev.adBanners.filter((b) => !isPreviewMockId(b.id)),
    merchantAdBookings: prev.merchantAdBookings.filter((b) => !isPreviewMockId(b.id)),
    merchantNotifications: prev.merchantNotifications.filter(
      (n) => !isPreviewMockId(n.id)
    ),
    referrals: prev.referrals.filter((r) => !isPreviewMockId(r.id)),
    supportTickets: prev.supportTickets.filter((s) => !isPreviewMockId(s.id)),
    flaggedAlerts: prev.flaggedAlerts.filter((f) => !isPreviewMockId(f.id)),
    session: {
      ...prev.session,
      activeMerchantId: nextActiveMerchantId,
      activeCustomerId: nextActiveCustomerId,
    },
  };
}

function getCategoryMeta(catId: string, fallbackName: string) {
  const found = CATEGORIES.find((c) => c.id === catId);
  return {
    id: catId,
    name: found?.name ?? fallbackName,
    sub: (subId: string, subFallback: string) => {
      const subFound = found?.subCategories?.find((s) => s.id === subId);
      return { id: subId, name: subFound?.name ?? subFallback };
    },
  };
}

function buildPreviewMerchants(): Merchant[] {
  const m1Location = resolveMerchantMapLocation({
    city: 'دمشق',
    districts: ['المزة', 'المالكي', 'كفرسوسة', 'أبو رمانة'],
  });
  const m2Location = resolveMerchantMapLocation({
    city: 'دمشق',
    districts: ['المزة', 'كفرسوسة', 'الشعلان'],
  });

  const primaryMerchant: Merchant = {
    id: PREVIEW_MERCHANT_ID,
    shopName: 'شركة نور الشام للطاقة والمقاولات',
    ownerName: 'أحمد العلي',
    phone: '0944112233',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة', 'المالكي', 'كفرسوسة', 'أبو رمانة'],
    location: {
      ...m1Location,
      addressNote: 'أوتوستراد المزة · جانب برج تالة التجاري',
    },
    categoryIds: ['cat_solar', 'cat_contracting', 'cat_maintenance'],
    subCategoryIds: [
      'sub_solar_install',
      'sub_solar_maint',
      'sub_solar_supply',
      'sub_cont_general',
      'sub_cont_elec_home',
      'sub_maint_elec',
      'sub_maint_ac',
    ],
    verified: true,
    verificationStatus: 'verified',
    commercialRecord: 'سجل تجاري #48210 - دمشق',
    verificationSubmittedAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
    verificationReviewedAt: new Date(Date.now() - 9 * 86400_000).toISOString(),
    rating: 4.9,
    completedDeals: 18,
    winRatePercent: 64,
    pointsBalance: 250,
    weeklyPointsCap: 150,
    weeklyPointsSpent: 42,
    isAvailable: true,
    onboardingCompleted: true,
    phoneVerified: true,
    referralCode: 'MUN-PREV01',
    avatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
    savedTemplates: [
      {
        id: 'tpl_preview_1',
        title: 'عرض منظومة طاقة شمسية 5KW متكاملة',
        warranty: 'كفالة سنتان على الإنفرتر و10 سنوات على الألواح',
        deliveryHours: 24,
        deliveryLabel: 'تركيب وتسليم خلال 24 ساعة',
        notes: 'يشمل التوريد والتركيب والقاعدة المعدنية والحماية الكهربائية مع فحص كامل.',
      },
      {
        id: 'tpl_preview_2',
        title: 'كشف وصيانة كهرباء وتكييف سريعة',
        warranty: 'كفالة صيانة لمدة 6 أشهر',
        deliveryHours: 4,
        deliveryLabel: 'زيارة فورية خلال 4 ساعات',
        notes: 'تتضمن الزيارة فحص القواطع والأحمال وتبديل القطع التالفة بقطع أصلية.',
      },
    ],
  };

  const secondaryMerchant: Merchant = {
    id: PREVIEW_SECOND_MERCHANT_ID,
    shopName: 'ورشة الأمانة للتبريد والصيانة',
    ownerName: 'خالد الشامي',
    phone: '0955223344',
    city: 'دمشق',
    district: 'كفرسوسة',
    districts: ['كفرسوسة', 'المزة', 'الشعلان'],
    location: {
      ...m2Location,
      addressNote: 'كفرسوسة · دوار اللوان',
    },
    categoryIds: ['cat_solar', 'cat_maintenance', 'cat_contracting'],
    subCategoryIds: [
      'sub_solar_install',
      'sub_solar_maint',
      'sub_maint_ac',
      'sub_maint_elec',
      'sub_cont_paint',
    ],
    verified: true,
    verificationStatus: 'verified',
    commercialRecord: 'سجل حرفي #19044 - دمشق',
    rating: 4.7,
    completedDeals: 11,
    winRatePercent: 52,
    pointsBalance: 180,
    weeklyPointsCap: 120,
    weeklyPointsSpent: 28,
    isAvailable: true,
    onboardingCompleted: true,
    phoneVerified: true,
    referralCode: 'MUN-PREV02',
    avatar: '/src/assets/images/merchant_avatar_craft_1796047049110.jpg',
    savedTemplates: [],
  };

  return [primaryMerchant, secondaryMerchant];
}

function buildPreviewAdBanners(nowMs: number): AdBanner[] {
  return [
    {
      id: 'ad_preview_hero_1',
      title: 'عروض منظومات الطاقة الشمسية المتكاملة',
      description:
        'ألواح ألمانية وإنفرترات أصلية مع بطاريات ليثيوم وكفالة حقيقية في دمشق وريفها.',
      imageUrl: '/src/assets/images/ad_banner_solar_promo_1796058656982.jpg',
      targetAudience: 'all',
      placement: 'hero',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      active: true,
      actionLabel: 'اطلب عرض سعر الآن',
      createdAt: new Date(nowMs - 2 * 86400_000).toISOString(),
      expiresAt: new Date(nowMs + 15 * 86400_000).toISOString(),
      merchantAdId: 'book_preview_1',
    },
    {
      id: 'ad_preview_strip_1',
      title: 'شحن رصيد النقاط عبر شام كاش بسهولة',
      description: 'اشحن باقة النقاط الفضية أو الذهبية واحصل على شارة التوثيق وأولوية الطلبات.',
      imageUrl: '/src/assets/images/ad_banner_shamcash_bonus_1796058657017.jpg',
      targetAudience: 'merchants',
      placement: 'top_strip',
      active: true,
      actionLabel: 'استعراض الباقات',
      createdAt: new Date(nowMs - 3 * 86400_000).toISOString(),
      expiresAt: new Date(nowMs + 20 * 86400_000).toISOString(),
    },
    {
      id: 'ad_preview_cust_strip_1',
      title: 'قارن حتى 5 عروض أسعار معتمدة مجاناً',
      description: 'اختر العرض الأنسب من حيث السعر والكفالة وتواصل بأمان داخل منصة مناقصة.',
      imageUrl: '/src/assets/images/hero_damascus_craft_1796047049407.jpg',
      targetAudience: 'customers',
      placement: 'top_strip',
      active: true,
      actionLabel: 'اطلب تسعيرة جديدة',
      createdAt: new Date(nowMs - 1 * 86400_000).toISOString(),
      expiresAt: new Date(nowMs + 20 * 86400_000).toISOString(),
    },
  ];
}

export function buildMerchantPreviewAppState(prev: AppState): AppState {
  const clean = stripPreviewMockDataFromState(prev);
  const nowMs = Date.now();
  const merchants = buildPreviewMerchants();
  const adBanners = buildPreviewAdBanners(nowMs);

  const solarMeta = getCategoryMeta('cat_solar', 'الطاقة الشمسية');
  const solarInstallSub = solarMeta.sub(
    'sub_solar_install',
    'تركيب منظومات طاقة شمسية (منزلية وتجارية وصناعية)'
  );
  const solarSupplySub = solarMeta.sub(
    'sub_solar_supply',
    'توريد ألواح وبطاريات وإنفرترات وهياكل'
  );
  const solarMaintSub = solarMeta.sub(
    'sub_solar_maint',
    'صيانة وإصلاح منظومات الطاقة الشمسية'
  );
  const maintMeta = getCategoryMeta('cat_maintenance', 'صيانة منزلية وأعطال');
  const maintAcSub = maintMeta.sub('sub_maint_ac', 'تكييف وتبريد (تركيب، صيانة، غاز)');

  const requests: MarketplaceRequest[] = [
    {
      id: 'req_preview_open_1',
      customerId: PREVIEW_OTHER_CUSTOMER_ID,
      customerName: 'ياسر الدمشقي',
      customerPhone: '0933889900',
      categoryId: solarMeta.id,
      categoryName: solarMeta.name,
      subCategoryId: solarInstallSub.id,
      subCategoryName: solarInstallSub.name,
      city: 'دمشق',
      district: 'المزة',
      title: 'تركيب منظومة طاقة شمسية 5KW مع بطارية ليثيوم لمنزل في المزة',
      notes:
        'السطح جاهز ومشمس بالكامل في الطابق الرابع، نحتاج عرضاً يشمل الألواح والإنفرتر وبطارية ليثيوم 5kWh مع التمديد الكامل.',
      answers: [
        {
          questionId: 'q_solar_power',
          questionLabel: 'استطاعة المنظومة المطلوبة',
          answer: '5KW (منزلي متكامل)',
        },
        {
          questionId: 'q_solar_battery',
          questionLabel: 'نوع البطاريات المفضل',
          answer: 'ليثيوم LiFePO4',
        },
        {
          questionId: 'q_solar_mount',
          questionLabel: 'مكان التركيب',
          answer: 'سطح مبنى سكني',
        },
      ],
      tier: 'tier2',
      durationHours: 24,
      maxBids: 5,
      status: 'open',
      openedByCustomer: false,
      workScope: 'materials_and_labor',
      workScopeLabel: 'توريد وتركيب كامل',
      isUrgent: true,
      imageUrls: ['/src/assets/images/cat_thumb_solar_1796464685664.jpg'],
      attachmentsCount: 1,
      createdAt: new Date(nowMs - 45 * 60_000).toISOString(),
      expiresAt: new Date(nowMs + 23 * 3600_000).toISOString(),
    },
    {
      id: 'req_preview_open_2',
      customerId: PREVIEW_OTHER_CUSTOMER_ID,
      customerName: 'رامي الحمصي',
      customerPhone: '0991223344',
      categoryId: solarMeta.id,
      categoryName: solarMeta.name,
      subCategoryId: solarSupplySub.id,
      subCategoryName: solarSupplySub.name,
      city: 'دمشق',
      district: 'المالكي',
      title: 'طلب مباشر: تسعير 6 ألواح شمسية 580W مع إنفرتر هجين',
      notes:
        'شاهدنا إعلانكم ونرغب بتسعيرة مفصلة لستة ألواح شمسية مونوكريستال وإنفرتر 6KW أصلي مع التوصيل إلى المالكي.',
      answers: [],
      tier: 'tier2',
      durationHours: 24,
      maxBids: 5,
      status: 'open',
      openedByCustomer: false,
      isDirectAdRequest: true,
      targetMerchantId: PREVIEW_MERCHANT_ID,
      targetMerchantName: 'شركة نور الشام للطاقة والمقاولات',
      sourceAdId: 'ad_preview_hero_1',
      sourceAdTitle: 'عروض منظومات الطاقة الشمسية المتكاملة',
      attachmentsCount: 0,
      createdAt: new Date(nowMs - 20 * 60_000).toISOString(),
      expiresAt: new Date(nowMs + 23 * 3600_000).toISOString(),
    },
    {
      id: 'req_preview_open_3',
      customerId: PREVIEW_OTHER_CUSTOMER_ID,
      customerName: 'ناديا العظم',
      customerPhone: '0988776655',
      categoryId: maintMeta.id,
      categoryName: maintMeta.name,
      subCategoryId: maintAcSub.id,
      subCategoryName: maintAcSub.name,
      city: 'دمشق',
      district: 'كفرسوسة',
      title: 'صيانة وتعبئة غاز لمكيف سبليت 2 طن لا يبرّد بشكل كافٍ',
      notes:
        'المكيف يعمل ولكن التبريد ضعيف مع وجود تنقيط خفيف في الوحدة الداخلية، الموقع في كفرسوسة تنظيم.',
      answers: [
        {
          questionId: 'q_maint_issue',
          questionLabel: 'طبيعة العمل أو العطل',
          answer: 'عطل مفاجئ / تصليح',
        },
        {
          questionId: 'q_maint_urgency',
          questionLabel: 'موعد الزيارة المفضل',
          answer: 'خلال 24 - 48 ساعة',
        },
      ],
      tier: 'tier1',
      durationHours: 12,
      maxBids: 5,
      status: 'open',
      openedByCustomer: false,
      attachmentsCount: 0,
      createdAt: new Date(nowMs - 90 * 60_000).toISOString(),
      expiresAt: new Date(nowMs + 10 * 3600_000).toISOString(),
    },
    {
      id: 'req_preview_bidded_1',
      customerId: PREVIEW_OTHER_CUSTOMER_ID,
      customerName: 'طارق المالح',
      customerPhone: '0966554433',
      categoryId: solarMeta.id,
      categoryName: solarMeta.name,
      subCategoryId: solarMaintSub.id,
      subCategoryName: solarMaintSub.name,
      city: 'دمشق',
      district: 'أبو رمانة',
      title: 'فحص ومعايرة إنفرتر طاقة شمسية يظهر خطأ شحن بطاريات',
      notes:
        'المنظومة تفصل عند المساء قبل تفريغ البطارية، نحتاج فنياً مختصاً لفحص التوصيلات ومعايرة الإنفرتر.',
      answers: [],
      tier: 'tier1',
      durationHours: 24,
      maxBids: 5,
      status: 'open',
      openedByCustomer: true,
      attachmentsCount: 0,
      createdAt: new Date(nowMs - 4 * 3600_000).toISOString(),
      expiresAt: new Date(nowMs + 20 * 3600_000).toISOString(),
    },
    {
      id: 'req_preview_awarded_1',
      customerId: PREVIEW_OTHER_CUSTOMER_ID,
      customerName: 'هشام البني',
      customerPhone: '0933556677',
      categoryId: solarMeta.id,
      categoryName: solarMeta.name,
      subCategoryId: solarInstallSub.id,
      subCategoryName: solarInstallSub.name,
      city: 'دمشق',
      district: 'المزة',
      title: 'تحديث وتوسعة منظومة طاقة شمسية بإضافة 4 ألواح جديدة',
      notes: 'إضافة 4 ألواح مع هيكل حديد مجلفن وكبلات شمسية 6 ملم إلى المزة فيلات شرقية.',
      answers: [],
      tier: 'tier2',
      durationHours: 24,
      maxBids: 5,
      status: 'awarded',
      openedByCustomer: true,
      awardedQuoteId: 'q_preview_accepted_1',
      awardedAt: new Date(nowMs - 3 * 86400_000).toISOString(),
      customerInteractedAfterAward: true,
      customerRating: 5,
      customerReview: 'التزام ممتاز بالمواعيد وجودة عالية في التركيب والكفالة.',
      attachmentsCount: 0,
      createdAt: new Date(nowMs - 4 * 86400_000).toISOString(),
      expiresAt: new Date(nowMs - 3 * 86400_000).toISOString(),
    },
  ];

  const quotes: Quote[] = [
    {
      id: 'q_preview_pending_1',
      requestId: 'req_preview_bidded_1',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      merchantAvatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
      merchantVerified: true,
      merchantRating: 4.9,
      merchantDealsCount: 18,
      merchantPhone: '0944112233',
      merchantLocation: 'دمشق - المزة',
      price: 45,
      currency: 'USD',
      deliveryHours: 4,
      deliveryLabel: 'زيارة فورية خلال 4 ساعات',
      warranty: 'كفالة صيانة 3 أشهر على التوصيلات',
      notes: 'يشمل الفحص الميداني بالمنظار الحراري وتحديث برمجة الإنفرتر وضبط شحن الليثيوم.',
      pointsSpent: 12,
      entryPointsSpent: 1,
      awardPointsCost: 11,
      awardPointsSpent: 11,
      status: 'pending',
      createdAt: new Date(nowMs - 3 * 3600_000).toISOString(),
    },
    {
      id: 'q_preview_other_1',
      requestId: 'req_preview_bidded_1',
      merchantId: PREVIEW_SECOND_MERCHANT_ID,
      merchantName: 'ورشة الأمانة للتبريد والصيانة',
      merchantAvatar: '/src/assets/images/merchant_avatar_craft_1796047049110.jpg',
      merchantVerified: true,
      merchantRating: 4.7,
      merchantDealsCount: 11,
      merchantPhone: '0955223344',
      merchantLocation: 'دمشق - كفرسوسة',
      price: 55,
      currency: 'USD',
      deliveryHours: 12,
      deliveryLabel: 'خلال 12 ساعة',
      warranty: 'كفالة فحص لمدة شهرين',
      notes: 'كشف شامل على البطاريات وقواطع الحماية.',
      pointsSpent: 12,
      entryPointsSpent: 1,
      awardPointsCost: 11,
      awardPointsSpent: 11,
      status: 'pending',
      createdAt: new Date(nowMs - 2 * 3600_000).toISOString(),
    },
    {
      id: 'q_preview_accepted_1',
      requestId: 'req_preview_awarded_1',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      merchantAvatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
      merchantVerified: true,
      merchantRating: 4.9,
      merchantDealsCount: 18,
      merchantPhone: '0944112233',
      merchantLocation: 'دمشق - المزة',
      price: 780,
      currency: 'USD',
      deliveryHours: 24,
      deliveryLabel: 'تركيب وتسليم خلال 24 ساعة',
      warranty: 'كفالة 10 سنوات على الألواح',
      notes: 'توريد 4 ألواح Jinko 580W أصلية مع قاعدة حديد مجلفن وتوصيلها بالمنظومة الحالية.',
      pointsSpent: 20,
      entryPointsSpent: 1,
      awardPointsCost: 19,
      awardPointsSpent: 19,
      status: 'accepted',
      createdAt: new Date(nowMs - 3.5 * 86400_000).toISOString(),
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'msg_preview_1',
      requestId: 'req_preview_bidded_1',
      quoteId: 'q_preview_pending_1',
      senderRole: 'customer',
      senderName: 'طارق المالح',
      originalText: 'مرحباً، هل السعر يشمل فحص بطاريات الليثيوم أيضاً؟',
      text: 'مرحباً، هل السعر يشمل فحص بطاريات الليثيوم أيضاً؟',
      wasMasked: false,
      createdAt: new Date(nowMs - 110 * 60_000).toISOString(),
    },
    {
      id: 'msg_preview_2',
      requestId: 'req_preview_bidded_1',
      quoteId: 'q_preview_pending_1',
      senderRole: 'merchant',
      senderName: 'شركة نور الشام للطاقة والمقاولات',
      originalText: 'أهلاً بك، نعم يشمل فحص خلايا البطارية وBMS وضبط إعدادات الشحن بالكامل.',
      text: 'أهلاً بك، نعم يشمل فحص خلايا البطارية وBMS وضبط إعدادات الشحن بالكامل.',
      wasMasked: false,
      createdAt: new Date(nowMs - 95 * 60_000).toISOString(),
    },
    {
      id: 'msg_preview_3',
      requestId: 'req_preview_awarded_1',
      quoteId: 'q_preview_accepted_1',
      senderRole: 'customer',
      senderName: 'هشام البني',
      originalText: 'تم اعتماد العرض، بانتظار الفريق غداً صباحاً.',
      text: 'تم اعتماد العرض، بانتظار الفريق غداً صباحاً.',
      wasMasked: false,
      createdAt: new Date(nowMs - 3 * 86400_000).toISOString(),
    },
  ];

  const merchantAdBookings: MerchantAdBooking[] = [
    {
      id: 'book_preview_1',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      merchantPhone: '0944112233',
      tierId: 'ad_tier_7d',
      tierName: 'باقة الأسبوع الذهبية · 7 أيام',
      durationDays: 7,
      priceAmount: 350000,
      currency: 'SYP',
      targetAudience: 'all',
      transactionRef: 'SHAM-PREV-7710',
      receiptNote: 'حوالة شام كاش مؤكدة لحملة الطاقة الشمسية',
      status: 'live',
      adTitle: 'عروض منظومات الطاقة الشمسية المتكاملة',
      adDescription:
        'ألواح ألمانية وإنفرترات أصلية مع بطاريات ليثيوم وكفالة حقيقية في دمشق وريفها.',
      adImageDataUrl: '/src/assets/images/ad_banner_solar_promo_1796058656982.jpg',
      adActionLabel: 'اطلب عرض سعر الآن',
      liveBannerId: 'ad_preview_hero_1',
      createdAt: new Date(nowMs - 3 * 86400_000).toISOString(),
      paidConfirmedAt: new Date(nowMs - 2.5 * 86400_000).toISOString(),
      publishedAt: new Date(nowMs - 2 * 86400_000).toISOString(),
      expiresAt: new Date(nowMs + 15 * 86400_000).toISOString(),
    },
    {
      id: 'book_preview_2',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      merchantPhone: '0944112233',
      tierId: 'ad_tier_3d',
      tierName: 'ظهور مميز · 3 أيام',
      durationDays: 3,
      priceAmount: 15,
      currency: 'USD',
      targetAudience: 'customers',
      transactionRef: 'SHAM-PREV-8891',
      receiptNote: 'حجز حملة عروض الصيانة السريعة',
      status: 'awaiting_creative',
      createdAt: new Date(nowMs - 6 * 3600_000).toISOString(),
      paidConfirmedAt: new Date(nowMs - 2 * 3600_000).toISOString(),
    },
  ];

  const walletLedger: WalletLedgerEntry[] = [
    {
      id: 'led_preview_1',
      merchantId: PREVIEW_MERCHANT_ID,
      type: 'topup',
      amount: 350,
      description: 'شحن الباقة الفضية عبر شام كاش (معاينة)',
      createdAt: new Date(nowMs - 6 * 86400_000).toISOString(),
    },
    {
      id: 'led_preview_2',
      merchantId: PREVIEW_MERCHANT_ID,
      type: 'spend',
      amount: -20,
      description: 'تقديم عرض سعر لطلب: تحديث وتوسعة منظومة طاقة شمسية',
      createdAt: new Date(nowMs - 3.5 * 86400_000).toISOString(),
    },
    {
      id: 'led_preview_3',
      merchantId: PREVIEW_MERCHANT_ID,
      type: 'refund',
      amount: 17,
      description: 'استرداد نقاط طلب لم يُفتح خلال 24 ساعة (ضمان النقاط)',
      createdAt: new Date(nowMs - 2 * 86400_000).toISOString(),
    },
    {
      id: 'led_preview_4',
      merchantId: PREVIEW_MERCHANT_ID,
      type: 'spend',
      amount: -12,
      description: 'تقديم عرض سعر لطلب: فحص ومعايرة إنفرتر طاقة شمسية',
      createdAt: new Date(nowMs - 3 * 3600_000).toISOString(),
    },
  ];

  const topUpRequests: TopUpRequest[] = [
    {
      id: 'topup_preview_1',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      packageId: 'pkg_silver',
      packageName: 'الباقة الفضية (350 نقطة)',
      points: 350,
      amountUsd: 35,
      amountSyp: 490000,
      currency: 'USD',
      transactionRef: 'SHAM-PREV-3501',
      receiptNote: 'شحن رصيد النقاط الشهري',
      status: 'approved',
      createdAt: new Date(nowMs - 6 * 86400_000).toISOString(),
    },
    {
      id: 'topup_preview_2',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      packageId: 'pkg_starter',
      packageName: 'باقة البداية (100 نقطة)',
      points: 100,
      amountUsd: 12,
      amountSyp: 168000,
      currency: 'USD',
      transactionRef: 'SHAM-PREV-1002',
      receiptNote: 'طلب شحن تجريبي قيد المراجعة',
      status: 'pending',
      createdAt: new Date(nowMs - 2 * 3600_000).toISOString(),
    },
  ];

  const merchantNotifications: MerchantNotification[] = [
    {
      id: 'notif_preview_1',
      merchantId: PREVIEW_MERCHANT_ID,
      requestId: 'req_preview_awarded_1',
      type: 'auto_refund_24h',
      title: 'استرداد نقاط تلقائي · ضمان مناقصة',
      message:
        'تمت إعادة 17 نقطة إلى محفظتك تلقائياً لعدم فتح أحد الطلبات السابقة خلال 24 ساعة.',
      refundedPoints: 17,
      read: false,
      createdAt: new Date(nowMs - 5 * 3600_000).toISOString(),
    },
  ];

  const referrals: MerchantReferral[] = [
    {
      id: 'ref_preview_1',
      inviterMerchantId: PREVIEW_MERCHANT_ID,
      inviterCode: 'MUN-PREV01',
      invitedMerchantId: PREVIEW_SECOND_MERCHANT_ID,
      invitedShopName: 'ورشة الأمانة للتبريد والصيانة',
      invitedPhone: '0955223344',
      status: 'completed_rewarded',
      adminApproved: true,
      hasApprovedTopUp: true,
      rewardPoints: clean.adminSettings.referralRewardPoints ?? 25,
      createdAt: new Date(nowMs - 8 * 86400_000).toISOString(),
      completedAt: new Date(nowMs - 6 * 86400_000).toISOString(),
    },
  ];

  const supportTickets: SupportTicket[] = [
    {
      id: 'tkt_preview_merch_1',
      senderRole: 'merchant',
      senderId: PREVIEW_MERCHANT_ID,
      senderName: 'شركة نور الشام للطاقة والمقاولات',
      senderPhone: '0944112233',
      city: 'دمشق',
      type: 'inquiry',
      subject: 'تفعيل أولوية التنبيهات للطلبات العاجلة',
      message: 'هل تشمل الباقة الفضية إشعارات فورية للطلبات في المزة والمالكي؟',
      status: 'resolved',
      adminReply:
        'أهلاً بكم، نعم تصل كافة الطلبات المطابقة لنطاق أحيائكم في دمشق مباشرة في أعلى قائمة الطلبات.',
      createdAt: new Date(nowMs - 2 * 86400_000).toISOString(),
      resolvedAt: new Date(nowMs - 1.5 * 86400_000).toISOString(),
    },
  ];

  return {
    ...clean,
    merchants: [...merchants, ...clean.merchants],
    requests: [...requests, ...clean.requests],
    quotes: [...quotes, ...clean.quotes],
    messages: [...clean.messages, ...messages],
    adBanners: [...adBanners, ...clean.adBanners],
    merchantAdBookings: [...merchantAdBookings, ...clean.merchantAdBookings],
    walletLedger: [...walletLedger, ...clean.walletLedger],
    topUpRequests: [...topUpRequests, ...clean.topUpRequests],
    merchantNotifications: [...merchantNotifications, ...clean.merchantNotifications],
    referrals: [...referrals, ...clean.referrals],
    supportTickets: [...supportTickets, ...clean.supportTickets],
    session: {
      ...clean.session,
      isAuthenticated: true,
      role: 'merchant',
      phone: '0944112233',
      email: 'preview.merchant@munaqasa.sy',
      displayName: 'أحمد العلي',
      city: 'دمشق',
      district: 'المزة',
      activeMerchantId: PREVIEW_MERCHANT_ID,
      activeCustomerId: '',
      onboardingCompleted: true,
      phoneVerified: true,
      authProvider: 'demo',
    },
  };
}

export function buildCustomerPreviewAppState(prev: AppState): AppState {
  const clean = stripPreviewMockDataFromState(prev);
  const nowMs = Date.now();
  const merchants = buildPreviewMerchants();
  const adBanners = buildPreviewAdBanners(nowMs);

  const solarMeta = getCategoryMeta('cat_solar', 'الطاقة الشمسية');
  const solarInstallSub = solarMeta.sub(
    'sub_solar_install',
    'تركيب منظومات طاقة شمسية (منزلية وتجارية وصناعية)'
  );
  const maintMeta = getCategoryMeta('cat_maintenance', 'صيانة منزلية وأعطال');
  const maintAcSub = maintMeta.sub('sub_maint_ac', 'تكييف وتبريد (تركيب، صيانة، غاز)');
  const contMeta = getCategoryMeta('cat_contracting', 'تعهدات وإكساء');
  const contPaintSub = contMeta.sub('sub_cont_paint', 'دهان وطلاء (دهان داخلي وخارجي)');

  const requests: MarketplaceRequest[] = [
    {
      id: 'req_preview_cust_open_1',
      customerId: PREVIEW_CUSTOMER_ID,
      customerName: 'سامي الحلبي',
      customerPhone: '0933445566',
      categoryId: solarMeta.id,
      categoryName: solarMeta.name,
      subCategoryId: solarInstallSub.id,
      subCategoryName: solarInstallSub.name,
      city: 'دمشق',
      district: 'المزة',
      title: 'تركيب منظومة طاقة شمسية 5KW كاملة مع بطارية ليثيوم',
      notes:
        'أحتاج منظومة لتشغيل براد وغسالة وإنارة ومكيف إنفرتر 1 طن، مع تركيب احترافي وكفالة مكتوبة.',
      answers: [
        {
          questionId: 'q_solar_power',
          questionLabel: 'استطاعة المنظومة المطلوبة',
          answer: '5KW (منزلي متكامل)',
        },
        {
          questionId: 'q_solar_battery',
          questionLabel: 'نوع البطاريات المفضل',
          answer: 'ليثيوم LiFePO4',
        },
      ],
      tier: 'tier2',
      durationHours: 24,
      maxBids: 5,
      status: 'open',
      openedByCustomer: true,
      workScope: 'materials_and_labor',
      workScopeLabel: 'توريد وتركيب كامل',
      imageUrls: ['/src/assets/images/cat_thumb_solar_1796464685664.jpg'],
      attachmentsCount: 1,
      createdAt: new Date(nowMs - 3 * 3600_000).toISOString(),
      expiresAt: new Date(nowMs + 21 * 3600_000).toISOString(),
    },
    {
      id: 'req_preview_cust_open_2',
      customerId: PREVIEW_CUSTOMER_ID,
      customerName: 'سامي الحلبي',
      customerPhone: '0933445566',
      categoryId: maintMeta.id,
      categoryName: maintMeta.name,
      subCategoryId: maintAcSub.id,
      subCategoryName: maintAcSub.name,
      city: 'دمشق',
      district: 'كفرسوسة',
      title: 'صيانة وتنظيف مكيف سبليت 2 طن مع فحص الغاز',
      notes: 'المكيف بحاجة لغسيل فلاتر وفحص ضغط الغاز في شقة بالطابق الثاني.',
      answers: [
        {
          questionId: 'q_maint_issue',
          questionLabel: 'طبيعة العمل أو العطل',
          answer: 'صيانة وتنظيف دوري',
        },
        {
          questionId: 'q_maint_urgency',
          questionLabel: 'موعد الزيارة المفضل',
          answer: 'اليوم / بأسرع وقت',
        },
      ],
      tier: 'tier1',
      durationHours: 12,
      maxBids: 5,
      status: 'open',
      openedByCustomer: true,
      isUrgent: true,
      attachmentsCount: 0,
      createdAt: new Date(nowMs - 70 * 60_000).toISOString(),
      expiresAt: new Date(nowMs + 11 * 3600_000).toISOString(),
    },
    {
      id: 'req_preview_cust_awarded_1',
      customerId: PREVIEW_CUSTOMER_ID,
      customerName: 'سامي الحلبي',
      customerPhone: '0933445566',
      categoryId: contMeta.id,
      categoryName: contMeta.name,
      subCategoryId: contPaintSub.id,
      subCategoryName: contPaintSub.name,
      city: 'دمشق',
      district: 'المالكي',
      title: 'دهان شقة 110 متر مربع دهان بلاستيك مطفي قابل للغسل',
      notes: 'شقة سكنية في المالكي تحتاج وجه معجونة ووجهين دهان نخب أول.',
      answers: [],
      tier: 'tier2',
      durationHours: 24,
      maxBids: 5,
      status: 'awarded',
      openedByCustomer: true,
      awardedQuoteId: 'q_preview_cust_awarded_1',
      awardedAt: new Date(nowMs - 4 * 86400_000).toISOString(),
      customerInteractedAfterAward: true,
      customerRating: 5,
      customerReview: 'عمل متقن وسعر مطابق للاتفاق والتزام رائع بالنظافة.',
      attachmentsCount: 0,
      createdAt: new Date(nowMs - 5 * 86400_000).toISOString(),
      expiresAt: new Date(nowMs - 4 * 86400_000).toISOString(),
    },
  ];

  const quotes: Quote[] = [
    {
      id: 'q_preview_cust_1',
      requestId: 'req_preview_cust_open_1',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      merchantAvatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
      merchantVerified: true,
      merchantRating: 4.9,
      merchantDealsCount: 18,
      merchantPhone: '0944112233',
      merchantLocation: 'دمشق - المزة',
      price: 2450,
      currency: 'USD',
      deliveryHours: 24,
      deliveryLabel: 'تركيب وتسليم خلال 24 ساعة',
      warranty: 'كفالة سنتان على الإنفرتر و5 سنوات على الليثيوم',
      notes:
        'يشمل 8 ألواح 580W + إنفرتر 5.5KW + بطارية ليثيوم 5kWh مع قاعدة مجلفنة وقواطع حماية أصلية.',
      pointsSpent: 20,
      entryPointsSpent: 1,
      awardPointsCost: 19,
      awardPointsSpent: 19,
      status: 'pending',
      createdAt: new Date(nowMs - 2 * 3600_000).toISOString(),
    },
    {
      id: 'q_preview_cust_2',
      requestId: 'req_preview_cust_open_1',
      merchantId: PREVIEW_SECOND_MERCHANT_ID,
      merchantName: 'ورشة الأمانة للتبريد والصيانة',
      merchantAvatar: '/src/assets/images/merchant_avatar_craft_1796047049110.jpg',
      merchantVerified: true,
      merchantRating: 4.7,
      merchantDealsCount: 11,
      merchantPhone: '0955223344',
      merchantLocation: 'دمشق - كفرسوسة',
      price: 2620,
      currency: 'USD',
      deliveryHours: 48,
      deliveryLabel: 'تركيب خلال 48 ساعة',
      warranty: 'كفالة سنتان شاملتان',
      notes: 'توريد وتركيب مع فحص دوري مجاني بعد 6 أشهر.',
      pointsSpent: 20,
      entryPointsSpent: 1,
      awardPointsCost: 19,
      awardPointsSpent: 19,
      status: 'pending',
      createdAt: new Date(nowMs - 90 * 60_000).toISOString(),
    },
    {
      id: 'q_preview_cust_3',
      requestId: 'req_preview_cust_open_2',
      merchantId: PREVIEW_SECOND_MERCHANT_ID,
      merchantName: 'ورشة الأمانة للتبريد والصيانة',
      merchantAvatar: '/src/assets/images/merchant_avatar_craft_1796047049110.jpg',
      merchantVerified: true,
      merchantRating: 4.7,
      merchantDealsCount: 11,
      merchantPhone: '0955223344',
      merchantLocation: 'دمشق - كفرسوسة',
      price: 38,
      currency: 'USD',
      deliveryHours: 4,
      deliveryLabel: 'زيارة خلال 4 ساعات',
      warranty: 'كفالة 3 أشهر على الغاز والتنظيف',
      notes: 'تنظيف الوحدتين الداخلية والخارجية بالضغط مع تعبئة فريون R410 أصلي عند الحاجة.',
      pointsSpent: 10,
      entryPointsSpent: 1,
      awardPointsCost: 9,
      awardPointsSpent: 9,
      status: 'pending',
      createdAt: new Date(nowMs - 40 * 60_000).toISOString(),
    },
    {
      id: 'q_preview_cust_awarded_1',
      requestId: 'req_preview_cust_awarded_1',
      merchantId: PREVIEW_MERCHANT_ID,
      merchantName: 'شركة نور الشام للطاقة والمقاولات',
      merchantAvatar: '/src/assets/images/merchant_avatar_solar_1796047049275.jpg',
      merchantVerified: true,
      merchantRating: 4.9,
      merchantDealsCount: 18,
      merchantPhone: '0944112233',
      merchantLocation: 'دمشق - المزة',
      price: 390,
      currency: 'USD',
      deliveryHours: 48,
      deliveryLabel: 'إنجاز خلال يومين',
      warranty: 'كفالة سنة على ثبات اللون',
      notes: 'دهان سادولين نخب أول شامل المعجونة والتنظيف بعد التسليم.',
      pointsSpent: 16,
      entryPointsSpent: 1,
      awardPointsCost: 15,
      awardPointsSpent: 15,
      status: 'accepted',
      createdAt: new Date(nowMs - 4.5 * 86400_000).toISOString(),
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'msg_preview_cust_1',
      requestId: 'req_preview_cust_open_1',
      quoteId: 'q_preview_cust_1',
      senderRole: 'merchant',
      senderName: 'شركة نور الشام للطاقة والمقاولات',
      originalText: 'أهلاً أستاذ سامي، العرض جاهز للتنفيذ غداً صباحاً مع كفالة مكتوبة.',
      text: 'أهلاً أستاذ سامي، العرض جاهز للتنفيذ غداً صباحاً مع كفالة مكتوبة.',
      wasMasked: false,
      createdAt: new Date(nowMs - 85 * 60_000).toISOString(),
    },
    {
      id: 'msg_preview_cust_2',
      requestId: 'req_preview_cust_open_1',
      quoteId: 'q_preview_cust_1',
      senderRole: 'customer',
      senderName: 'سامي الحلبي',
      originalText: 'ممتاز، هل يشمل السعر قاطع حماية DC وتأريض للهيكل؟',
      text: 'ممتاز، هل يشمل السعر قاطع حماية DC وتأريض للهيكل؟',
      wasMasked: false,
      createdAt: new Date(nowMs - 70 * 60_000).toISOString(),
    },
  ];

  const supportTickets: SupportTicket[] = [
    {
      id: 'tkt_preview_cust_1',
      senderRole: 'customer',
      senderId: PREVIEW_CUSTOMER_ID,
      senderName: 'سامي الحلبي',
      senderPhone: '0933445566',
      city: 'دمشق',
      type: 'inquiry',
      subject: 'الاستفسار عن إظهار رقم التاجر بعد الاعتماد',
      message: 'متى يظهر رقم هاتف التاجر في الطلب؟',
      status: 'resolved',
      adminReply:
        'يظهر رقم التاجر مباشرةً بمجرد ضغطك على زر "اعتماد هذا العرض"، لضمان خصوصيتك قبل الاختيار.',
      createdAt: new Date(nowMs - 2 * 86400_000).toISOString(),
      resolvedAt: new Date(nowMs - 1.5 * 86400_000).toISOString(),
    },
  ];

  return {
    ...clean,
    merchants: [...merchants, ...clean.merchants],
    requests: [...requests, ...clean.requests],
    quotes: [...quotes, ...clean.quotes],
    messages: [...clean.messages, ...messages],
    adBanners: [...adBanners, ...clean.adBanners],
    supportTickets: [...supportTickets, ...clean.supportTickets],
    session: {
      ...clean.session,
      isAuthenticated: true,
      role: 'customer',
      phone: '0933445566',
      email: 'preview.customer@munaqasa.sy',
      displayName: 'سامي الحلبي',
      city: 'دمشق',
      district: 'المزة',
      activeMerchantId: '',
      activeCustomerId: PREVIEW_CUSTOMER_ID,
      onboardingCompleted: true,
      phoneVerified: true,
      authProvider: 'demo',
    },
  };
}
