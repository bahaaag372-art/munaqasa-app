import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppState } from '../types';
import {
  ENTRY_FEE_POINTS,
  POINTS_GUARANTEE_COPY,
  acceptOfferInState,
  acceptOfferWithValidationInState,
  approveTopUpInState,
  buildSalesLedgerLists,
  canMerchantBid,
  checkOtpRateLimit,
  classifyRequestTier,
  commitNumericDraft,
  commitOptionalNumericDraft,
  computeAdminAnalytics,
  computeCustomDelivery,
  computePerformanceComparison,
  computeSalesLedgerSummary,
  confirmMerchantAdPaymentInState,
  createDirectAdRequestPayload,
  createMerchantAdBookingInState,
  createSupportTicketInState,
  deleteCategoryInState,
  dismissMerchantNotificationInState,
  formatDurationMinutes,
  formatPerformanceMetricValue,
  formatPerformanceVariance,
  formatRemainingCountdown,
  getActiveBannersForRole,
  getActiveCategories,
  getActiveHeroBanners,
  getActivePointPackages,
  getEffectiveBidRule,
  getPackageDisplayAmounts,
  getPendingDirectAdRequestsForMerchant,
  getQuoteRefundablePoints,
  isAdBannerExpired,
  lookupSalesVerificationCase,
  markCustomerPostAwardInteractionInState,
  MAX_AD_IMAGE_BYTES,
  parseCategoryOptionsCsv,
  parseDeliveryHoursToCustom,
  processPaymentTransactionInState,
  publishMerchantAdInState,
  refundUnopenedRequestInState,
  resolvePackageAmounts,
  resolveSupportTicketInState,
  sanitizeChatMessage,
  saveCategoryInState,
  savePointPackagesInState,
  sortQuotes,
  submitMerchantAdCreativeInState,
  submitPaymentTransactionInState,
  submitQuoteToState,
  sweepExpiredMerchantAdsInState,
  sweepUnopened24hRefundsInState,
  toggleCategoryActiveInState,
  validateAdImageFileSize,
  validateAdVideoFile,
  isLikelyVideoUrl,
  isValidAdVideoUrlInput,
  resolveAdBannerMedia,
  MAX_AD_VIDEO_BYTES,
  validateSyrianPhone,
  parseOAuthErrorFromUrl,
  resolveOAuthRedirectUrl,
  resolveMerchantPrimaryCategory,
  resolvePendingOAuthRole,
  stripOAuthParamsFromUrl,
  toggleAdBannerActiveInState,
  cancelAdBannerInState,
  buildMerchantReferralLink,
  buildReferralWhatsAppUrl,
  extractReferralCodeFromUrl,
  generateUniqueReferralCode,
  getMerchantReferralSummary,
  registerMerchantReferralInState,
  resolveMerchantReferralCode,
  validateReferralCodeRegistration,
  verifyMerchantInState,
  DEFAULT_CATEGORY_THUMBNAIL,
  DEFAULT_MERCHANT_AVATAR,
  MAX_PORTFOLIO_IMAGE_BYTES,
  MAX_QUOTE_PORTFOLIO_IMAGES,
  completeMerchantOnboardingInState,
  findSavedMerchantSnapshot,
  formatMerchantCoverageLabel,
  getAvailableRequestsForMerchant,
  getMerchantRegisteredCategories,
  resolveCategoryImageUrl,
  resolveMerchantDistricts,
  resolveMerchantMapLocation,
  reviewMerchantVerificationInState,
  saveMerchantOnboardingSnapshot,
  submitMerchantVerificationInState,
  validateMerchantOnboardingStep,
  validatePortfolioImageFiles,
  buildCustomerOpenRequestSummaries,
  canCustomerCreateOpenRequest,
  hasRepeatedOrRandomChars,
  validateCustomerRequestSubmission,
  validateRequestTextQuality,
  findLowestPriceQuoteIds,
  doesMerchantMatchRequestRouting,
  doesMerchantMatchRequestSubCategory,
  getAvailableSubCategoriesForCategories,
  getCategorySubCategories,
  getCategorySubCategoriesForRole,
  getCategoriesVisibleToCustomers,
  getCategoriesVisibleToMerchants,
  getOpenCategoriesForCustomerRequests,
  computeSpecialtyMerchantStats,
  resolveAvailabilityStatus,
  setCategoryAvailabilityInState,
  setSubCategoryAvailabilityInState,
  OTHER_SUB_CATEGORY_ID,
  OTHER_SUB_CATEGORY_LABEL,
  DEFAULT_MAX_VOICE_NOTE_SECONDS,
  MIN_VOICE_NOTE_SECONDS,
  MAX_VOICE_NOTE_SECONDS,
  resolveMaxVoiceNoteSeconds,
  findRequestSubCategory,
  isOtherSubCategory,
  normalizeMarketplaceTaxonomyInState,
  banAccountInState,
  unbanAccountInState,
  checkAccountBanStatus,
  filterVisibleRequestsForMarketplace,
  filterVisibleQuotesForMarketplace,
  buildAdminCustomerDirectory,
  normalizeAccountPhoneForBan,
} from './marketplaceLogic';
import {
  CATEGORIES,
  INITIAL_STATE as PRODUCTION_INITIAL_STATE,
  SYRIAN_CITIES,
} from '../data/seedData';
import { TEST_INITIAL_STATE as INITIAL_STATE } from './__fixtures__/marketplaceTestFixture';
import {
  ENABLE_PREVIEW_LOGIN_MODE,
  PREVIEW_CUSTOMER_ID,
  PREVIEW_MERCHANT_ID,
  buildCustomerPreviewAppState,
  buildMerchantPreviewAppState,
  isPreviewSessionActive,
  stripPreviewMockDataFromState,
} from './previewAuthMock';

test('sanitizeChatMessage masks Syrian mobile numbers, Arabic digits, and external URLs', () => {
  const res1 = sanitizeChatMessage('تواصل معي على الرقم 0933123456 للتفاصيل');
  assert.equal(res1.wasMasked, true);
  assert.match(res1.sanitizedText, /\[تم إخفاء الرقم لحماية حقوقك\]/);
  assert.equal(res1.sanitizedText.includes('0933123456'), false);

  const res2 = sanitizeChatMessage('رقمي هو ٠٩٤٤٥٥٦٦٧٧ أو https://wa.me/963944556677');
  assert.equal(res2.wasMasked, true);
  assert.equal(res2.sanitizedText.includes('٠٩٤٤'), false);
  assert.equal(res2.sanitizedText.includes('wa.me'), false);

  const resClean = sanitizeChatMessage('هل الكفالة تشمل البطارية لمدة سنتين؟');
  assert.equal(resClean.wasMasked, false);
});

test('validateSyrianPhone accepts local and +963 formats and rejects invalid numbers', () => {
  assert.deepEqual(validateSyrianPhone('0933 112 233'), {
    valid: true,
    normalized: '0933112233',
  });
  assert.deepEqual(validateSyrianPhone('+963 944 556 677'), {
    valid: true,
    normalized: '0944556677',
  });
  assert.equal(validateSyrianPhone('12345').valid, false);
});

test('checkOtpRateLimit blocks after 3 requests in window', () => {
  const now = 1_000_000;
  const check1 = checkOtpRateLimit([now - 10_000, now - 5_000], now);
  assert.equal(check1.allowed, true);
  assert.equal(check1.remainingAttempts, 1);

  const check2 = checkOtpRateLimit([now - 30_000, now - 20_000, now - 10_000], now);
  assert.equal(check2.allowed, false);
  assert.ok(check2.retryAfterSeconds > 0);
});

test('canMerchantBid enforces 5-bid cap, Tier 3 verification, and point balance', () => {
  const state = structuredClone(INITIAL_STATE);
  const unverifiedMerchant = state.merchants.find((m) => !m.verified)!;
  const verifiedMerchant = state.merchants.find((m) => m.verified)!;

  const tier3Check = canMerchantBid({
    merchant: unverifiedMerchant,
    requestTier: 'tier3',
    requestStatus: 'open',
    currentBidsCount: 1,
    maxBids: 5,
    alreadyQuoted: false,
    settings: state.adminSettings,
  });
  assert.equal(tier3Check.allowed, false);

  const capCheck = canMerchantBid({
    merchant: verifiedMerchant,
    requestTier: 'tier2',
    requestStatus: 'open',
    currentBidsCount: 5,
    maxBids: 5,
    alreadyQuoted: false,
    settings: state.adminSettings,
  });
  assert.equal(capCheck.allowed, false);
});

test('submitQuoteToState deducts 1-point non-refundable entry fee and records deferred award cost', () => {
  const state = structuredClone(INITIAL_STATE);
  const targetReq = state.requests.find((r) => r.id === 'req_solar_1')!;
  const eligibleMerchant = state.merchants.find((m) => m.id === 'merch_4')!;
  const beforeBalance = eligibleMerchant.pointsBalance;
  const beforeQuotes = state.quotes.filter((q) => q.requestId === targetReq.id).length;

  const { nextState, error, quote } = submitQuoteToState(state, {
    requestId: targetReq.id,
    merchantId: eligibleMerchant.id,
    price: 2150,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: 'خلال 24 ساعة',
    warranty: 'كفالة سنتين شاملة',
    notes: 'تجهيز وتركيب كامل مع قواطع حماية أصلية',
  });

  assert.equal(error, undefined);
  assert.ok(quote);
  const updatedMerchant = nextState.merchants.find((m) => m.id === eligibleMerchant.id)!;
  const afterQuotes = nextState.quotes.filter((q) => q.requestId === targetReq.id).length;
  assert.equal(updatedMerchant.pointsBalance, beforeBalance - ENTRY_FEE_POINTS);
  const targetCategory = state.categories.find((c) => c.id === targetReq.categoryId);
  const targetSubCategory = targetCategory?.subCategories?.find((s) => s.id === targetReq.subCategoryId);
  const expectedRule = getEffectiveBidRule(
    targetReq.tier,
    state.adminSettings,
    targetCategory,
    targetSubCategory
  );
  assert.equal(quote!.entryPointsSpent, expectedRule.entryPointCost);
  assert.equal(quote!.awardPointsCost, expectedRule.awardPointCost);
  assert.equal(quote!.awardPointsSpent, 0);
  assert.equal(afterQuotes, beforeQuotes + 1);
});

test('acceptOfferInState locks request, marks winning quote, and deducts acceptance points', () => {
  const state = structuredClone(INITIAL_STATE);
  const quote = state.quotes.find((q) => q.id === 'q_solar_1')!;
  const beforeBalance = state.merchants.find((m) => m.id === quote.merchantId)!.pointsBalance;
  const next = acceptOfferInState(state, 'req_solar_1', 'q_solar_1');
  const req = next.requests.find((r) => r.id === 'req_solar_1')!;
  const winningQuote = next.quotes.find((q) => q.id === 'q_solar_1')!;
  const afterBalance = next.merchants.find((m) => m.id === quote.merchantId)!.pointsBalance;
  assert.equal(req.status, 'awarded');
  assert.equal(req.awardedQuoteId, 'q_solar_1');
  assert.equal(winningQuote.status, 'accepted');
  assert.equal(winningQuote.awardPointsSpent, 17);
  assert.equal(afterBalance, beforeBalance - 17);
});

test('approveTopUpInState credits points to merchant wallet', () => {
  const state = structuredClone(INITIAL_STATE);
  const pending = state.topUpRequests.find((t) => t.status === 'pending')!;
  const before = state.merchants.find((m) => m.id === pending.merchantId)!.pointsBalance;
  const next = approveTopUpInState(state, pending.id, true);
  const after = next.merchants.find((m) => m.id === pending.merchantId)!.pointsBalance;
  assert.equal(after, before + pending.points);
});

test('refundUnopenedRequestInState returns acceptance points only while keeping 1-point entry fee non-refundable', () => {
  const state = structuredClone(INITIAL_STATE);
  // 1. Pre-award unopened request (only 1-pt entry paid -> 0 refundable acceptance points)
  const unopenedReq = state.requests.find((r) => r.id === 'req_maint_2')!;
  const unopenedMerchantBefore = state.merchants.find((m) => m.id === 'merch_2')!.pointsBalance;
  const closedUnopened = refundUnopenedRequestInState(state, unopenedReq.id);
  const unopenedMerchantAfter = closedUnopened.merchants.find((m) => m.id === 'merch_2')!.pointsBalance;
  assert.equal(unopenedMerchantAfter, unopenedMerchantBefore); // 1-pt entry fee never refunded
  assert.equal(closedUnopened.requests.find((r) => r.id === unopenedReq.id)!.status, 'expired');

  // 2. Awarded request with acceptance points spent (req_refund_demo_7: 1 entry + 7 award) -> refunds 7 only
  const demoBefore = state.merchants.find((m) => m.id === 'merch_2')!.pointsBalance;
  const refundedDemo = refundUnopenedRequestInState(state, 'req_refund_demo_7', { mode: 'admin_manual' });
  const demoAfter = refundedDemo.merchants.find((m) => m.id === 'merch_2')!.pointsBalance;
  assert.equal(demoAfter, demoBefore + 7);
  assert.equal(refundedDemo.requests.find((r) => r.id === 'req_refund_demo_7')!.status, 'expired');
  assert.equal(refundedDemo.requests.find((r) => r.id === 'req_refund_demo_7')!.refundStatus, 'approved');
});

test('sortQuotes normalizes USD and SYP when sorting by lowest price', () => {
  const state = structuredClone(INITIAL_STATE);
  const sorted = sortQuotes(
    state.quotes.filter((q) => q.requestId === 'req_solar_1'),
    'lowest_price',
    state.adminSettings.exchangeRateSypPerUsd
  );
  assert.ok(sorted.length >= 2);
  assert.ok(sorted[0].price <= sorted[1].price);
});

test('getActiveBannersForRole filters by target audience, active status, and dismissed IDs', () => {
  const banners = [
    ...INITIAL_STATE.adBanners,
    {
      id: 'ad_both_active',
      title: 'إعلان للجميع',
      description: 'يظهر للزبائن والتجار',
      imageUrl: '/src/assets/images/hero_damascus_craft_1796047049407.jpg',
      targetAudience: 'all' as const,
      active: true,
      createdAt: '2026-11-30T09:00:00Z',
    },
    {
      id: 'ad_inactive',
      title: 'إعلان معطل',
      description: 'يجب ألا يظهر',
      imageUrl: '',
      targetAudience: 'all' as const,
      active: false,
      createdAt: '2026-11-30T09:00:00Z',
    },
  ];

  const customerAds = getActiveBannersForRole(banners, 'customer');
  assert.equal(customerAds.some((a) => a.id === 'ad_cust_free_quotes'), true);
  assert.equal(customerAds.some((a) => a.id === 'ad_both_active'), true);
  assert.equal(customerAds.some((a) => a.id === 'ad_merch_shamcash_bonus'), false);
  assert.equal(customerAds.some((a) => a.id === 'ad_inactive'), false);

  const merchantAds = getActiveBannersForRole(banners, 'merchant', ['ad_both_active']);
  assert.equal(merchantAds.some((a) => a.id === 'ad_merch_shamcash_bonus'), true);
  assert.equal(merchantAds.some((a) => a.id === 'ad_both_active'), false);
  assert.equal(merchantAds.some((a) => a.id === 'ad_cust_free_quotes'), false);
});

test('createSupportTicketInState and resolveSupportTicketInState manage tickets cleanly', () => {
  const state = structuredClone(INITIAL_STATE);
  const createdState = createSupportTicketInState(state, {
    senderRole: 'customer',
    senderId: 'cust_1',
    senderName: 'سارة الخطيب',
    senderPhone: '0933901122',
    city: 'دمشق',
    type: 'complaint',
    subject: 'تأخر الرد على طلب صيانة',
    message: 'لم يصلني سوى عرض واحد حتى الآن.',
  });
  assert.equal(createdState.supportTickets.length, state.supportTickets.length + 1);
  const newTicket = createdState.supportTickets[0];
  assert.equal(newTicket.status, 'open');

  const resolvedState = resolveSupportTicketInState(
    createdState,
    newTicket.id,
    'تم إرسال تنبيه للتجار القريبين في منطقتك.'
  );
  const updatedTicket = resolvedState.supportTickets.find((t) => t.id === newTicket.id)!;
  assert.equal(updatedTicket.status, 'resolved');
  assert.match(updatedTicket.adminReply ?? '', /تجار/);
});

test('formatRemainingCountdown formats future hours and expired timestamps', () => {
  const baseNow = Date.UTC(2026, 10, 30, 10, 0, 0);
  const inThreeHours = new Date(baseNow + 3 * 3600 * 1000 + 15 * 60 * 1000).toISOString();
  assert.equal(formatRemainingCountdown(inThreeHours, baseNow), 'متبقي 3 ساعة و 15 دقيقة');
  const past = new Date(baseNow - 60_000).toISOString();
  assert.equal(formatRemainingCountdown(past, baseNow), 'منتهي');
});

test('computeCustomDelivery formats Arabic labels, computes hours, and sorts accurately with fastest_delivery', () => {
  const days10 = computeCustomDelivery(10, 'days');
  assert.equal(days10.deliveryHours, 240);
  assert.equal(days10.deliveryLabel, 'خلال 10 أيام');

  const days10Note = computeCustomDelivery(10, 'days', 'خلال 10 أيام عمل');
  assert.equal(days10Note.deliveryHours, 240);
  assert.equal(days10Note.deliveryLabel, 'خلال 10 أيام عمل');

  const weeks2 = computeCustomDelivery(2, 'weeks', 'تشمل التركيب');
  assert.equal(weeks2.deliveryHours, 336);
  assert.equal(weeks2.deliveryLabel, 'خلال أسبوعان (تشمل التركيب)');

  assert.deepEqual(parseDeliveryHoursToCustom(240), { value: 10, unit: 'days' });
  assert.deepEqual(parseDeliveryHoursToCustom(336), { value: 2, unit: 'weeks' });

  const baseQuote = INITIAL_STATE.quotes[0];
  const sorted = sortQuotes(
    [
      { ...baseQuote, id: 'q_slow', deliveryHours: weeks2.deliveryHours, deliveryLabel: weeks2.deliveryLabel },
      { ...baseQuote, id: 'q_mid', deliveryHours: days10.deliveryHours, deliveryLabel: days10.deliveryLabel },
      { ...baseQuote, id: 'q_fast', deliveryHours: 12, deliveryLabel: 'تسليم خلال 12 ساعة' },
    ],
    'fastest_delivery',
    14000
  );
  assert.deepEqual(
    sorted.map((q) => q.id),
    ['q_fast', 'q_mid', 'q_slow']
  );
});

test('resolvePackageAmounts, getPackageDisplayAmounts, getActivePointPackages, and savePointPackagesInState sync cleanly', () => {
  const sypResolved = resolvePackageAmounts(490000, 'SYP', 14000);
  assert.equal(sypResolved.primaryCurrency, 'SYP');
  assert.equal(sypResolved.priceSyp, 490000);
  assert.equal(sypResolved.priceUsd, 35);

  const usdResolved = resolvePackageAmounts(50, 'USD', 14000);
  assert.equal(usdResolved.primaryCurrency, 'USD');
  assert.equal(usdResolved.priceUsd, 50);
  assert.equal(usdResolved.priceSyp, 700000);

  const state = structuredClone(INITIAL_STATE);
  const updatedPackages = [
    ...state.pointPackages.map((p) =>
      p.id === 'pkg_starter' ? { ...p, active: false } : p
    ),
    {
      id: 'pkg_enterprise',
      name: 'باقة الشركات',
      points: 2000,
      ...resolvePackageAmounts(1960000, 'SYP', 14000),
      active: true,
      perks: 'أولوية تنبيهات + شارة موثق',
      grantsVerifiedBadge: true,
      priorityAlerts: true,
    },
  ];
  const nextState = savePointPackagesInState(state, updatedPackages);
  const active = getActivePointPackages(nextState.pointPackages);
  assert.equal(active.some((p) => p.id === 'pkg_starter'), false);
  const ent = active.find((p) => p.id === 'pkg_enterprise')!;
  const display = getPackageDisplayAmounts(ent);
  assert.equal(display.primaryFormatted, '1,960,000 ل.س');
  assert.equal(display.transferSummary.includes('1,960,000 ل.س'), true);
});

test('Paid Merchant Ad lifecycle (book -> confirm payment -> submit creative -> publish -> auto-expire) & 2MB image validation', () => {
  assert.equal(validateAdImageFileSize(500_000).valid, true);
  assert.equal(validateAdImageFileSize(MAX_AD_IMAGE_BYTES + 1).valid, false);

  const baseNow = Date.UTC(2026, 10, 30, 12, 0, 0);
  const state = structuredClone(INITIAL_STATE);
  const tier = state.adPricingTiers[0]; // 3 days

  const bookedState = createMerchantAdBookingInState(state, {
    merchantId: 'merch_1',
    tier,
    transactionRef: 'SHAM-551122',
    receiptNote: 'دفعة إعلان',
  });
  const booking = bookedState.merchantAdBookings[0];
  assert.equal(booking.status, 'pending_payment');

  const paidState = confirmMerchantAdPaymentInState(bookedState, booking.id);
  const paidBooking = paidState.merchantAdBookings.find((b) => b.id === booking.id)!;
  assert.equal(paidBooking.status, 'awaiting_creative');
  assert.equal(paidBooking.merchantNotified, true);

  const creativeState = submitMerchantAdCreativeInState(paidState, booking.id, {
    adTitle: 'خصم خاص على ألواح الطاقة الشمسية',
    adDescription: 'توريد وتركيب خلال 24 ساعة مع كفالة شاملة في دمشق.',
    adImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    adActionLabel: 'اطلب عرضك الآن',
  });
  const reviewBooking = creativeState.merchantAdBookings.find((b) => b.id === booking.id)!;
  assert.equal(reviewBooking.status, 'pending_review');

  const liveState = publishMerchantAdInState(creativeState, booking.id, baseNow);
  const liveBooking = liveState.merchantAdBookings.find((b) => b.id === booking.id)!;
  assert.equal(liveBooking.status, 'live');
  assert.ok(liveBooking.liveBannerId);

  // Active banner is visible before expiry
  const activeBefore = getActiveBannersForRole(
    liveState.adBanners,
    'customer',
    [],
    baseNow + 2 * 24 * 3600 * 1000
  );
  assert.equal(activeBefore.some((b) => b.id === liveBooking.liveBannerId), true);

  // Expired after 3 days -> filtered out & swept cleanly
  const afterExpiryMs = baseNow + 4 * 24 * 3600 * 1000;
  const activeAfter = getActiveBannersForRole(
    liveState.adBanners,
    'customer',
    [],
    afterExpiryMs
  );
  assert.equal(activeAfter.some((b) => b.id === liveBooking.liveBannerId), false);

  const sweptState = sweepExpiredMerchantAdsInState(liveState, afterExpiryMs);
  const expiredBooking = sweptState.merchantAdBookings.find((b) => b.id === booking.id)!;
  assert.equal(expiredBooking.status, 'expired');
  const deactivatedBanner = sweptState.adBanners.find((b) => b.id === liveBooking.liveBannerId)!;
  assert.equal(deactivatedBanner.active, false);
});

test('Dynamic categories CRUD, active filter, option parsing, and custom point/verification rules', () => {
  const state = structuredClone(INITIAL_STATE);
  const parsed = parseCategoryOptionsCsv('صيانة، قطع غيار, فحص , صيانة');
  assert.deepEqual(parsed, ['صيانة', 'قطع غيار', 'فحص']);

  const addedState = saveCategoryInState(state, {
    id: 'cat_cars',
    name: 'سيارات وصيانة',
    description: 'صيانة ميكانيك وكهرباء سيارات',
    iconName: 'Car',
    defaultTier: 'tier2',
    defaultPointCost: 22,
    requireVerifiedMerchant: true,
    active: true,
    questions: [
      { id: 'q1', label: 'نوع الخدمة؟', options: parsed },
      { id: 'q2', label: 'موديل السيارة', options: ['حديثة', 'قديمة'] },
    ],
  });

  const activeList = getActiveCategories(addedState.categories);
  const carCat = activeList.find((c) => c.id === 'cat_cars')!;
  assert.ok(carCat);
  assert.equal(carCat.questions.length, 2);

  // Enforce custom point cost (22) & verified merchant requirement
  const unverified = addedState.merchants.find((m) => !m.verified)!;
  const verified = addedState.merchants.find((m) => m.verified)!;
  const unverifiedCheck = canMerchantBid({
    merchant: unverified,
    requestTier: 'tier2',
    requestStatus: 'open',
    currentBidsCount: 0,
    maxBids: 5,
    alreadyQuoted: false,
    settings: addedState.adminSettings,
    category: carCat,
  });
  assert.equal(unverifiedCheck.allowed, false);
  assert.equal(unverifiedCheck.pointCost, 22);

  const verifiedRule = getEffectiveBidRule('tier2', addedState.adminSettings, carCat);
  assert.equal(verifiedRule.pointCost, 22);
  assert.equal(verifiedRule.requireVerified, true);

  const verifiedCheck = canMerchantBid({
    merchant: verified,
    requestTier: 'tier2',
    requestStatus: 'open',
    currentBidsCount: 0,
    maxBids: 5,
    alreadyQuoted: false,
    settings: addedState.adminSettings,
    category: carCat,
  });
  assert.equal(verifiedCheck.allowed, true);
  assert.equal(verifiedCheck.pointCost, 22);

  // Toggle hidden removes from getActiveCategories
  const hiddenState = toggleCategoryActiveInState(addedState, 'cat_cars');
  assert.equal(getActiveCategories(hiddenState.categories).some((c) => c.id === 'cat_cars'), false);

  // Delete removes category cleanly
  const deletedState = deleteCategoryInState(hiddenState, 'cat_cars');
  assert.equal(deletedState.categories.some((c) => c.id === 'cat_cars'), false);
});

test('resolvePendingOAuthRole preserves admin/merchant profile roles and never escalates to admin', () => {
  assert.equal(resolvePendingOAuthRole('merchant', 'admin'), 'admin');
  assert.equal(resolvePendingOAuthRole('customer', 'merchant'), 'merchant');
  assert.equal(resolvePendingOAuthRole('merchant', 'customer'), 'merchant');
  assert.equal(resolvePendingOAuthRole('admin', 'customer'), 'customer');
  assert.equal(resolvePendingOAuthRole(null, undefined), 'customer');
  assert.equal(resolvePendingOAuthRole('merchant', undefined), 'merchant');
});

test('parseOAuthErrorFromUrl detects and translates OAuth query or hash errors cleanly', () => {
  assert.equal(parseOAuthErrorFromUrl('', ''), null);
  assert.equal(
    parseOAuthErrorFromUrl('?error=access_denied&error_description=User+denied', ''),
    'تم إلغاء تسجيل الدخول عبر حساب Google.'
  );
  assert.match(
    parseOAuthErrorFromUrl('', '#error=invalid_request&error_description=Bad+redirect_uri') ?? '',
    /Redirect URL/
  );
});

test('resolveOAuthRedirectUrl uses current app preview href cleanly and strips OAuth transient params', () => {
  const devUrl = 'https://ais-dev-jdgtxzb5i3olplpoxdzfb6-686843437591.us-west2.run.app/?code=abc123&state=xyz#access_token=tok';
  assert.equal(
    resolveOAuthRedirectUrl(devUrl),
    'https://ais-dev-jdgtxzb5i3olplpoxdzfb6-686843437591.us-west2.run.app/'
  );

  const customPath = 'https://ais-pre-jdgtxzb5i3olplpoxdzfb6-686843437591.us-west2.run.app/app?tab=1&code=temp#frag';
  assert.equal(
    stripOAuthParamsFromUrl(customPath),
    'https://ais-pre-jdgtxzb5i3olplpoxdzfb6-686843437591.us-west2.run.app/app?tab=1'
  );

  assert.equal(
    resolveOAuthRedirectUrl(undefined),
    'https://ais-dev-jdgtxzb5i3olplpoxdzfb6-686843437591.us-west2.run.app'
  );
});

test('commitNumericDraft and commitOptionalNumericDraft clamp and fall back only at commit time', () => {
  assert.equal(commitNumericDraft('', { fallback: 1, min: 1, integer: true }), 1);
  assert.equal(commitNumericDraft('', { fallback: 14000, min: 1000, integer: true }), 14000);
  assert.equal(commitNumericDraft('500', { fallback: 14000, min: 1000, integer: true }), 1000);
  assert.equal(commitNumericDraft('1', { fallback: 5, min: 2, max: 15, integer: true }), 2);
  assert.equal(commitNumericDraft('99', { fallback: 5, min: 2, max: 15, integer: true }), 15);
  assert.equal(commitNumericDraft('25.5', { fallback: 1, min: 1 }), 25.5);
  assert.equal(commitNumericDraft('٢٥', { fallback: 1, min: 1, integer: true }), 25);

  assert.equal(commitOptionalNumericDraft('', { min: 1, max: 500, integer: true }), '');
  assert.equal(commitOptionalNumericDraft('0', { min: 1, max: 500, integer: true }), '1');
  assert.equal(commitOptionalNumericDraft('900', { min: 1, max: 500, integer: true }), '500');
  assert.equal(commitOptionalNumericDraft('35', { min: 1, max: 500, integer: true }), '35');
});

test('submitPaymentTransactionInState prevents duplicate provider_transaction_id and handles manual vs API modes', () => {
  const baseState = structuredClone(INITIAL_STATE);
  const merchantId = 'merch_1';
  const beforeBalance = baseState.merchants.find((m) => m.id === merchantId)!.pointsBalance;

  // 1. Duplicate transaction ID is rejected
  const dup = submitPaymentTransactionInState(baseState, {
    merchantId,
    packageId: 'pkg_starter',
    providerTransactionId: 'SHAM-8849201',
  });
  assert.ok(dup.error);
  assert.equal(dup.nextState.paymentTransactions.length, baseState.paymentTransactions.length);

  // 2. Manual mode inserts pending payment_transaction & pending topup without crediting yet
  const manualRes = submitPaymentTransactionInState(baseState, {
    merchantId,
    packageId: 'pkg_starter',
    providerTransactionId: 'SHAM-NEW-MANUAL-01',
    receiptNote: 'تحويل يدوي',
  });
  assert.equal(manualRes.error, undefined);
  assert.equal(manualRes.modeUsed, 'manual');
  assert.equal(manualRes.transaction?.status, 'pending');
  assert.equal(
    manualRes.nextState.merchants.find((m) => m.id === merchantId)!.pointsBalance,
    beforeBalance
  );

  // Admin approval via processPaymentTransactionInState completes transaction, topup & credits points
  const approvedState = processPaymentTransactionInState(
    manualRes.nextState,
    manualRes.transaction!.id,
    true
  );
  assert.equal(
    approvedState.paymentTransactions.find((t) => t.id === manualRes.transaction!.id)!.status,
    'completed'
  );
  assert.equal(
    approvedState.merchants.find((m) => m.id === merchantId)!.pointsBalance,
    beforeBalance + 100
  );

  // 3. API mode: amount mismatch records failed transaction without crediting points
  const apiState = {
    ...structuredClone(INITIAL_STATE),
    adminSettings: {
      ...INITIAL_STATE.adminSettings,
      paymentVerificationMode: 'api' as const,
    },
  };
  const mismatchRes = submitPaymentTransactionInState(apiState, {
    merchantId,
    packageId: 'pkg_silver', // 35 USD
    providerTransactionId: 'SHAM-API-BAD-AMT',
    gatewaySimulation: {
      verified: true,
      paidAmount: 20,
      paidCurrency: 'USD',
    },
  });
  assert.ok(mismatchRes.error);
  assert.equal(mismatchRes.transaction?.status, 'failed');
  assert.equal(
    mismatchRes.nextState.merchants.find((m) => m.id === merchantId)!.pointsBalance,
    beforeBalance
  );

  // 4. API mode: exact amount match completes automatically and credits points + verified badge
  const apiMatchRes = submitPaymentTransactionInState(apiState, {
    merchantId,
    packageId: 'pkg_silver', // 350 points, 35 USD, grantsVerifiedBadge: true
    providerTransactionId: 'SHAM-API-OK-01',
    gatewaySimulation: {
      verified: true,
      paidAmount: 35,
      paidCurrency: 'USD',
      rawPayload: { gateway_ref: 'SC-9910' },
    },
  });
  assert.equal(apiMatchRes.error, undefined);
  assert.equal(apiMatchRes.modeUsed, 'api');
  assert.equal(apiMatchRes.transaction?.status, 'completed');
  assert.equal(
    apiMatchRes.nextState.merchants.find((m) => m.id === merchantId)!.pointsBalance,
    beforeBalance + 350
  );
});

test('computeAdminAnalytics computes all 8 Admin KPIs accurately without double-counting or zero-division errors', () => {
  const baseState = structuredClone(INITIAL_STATE);
  const baseNow = Date.parse('2026-11-30T12:00:00Z');
  const baseKpis = computeAdminAnalytics(baseState, baseNow);

  assert.equal(baseKpis.totalRequests, 7);
  assert.equal(baseKpis.dailyRequestsAvg, 2.3); // 7 requests across 3 days (Nov 24, 28, 30)
  assert.equal(baseKpis.requestsLast24h, 5); // Nov 30 requests
  assert.equal(baseKpis.requestsWithQuotesCount, 5); // req_solar_1, req_maint_2, req_elec_4, req_past_6, req_refund_demo_7
  assert.equal(baseKpis.requestsWithQuotesRate, 71);
  assert.equal(baseKpis.avgQuotesPerRequest, 1); // 7 quotes / 7 requests
  assert.equal(baseKpis.avgFirstQuoteMinutes, 44); // (25 + 75 + 25 + 70 + 25) / 5 = 44
  assert.equal(formatDurationMinutes(baseKpis.avgFirstQuoteMinutes), '44 دقيقة');
  assert.equal(formatDurationMinutes(95), '1 س 35 د');
  assert.equal(baseKpis.awardedRequestsCount, 2);
  assert.equal(baseKpis.offerSelectionRate, 29);
  assert.equal(baseKpis.repeatBuyersCount, 1); // cust_1 has 3 requests
  assert.equal(baseKpis.repeatBuyersRate, 20); // 1 / 5 unique buyers
  assert.equal(baseKpis.repeatTopUpMerchantsCount, 0);
  assert.equal(baseKpis.totalConfirmedRevenueUsd, 12); // ptx_seed_0 ($12)
  assert.equal(baseKpis.avgRevenuePerActiveMerchantUsd, 3); // 12 / 4 active merchants

  // Approve pending SHAM-8849201 ($35) for merch_1 -> repeatTopUpMerchantsCount rises to 1, revenue to $47
  const afterTopUp = approveTopUpInState(baseState, 'topup_1', true);
  const afterKpis = computeAdminAnalytics(afterTopUp, baseNow);
  assert.equal(afterKpis.repeatTopUpMerchantsCount, 1);
  assert.equal(afterKpis.repeatTopUpRate, 100);
  assert.equal(afterKpis.totalConfirmedRevenueUsd, 47);
  assert.equal(afterKpis.avgRevenuePerActiveMerchantUsd, 11.75);

  // Empty state safety (no NaN / division by zero)
  const emptyKpis = computeAdminAnalytics({
    requests: [],
    quotes: [],
    merchants: [],
    topUpRequests: [],
    paymentTransactions: [],
  });
  assert.equal(emptyKpis.dailyRequestsAvg, 0);
  assert.equal(emptyKpis.requestsWithQuotesRate, 0);
  assert.equal(emptyKpis.avgQuotesPerRequest, 0);
  assert.equal(emptyKpis.avgFirstQuoteMinutes, null);
  assert.equal(formatDurationMinutes(emptyKpis.avgFirstQuoteMinutes), '—');
  assert.equal(emptyKpis.offerSelectionRate, 0);
  assert.equal(emptyKpis.repeatBuyersRate, 0);
  assert.equal(emptyKpis.repeatTopUpMerchantsCount, 0);
  assert.equal(emptyKpis.avgRevenuePerActiveMerchantUsd, 0);
});

test('computePerformanceComparison compares Expected vs Actual metrics, formats variances, and classifies statuses', () => {
  const baseState = structuredClone(INITIAL_STATE);
  const baseNow = Date.parse('2026-12-02T11:20:00Z');
  const kpis = computeAdminAnalytics(baseState, baseNow);
  assert.equal(kpis.requestsLast30d, 7);

  const defaultRows = computePerformanceComparison(kpis, baseState.adminSettings.performanceTargets);
  assert.equal(defaultRows.length, 3);

  const reqRow = defaultRows.find((r) => r.id === 'monthly_requests')!;
  assert.equal(reqRow.expected, 8);
  assert.equal(reqRow.actual, 7);
  assert.equal(reqRow.variance, -1);
  assert.equal(reqRow.variancePercent, -12);
  assert.equal(reqRow.status, 'slight_deviation'); // 88% >= 70%

  const merchRow = defaultRows.find((r) => r.id === 'active_merchants')!;
  assert.equal(merchRow.expected, 4);
  assert.equal(merchRow.actual, 4);
  assert.equal(merchRow.variance, 0);
  assert.equal(merchRow.status, 'achieved'); // 100%

  const revRow = defaultRows.find((r) => r.id === 'points_revenue')!;
  assert.equal(revRow.expected, 50);
  assert.equal(revRow.actual, 12);
  assert.equal(revRow.variance, -38);
  assert.equal(revRow.status, 'significant_decline'); // 24% < 70%

  // Updating expected targets dynamically recalculates variances and statuses
  const adjustedRows = computePerformanceComparison(kpis, {
    monthlyRequests: 5,
    activeMerchants: 6,
    pointsRevenueUsd: 10,
  });
  assert.equal(adjustedRows.find((r) => r.id === 'monthly_requests')!.status, 'achieved');
  assert.equal(adjustedRows.find((r) => r.id === 'monthly_requests')!.variance, 2);
  assert.equal(adjustedRows.find((r) => r.id === 'active_merchants')!.status, 'significant_decline'); // 4/6 = 66.7% < 70%
  assert.equal(adjustedRows.find((r) => r.id === 'points_revenue')!.status, 'achieved');
  assert.equal(adjustedRows.find((r) => r.id === 'points_revenue')!.variance, 2);

  assert.equal(formatPerformanceMetricValue(50, true), '$50');
  assert.equal(formatPerformanceMetricValue(8, false), '8');
  assert.equal(formatPerformanceVariance(2, true), '+$2');
  assert.equal(formatPerformanceVariance(-38, true), '-$38');
  assert.equal(formatPerformanceVariance(0, false), '0');
  assert.equal(formatPerformanceVariance(-2, false), '-2');
});

test('Direct Sponsored Ad quote requests enforce privacy, route only to target merchant, and deduct points on acceptance', () => {
  const state = structuredClone(INITIAL_STATE);
  const heroAds = getActiveHeroBanners(state.adBanners, Date.parse('2026-12-02T12:00:00Z'));
  assert.ok(heroAds.length >= 2);
  for (const ad of heroAds) {
    assert.equal('contactUrl' in ad, false);
    assert.equal(Boolean(ad.merchantId), true);
    assert.equal(/واتساب|wa\.me/i.test(ad.actionLabel ?? ''), false);
  }

  const targetBanner = heroAds.find((a) => a.merchantId === 'merch_1')!;
  const category = resolveMerchantPrimaryCategory(
    targetBanner,
    state.merchants,
    state.categories
  )!;
  assert.equal(category.id, 'cat_solar');

  const techBanner = heroAds.find((a) => a.merchantId === 'merch_4')!;
  const techCategory = resolveMerchantPrimaryCategory(
    techBanner,
    state.merchants,
    state.categories
  )!;
  assert.equal(techCategory.id, 'cat_purchases');
  const directReq = createDirectAdRequestPayload({
    banner: targetBanner,
    customerId: 'cust_1',
    customerName: 'كريم الصباغ',
    customerPhone: '0933112233',
    category,
    city: 'دمشق',
    district: 'المزة',
    title: 'طلب تسعيرة لمنظومة 5KW من الإعلان',
    notes: 'أحتاج عرض سعر شامل التركيب والكفالة في المزة',
  });

  assert.equal(directReq.isDirectAdRequest, true);
  assert.equal(directReq.targetMerchantId, 'merch_1');
  assert.equal(directReq.maxBids, 1);

  const nextState = {
    ...state,
    requests: [directReq, ...state.requests],
  };

  // Only target merchant merch_1 receives pending notification; other merchants do not
  const merch1Pending = getPendingDirectAdRequestsForMerchant(
    nextState.requests,
    nextState.quotes,
    'merch_1'
  );
  const merch4Pending = getPendingDirectAdRequestsForMerchant(
    nextState.requests,
    nextState.quotes,
    'merch_4'
  );
  assert.equal(merch1Pending.some((r) => r.id === directReq.id), true);
  assert.equal(merch4Pending.some((r) => r.id === directReq.id), false);

  // Competing merchant is blocked from bidding on private ad request
  const competingRes = submitQuoteToState(nextState, {
    requestId: directReq.id,
    merchantId: 'merch_4',
    price: 2000,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: 'خلال 24 ساعة',
    warranty: 'سنتان',
    notes: 'عرض منافس',
  });
  assert.ok(competingRes.error);

  // Advertising merchant submits quote -> deducts 1-pt entry fee now, defers award points until customer confirms
  const merch1Before = nextState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance;
  const bidRule = getEffectiveBidRule(directReq.tier, nextState.adminSettings, category);
  const acceptRes = submitQuoteToState(nextState, {
    requestId: directReq.id,
    merchantId: 'merch_1',
    price: 2250,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: 'تركيب خلال 24 ساعة',
    warranty: 'كفالة 5 سنوات',
    notes: 'جاهزون للتركيب المباشر',
  });
  assert.equal(acceptRes.error, undefined);
  assert.ok(acceptRes.quote);
  assert.equal(acceptRes.quote!.pointsSpent, bidRule.entryPointCost);
  assert.equal(acceptRes.quote!.entryPointsSpent, 1);
  assert.equal(acceptRes.quote!.awardPointsCost, bidRule.awardPointCost);
  assert.equal(
    acceptRes.nextState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    merch1Before - bidRule.entryPointCost
  );
  assert.equal(
    getPendingDirectAdRequestsForMerchant(
      acceptRes.nextState.requests,
      acceptRes.nextState.quotes,
      'merch_1'
    ).length,
    0
  );

  // Customer accepts the quote -> remaining awardPointCost deducted in Stage 2
  const awardedRes = acceptOfferWithValidationInState(
    acceptRes.nextState,
    directReq.id,
    acceptRes.quote!.id
  );
  assert.equal(awardedRes.error, undefined);
  assert.equal(awardedRes.awardPointsCharged, bidRule.awardPointCost);
  assert.equal(
    awardedRes.nextState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    merch1Before - bidRule.pointCost
  );
});

test('getActiveHeroBanners returns active non-expired Hero customer ads and falls back to empty when paused or expired', () => {
  const nowMs = Date.parse('2026-12-02T12:00:00Z');
  const heroAds = getActiveHeroBanners(INITIAL_STATE.adBanners, nowMs);
  assert.equal(heroAds.some((a) => a.id === 'ad_hero_noor_solar'), true);
  assert.equal(heroAds.some((a) => a.id === 'ad_hero_tech_center'), true);
  // Top strip ads must not appear in hero slider unless placement is hero or both
  assert.equal(heroAds.some((a) => a.id === 'ad_cust_free_quotes'), false);
  // Hero-only ads must not duplicate into the top announcement strip
  const topStripAds = getActiveBannersForRole(INITIAL_STATE.adBanners, 'customer', [], nowMs);
  assert.equal(topStripAds.some((a) => a.id === 'ad_hero_noor_solar'), false);

  // Date-only expiry check respects end-of-day UTC
  assert.equal(isAdBannerExpired('2026-12-02', Date.parse('2026-12-02T12:00:00Z')), false);
  assert.equal(isAdBannerExpired('2026-12-01', Date.parse('2026-12-02T12:00:00Z')), true);

  // When all hero ads are paused or expired, active list becomes empty (triggers default Munaqasa promo)
  const pausedOrExpired = INITIAL_STATE.adBanners.map((ad) =>
    ad.placement === 'hero'
      ? { ...ad, active: false }
      : ad
  );
  assert.equal(getActiveHeroBanners(pausedOrExpired, nowMs).length, 0);

  const expiredHero = INITIAL_STATE.adBanners.map((ad) =>
    ad.placement === 'hero'
      ? { ...ad, expiresAt: '2026-11-30T23:59:59Z' }
      : ad
  );
  assert.equal(getActiveHeroBanners(expiredHero, nowMs).length, 0);
});

test('Admin can pause, cancel, and re-activate ad banners with immediate visibility updates', () => {
  const nowMs = Date.parse('2026-12-02T12:00:00Z');
  const state = structuredClone(INITIAL_STATE);

  // Pause ad_hero_noor_solar -> disappears immediately from customer hero slider
  const pausedState = toggleAdBannerActiveInState(state, 'ad_hero_noor_solar');
  assert.equal(
    pausedState.adBanners.find((a) => a.id === 'ad_hero_noor_solar')?.active,
    false
  );
  assert.equal(
    getActiveHeroBanners(pausedState.adBanners, nowMs).some(
      (a) => a.id === 'ad_hero_noor_solar'
    ),
    false
  );

  // Re-activate paused ad -> reappears immediately
  const reactivatedFromPause = toggleAdBannerActiveInState(
    pausedState,
    'ad_hero_noor_solar'
  );
  assert.equal(
    getActiveHeroBanners(reactivatedFromPause.adBanners, nowMs).some(
      (a) => a.id === 'ad_hero_noor_solar'
    ),
    true
  );

  // Cancel ad -> marks cancelled: true & active: false, disappears immediately
  const cancelledState = cancelAdBannerInState(
    reactivatedFromPause,
    'ad_hero_noor_solar'
  );
  const cancelledAd = cancelledState.adBanners.find(
    (a) => a.id === 'ad_hero_noor_solar'
  )!;
  assert.equal(cancelledAd.active, false);
  assert.equal(cancelledAd.cancelled, true);
  assert.equal(
    getActiveHeroBanners(cancelledState.adBanners, nowMs).some(
      (a) => a.id === 'ad_hero_noor_solar'
    ),
    false
  );

  // Re-activate cancelled ad whenever needed -> clears cancelled & restores visibility
  const reactivatedFromCancel = toggleAdBannerActiveInState(
    cancelledState,
    'ad_hero_noor_solar'
  );
  const restoredAd = reactivatedFromCancel.adBanners.find(
    (a) => a.id === 'ad_hero_noor_solar'
  )!;
  assert.equal(restoredAd.active, true);
  assert.equal(restoredAd.cancelled, false);
  assert.equal(
    getActiveHeroBanners(reactivatedFromCancel.adBanners, nowMs).some(
      (a) => a.id === 'ad_hero_noor_solar'
    ),
    true
  );
});

test('computeSalesLedgerSummary computes completed/incomplete/24h auto-refund counts and lookupSalesVerificationCase handles exceptional intervention on demand', () => {
  const state = structuredClone(INITIAL_STATE);
  const summary = computeSalesLedgerSummary(
    state.requests,
    state.quotes,
    state.supportTickets
  );

  // INITIAL_STATE has 2 awarded requests (req_past_6, req_refund_demo_7) and 5 open requests, 0 auto-refunded yet
  assert.equal(summary.completedSalesCount, 2);
  assert.equal(summary.incompleteSalesCount, 5);
  assert.equal(summary.openIncompleteCount, 5);
  assert.equal(summary.expiredOrRefundedCount, 0);
  assert.equal(summary.autoRefund24hCount, 0);
  assert.equal(summary.autoRefund24hRate, 0);
  assert.equal(summary.totalDealsCount, 7);

  // Lookup by request ID reveals linked customer & merchant quote for exceptional intervention (7 refundable acceptance pts out of 8 total)
  const verified = lookupSalesVerificationCase('req_refund_demo_7', {
    requests: state.requests,
    quotes: state.quotes,
    supportTickets: state.supportTickets,
  });
  assert.ok(verified);
  assert.equal(verified!.request?.id, 'req_refund_demo_7');
  assert.equal(verified!.canApproveExceptionalRefund, true);
  assert.equal(verified!.refundablePointsTotal, 7);
  assert.ok(verified!.quotes.length > 0);

  // Unknown ref returns null cleanly
  assert.equal(
    lookupSalesVerificationCase('nonexistent_ref_xyz', {
      requests: state.requests,
      quotes: state.quotes,
    }),
    null
  );

  // After exceptional admin refund intervention on req_refund_demo_7, request moves to expired/refunded
  const refundedState = refundUnopenedRequestInState(state, 'req_refund_demo_7', {
    mode: 'admin_manual',
  });
  const afterSummary = computeSalesLedgerSummary(
    refundedState.requests,
    refundedState.quotes,
    refundedState.supportTickets
  );
  assert.equal(afterSummary.completedSalesCount, 1);
  assert.equal(afterSummary.incompleteSalesCount, 6);
  assert.equal(afterSummary.openIncompleteCount, 5);
  assert.equal(afterSummary.expiredOrRefundedCount, 1);
  assert.equal(afterSummary.autoRefund24hCount, 1);
  assert.equal(afterSummary.autoRefund24hRate, Math.round((1 / 7) * 100));
});

test('buildSalesLedgerLists categorizes completed/incomplete/24h auto-refund items cleanly without manual review queues', () => {
  const state = structuredClone(INITIAL_STATE);
  const lists = buildSalesLedgerLists(state.requests, state.quotes);

  assert.equal(lists.completedItems.length, 2);
  assert.equal(lists.completedItems.some((item) => item.requestId === 'req_past_6'), true);
  assert.equal(lists.completedItems.some((item) => item.requestId === 'req_refund_demo_7'), true);
  assert.equal(lists.incompleteItems.length, 5);
  assert.equal(lists.autoRefundItems.length, 0);

  // After 24h auto-refund on an unopened awarded deal, it appears in autoRefundItems with exact refunded award points
  const t0 = Date.UTC(2026, 11, 2, 10, 0, 0);
  const bidRes = submitQuoteToState(state, {
    requestId: 'req_print_3',
    merchantId: 'merch_1',
    price: 1200,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: 'خلال 24 ساعة',
    warranty: 'سنة',
    notes: 'جاهز',
  });
  const acceptOk = acceptOfferWithValidationInState(
    bidRes.nextState,
    'req_print_3',
    bidRes.quote!.id,
    new Date(t0).toISOString()
  );
  const swept = sweepUnopened24hRefundsInState(
    acceptOk.nextState,
    t0 + 25 * 3600 * 1000
  );

  const afterLists = buildSalesLedgerLists(swept.nextState.requests, swept.nextState.quotes);
  const autoItem = afterLists.autoRefundItems.find((i) => i.requestId === 'req_print_3');
  assert.ok(autoItem);
  assert.equal(autoItem!.refundedAwardPoints, 21); // sub_purch_corp defaultPointCost = 22 -> 1 + 21

  const verifiedAfterRefund = lookupSalesVerificationCase('req_print_3', {
    requests: swept.nextState.requests,
    quotes: swept.nextState.quotes,
    supportTickets: swept.nextState.supportTickets,
  });
  assert.ok(verifiedAfterRefund);
  assert.equal(verifiedAfterRefund!.canApproveExceptionalRefund, false);
  assert.equal(verifiedAfterRefund!.canCloseExceptionalCase, false);
});

test('Two-stage points deduction, 24h automatic unopened refund, and exceptional admin intervention obey 1-point non-refundable invariant', () => {
  assert.equal(
    POINTS_GUARANTEE_COPY,
    'نقاطك محمية: تُخصم 1 نقطة اشتراك في المناقصة عند تقديم العرض وهي غير مستردة، بينما تُخصم نقاط الاعتماد (الصفقة) فقط عند اختيار الزبون لعرضك وتُسترد تلقائياً إذا لم يفتح الزبون التواصل خلال 24 ساعة. وبعد فتح التواصل مع الزبون تصبح الفرصة مكتملة ولا تُسترد نقاطها.'
  );

  // 1. Two-stage deduction + insufficient award balance validation
  const baseState = structuredClone(INITIAL_STATE);
  const merchBefore = baseState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance;
  const bidRes = submitQuoteToState(baseState, {
    requestId: 'req_print_3',
    merchantId: 'merch_1',
    price: 1500,
    currency: 'USD',
    deliveryHours: 48,
    deliveryLabel: 'خلال 48 ساعة',
    warranty: 'ضمان الجودة',
    notes: 'تجهيز فوري',
  });
  assert.equal(bidRes.error, undefined);
  assert.equal(bidRes.quote!.entryPointsSpent, 1);
  assert.equal(bidRes.quote!.awardPointsCost, 21); // sub_purch_corp = 22 -> 1 + 21
  assert.equal(
    bidRes.nextState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    merchBefore - 1
  );

  // Drain merchant balance below 21 -> Stage 2 acceptance fails safely without awarding
  const drainedState = {
    ...bidRes.nextState,
    merchants: bidRes.nextState.merchants.map((m) =>
      m.id === 'merch_1' ? { ...m, pointsBalance: 10 } : m
    ),
  };
  const failedAccept = acceptOfferWithValidationInState(
    drainedState,
    'req_print_3',
    bidRes.quote!.id
  );
  assert.ok(failedAccept.error);
  assert.equal(failedAccept.nextState.requests.find((r) => r.id === 'req_print_3')!.status, 'open');

  // Restore sufficient balance -> Stage 2 succeeds and charges 21 award points
  const t0 = Date.UTC(2026, 11, 2, 10, 0, 0);
  const acceptOk = acceptOfferWithValidationInState(
    bidRes.nextState,
    'req_print_3',
    bidRes.quote!.id,
    new Date(t0).toISOString()
  );
  assert.equal(acceptOk.error, undefined);
  assert.equal(acceptOk.awardPointsCharged, 21);
  assert.equal(
    acceptOk.nextState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    merchBefore - 22
  );
  assert.deepEqual(getQuoteRefundablePoints(acceptOk.nextState.quotes.find((q) => q.id === bidRes.quote!.id)!), {
    entryFee: 1,
    awardPoints: 21,
    totalDeducted: 22,
  });

  // 2. Before 24h elapses, 24h auto-refund sweep does nothing to this awarded deal
  const sweepAt20h = sweepUnopened24hRefundsInState(
    acceptOk.nextState,
    t0 + 20 * 3600 * 1000
  );
  assert.equal(
    sweepAt20h.nextState.requests.find((r) => r.id === 'req_print_3')!.status,
    'awarded'
  );

  // After 24h with NO post-award customer interaction -> auto-closes, refunds 21 ONLY (keeps 1 pt deducted), notifies merchant
  const sweepAt25h = sweepUnopened24hRefundsInState(
    acceptOk.nextState,
    t0 + 25 * 3600 * 1000
  );
  assert.ok(sweepAt25h.refundedCount >= 1);
  const autoClosedReq = sweepAt25h.nextState.requests.find((r) => r.id === 'req_print_3')!;
  assert.equal(autoClosedReq.status, 'expired');
  assert.equal(autoClosedReq.refundStatus, 'approved');
  assert.equal(
    sweepAt25h.nextState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    merchBefore - 1 // 1-pt entry fee remains deducted forever
  );
  const notif = sweepAt25h.nextState.merchantNotifications.find(
    (n) => n.merchantId === 'merch_1' && n.requestId === 'req_print_3'
  );
  assert.ok(notif);
  assert.equal(notif!.type, 'auto_refund_24h');
  assert.equal(notif!.refundedPoints, 21);

  const dismissed = dismissMerchantNotificationInState(sweepAt25h.nextState, notif!.id);
  assert.equal(
    dismissed.merchantNotifications.find((n) => n.id === notif!.id)?.read,
    true
  );

  // 3. When customer DOES open communication after award -> 24h auto-refund does NOT trigger and opportunity is finalized;
  // only Admin exceptional intervention (e.g. fake phone/technical bug) can return the 21 award points while keeping 1-pt entry fee
  const interactedState = markCustomerPostAwardInteractionInState(
    acceptOk.nextState,
    'req_print_3'
  );
  const sweepAfterInteract = sweepUnopened24hRefundsInState(
    interactedState,
    t0 + 30 * 3600 * 1000
  );
  assert.equal(
    sweepAfterInteract.nextState.requests.find((r) => r.id === 'req_print_3')!.status,
    'awarded'
  );

  const adminExceptional = refundUnopenedRequestInState(
    sweepAfterInteract.nextState,
    'req_print_3',
    { mode: 'admin_manual' }
  );
  assert.equal(
    adminExceptional.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    merchBefore - 1 // 21 acceptance points refunded, 1-pt entry fee kept
  );
  assert.equal(
    adminExceptional.merchantNotifications.some(
      (n) =>
        n.merchantId === 'merch_1' &&
        n.type === 'manual_refund_approved' &&
        n.refundedPoints === 21
    ),
    true
  );
});

test('First-time Merchant Onboarding validates steps, completes profile, and persists across logins', () => {
  // Step 1 allows skip or upload
  assert.equal(
    validateMerchantOnboardingStep(1, { categoryIds: [], shopName: '' }).valid,
    true
  );
  // Step 2 strictly requires at least one category
  const step2Empty = validateMerchantOnboardingStep(2, { categoryIds: [], shopName: '' });
  assert.equal(step2Empty.valid, false);
  assert.equal(
    validateMerchantOnboardingStep(2, { categoryIds: ['cat_solar'], shopName: '' }).valid,
    true
  );
  // Step 3 requires business name
  const step3Empty = validateMerchantOnboardingStep(3, {
    categoryIds: ['cat_solar'],
    shopName: '   ',
  });
  assert.equal(step3Empty.valid, false);

  const newMerchant = {
    ...INITIAL_STATE.merchants[0],
    id: 'merch_new_onboard',
    shopName: '',
    ownerName: 'بدر العلي',
    categoryIds: [] as string[],
    phone: '+963933778899',
    avatar: DEFAULT_MERCHANT_AVATAR,
    onboardingCompleted: false,
  };
  const stateWithNew = {
    ...INITIAL_STATE,
    merchants: [newMerchant, ...INITIAL_STATE.merchants],
    session: {
      ...INITIAL_STATE.session,
      activeRole: 'merchant' as const,
      activeMerchantId: newMerchant.id,
      onboardingCompleted: false,
    },
  };

  // Fails if no category selected
  const failRes = completeMerchantOnboardingInState(stateWithNew, {
    merchantId: newMerchant.id,
    categoryIds: [],
    shopName: 'شركة البدر للطاقة',
  });
  assert.ok(failRes.error);

  // Completes successfully with avatar, categories, and business name
  const okRes = completeMerchantOnboardingInState(stateWithNew, {
    merchantId: newMerchant.id,
    avatar: 'data:image/png;base64,AAA',
    categoryIds: ['cat_solar', 'cat_maintenance', 'cat_solar'],
    shopName: '  شركة البدر للطاقة  ',
    city: 'دمشق',
    district: 'المزة',
  });
  assert.equal(okRes.error, undefined);
  assert.ok(okRes.updatedMerchant);
  assert.equal(okRes.updatedMerchant!.onboardingCompleted, true);
  assert.equal(okRes.updatedMerchant!.shopName, 'شركة البدر للطاقة');
  assert.deepEqual(okRes.updatedMerchant!.categoryIds, ['cat_solar', 'cat_maintenance']);
  assert.equal(okRes.updatedMerchant!.avatar, 'data:image/png;base64,AAA');

  // Persists across subsequent logins via in-memory mock Storage
  const memStore: Record<string, string> = {};
  const mockStorage = {
    getItem: (k: string) => memStore[k] ?? null,
    setItem: (k: string, v: string) => {
      memStore[k] = v;
    },
  };
  saveMerchantOnboardingSnapshot(
    {
      id: okRes.updatedMerchant!.id,
      phone: okRes.updatedMerchant!.phone,
      email: 'newmerch@test.sy',
      ownerName: okRes.updatedMerchant!.ownerName,
      shopName: okRes.updatedMerchant!.shopName,
      categoryIds: okRes.updatedMerchant!.categoryIds,
      city: okRes.updatedMerchant!.city,
      district: okRes.updatedMerchant!.district,
      avatar: okRes.updatedMerchant!.avatar,
      onboardingCompleted: true,
    },
    mockStorage
  );

  const byPhone = findSavedMerchantSnapshot({ phone: '0933778899' }, mockStorage);
  assert.ok(byPhone);
  assert.equal(byPhone!.shopName, 'شركة البدر للطاقة');
  assert.equal(byPhone!.onboardingCompleted, true);

  const byEmail = findSavedMerchantSnapshot({ email: 'NEWMERCH@test.sy' }, mockStorage);
  assert.ok(byEmail);
  assert.deepEqual(byEmail!.categoryIds, ['cat_solar', 'cat_maintenance']);
});

test('Quote portfolio images validate limits and persist up to MAX_QUOTE_PORTFOLIO_IMAGES on submitted quote', () => {
  const okFiles = validatePortfolioImageFiles(2, [1024, 2048, 3072]);
  assert.equal(okFiles.valid, true);
  assert.equal(okFiles.allowedCount, MAX_QUOTE_PORTFOLIO_IMAGES - 2);

  const atLimit = validatePortfolioImageFiles(MAX_QUOTE_PORTFOLIO_IMAGES, [1024]);
  assert.equal(atLimit.valid, false);

  const oversized = validatePortfolioImageFiles(0, [MAX_PORTFOLIO_IMAGE_BYTES + 10]);
  assert.equal(oversized.valid, false);

  const openReq = INITIAL_STATE.requests.find(
    (r) => r.status === 'open' && !INITIAL_STATE.quotes.some((q) => q.requestId === r.id && q.merchantId === 'merch_1')
  ) ?? INITIAL_STATE.requests.find((r) => r.status === 'open')!;

  const bidder = INITIAL_STATE.merchants.find((m) => m.id === 'merch_4')!;
  const stateWithRichMerchant = {
    ...INITIAL_STATE,
    merchants: INITIAL_STATE.merchants.map((m) =>
      m.id === bidder.id
        ? { ...m, pointsBalance: 100, categoryIds: Array.from(new Set([...m.categoryIds, openReq.categoryId])) }
        : m
    ),
  };

  const sevenImages = Array.from({ length: 7 }, (_, i) => `data:image/png;base64,IMG_${i}`);
  const submitRes = submitQuoteToState(stateWithRichMerchant, {
    requestId: openReq.id,
    merchantId: bidder.id,
    price: 450,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: '24 ساعة',
    warranty: 'سنة',
    notes: 'تجهيز مع صور سابقة',
    imageUrls: sevenImages,
  });
  assert.equal(submitRes.error, undefined);
  assert.ok(submitRes.quote);
  assert.equal(submitRes.quote!.imageUrls?.length, MAX_QUOTE_PORTFOLIO_IMAGES);
  assert.equal(submitRes.quote!.imageUrls?.[0], 'data:image/png;base64,IMG_0');
});

test('Category thumbnails resolve custom uploaded image, icon-based default, or universal fallback cleanly', () => {
  // Seeded categories all resolve to crisp realistic photos
  for (const cat of INITIAL_STATE.categories) {
    const resolved = resolveCategoryImageUrl(cat);
    assert.ok(resolved.startsWith('/src/assets/images/'));
  }

  // Custom image overrides default fallback
  const withCustom = saveCategoryInState(INITIAL_STATE, {
    id: 'cat_custom_tiling',
    name: 'إكساء وبلاط',
    description: 'سيراميك وبورسلان وصحية',
    iconName: 'Hammer',
    imageUrl: '  data:image/jpeg;base64,CUSTOM_IMG  ',
    defaultTier: 'tier2',
    active: true,
    questions: [
      { id: 'q1', label: 'المساحة', options: ['صغيرة', 'كبيرة'] },
    ],
  });
  const savedCustom = withCustom.categories.find((c) => c.id === 'cat_custom_tiling')!;
  assert.equal(savedCustom.imageUrl, 'data:image/jpeg;base64,CUSTOM_IMG');
  assert.equal(resolveCategoryImageUrl(savedCustom), 'data:image/jpeg;base64,CUSTOM_IMG');

  // Empty imageUrl falls back gracefully to universal default realistic thumbnail
  const clearedCustom = saveCategoryInState(withCustom, {
    ...savedCustom,
    iconName: 'Utensils',
    imageUrl: '   ',
  });
  const updatedCat = clearedCustom.categories.find((c) => c.id === 'cat_custom_tiling')!;
  assert.equal(updatedCat.imageUrl, undefined);
  assert.equal(resolveCategoryImageUrl(updatedCat), DEFAULT_CATEGORY_THUMBNAIL);
});

test('getAvailableRequestsForMerchant strictly limits open requests to merchant registered categories and location filters', () => {
  const solarAndMaintMerchant = INITIAL_STATE.merchants.find((m) => m.id === 'merch_1')!;
  const printingMerchant = INITIAL_STATE.merchants.find((m) => m.id === 'merch_3')!;

  const merch1Reqs = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: solarAndMaintMerchant,
  });
  assert.deepEqual(
    merch1Reqs.map((r) => r.id).sort(),
    ['req_maint_2', 'req_solar_1']
  );

  // Out-of-specialty requests must never appear
  assert.equal(
    merch1Reqs.some(
      (r) =>
        r.categoryId === 'cat_purchases' ||
        r.categoryId === 'cat_interiors_doors' ||
        r.categoryId === 'cat_transport'
    ),
    false
  );

  const merch3Reqs = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: printingMerchant,
  });
  assert.deepEqual(
    merch3Reqs.map((r) => r.id),
    ['req_print_3']
  );

  // City & district filtering
  const filteredDistrict = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: solarAndMaintMerchant,
    cityFilter: 'دمشق',
    districtFilter: 'المزة',
  });
  assert.deepEqual(
    filteredDistrict.map((r) => r.id),
    ['req_solar_1']
  );
});

test('getMerchantRegisteredCategories returns strictly the merchant registered categories with no unrelated ones', () => {
  const solarMerchant = INITIAL_STATE.merchants.find((m) => m.id === 'merch_1')!;
  const printingMerchant = INITIAL_STATE.merchants.find((m) => m.id === 'merch_3')!;

  const solarCats = getMerchantRegisteredCategories(INITIAL_STATE.categories, solarMerchant);
  assert.deepEqual(
    solarCats.map((c) => c.id),
    ['cat_solar', 'cat_maintenance']
  );
  assert.equal(
    solarCats.some(
      (c) =>
        c.id === 'cat_purchases' ||
        c.id === 'cat_interiors_doors' ||
        c.id === 'cat_vehicles'
    ),
    false
  );

  const printingCats = getMerchantRegisteredCategories(INITIAL_STATE.categories, printingMerchant);
  assert.deepEqual(
    printingCats.map((c) => c.id),
    ['cat_purchases']
  );
});

test('Multi-district merchant coverage resolves flexibly (1, multiple, or all) and matches customer requests accurately', () => {
  const baseMerchant = INITIAL_STATE.merchants.find((m) => m.id === 'merch_1')!;
  const allDamascus = SYRIAN_CITIES['دمشق'];

  // 1. Single district selected -> only matching district request appears
  const singleDistrictMerchant = {
    ...baseMerchant,
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة'],
  };
  assert.deepEqual(resolveMerchantDistricts(singleDistrictMerchant), ['المزة']);
  assert.equal(
    formatMerchantCoverageLabel(singleDistrictMerchant, allDamascus.length),
    'دمشق - المزة'
  );
  const singleReqs = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: singleDistrictMerchant,
  });
  assert.deepEqual(singleReqs.map((r) => r.id), ['req_solar_1']);

  // 2. Multiple (3-4) districts selected -> matches any request inside those districts
  const multiDistrictMerchant = {
    ...baseMerchant,
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة', 'المالكي', 'جرمانا', 'كفرسوسة'],
  };
  assert.match(
    formatMerchantCoverageLabel(multiDistrictMerchant, allDamascus.length),
    /دمشق · المزة، المالكي \(\+2 مناطق\)/
  );
  const multiReqs = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: multiDistrictMerchant,
  });
  assert.deepEqual(
    multiReqs.map((r) => r.id).sort(),
    ['req_maint_2', 'req_solar_1']
  );

  // 3. All districts in Damascus selected -> full city coverage label and matches across city while respecting specialty
  const fullCityMerchant = {
    ...baseMerchant,
    city: 'دمشق',
    district: allDamascus[0],
    districts: [...allDamascus],
  };
  assert.equal(
    formatMerchantCoverageLabel(fullCityMerchant, allDamascus.length),
    `دمشق · جميع المناطق (${allDamascus.length})`
  );
  const fullCityReqs = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: fullCityMerchant,
  });
  assert.deepEqual(
    fullCityReqs.map((r) => r.id).sort(),
    ['req_maint_2', 'req_solar_1']
  );
});

test('validateRequestTextQuality & validateCustomerRequestSubmission block gibberish, repetition, short text, and missing location', () => {
  // Too short (< 15 meaningful non-whitespace chars)
  assert.equal(validateRequestTextQuality('تركيب مكيف').valid, false);

  // Repeated characters & random gibberish
  assert.equal(hasRepeatedOrRandomChars('ااااااااااااااااااا تركيب'), true);
  assert.equal(validateRequestTextQuality('ااااااااااااااااااا تركيب طاقة').valid, false);
  assert.equal(validateRequestTextQuality('ضصضصضصضصضصضصضصضصضص').valid, false);
  assert.equal(validateRequestTextQuality('تجربة تجربة تجربة تجربة').valid, false);

  // Numbers-only spam
  assert.equal(validateRequestTextQuality('12345678901234567890').valid, false);

  // Missing city or district
  const noDistrict = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: '',
    description: 'أحتاج تركيب منظومة طاقة شمسية 3 كيلو مع بطارية ليثيوم',
    validCities: SYRIAN_CITIES,
  });
  assert.equal(noDistrict.valid, false);

  // Clear concise request passes
  const validSubmission = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: 'تركيب طاقة شمسية منزلية',
    description: 'أحتاج تركيب منظومة طاقة شمسية 3 كيلو مع بطارية ليثيوم في المزة',
    validCities: SYRIAN_CITIES,
  });
  assert.equal(validSubmission.valid, true);
});

test('canCustomerCreateOpenRequest enforces configurable admin open-request limit and ignores non-open requests', () => {
  const state = structuredClone(INITIAL_STATE);
  // cust_1 has 2 open requests in INITIAL_STATE (req_solar_1, req_maint_2) and 0 others
  const checkDefault = canCustomerCreateOpenRequest({
    requests: state.requests,
    customerId: 'cust_1',
    maxOpenRequestsPerCustomer: state.adminSettings.maxOpenRequestsPerCustomer,
  });
  assert.equal(checkDefault.openCount, 2);
  assert.equal(checkDefault.maxAllowed, 3);
  assert.equal(checkDefault.allowed, true);

  // Lower admin limit to 2 -> immediately blocks cust_1 from opening another request
  const checkTight = canCustomerCreateOpenRequest({
    requests: state.requests,
    customerId: 'cust_1',
    maxOpenRequestsPerCustomer: 2,
  });
  assert.equal(checkTight.allowed, false);
  assert.ok(checkTight.error?.includes('2 من 2'));

  // Marking one request as awarded frees a slot cleanly
  const afterAward = state.requests.map((r) =>
    r.id === 'req_solar_1' ? { ...r, status: 'awarded' as const } : r
  );
  const checkAfterAward = canCustomerCreateOpenRequest({
    requests: afterAward,
    customerId: 'cust_1',
    maxOpenRequestsPerCustomer: 2,
  });
  assert.equal(checkAfterAward.openCount, 1);
  assert.equal(checkAfterAward.allowed, true);
});

test('buildCustomerOpenRequestSummaries aggregates open-request usage and phone verification for Admin monitoring', () => {
  const summaries = buildCustomerOpenRequestSummaries(INITIAL_STATE.requests, 2);
  const sara = summaries.find((s) => s.customerId === 'cust_1');
  assert.ok(sara);
  assert.equal(sara!.openCount, 2);
  assert.equal(sara!.atLimit, true);
  assert.equal(sara!.phoneVerified, true);

  const raisedSummaries = buildCustomerOpenRequestSummaries(INITIAL_STATE.requests, 4);
  const saraRaised = raisedSummaries.find((s) => s.customerId === 'cust_1');
  assert.equal(saraRaised!.atLimit, false);
  assert.equal(saraRaised!.maxAllowed, 4);
});

test('completeMerchantOnboardingInState saves multi-district coverage and phoneVerified status', () => {
  const state = structuredClone(INITIAL_STATE);
  const pendingMerchantId = 'merch_new_otp';
  state.merchants.unshift({
    ...state.merchants[0],
    id: pendingMerchantId,
    shopName: '',
    categoryIds: [],
    onboardingCompleted: false,
    phoneVerified: true,
    districts: [],
  });

  const res = completeMerchantOnboardingInState(state, {
    merchantId: pendingMerchantId,
    shopName: 'ورشة النور الحديثة',
    categoryIds: ['cat_solar'],
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة', 'المالكي', 'جرمانا'],
    phoneVerified: true,
  });

  assert.equal(res.error, undefined);
  assert.ok(res.updatedMerchant);
  assert.equal(res.updatedMerchant!.onboardingCompleted, true);
  assert.equal(res.updatedMerchant!.phoneVerified, true);
  assert.deepEqual(res.updatedMerchant!.districts, ['المزة', 'المالكي', 'جرمانا']);
});

test('findLowestPriceQuoteIds identifies lowest priced quote across USD and SYP currencies and handles ties', () => {
  const reqQuotes = INITIAL_STATE.quotes.filter((q) => q.requestId === 'req_solar_1');
  const lowestIds = findLowestPriceQuoteIds(
    reqQuotes,
    INITIAL_STATE.adminSettings.exchangeRateSypPerUsd
  );
  assert.equal(lowestIds.length, 1);

  const mixedQuotes = [
    { ...reqQuotes[0], id: 'q_usd_high', price: 2100, currency: 'USD' as const },
    { ...reqQuotes[1], id: 'q_syp_lowest', price: 28_000_000, currency: 'SYP' as const }, // $2,000 at 14,000 SYP/USD
    { ...reqQuotes[2], id: 'q_usd_tie', price: 2000, currency: 'USD' as const },
  ];
  assert.deepEqual(findLowestPriceQuoteIds(mixedQuotes, 14000).sort(), [
    'q_syp_lowest',
    'q_usd_tie',
  ]);
  assert.deepEqual(findLowestPriceQuoteIds([], 14000), []);
});

test('Urgent requests are prioritized first or filtered exclusively while preserving specialty, location, points, and maxBids cap', () => {
  const merch1 = INITIAL_STATE.merchants.find((m) => m.id === 'merch_1')!;
  const solarCat = INITIAL_STATE.categories.find((c) => c.id === 'cat_solar')!;

  // req_maint_2 is urgent and req_solar_1 is normal in INITIAL_STATE; prioritizeUrgent puts req_maint_2 first
  const urgentFirst = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: merch1,
    prioritizeUrgent: true,
  });
  assert.deepEqual(
    urgentFirst.map((r) => r.id),
    ['req_maint_2', 'req_solar_1']
  );

  // urgentFilter: 'urgent_only' returns only urgent requests matching merchant specialty & coverage
  const urgentOnly = getAvailableRequestsForMerchant({
    requests: INITIAL_STATE.requests,
    merchant: merch1,
    urgentFilter: 'urgent_only',
  });
  assert.deepEqual(
    urgentOnly.map((r) => r.id),
    ['req_maint_2']
  );

  // Out-of-specialty urgent request must still be excluded
  const outOfSpecialtyUrgent = [
    ...INITIAL_STATE.requests,
    {
      ...INITIAL_STATE.requests.find((r) => r.id === 'req_elec_4')!,
      id: 'req_elec_urgent_hidden',
      city: 'دمشق',
      district: 'المزة',
      isUrgent: true,
    },
  ];
  const filteredWithHiddenUrgent = getAvailableRequestsForMerchant({
    requests: outOfSpecialtyUrgent,
    merchant: merch1,
    urgentFilter: 'urgent_only',
  });
  assert.equal(
    filteredWithHiddenUrgent.some((r) => r.id === 'req_elec_urgent_hidden'),
    false
  );

  // Points cost and maxBids cap are identical for urgent and normal requests
  const normalReq = INITIAL_STATE.requests.find((r) => r.id === 'req_solar_1')!;
  const urgentSolarReq = { ...normalReq, id: 'req_solar_urgent', isUrgent: true };
  const normalRule = getEffectiveBidRule(normalReq.tier, INITIAL_STATE.adminSettings, solarCat);
  const urgentRule = getEffectiveBidRule(
    urgentSolarReq.tier,
    INITIAL_STATE.adminSettings,
    solarCat
  );
  assert.deepEqual(urgentRule, normalRule);

  const normalBidCheck = canMerchantBid({
    merchant: merch1,
    requestTier: normalReq.tier,
    requestStatus: normalReq.status,
    currentBidsCount: 0,
    maxBids: normalReq.maxBids,
    alreadyQuoted: false,
    settings: INITIAL_STATE.adminSettings,
    category: solarCat,
  });
  const urgentBidCheck = canMerchantBid({
    merchant: merch1,
    requestTier: urgentSolarReq.tier,
    requestStatus: urgentSolarReq.status,
    currentBidsCount: 0,
    maxBids: urgentSolarReq.maxBids,
    alreadyQuoted: false,
    settings: INITIAL_STATE.adminSettings,
    category: solarCat,
  });
  assert.deepEqual(urgentBidCheck, normalBidCheck);
});

test('Merchant Referral System enforces unique codes, blocks self/same-phone fraud, and awards points only after Admin approval AND first top-up', () => {
  const inviter = INITIAL_STATE.merchants.find((m) => m.id === 'merch_1')!;
  const inviterCode = resolveMerchantReferralCode(inviter);
  assert.equal(inviterCode, 'MUN-1001');

  // Unique generated code never collides with existing merchant codes
  const generatedCode = generateUniqueReferralCode(INITIAL_STATE.merchants, 'merch_new_ref');
  assert.match(generatedCode, /^MUN-\d{4}$/);
  assert.equal(
    INITIAL_STATE.merchants.some((m) => resolveMerchantReferralCode(m) === generatedCode),
    false
  );

  // Blocks self-referral by merchant ID and by same normalized phone number
  const selfIdRes = validateReferralCodeRegistration({
    code: 'mun-1001',
    candidateMerchantId: inviter.id,
    candidatePhone: '0933000111',
    merchants: INITIAL_STATE.merchants,
    referralEnabled: true,
  });
  assert.equal(selfIdRes.valid, false);
  assert.ok(selfIdRes.error);

  const samePhoneRes = validateReferralCodeRegistration({
    code: 'MUN-1001',
    candidateMerchantId: 'merch_brand_new',
    candidatePhone: '+963933412890', // matches merch_1 0933412890
    merchants: INITIAL_STATE.merchants,
    referralEnabled: true,
  });
  assert.equal(samePhoneRes.valid, false);
  assert.ok(samePhoneRes.error);

  // Unknown code fails cleanly
  const unknownRes = validateReferralCodeRegistration({
    code: 'MUN-9999',
    candidateMerchantId: 'merch_brand_new',
    candidatePhone: '0999888777',
    merchants: INITIAL_STATE.merchants,
    referralEnabled: true,
  });
  assert.equal(unknownRes.valid, false);

  // Register a new unverified merchant using merch_1 code -> 0 points awarded initially
  const newMerch = {
    ...INITIAL_STATE.merchants[2],
    id: 'merch_invited_alpha',
    shopName: 'مؤسسة الشام للأنظمة',
    phone: '0988776655',
    verified: false,
    verificationStatus: 'pending' as const,
    pointsBalance: 100,
    referralCode: generatedCode,
    referredByMerchantId: undefined,
    referredByCode: undefined,
  };
  let workingState: AppState = {
    ...INITIAL_STATE,
    merchants: [newMerch, ...INITIAL_STATE.merchants],
    adminSettings: {
      ...INITIAL_STATE.adminSettings,
      referralEnabled: true,
      referralRewardPoints: 40,
    },
  };

  const regRes = registerMerchantReferralInState(workingState, {
    invitedMerchant: newMerch,
    referralCode: inviterCode,
  });
  assert.equal(regRes.error, undefined);
  assert.ok(regRes.referral);
  assert.equal(regRes.referral!.status, 'pending_activation');
  workingState = regRes.nextState;

  // Inviter still has initial balance (no premature points at registration)
  assert.equal(
    workingState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    inviter.pointsBalance
  );

  // Condition 1 only: Submit and approve a starter top-up (grantsVerifiedBadge: false) -> STILL pending_activation
  const topUpSubmit = submitPaymentTransactionInState(workingState, {
    merchantId: newMerch.id,
    packageId: 'pkg_starter',
    providerTransactionId: 'SHAM-REF-001',
    receiptNote: 'أول شحن للتاجر المدعو',
  });
  assert.equal(topUpSubmit.error, undefined);
  workingState = approveTopUpInState(
    topUpSubmit.nextState,
    topUpSubmit.nextState.topUpRequests[0].id,
    true
  );

  const afterTopUpOnly = workingState.referrals.find(
    (r) => r.invitedMerchantId === newMerch.id
  )!;
  assert.equal(afterTopUpOnly.status, 'pending_activation');
  assert.equal(afterTopUpOnly.hasApprovedTopUp, true);
  assert.equal(afterTopUpOnly.adminApproved, false);
  assert.equal(
    workingState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    inviter.pointsBalance
  );

  // Condition 2 fulfilled: Admin verifies invited merchant -> NOW awards configured 40 points ONCE
  workingState = verifyMerchantInState(workingState, newMerch.id, true);
  const afterBoth = workingState.referrals.find(
    (r) => r.invitedMerchantId === newMerch.id
  )!;
  assert.equal(afterBoth.status, 'completed_rewarded');
  assert.equal(afterBoth.rewardPoints, 40);
  assert.equal(
    workingState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    inviter.pointsBalance + 40
  );
  assert.equal(
    workingState.walletLedger.some(
      (l) => l.merchantId === 'merch_1' && l.type === 'referral_bonus' && l.amount === 40
    ),
    true
  );

  // Idempotency check: re-verifying or approving a 2nd top-up NEVER awards duplicate bonus points
  workingState = verifyMerchantInState(workingState, newMerch.id, true);
  assert.equal(
    workingState.merchants.find((m) => m.id === 'merch_1')!.pointsBalance,
    inviter.pointsBalance + 40
  );

  // Summary + WhatsApp share URL check
  const summary = getMerchantReferralSummary(workingState.referrals, 'merch_1');
  assert.equal(summary.totalEarnedPoints, 25 + 40); // seed merch_4 (25) + newMerch (40)
  const waUrl = buildReferralWhatsAppUrl({
    shopName: inviter.shopName,
    referralCode: inviterCode,
    rewardPoints: 40,
  });
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(waUrl).includes('MUN-1001'));

  // Order 2 + Admin Paused: verify first, then pause referral program before top-up -> activated_and_topped_up with 0 bonus
  const merchBeta = {
    ...newMerch,
    id: 'merch_invited_beta',
    phone: '0988112233',
    verified: false,
    referredByMerchantId: undefined,
    referredByCode: undefined,
  };
  let pausedState: AppState = {
    ...workingState,
    merchants: [merchBeta, ...workingState.merchants],
  };
  pausedState = registerMerchantReferralInState(pausedState, {
    invitedMerchant: merchBeta,
    referralCode: 'MUN-2048',
  }).nextState;
  pausedState = verifyMerchantInState(pausedState, merchBeta.id, true);
  assert.equal(
    pausedState.referrals.find((r) => r.invitedMerchantId === merchBeta.id)!.status,
    'pending_activation'
  );
  pausedState = {
    ...pausedState,
    adminSettings: { ...pausedState.adminSettings, referralEnabled: false },
  };
  const betaTopUp = submitPaymentTransactionInState(pausedState, {
    merchantId: merchBeta.id,
    packageId: 'pkg_starter',
    providerTransactionId: 'SHAM-REF-002',
    receiptNote: 'شحن أثناء الإيقاف',
  });
  pausedState = approveTopUpInState(
    betaTopUp.nextState,
    betaTopUp.nextState.topUpRequests[0].id,
    true
  );
  const betaRef = pausedState.referrals.find((r) => r.invitedMerchantId === merchBeta.id)!;
  assert.equal(betaRef.status, 'activated_and_topped_up');
  assert.equal(betaRef.rewardPoints, 0);
});

test('Direct merchant referral links (?ref=...) build safely, appear in WhatsApp share messages, and extract cleanly from URLs', () => {
  const link = buildMerchantReferralLink({
    referralCode: 'mun-1001',
    baseUrl: 'https://example.munaqasa.sy/?code=oauth_tmp&autostart=1',
  });
  assert.equal(link, 'https://example.munaqasa.sy/?ref=MUN-1001');

  // Rejects non-HTTP(S) schemes safely and falls back to DEFAULT_APP_PREVIEW_URL
  const safeFallbackLink = buildMerchantReferralLink({
    referralCode: 'MUN-2048',
    baseUrl: 'javascript:alert(1)',
  });
  assert.ok(safeFallbackLink.startsWith('https://'));
  assert.ok(safeFallbackLink.endsWith('/?ref=MUN-2048'));

  // Extracts and sanitizes ?ref= from full URLs and query strings
  assert.equal(extractReferralCodeFromUrl('?foo=bar&ref=mun-1001'), 'MUN-1001');
  assert.equal(
    extractReferralCodeFromUrl('https://example.munaqasa.sy/?ref=mun-4150&utm=wa'),
    'MUN-4150'
  );
  assert.equal(extractReferralCodeFromUrl('?ref=<script>mun-1001'), 'SCRIPTMUN-1001'.slice(0, 24));
  assert.equal(extractReferralCodeFromUrl(''), '');

  // WhatsApp promotional URL includes BOTH direct referral link and referral code
  const waUrl = buildReferralWhatsAppUrl({
    shopName: 'شركة نور الشام',
    referralCode: 'MUN-1001',
    referralLink: link,
    rewardPoints: 25,
  });
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  const decodedMsg = decodeURIComponent(waUrl.slice('https://wa.me/?text='.length));
  assert.ok(decodedMsg.includes('https://example.munaqasa.sy/?ref=MUN-1001'));
  assert.ok(decodedMsg.includes('MUN-1001'));
  assert.ok(decodedMsg.includes('شركة نور الشام'));
});

test('Disabling payment system (shamCashEnabled=false) allows zero-balance merchant bidding with zero point/ledger deduction and resumes normal deductions when re-enabled', () => {
  const zeroMerchant = {
    ...INITIAL_STATE.merchants[0],
    pointsBalance: 0,
    weeklyPointsSpent: 0,
  };
  const openReq = INITIAL_STATE.requests.find(
    (r) =>
      r.status === 'open' &&
      !r.isDirectAdRequest &&
      zeroMerchant.categoryIds.includes(r.categoryId) &&
      !INITIAL_STATE.quotes.some((q) => q.requestId === r.id && q.merchantId === zeroMerchant.id)
  ) ?? INITIAL_STATE.requests.find((r) => r.status === 'open')!;

  const reqCat = INITIAL_STATE.categories.find((c) => c.id === openReq.categoryId);

  // 1. With payment ENABLED, zero balance is blocked
  const blockedCheck = canMerchantBid({
    merchant: zeroMerchant,
    requestTier: openReq.tier,
    requestStatus: openReq.status,
    currentBidsCount: 0,
    maxBids: openReq.maxBids,
    alreadyQuoted: false,
    settings: { ...INITIAL_STATE.adminSettings, shamCashEnabled: true },
    category: reqCat,
  });
  assert.equal(blockedCheck.allowed, false);
  assert.ok(blockedCheck.entryPointCost > 0);

  // 2. With payment DISABLED, zero balance is ALLOWED with 0 entry & award point costs
  const pausedSettings = { ...INITIAL_STATE.adminSettings, shamCashEnabled: false };
  const freeCheck = canMerchantBid({
    merchant: zeroMerchant,
    requestTier: openReq.tier,
    requestStatus: openReq.status,
    currentBidsCount: 0,
    maxBids: openReq.maxBids,
    alreadyQuoted: false,
    settings: pausedSettings,
    category: reqCat,
  });
  assert.equal(freeCheck.allowed, true);
  assert.equal(freeCheck.entryPointCost, 0);
  assert.equal(freeCheck.awardPointCost, 0);
  assert.equal(freeCheck.pointCost, 0);
  assert.equal(freeCheck.lowBalanceForAwardWarning, false);

  // 3. Submitting a quote while payment is disabled deducts 0 points and creates no spend ledger entry
  const pausedState: AppState = {
    ...INITIAL_STATE,
    adminSettings: pausedSettings,
    merchants: INITIAL_STATE.merchants.map((m) =>
      m.id === zeroMerchant.id ? zeroMerchant : m
    ),
  };
  const initialLedgerLen = pausedState.walletLedger.length;

  const bidRes = submitQuoteToState(pausedState, {
    requestId: openReq.id,
    merchantId: zeroMerchant.id,
    price: 1200,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: '24 ساعة',
    warranty: 'سنة',
    notes: 'عرض بسعر منافس وتركيب شامل',
  });
  assert.equal(bidRes.error, undefined);
  assert.ok(bidRes.quote);
  assert.equal(bidRes.quote!.pointsSpent, 0);
  assert.equal(bidRes.quote!.entryPointsSpent, 0);
  assert.equal(bidRes.quote!.awardPointsCost, 0);
  assert.equal(bidRes.nextState.walletLedger.length, initialLedgerLen);
  assert.equal(
    bidRes.nextState.merchants.find((m) => m.id === zeroMerchant.id)!.pointsBalance,
    0
  );

  // 4. Customer accepting the quote while payment is disabled succeeds with 0 award points deducted
  const acceptRes = acceptOfferWithValidationInState(
    bidRes.nextState,
    openReq.id,
    bidRes.quote!.id
  );
  assert.equal(acceptRes.error, undefined);
  assert.equal(acceptRes.awardPointsCharged, 0);
  assert.equal(acceptRes.nextState.walletLedger.length, initialLedgerLen);
  assert.equal(
    acceptRes.nextState.requests.find((r) => r.id === openReq.id)!.status,
    'awarded'
  );

  // 5. Re-enabling payment restores balance check and deductions normally
  const resumedCheck = canMerchantBid({
    merchant: zeroMerchant,
    requestTier: openReq.tier,
    requestStatus: openReq.status,
    currentBidsCount: 0,
    maxBids: openReq.maxBids,
    alreadyQuoted: false,
    settings: { ...pausedSettings, shamCashEnabled: true },
    category: reqCat,
  });
  assert.equal(resumedCheck.allowed, false);
  assert.ok(resumedCheck.entryPointCost >= 1);
});

test('Strict sub-category and location routing delivers requests only to matching specialty + district merchants, with sub_other fallback', () => {
  const baseMerchant = {
    ...INITIAL_STATE.merchants[0],
    id: 'merch_washer_mazzeh',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة'],
    categoryIds: ['cat_maintenance'],
    subCategoryIds: ['sub_maint_washers'],
  };
  const painterSameDistrict = {
    ...INITIAL_STATE.merchants[0],
    id: 'merch_painter_mazzeh',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة'],
    categoryIds: ['cat_maintenance'],
    subCategoryIds: ['sub_maint_plumbing'],
  };
  const washerOtherDistrict = {
    ...INITIAL_STATE.merchants[0],
    id: 'merch_washer_malki',
    city: 'دمشق',
    district: 'المالكي',
    districts: ['المالكي'],
    categoryIds: ['cat_maintenance'],
    subCategoryIds: ['sub_maint_washers'],
  };

  const washerRequest = {
    ...INITIAL_STATE.requests[0],
    id: 'req_washer_mazzeh',
    categoryId: 'cat_maintenance',
    categoryName: 'صيانة منزلية',
    subCategoryId: 'sub_maint_washers',
    subCategoryName: 'صيانة غسالات وبرادات',
    city: 'دمشق',
    district: 'المزة',
    status: 'open' as const,
  };

  const otherSubRequest = {
    ...washerRequest,
    id: 'req_other_mazzeh',
    subCategoryId: OTHER_SUB_CATEGORY_ID,
    subCategoryName: OTHER_SUB_CATEGORY_LABEL,
  };

  // Specific sub-category matches ONLY merchant with same sub-category AND matching district
  assert.equal(doesMerchantMatchRequestSubCategory(baseMerchant, washerRequest), true);
  assert.equal(doesMerchantMatchRequestRouting(baseMerchant, washerRequest), true);
  assert.equal(doesMerchantMatchRequestRouting(painterSameDistrict, washerRequest), false);
  assert.equal(doesMerchantMatchRequestRouting(washerOtherDistrict, washerRequest), false);

  // canMerchantBid strictly enforces sub-category & location when request is supplied
  const mismatchBid = canMerchantBid({
    merchant: painterSameDistrict,
    requestTier: washerRequest.tier,
    requestStatus: washerRequest.status,
    currentBidsCount: 0,
    maxBids: washerRequest.maxBids,
    alreadyQuoted: false,
    settings: INITIAL_STATE.adminSettings,
    request: washerRequest,
  });
  assert.equal(mismatchBid.allowed, false);

  // Fallback "أخرى / غير متأكد" reaches all merchants in same main category + matching district, NOT unrelated districts
  assert.equal(doesMerchantMatchRequestRouting(baseMerchant, otherSubRequest), true);
  assert.equal(doesMerchantMatchRequestRouting(painterSameDistrict, otherSubRequest), true);
  assert.equal(doesMerchantMatchRequestRouting(washerOtherDistrict, otherSubRequest), false);

  // getAvailableRequestsForMerchant filters requests accordingly
  const washerList = getAvailableRequestsForMerchant({
    requests: [washerRequest, otherSubRequest],
    merchant: baseMerchant,
  });
  assert.deepEqual(
    washerList.map((r) => r.id),
    ['req_washer_mazzeh', 'req_other_mazzeh']
  );

  const painterList = getAvailableRequestsForMerchant({
    requests: [washerRequest, otherSubRequest],
    merchant: painterSameDistrict,
  });
  assert.deepEqual(
    painterList.map((r) => r.id),
    ['req_other_mazzeh']
  );
});

test('Merchant onboarding validation requires sub-category selection when available and Admin sub-category edits sync across state', () => {
  const maintCat = INITIAL_STATE.categories.find((c) => c.id === 'cat_maintenance')!;
  const availSubs = getAvailableSubCategoriesForCategories(
    INITIAL_STATE.categories,
    ['cat_maintenance']
  );
  assert.ok(availSubs.length >= 4);

  // Onboarding Step 2 fails if subCategoryIds is empty when sub-categories exist
  const missingSubCheck = validateMerchantOnboardingStep(2, {
    categoryIds: ['cat_maintenance'],
    subCategoryIds: [],
    availableSubCategoriesCount: availSubs.length,
    shopName: '',
  });
  assert.equal(missingSubCheck.valid, false);

  const validSubCheck = validateMerchantOnboardingStep(2, {
    categoryIds: ['cat_maintenance'],
    subCategoryIds: ['sub_maint_washers'],
    availableSubCategoriesCount: availSubs.length,
    shopName: '',
  });
  assert.equal(validSubCheck.valid, true);

  // Complete onboarding persists subCategoryIds
  const pendingMerchant = {
    ...INITIAL_STATE.merchants[0],
    id: 'merch_new_sub',
    shopName: '',
    categoryIds: [],
    subCategoryIds: [],
    onboardingCompleted: false,
  };
  const onbRes = completeMerchantOnboardingInState(
    { ...INITIAL_STATE, merchants: [pendingMerchant, ...INITIAL_STATE.merchants] },
    {
      merchantId: 'merch_new_sub',
      categoryIds: ['cat_maintenance'],
      subCategoryIds: ['sub_maint_washers', 'sub_maint_ac'],
      shopName: 'ورشة التبريد الحديث',
      city: 'دمشق',
      district: 'المزة',
      districts: ['المزة'],
    }
  );
  assert.equal(onbRes.error, undefined);
  assert.deepEqual(onbRes.updatedMerchant?.subCategoryIds, ['sub_maint_washers', 'sub_maint_ac']);

  // Admin adding a new sub-category immediately reflects via getCategorySubCategories & deletes cleanly on category deletion
  const updatedCat = {
    ...maintCat,
    subCategories: [
      ...(maintCat.subCategories ?? []),
      { id: 'sub_maint_glass', name: 'ألمنيوم وبللور', active: true },
    ],
  };
  const savedState = saveCategoryInState(onbRes.nextState, updatedCat);
  const savedMaint = savedState.categories.find((c) => c.id === 'cat_maintenance')!;
  assert.equal(
    getCategorySubCategories(savedMaint).some((s) => s.id === 'sub_maint_glass'),
    true
  );

  // Deleting category removes its sub-category IDs from merchants cleanly
  const afterDelete = deleteCategoryInState(savedState, 'cat_maintenance');
  const updatedMerch = afterDelete.merchants.find((m) => m.id === 'merch_new_sub')!;
  assert.deepEqual(updatedMerch.subCategoryIds, []);
});

test('Contracting & Interior Finishing category (تعهدات وإكساء) contains all 18 canonical trade sub-categories and routes strictly by sub-category and location', () => {
  const contractingCat = INITIAL_STATE.categories.find((c) => c.id === 'cat_contracting');
  assert.ok(contractingCat, 'cat_contracting should exist in INITIAL_STATE.categories');
  assert.equal(contractingCat!.name, 'تعهدات وإكساء');
  assert.equal(contractingCat!.active, true);

  const subNames = getCategorySubCategories(contractingCat!).map((s) => s.name);
  const expectedSubNames = [
    'متعهد إكساء (إكساء شقة كاملة)',
    'معمرجي (ترميم وتعديلات)',
    'طيان (قصارة وتلييس)',
    'معلم صحية (تمديدات حمامات ومطابخ)',
    'كهربجي منزلي (تأسيس وتمديد)',
    'كهربجي صناعي (لوحات وتمديدات)',
    'تدفئة مركزية (تركيب وصيانة)',
    'بلاط وسيراميك (تركيب وتبديل)',
    'رخام وغرانيت (توريد وتركيب)',
    'ألمنيوم وUPVC (شبابيك وأبواب)',
    'حدادة (أبواب ودرابزين)',
    'جبسمبورد وديكور (أسقف وديكورات)',
    'دهان وطلاء (دهان داخلي وخارجي)',
    'نجارة (أبواب ومطابخ وخزائن)',
    'عزل مائي وحراري (أسطح وخزانات)',
    'واجهات حجرية (توريد وتركيب)',
    'ترميم مبانٍ (ترميم شامل وجزئي)',
    'أخرى (اختصاصات أخرى)',
  ];
  assert.deepEqual(subNames, expectedSubNames);
  assert.equal(subNames.filter((n) => n.startsWith('أخرى')).length, 1);
  assert.equal(isOtherSubCategory(contractingCat!.subCategories![contractingCat!.subCategories!.length - 1]), true);

  const baseMerchant = INITIAL_STATE.merchants[0];
  const plumbingContractorDamascus = {
    ...baseMerchant,
    id: 'merch_cont_plumb',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة', 'المالكي'],
    categoryIds: ['cat_contracting'],
    subCategoryIds: ['sub_cont_plumbing', 'sub_cont_heating'],
  };
  const plasterContractorDamascus = {
    ...baseMerchant,
    id: 'merch_cont_plaster',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة'],
    categoryIds: ['cat_contracting'],
    subCategoryIds: ['sub_cont_plaster'],
  };
  const plumbingContractorAleppo = {
    ...baseMerchant,
    id: 'merch_cont_aleppo',
    city: 'حلب',
    district: 'الشهباء',
    districts: ['الشهباء'],
    categoryIds: ['cat_contracting'],
    subCategoryIds: ['sub_cont_plumbing'],
  };
  const maintenancePlumberDamascus = {
    ...baseMerchant,
    id: 'merch_maint_plumb',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة'],
    categoryIds: ['cat_maintenance'],
    subCategoryIds: ['sub_maint_plumbing'],
  };

  const plumbingRequestDamascus = {
    ...INITIAL_STATE.requests[0],
    id: 'req_cont_plumbing_mazzeh',
    categoryId: 'cat_contracting',
    categoryName: 'تعهدات وإكساء',
    subCategoryId: 'sub_cont_plumbing',
    subCategoryName: 'معلم صحية وتمديدات مياه',
    city: 'دمشق',
    district: 'المزة',
    status: 'open' as const,
  };
  const fallbackContractingRequest = {
    ...plumbingRequestDamascus,
    id: 'req_cont_other_mazzeh',
    subCategoryId: OTHER_SUB_CATEGORY_ID,
    subCategoryName: 'أخرى / غير متأكد',
  };

  assert.equal(doesMerchantMatchRequestRouting(plumbingContractorDamascus, plumbingRequestDamascus), true);
  assert.equal(doesMerchantMatchRequestRouting(plasterContractorDamascus, plumbingRequestDamascus), false);
  assert.equal(doesMerchantMatchRequestRouting(plumbingContractorAleppo, plumbingRequestDamascus), false);
  assert.equal(doesMerchantMatchRequestRouting(maintenancePlumberDamascus, plumbingRequestDamascus), false);

  // Fallback "أخرى / غير متأكد" reaches all cat_contracting merchants in matching city/district only
  assert.equal(doesMerchantMatchRequestRouting(plumbingContractorDamascus, fallbackContractingRequest), true);
  assert.equal(doesMerchantMatchRequestRouting(plasterContractorDamascus, fallbackContractingRequest), true);
  assert.equal(doesMerchantMatchRequestRouting(plumbingContractorAleppo, fallbackContractingRequest), false);
  assert.equal(doesMerchantMatchRequestRouting(maintenancePlumberDamascus, fallbackContractingRequest), false);

  // Admin can add/hide sub-categories under cat_contracting cleanly
  const editedContracting = {
    ...contractingCat!,
    subCategories: [
      ...(contractingCat!.subCategories ?? []).map((s) =>
        s.id === 'sub_cont_carpentry' ? { ...s, active: false } : s
      ),
      { id: 'sub_cont_stone', name: 'حجر واجهات وديكور خارجي', active: true },
    ],
  };
  const nextState = saveCategoryInState(INITIAL_STATE, editedContracting);
  const updatedCat = nextState.categories.find((c) => c.id === 'cat_contracting')!;
  const activeSubs = getCategorySubCategories(updatedCat).map((s) => s.id);
  assert.equal(activeSubs.includes('sub_cont_carpentry'), false);
  assert.equal(activeSubs.includes('sub_cont_stone'), true);

  // Tier classification handles contracting scopes
  assert.equal(classifyRequestTier('cat_contracting', 'إكساء كامل / تسليم مفتاح', ''), 'tier3');
  assert.equal(classifyRequestTier('cat_contracting', 'إكساء جزئي أو مرحلة محددة', ''), 'tier2');
});

test('3-state category & sub-category availability separates active, preparing_for_customer (merchants only), and hidden across Customer and Merchant roles', () => {
  // 1) Set main category cat_contracting to 'preparing_for_customer'
  const prepCatState = setCategoryAvailabilityInState(
    INITIAL_STATE,
    'cat_contracting',
    'preparing_for_customer'
  );
  const prepCat = prepCatState.categories.find((c) => c.id === 'cat_contracting')!;
  assert.equal(resolveAvailabilityStatus(prepCat), 'preparing_for_customer');
  assert.equal(prepCat.active, true);

  // Visible to customers (locked preview card), EXCLUDED from open customer requests
  assert.equal(
    getCategoriesVisibleToCustomers(prepCatState.categories).some((c) => c.id === 'cat_contracting'),
    true
  );
  assert.equal(
    getOpenCategoriesForCustomerRequests(prepCatState.categories).some((c) => c.id === 'cat_contracting'),
    false
  );
  // Fully available for merchants during onboarding and specialty settings
  assert.equal(
    getCategoriesVisibleToMerchants(prepCatState.categories).some((c) => c.id === 'cat_contracting'),
    true
  );
  assert.equal(
    getAvailableSubCategoriesForCategories(prepCatState.categories, ['cat_contracting']).length > 0,
    true
  );

  // 2) Set main category cat_contracting to 'hidden' -> excluded from BOTH customers and merchants
  const hiddenCatState = setCategoryAvailabilityInState(prepCatState, 'cat_contracting', 'hidden');
  const hiddenCat = hiddenCatState.categories.find((c) => c.id === 'cat_contracting')!;
  assert.equal(resolveAvailabilityStatus(hiddenCat), 'hidden');
  assert.equal(hiddenCat.active, false);
  assert.equal(
    getCategoriesVisibleToCustomers(hiddenCatState.categories).some((c) => c.id === 'cat_contracting'),
    false
  );
  assert.equal(
    getCategoriesVisibleToMerchants(hiddenCatState.categories).some((c) => c.id === 'cat_contracting'),
    false
  );
  assert.equal(
    getAvailableSubCategoriesForCategories(hiddenCatState.categories, ['cat_contracting']).length,
    0
  );

  // 3) Sub-category level: 'preparing_for_customer' keeps sub-category selectable for merchants, locked for customers
  const subPrepState = setSubCategoryAvailabilityInState(
    INITIAL_STATE,
    'cat_maintenance',
    'sub_maint_ac',
    'preparing_for_customer'
  );
  const maintCat = subPrepState.categories.find((c) => c.id === 'cat_maintenance')!;
  const acCustomerItem = getCategorySubCategoriesForRole(maintCat, 'customer').find(
    (s) => s.id === 'sub_maint_ac'
  );
  assert.equal(acCustomerItem?.availabilityStatus, 'preparing_for_customer');
  // Customer strict open helper omits preparing_for_customer sub-category
  assert.equal(
    getCategorySubCategories(maintCat).some((s) => s.id === 'sub_maint_ac'),
    false
  );
  // Merchant sub-category list STILL includes sub_maint_ac cleanly
  assert.equal(
    getAvailableSubCategoriesForCategories(subPrepState.categories, ['cat_maintenance']).some(
      (item) => item.subCategory.id === 'sub_maint_ac'
    ),
    true
  );

  // Hidden sub-category is excluded for both customers and merchants
  const subHiddenState = setSubCategoryAvailabilityInState(
    subPrepState,
    'cat_maintenance',
    'sub_maint_ac',
    'hidden'
  );
  const maintHidden = subHiddenState.categories.find((c) => c.id === 'cat_maintenance')!;
  assert.equal(
    getCategorySubCategoriesForRole(maintHidden, 'customer').some((s) => s.id === 'sub_maint_ac'),
    false
  );
  assert.equal(
    getCategorySubCategoriesForRole(maintHidden, 'merchant').some((s) => s.id === 'sub_maint_ac'),
    false
  );
});

test('computeSpecialtyMerchantStats accurately counts total, verified, sub-category, and city/district quorum without double counting multi-district merchants', () => {
  const sampleMerchants = [
    {
      id: 'm1',
      city: 'دمشق',
      district: 'المزة',
      districts: ['المزة', 'المالكي', 'أبو رمانة'],
      categoryIds: ['cat_contracting'],
      subCategoryIds: ['sub_cont_general', 'sub_cont_plumbing'],
      verified: true,
    },
    {
      id: 'm2',
      city: 'دمشق',
      district: 'كفرسوسة',
      districts: ['كفرسوسة', 'المزة'],
      categoryIds: ['cat_contracting'],
      subCategoryIds: ['sub_cont_plumbing'],
      verified: false,
    },
    {
      id: 'm3',
      city: 'حلب',
      district: 'الشهباء',
      districts: ['الشهباء'],
      categoryIds: ['cat_contracting'],
      subCategoryIds: ['sub_cont_tiling'],
      verified: true,
    },
  ];

  // Overall contracting category stats (no double-counting m1 across 3 Damascus districts)
  const overallStats = computeSpecialtyMerchantStats({
    merchants: sampleMerchants,
    categoryId: 'cat_contracting',
  });
  assert.equal(overallStats.totalCount, 3);
  assert.equal(overallStats.verifiedCount, 2);
  assert.equal(overallStats.allRegionsTotalCount, 3);

  const damascusBucket = overallStats.byCity.find((b) => b.city === 'دمشق')!;
  assert.equal(damascusBucket.total, 2);
  assert.equal(damascusBucket.verified, 1);
  assert.equal(damascusBucket.districts.find((d) => d.district === 'المزة')?.total, 2);
  assert.equal(damascusBucket.districts.find((d) => d.district === 'كفرسوسة')?.total, 1);

  // Filtered by city = دمشق, district = المزة, subCategory = sub_cont_plumbing
  const mazzehPlumbing = computeSpecialtyMerchantStats({
    merchants: sampleMerchants,
    categoryId: 'cat_contracting',
    subCategoryId: 'sub_cont_plumbing',
    cityFilter: 'دمشق',
    districtFilter: 'المزة',
  });
  assert.equal(mazzehPlumbing.totalCount, 2);
  assert.equal(mazzehPlumbing.verifiedCount, 1);
  assert.equal(mazzehPlumbing.allRegionsTotalCount, 2);

  // Filtered by Aleppo -> sub_cont_plumbing = 0 while sub_cont_tiling = 1
  const aleppoPlumbing = computeSpecialtyMerchantStats({
    merchants: sampleMerchants,
    categoryId: 'cat_contracting',
    subCategoryId: 'sub_cont_plumbing',
    cityFilter: 'حلب',
  });
  assert.equal(aleppoPlumbing.totalCount, 0);
  assert.equal(aleppoPlumbing.allRegionsTotalCount, 2);
});

test('Merchant map location helper and onboarding store coordinates accurately', () => {
  const defaultLoc = resolveMerchantMapLocation({
    city: 'حلب',
    districts: ['الشهباء'],
  });
  assert.equal(typeof defaultLoc.lat, 'number');
  assert.equal(typeof defaultLoc.lng, 'number');
  assert.ok(defaultLoc.addressNote?.includes('حلب'));

  const baseState: AppState = {
    ...INITIAL_STATE,
    merchants: [
      {
        ...INITIAL_STATE.merchants[0],
        id: 'merch_map_test',
        onboardingCompleted: false,
      },
    ],
  };

  const customLoc = { lat: 33.51912, lng: 36.24567, addressNote: 'مقابل حديقة الجلاء' };
  const res = completeMerchantOnboardingInState(baseState, {
    merchantId: 'merch_map_test',
    categoryIds: ['cat_solar'],
    subCategoryIds: ['sub_solar_supply'],
    shopName: 'ورشة الطاقة الحديثة',
    city: 'دمشق',
    district: 'المزة',
    districts: ['المزة'],
    location: customLoc,
  });

  assert.equal(res.error, undefined);
  assert.deepEqual(res.updatedMerchant?.location, customLoc);
});

test('Merchant verification flow enforces ID+selfie submission, required rejection reason, quote badge sync, and referral reward', () => {
  const unverifiedMerch = {
    ...INITIAL_STATE.merchants[2], // merch_3
    id: 'merch_verify_e2e',
    verified: false,
    verificationStatus: 'unverified' as const,
    idDocumentImageUrl: undefined,
    selfieImageUrl: undefined,
    referredByMerchantId: 'merch_1',
    phoneVerified: true,
    onboardingCompleted: true,
  };

  const inviterBefore = INITIAL_STATE.merchants.find((m) => m.id === 'merch_1')!;
  const stateWithMerch: AppState = {
    ...INITIAL_STATE,
    merchants: [unverifiedMerch, ...INITIAL_STATE.merchants],
    quotes: [
      {
        id: 'q_verify_sync',
        requestId: 'req_1',
        merchantId: 'merch_verify_e2e',
        merchantName: unverifiedMerch.shopName,
        merchantAvatar: unverifiedMerch.avatar,
        merchantPhone: unverifiedMerch.phone,
        merchantLocation: 'دمشق - المزة',
        merchantRating: 4.8,
        merchantDealsCount: 2,
        merchantVerified: false,
        price: 120,
        currency: 'USD',
        deliveryHours: 24,
        deliveryLabel: 'خلال 24 ساعة',
        warranty: 'سنة',
        notes: 'عرض تجريبي',
        pointsSpent: 1,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
      ...INITIAL_STATE.quotes,
    ],
    referrals: [
      {
        id: 'ref_verify_test',
        inviterMerchantId: 'merch_1',
        inviterCode: 'MUN-1001',
        invitedMerchantId: 'merch_verify_e2e',
        invitedShopName: unverifiedMerch.shopName,
        invitedPhone: unverifiedMerch.phone,
        status: 'pending_activation',
        adminApproved: false,
        hasApprovedTopUp: true,
        rewardPoints: 0,
        createdAt: new Date().toISOString(),
      },
    ],
    topUpRequests: [
      {
        id: 'topup_verify_test',
        merchantId: 'merch_verify_e2e',
        merchantName: unverifiedMerch.shopName,
        packageId: 'pkg_1',
        packageName: 'الباقة الأساسية',
        points: 50,
        amountUsd: 5,
        amountSyp: 70000,
        transactionRef: 'SHAM-VERIFY-TEST',
        receiptNote: 'أول شحن رصيد',
        status: 'approved',
        createdAt: new Date().toISOString(),
      },
      ...INITIAL_STATE.topUpRequests,
    ],
  };

  // 1. Reject missing ID or Selfie at submission
  const missingDoc = submitMerchantVerificationInState(stateWithMerch, {
    merchantId: 'merch_verify_e2e',
    idDocumentImageUrl: '',
    selfieImageUrl: 'data:image/png;base64,AAA',
  });
  assert.ok(missingDoc.error);

  // 2. Submit both ID & Selfie -> sets pending
  const submitted = submitMerchantVerificationInState(stateWithMerch, {
    merchantId: 'merch_verify_e2e',
    idDocumentImageUrl: 'data:image/png;base64,ID_DOC',
    selfieImageUrl: 'data:image/png;base64,SELFIE',
    commercialRecord: 'سجل 99123',
  });
  assert.equal(submitted.error, undefined);
  const merchPending = submitted.nextState.merchants.find((m) => m.id === 'merch_verify_e2e')!;
  assert.equal(merchPending.verificationStatus, 'pending');
  assert.equal(merchPending.verified, false);

  // 3. Admin reject without reason fails
  const rejectMissingReason = reviewMerchantVerificationInState(submitted.nextState, {
    merchantId: 'merch_verify_e2e',
    approve: false,
    rejectionReason: '   ',
  });
  assert.ok(rejectMissingReason.error);

  // 4. Admin reject with valid reason persists rejection reason
  const rejected = reviewMerchantVerificationInState(submitted.nextState, {
    merchantId: 'merch_verify_e2e',
    approve: false,
    rejectionReason: 'صورة الهوية غير مقروءة، يرجى إعادة التصوير',
  });
  assert.equal(rejected.error, undefined);
  const merchRejected = rejected.nextState.merchants.find((m) => m.id === 'merch_verify_e2e')!;
  assert.equal(merchRejected.verificationStatus, 'rejected');
  assert.equal(merchRejected.verified, false);
  assert.equal(
    merchRejected.verificationRejectionReason,
    'صورة الهوية غير مقروءة، يرجى إعادة التصوير'
  );

  // 5. Re-submit clears rejection reason
  const resubmitted = submitMerchantVerificationInState(rejected.nextState, {
    merchantId: 'merch_verify_e2e',
    idDocumentImageUrl: 'data:image/png;base64,ID_CLEAR',
    selfieImageUrl: 'data:image/png;base64,SELFIE_CLEAR',
  });
  assert.equal(resubmitted.error, undefined);
  const merchResubmitted = resubmitted.nextState.merchants.find(
    (m) => m.id === 'merch_verify_e2e'
  )!;
  assert.equal(merchResubmitted.verificationStatus, 'pending');
  assert.equal(merchResubmitted.verificationRejectionReason, undefined);

  // 6. Admin approve sets verified, syncs quotes, and rewards inviter referral
  const approved = reviewMerchantVerificationInState(resubmitted.nextState, {
    merchantId: 'merch_verify_e2e',
    approve: true,
  });
  assert.equal(approved.error, undefined);
  const merchApproved = approved.nextState.merchants.find((m) => m.id === 'merch_verify_e2e')!;
  assert.equal(merchApproved.verified, true);
  assert.equal(merchApproved.verificationStatus, 'verified');

  const syncedQuote = approved.nextState.quotes.find((q) => q.id === 'q_verify_sync')!;
  assert.equal(syncedQuote.merchantVerified, true);

  const inviterAfter = approved.nextState.merchants.find((m) => m.id === 'merch_1')!;
  assert.ok(inviterAfter.pointsBalance > inviterBefore.pointsBalance);
});

test('Voice note admin duration helper enforces default 30s and 5-120s bounds', () => {
  assert.equal(resolveMaxVoiceNoteSeconds(undefined), DEFAULT_MAX_VOICE_NOTE_SECONDS);
  assert.equal(DEFAULT_MAX_VOICE_NOTE_SECONDS, 30);
  assert.equal(resolveMaxVoiceNoteSeconds({ maxVoiceNoteSeconds: 45 }), 45);
  assert.equal(resolveMaxVoiceNoteSeconds({ maxVoiceNoteSeconds: 1 }), MIN_VOICE_NOTE_SECONDS);
  assert.equal(resolveMaxVoiceNoteSeconds({ maxVoiceNoteSeconds: 999 }), MAX_VOICE_NOTE_SECONDS);
  assert.equal(resolveMaxVoiceNoteSeconds({ maxVoiceNoteSeconds: NaN }), 30);
});

test('Voice note or image attachment relaxes request minimum length to 5 chars while preserving spam/gibberish checks', () => {
  // Without media attachment, 7-char concise text is still rejected (< 15 chars)
  assert.equal(validateRequestTextQuality('تصليح براد').valid, false);
  const noMediaFail = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: 'تصليح براد',
    description: 'تصليح براد',
    validCities: SYRIAN_CITIES,
  });
  assert.equal(noMediaFail.valid, false);

  // With voice note attached, brief 5+ char description passes
  assert.equal(
    validateRequestTextQuality('تصليح براد', { hasMediaAttachment: true }).valid,
    true
  );
  const voiceBriefDesc = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: '',
    description: 'تصليح براد',
    hasVoiceNote: true,
    validCities: SYRIAN_CITIES,
  });
  assert.equal(voiceBriefDesc.valid, true);

  // With voice note + empty description, a meaningful 5+ char title alone satisfies validation
  const voiceBriefTitleOnly = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: 'تبديل موتور براد',
    description: '',
    hasVoiceNote: true,
    validCities: SYRIAN_CITIES,
  });
  assert.equal(voiceBriefTitleOnly.valid, true);

  // With image attachment, brief 5+ char text passes as well
  const imageBriefSubmit = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: 'تركيب طاقة',
    description: '',
    attachmentsCount: 1,
    validCities: SYRIAN_CITIES,
  });
  assert.equal(imageBriefSubmit.valid, true);

  // Even WITH voice/image attached, < 5 chars is rejected
  const tooShortEvenWithVoice = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: 'تست',
    description: '',
    hasVoiceNote: true,
    validCities: SYRIAN_CITIES,
  });
  assert.equal(tooShortEvenWithVoice.valid, false);

  // Even WITH voice/image attached, repeated/random gibberish or digits-only spam MUST still be rejected
  assert.equal(
    validateRequestTextQuality('اااااا', { hasMediaAttachment: true }).valid,
    false
  );
  assert.equal(
    validateRequestTextQuality('ضصضصضص', { hasMediaAttachment: true }).valid,
    false
  );
  assert.equal(
    validateRequestTextQuality('123456', { hasMediaAttachment: true }).valid,
    false
  );
  const spamWithVoice = validateCustomerRequestSubmission({
    city: 'دمشق',
    district: 'المزة',
    title: 'ضصضصض',
    description: 'ضصضصض',
    hasVoiceNote: true,
    validCities: SYRIAN_CITIES,
  });
  assert.equal(spamWithVoice.valid, false);
});

test('Canonical 8-category taxonomy has zero duplicates, independent Solar category, and single Other option per category', () => {
  assert.equal(CATEGORIES.length, 8);
  assert.deepEqual(
    CATEGORIES.map((c) => c.id),
    [
      'cat_maintenance',
      'cat_contracting',
      'cat_purchases',
      'cat_interiors_doors',
      'cat_transport',
      'cat_business_setup',
      'cat_vehicles',
      'cat_solar',
    ]
  );

  // Solar stays independent
  const solar = CATEGORIES.find((c) => c.id === 'cat_solar');
  assert.equal(solar?.name, 'الطاقة الشمسية');

  // Legacy overlapping categories removed
  for (const legacyId of ['cat_electronics', 'cat_furniture', 'cat_printing']) {
    assert.equal(CATEGORIES.some((c) => c.id === legacyId), false);
  }

  // No duplicate sub-category names inside any category, and each ends with a single Other option
  const catNames = new Set<string>();
  for (const cat of CATEGORIES) {
    const normCatName = cat.name.trim();
    assert.equal(catNames.has(normCatName), false);
    catNames.add(normCatName);

    const subs = cat.subCategories ?? [];
    assert.ok(subs.length >= 6);
    const subNames = subs.map((s) => s.name.trim());
    assert.equal(new Set(subNames).size, subNames.length);
    const otherSubs = subs.filter((s) => isOtherSubCategory(s));
    assert.equal(otherSubs.length, 1);
    assert.equal(isOtherSubCategory(subs[subs.length - 1]), true);
  }
});

test('normalizeMarketplaceTaxonomyInState removes legacy duplicate categories and migrates merchants and requests', () => {
  const dirtyState: AppState = {
    ...INITIAL_STATE,
    categories: [
      {
        ...CATEGORIES[0],
        availabilityStatus: 'preparing_for_customer',
        active: true,
        subCategories: [
          ...(CATEGORIES[0].subCategories ?? []),
          { id: 'sub_maint_paint', name: 'دهان وديكور', active: true },
        ],
      },
      {
        id: 'cat_electronics',
        name: 'إلكترونيات وكمبيوتر',
        description: 'قديم',
        iconName: 'Laptop',
        defaultTier: 'tier2',
        active: true,
        questions: [],
      },
      {
        id: 'cat_printing',
        name: 'طباعة وإعلان',
        description: 'قديم',
        iconName: 'Printer',
        defaultTier: 'tier2',
        active: true,
        questions: [],
      },
    ],
    merchants: [
      {
        ...INITIAL_STATE.merchants[0],
        id: 'merch_legacy',
        categoryIds: ['cat_electronics', 'cat_maintenance'],
        subCategoryIds: ['sub_elec_laptop', 'sub_maint_paint'],
      },
    ],
    requests: [
      {
        ...INITIAL_STATE.requests[0],
        id: 'req_legacy_paint',
        categoryId: 'cat_maintenance',
        subCategoryId: 'sub_maint_paint',
      },
      {
        ...INITIAL_STATE.requests[0],
        id: 'req_legacy_solar',
        categoryId: 'cat_solar',
        subCategoryId: 'sub_solar_full',
      },
    ],
  };

  const clean = normalizeMarketplaceTaxonomyInState(dirtyState, CATEGORIES);
  assert.equal(clean.categories.length, 8);
  assert.equal(clean.categories.some((c) => c.id === 'cat_electronics'), false);
  assert.equal(clean.categories.some((c) => c.id === 'cat_printing'), false);

  const maint = clean.categories.find((c) => c.id === 'cat_maintenance')!;
  // Preserves admin status override while removing deprecated sub_maint_paint
  assert.equal(maint.availabilityStatus, 'preparing_for_customer');
  assert.equal(maint.subCategories?.some((s) => s.id === 'sub_maint_paint'), false);

  const migratedMerch = clean.merchants.find((m) => m.id === 'merch_legacy')!;
  assert.ok(migratedMerch.categoryIds.includes('cat_purchases'));
  assert.ok(migratedMerch.categoryIds.includes('cat_contracting'));
  assert.ok(migratedMerch.subCategoryIds?.includes('sub_purch_computers'));
  assert.ok(migratedMerch.subCategoryIds?.includes('sub_cont_paint'));

  const migratedPaintReq = clean.requests.find((r) => r.id === 'req_legacy_paint')!;
  assert.equal(migratedPaintReq.categoryId, 'cat_contracting');
  assert.equal(migratedPaintReq.subCategoryId, 'sub_cont_paint');

  const migratedSolarReq = clean.requests.find((r) => r.id === 'req_legacy_solar')!;
  assert.equal(migratedSolarReq.subCategoryId, 'sub_solar_install');
});

test('Sub-category defaultPointCost overrides category and tier point pricing across bidding and award deduction', () => {
  const contractingCat = CATEGORIES.find((c) => c.id === 'cat_contracting')!;
  const turnkeySub = contractingCat.subCategories!.find((s) => s.id === 'sub_cont_general')!;
  const paintSub = contractingCat.subCategories!.find((s) => s.id === 'sub_cont_paint')!;

  const turnkeyRule = getEffectiveBidRule('tier2', INITIAL_STATE.adminSettings, contractingCat, turnkeySub);
  assert.equal(turnkeyRule.pointCost, 35);
  assert.equal(turnkeyRule.entryPointCost, 1);
  assert.equal(turnkeyRule.awardPointCost, 34);

  const paintRule = getEffectiveBidRule('tier2', INITIAL_STATE.adminSettings, contractingCat, paintSub);
  assert.equal(paintRule.pointCost, 16);
  assert.equal(paintRule.entryPointCost, 1);
  assert.equal(paintRule.awardPointCost, 15);

  const contractorMerch = {
    ...INITIAL_STATE.merchants[0],
    id: 'merch_cont_pricing',
    pointsBalance: 100,
    categoryIds: ['cat_contracting'],
    subCategoryIds: ['sub_cont_general'],
  };
  const turnkeyReq = {
    ...INITIAL_STATE.requests[0],
    id: 'req_turnkey_pricing',
    categoryId: 'cat_contracting',
    categoryName: contractingCat.name,
    subCategoryId: 'sub_cont_general',
    subCategoryName: turnkeySub.name,
    tier: 'tier2' as const,
    status: 'open' as const,
    maxBids: 5,
  };
  const stateWithTurnkey: AppState = {
    ...INITIAL_STATE,
    merchants: [contractorMerch, ...INITIAL_STATE.merchants],
    requests: [turnkeyReq, ...INITIAL_STATE.requests],
    quotes: [],
  };
  assert.equal(findRequestSubCategory(stateWithTurnkey.categories, turnkeyReq)?.id, 'sub_cont_general');

  const bidRes = submitQuoteToState(stateWithTurnkey, {
    requestId: turnkeyReq.id,
    merchantId: contractorMerch.id,
    price: 4500,
    currency: 'USD',
    deliveryHours: 240,
    deliveryLabel: '10 أيام',
    warranty: 'سنة',
    notes: 'إكساء كامل تسليم مفتاح بالمواد',
  });
  assert.equal(bidRes.error, undefined);
  assert.equal(bidRes.quote?.entryPointsSpent, 1);
  assert.equal(bidRes.quote?.awardPointsCost, 34);

  const awardRes = acceptOfferWithValidationInState(
    bidRes.nextState,
    turnkeyReq.id,
    bidRes.quote!.id
  );
  assert.equal(awardRes.error, undefined);
  assert.equal(awardRes.awardPointsCharged, 34);
  const merchAfter = awardRes.nextState.merchants.find((m) => m.id === contractorMerch.id)!;
  assert.equal(merchAfter.pointsBalance, 65);
});

test('Production INITIAL_STATE has zero mock users/records, blank guest session, intact taxonomy, and zero-safe analytics', () => {
  assert.equal(PRODUCTION_INITIAL_STATE.merchants.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.requests.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.quotes.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.messages.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.topUpRequests.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.paymentTransactions.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.walletLedger.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.flaggedAlerts.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.adBanners.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.merchantAdBookings.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.supportTickets.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.merchantNotifications.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.referrals.length, 0);

  // Clean unauthenticated guest session without prefilled mock identity
  assert.equal(PRODUCTION_INITIAL_STATE.session.isAuthenticated, false);
  assert.equal(PRODUCTION_INITIAL_STATE.session.phone, '');
  assert.equal(PRODUCTION_INITIAL_STATE.session.displayName, '');
  assert.equal(PRODUCTION_INITIAL_STATE.session.activeMerchantId, '');
  assert.equal(PRODUCTION_INITIAL_STATE.session.activeCustomerId, '');
  assert.equal(PRODUCTION_INITIAL_STATE.session.onboardingCompleted, false);

  // Structural config intact (8 main categories, point packages, ad tiers, Syrian cities)
  assert.equal(PRODUCTION_INITIAL_STATE.categories.length, 8);
  assert.ok(PRODUCTION_INITIAL_STATE.pointPackages.length >= 3);
  assert.ok(PRODUCTION_INITIAL_STATE.adPricingTiers.length >= 3);
  assert.ok(Object.keys(SYRIAN_CITIES).length >= 4);

  // Zero-safe admin KPIs, performance comparison, sales ledger, and category merchant counts
  const analytics = computeAdminAnalytics(PRODUCTION_INITIAL_STATE);
  assert.equal(analytics.totalRequests, 0);
  assert.equal(analytics.requestsLast24h, 0);
  assert.equal(analytics.requestsLast30d, 0);
  assert.equal(analytics.awardedRequestsCount, 0);
  assert.equal(analytics.totalQuotes, 0);
  assert.equal(analytics.activeMerchantsCount, 0);
  assert.equal(analytics.payingMerchantsCount, 0);
  assert.equal(analytics.dailyRequestsAvg, 0);
  assert.equal(analytics.requestsWithQuotesRate, 0);
  assert.equal(analytics.avgQuotesPerRequest, 0);
  assert.equal(analytics.avgFirstQuoteMinutes, null);
  assert.equal(analytics.offerSelectionRate, 0);
  assert.equal(analytics.repeatBuyersRate, 0);
  assert.equal(analytics.totalConfirmedRevenueUsd, 0);
  assert.equal(analytics.avgRevenuePerActiveMerchantUsd, 0);

  const ledger = computeSalesLedgerSummary(
    PRODUCTION_INITIAL_STATE.requests,
    PRODUCTION_INITIAL_STATE.quotes,
    PRODUCTION_INITIAL_STATE.supportTickets
  );
  assert.equal(ledger.completedSalesCount, 0);
  assert.equal(ledger.incompleteSalesCount, 0);
  assert.equal(ledger.openIncompleteCount, 0);
  assert.equal(ledger.autoRefund24hCount, 0);
  assert.equal(ledger.totalDealsCount, 0);

  const perfRows = computePerformanceComparison(
    analytics,
    PRODUCTION_INITIAL_STATE.adminSettings.performanceTargets
  );
  assert.ok(perfRows.every((row) => row.actual === 0));

  for (const cat of PRODUCTION_INITIAL_STATE.categories) {
    const stats = computeSpecialtyMerchantStats({
      merchants: PRODUCTION_INITIAL_STATE.merchants,
      categoryId: cat.id,
    });
    assert.equal(stats.totalCount, 0);
    assert.equal(stats.verifiedCount, 0);
  }
});

test('Instant Ban/Expel system blocks same phone reuse across formats, hides active requests/quotes, disables merchant ads, and supports unban', () => {
  const baseState = structuredClone(INITIAL_STATE);
  const custReq = baseState.requests.find((r) => r.status === 'open')!;
  const targetMerch = baseState.merchants[0];

  // 1. Ban customer by phone + accountId -> active open request hidden, awarded history unaffected, phone formats blocked
  const custBanRes = banAccountInState(baseState, {
    role: 'customer',
    accountId: custReq.customerId,
    displayName: custReq.customerName,
    phone: custReq.customerPhone,
    reason: 'إرسال طلبات وهمية متكررة',
  });
  assert.equal(custBanRes.nextState.bannedAccounts.length, 1);
  assert.equal(custBanRes.record.reason, 'إرسال طلبات وهمية متكررة');

  // Same phone in +963 and Arabic digits format is normalized and blocked
  const rawLocal = normalizeAccountPhoneForBan(custReq.customerPhone); // 09XXXXXXXX
  const e164Phone = `+963${rawLocal.slice(1)}`;
  const checkLocal = checkAccountBanStatus(custBanRes.nextState.bannedAccounts, {
    phone: rawLocal,
  });
  const checkE164 = checkAccountBanStatus(custBanRes.nextState.bannedAccounts, {
    phone: e164Phone,
  });
  assert.equal(checkLocal.banned, true);
  assert.equal(checkE164.banned, true);
  assert.ok(checkLocal.message?.includes('مخالفة سياسة منصة مناقصة'));
  assert.ok(checkLocal.message?.includes('إرسال طلبات وهمية متكررة'));

  // Customer's open request is hidden from visible marketplace feed and merchant request matching
  const visibleReqs = filterVisibleRequestsForMarketplace(
    custBanRes.nextState.requests,
    custBanRes.nextState.bannedAccounts
  );
  assert.equal(visibleReqs.some((r) => r.id === custReq.id), false);

  const merchFeed = getAvailableRequestsForMerchant({
    requests: custBanRes.nextState.requests,
    merchant: targetMerch,
    bannedAccounts: custBanRes.nextState.bannedAccounts,
  });
  assert.equal(merchFeed.some((r) => r.id === custReq.id), false);

  // Admin customer directory marks the customer as banned
  const custDir = buildAdminCustomerDirectory(custBanRes.nextState);
  const dirEntry = custDir.find(
    (c) => normalizeAccountPhoneForBan(c.customerPhone) === rawLocal
  );
  assert.equal(dirEntry?.banned, true);

  // 2. Ban merchant -> marks merchant.banned, deactivates adBanners, hides pending quotes, blocks new quote submission & offer acceptance
  const openReqOther = baseState.requests.find(
    (r) => r.status === 'open' && r.customerId !== custReq.customerId
  )!;
  const pendingQuote = {
    id: 'q_ban_test_1',
    requestId: openReqOther.id,
    merchantId: targetMerch.id,
    merchantName: targetMerch.shopName,
    merchantAvatar: targetMerch.avatar || '',
    merchantPhone: targetMerch.phone,
    merchantRating: 5,
    merchantVerified: true,
    merchantDealsCount: targetMerch.completedDeals,
    merchantCompletedDeals: targetMerch.completedDeals,
    merchantLocation: `${targetMerch.city} - ${targetMerch.district}`,
    price: 900,
    currency: 'USD' as const,
    deliveryHours: 24,
    deliveryLabel: '24 ساعة',
    warranty: 'سنة',
    notes: 'عرض اختباري قبل الحظر',
    status: 'pending' as const,
    pointsSpent: 1,
    entryPointsSpent: 1,
    awardPointsCost: 15,
    createdAt: new Date().toISOString(),
  };
  const stateWithPendingQuote: AppState = {
    ...custBanRes.nextState,
    quotes: [pendingQuote, ...custBanRes.nextState.quotes],
  };

  const merchBanRes = banAccountInState(stateWithPendingQuote, {
    role: 'merchant',
    accountId: targetMerch.id,
    displayName: targetMerch.shopName,
    phone: targetMerch.phone,
    reason: 'تلاعب بالأسعار ومحاولة تواصل خارجي',
  });
  const updatedMerch = merchBanRes.nextState.merchants.find(
    (m) => m.id === targetMerch.id
  )!;
  assert.equal(updatedMerch.banned, true);
  assert.equal(updatedMerch.isAvailable, false);
  assert.equal(
    getAvailableRequestsForMerchant({
      requests: merchBanRes.nextState.requests,
      merchant: updatedMerch,
    }).length,
    0
  );

  // Pending quote hidden from marketplace
  const visibleQuotes = filterVisibleQuotesForMarketplace(
    merchBanRes.nextState.quotes,
    merchBanRes.nextState.bannedAccounts,
    merchBanRes.nextState.merchants
  );
  assert.equal(visibleQuotes.some((q) => q.id === pendingQuote.id), false);

  // Active ad banners for banned merchant are deactivated
  const merchHeroAds = getActiveHeroBanners(
    merchBanRes.nextState.adBanners,
    Date.parse('2026-12-02T12:00:00Z')
  ).filter((ad) => ad.merchantId === targetMerch.id);
  assert.equal(merchHeroAds.length, 0);

  // Submitting new quote or accepting pending quote from banned merchant fails
  const submitAttempt = submitQuoteToState(merchBanRes.nextState, {
    requestId: openReqOther.id,
    merchantId: targetMerch.id,
    price: 850,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: '24 ساعة',
    warranty: 'سنة',
    notes: 'محاولة بعد الحظر',
  });
  assert.ok(submitAttempt.error);

  const acceptAttempt = acceptOfferWithValidationInState(
    merchBanRes.nextState,
    openReqOther.id,
    pendingQuote.id
  );
  assert.ok(acceptAttempt.error);

  // 3. Unbanning restores login eligibility and clears merchant.banned flag
  const merchBanRecord = merchBanRes.nextState.bannedAccounts.find(
    (b) => b.accountId === targetMerch.id
  )!;
  const unbannedState = unbanAccountInState(merchBanRes.nextState, merchBanRecord.id);
  assert.equal(
    checkAccountBanStatus(
      unbannedState.bannedAccounts,
      { phone: targetMerch.phone },
      unbannedState.merchants
    ).banned,
    false
  );
  assert.equal(
    unbannedState.merchants.find((m) => m.id === targetMerch.id)?.banned,
    false
  );
});

test('Merchant & Customer preview mock state builds complete non-null dashboards and strips cleanly without polluting production INITIAL_STATE', () => {
  assert.equal(ENABLE_PREVIEW_LOGIN_MODE, true);
  assert.equal(PRODUCTION_INITIAL_STATE.merchants.length, 0);
  assert.equal(PRODUCTION_INITIAL_STATE.requests.length, 0);

  // 1. Merchant preview mode
  const merchState = buildMerchantPreviewAppState(PRODUCTION_INITIAL_STATE);
  assert.equal(isPreviewSessionActive(merchState.session), true);
  assert.equal(merchState.session.isAuthenticated, true);
  assert.equal(merchState.session.role, 'merchant');
  assert.equal(merchState.session.onboardingCompleted, true);
  assert.equal(merchState.session.activeMerchantId, PREVIEW_MERCHANT_ID);

  const activeMerch = merchState.merchants.find((m) => m.id === PREVIEW_MERCHANT_ID);
  assert.ok(activeMerch);
  assert.equal(activeMerch.verified, true);
  assert.ok(activeMerch.pointsBalance > 0);
  assert.ok(activeMerch.savedTemplates.length >= 2);
  assert.ok(activeMerch.categoryIds.length >= 2);

  // Available requests, pending bids, chats, completed deals, direct ad requests, ads & wallet
  const available = getAvailableRequestsForMerchant({
    requests: merchState.requests,
    merchant: activeMerch,
  });
  assert.ok(available.length >= 3);
  assert.ok(getPendingDirectAdRequestsForMerchant(merchState.requests, merchState.quotes, activeMerch.id).length >= 1);
  assert.ok(merchState.quotes.some((q) => q.merchantId === activeMerch.id && q.status === 'pending'));
  assert.ok(merchState.quotes.some((q) => q.merchantId === activeMerch.id && q.status === 'accepted'));
  assert.ok(merchState.messages.length >= 2);
  assert.ok(merchState.walletLedger.length >= 3);
  assert.ok(merchState.topUpRequests.length >= 1);
  assert.ok(merchState.merchantNotifications.some((n) => n.merchantId === activeMerch.id && !n.read));
  assert.ok(merchState.merchantAdBookings.some((b) => b.merchantId === activeMerch.id && b.status === 'live'));
  assert.ok(getActiveHeroBanners(merchState.adBanners).length >= 1);
  assert.ok(merchState.referrals.length >= 1);
  assert.ok(merchState.supportTickets.length >= 1);

  // Submitting a quote in merchant preview succeeds cleanly
  const quoteRes = submitQuoteToState(merchState, {
    requestId: available[0].id,
    merchantId: activeMerch.id,
    price: 1950,
    currency: 'USD',
    deliveryHours: 24,
    deliveryLabel: 'تركيب خلال 24 ساعة',
    warranty: 'كفالة سنتان',
    notes: 'عرض تجريبي شامل التركيب والضمان.',
  });
  assert.equal(quoteRes.error, undefined);
  assert.ok(quoteRes.quote);

  // 2. Customer preview mode
  const custState = buildCustomerPreviewAppState(merchState);
  assert.equal(isPreviewSessionActive(custState.session), true);
  assert.equal(custState.session.isAuthenticated, true);
  assert.equal(custState.session.role, 'customer');
  assert.equal(custState.session.activeCustomerId, PREVIEW_CUSTOMER_ID);
  assert.ok(custState.requests.some((r) => r.customerId === PREVIEW_CUSTOMER_ID && r.status === 'open'));
  assert.ok(custState.requests.some((r) => r.customerId === PREVIEW_CUSTOMER_ID && r.status === 'awarded'));
  assert.ok(custState.quotes.length >= 3);
  assert.ok(custState.messages.length >= 2);
  assert.equal(
    canCustomerCreateOpenRequest({
      requests: custState.requests,
      customerId: PREVIEW_CUSTOMER_ID,
      maxOpenRequestsPerCustomer: custState.adminSettings.maxOpenRequestsPerCustomer,
    }).allowed,
    true
  );

  // 3. Stripping preview mock data removes all preview_* items cleanly
  const stripped = stripPreviewMockDataFromState(custState);
  assert.equal(stripped.merchants.length, 0);
  assert.equal(stripped.requests.length, 0);
  assert.equal(stripped.quotes.length, 0);
  assert.equal(stripped.messages.length, 0);
  assert.equal(stripped.adBanners.length, 0);
  assert.equal(stripped.supportTickets.length, 0);
  assert.equal(stripped.session.activeMerchantId, '');
  assert.equal(stripped.session.activeCustomerId, '');
});

test('Ad banner video/image media resolution and video validation handle MP4, WebM, DataURLs, and fallback cleanly', () => {
  // Explicit video ad prefers videoUrl and preserves optional image poster
  const explicitVideo = resolveAdBannerMedia({
    mediaType: 'video',
    videoUrl: 'https://cdn.example.com/promo.mp4',
    imageUrl: 'https://cdn.example.com/poster.jpg',
  });
  assert.equal(explicitVideo.mediaType, 'video');
  assert.equal(explicitVideo.mediaUrl, 'https://cdn.example.com/promo.mp4');
  assert.equal(explicitVideo.posterImageUrl, 'https://cdn.example.com/poster.jpg');

  // Legacy/auto-detected video URL stored inside imageUrl works seamlessly
  const inferredFromUrl = resolveAdBannerMedia({
    imageUrl: 'https://cdn.example.com/solar-showcase.webm?v=1',
  });
  assert.equal(inferredFromUrl.mediaType, 'video');
  assert.equal(inferredFromUrl.mediaUrl, 'https://cdn.example.com/solar-showcase.webm?v=1');

  // Standard image banner stays image
  const imageBanner = resolveAdBannerMedia({
    mediaType: 'image',
    imageUrl: '/src/assets/images/banner.jpg',
  });
  assert.equal(imageBanner.mediaType, 'image');
  assert.equal(imageBanner.mediaUrl, '/src/assets/images/banner.jpg');

  // Video URL & file validation
  assert.equal(isLikelyVideoUrl('data:video/mp4;base64,AAAA'), true);
  assert.equal(isLikelyVideoUrl('https://example.com/pic.png'), false);
  assert.equal(isValidAdVideoUrlInput('https://example.com/ad.mp4'), true);
  assert.equal(isValidAdVideoUrlInput('javascript:alert(1)'), false);

  assert.equal(
    validateAdVideoFile({ size: 2_000_000, type: 'video/mp4', name: 'ad.mp4' }).valid,
    true
  );
  assert.equal(
    validateAdVideoFile({ size: 2_000_000, type: 'image/png', name: 'photo.png' }).valid,
    false
  );
  assert.equal(
    validateAdVideoFile({ size: MAX_AD_VIDEO_BYTES + 1, type: 'video/webm', name: 'big.webm' }).valid,
    false
  );
});
