import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Settings,
  Store,
  User,
} from 'lucide-react';
import { INITIAL_STATE, SYRIAN_CITIES } from './data/seedData';
import type {
  AdBanner,
  AdPricingTier,
  AdminSettings,
  AppState,
  BannedAccount,
  CategoryAvailabilityStatus,
  CategoryConfig,
  Currency,
  MarketplaceRequest,
  Merchant,
  MerchantMapLocation,
  NotificationPreferences,
  PointPackage,
  QuoteTemplate,
  Role,
  SupportTicketType,
} from './types';
import {
  acceptOfferWithValidationInState,
  approveTopUpInState,
  banAccountInState,
  cancelAdBannerInState,
  canCustomerCreateOpenRequest,
  checkAccountBanStatus,
  completeMerchantOnboardingInState,
  confirmMerchantAdPaymentInState,
  createMerchantAdBookingInState,
  createSupportTicketInState,
  DEFAULT_MERCHANT_AVATAR,
  deleteCategoryInState,
  dismissMerchantNotificationInState,
  extractReferralCodeFromUrl,
  filterVisibleQuotesForMarketplace,
  filterVisibleRequestsForMarketplace,
  findSavedMerchantSnapshot,
  formatBannedAccountMessage,
  generateUniqueReferralCode,
  loadBannedAccountsFromStorage,
  markCustomerPostAwardInteractionInState,
  normalizeAccountPhoneForBan,
  OAUTH_PENDING_ROLE_KEY,
  processPaymentTransactionInState,
  publishMerchantAdInState,
  refundUnopenedRequestInState,
  registerMerchantReferralInState,
  rejectMerchantAdInState,
  rejectRefundRequestInState,
  resolveMerchantMapLocation,
  resolvePendingOAuthRole,
  resolveSupportTicketInState,
  reviewMerchantVerificationInState,
  sanitizeChatMessage,
  saveBannedAccountsToStorage,
  saveCategoryInState,
  saveMerchantOnboardingSnapshot,
  savePointPackagesInState,
  setCategoryAvailabilityInState,
  setSubCategoryAvailabilityInState,
  stripOAuthParamsFromUrl,
  submitMerchantAdCreativeInState,
  submitMerchantVerificationInState,
  submitPaymentTransactionInState,
  submitQuoteToState,
  sweepExpiredMerchantAdsInState,
  sweepUnopened24hRefundsInState,
  toggleAdBannerActiveInState,
  toggleCategoryActiveInState,
  unbanAccountInState,
  validateCustomerRequestSubmission,
  verifyMerchantInState,
} from './utils/marketplaceLogic';
import { supabase } from './lib/supabaseClient';
import {
  acceptOfferViaRpc,
  adminAdjustMerchantViaRpc,
  createRequestInSupabase,
  createSupportTicketInSupabase,
  deleteAdBannerInSupabase,
  deleteCategoryInSupabase,
  fetchMarketplaceSnapshot,
  processPaymentTransactionViaRpc,
  processTopUpViaRpc,
  refundExpiredRequestsViaRpc,
  resolveSupportTicketInSupabase,
  saveAdPricingTiersInSupabase,
  saveCategoryInSupabase,
  savePointPackagesInSupabase,
  sendMessageInSupabase,
  setCategoryAvailabilityInSupabase,
  signOutSupabase,
  submitQuoteViaRpc,
  submitTopUpInSupabase,
  subscribeToMarketplaceChanges,
  toggleCategoryInSupabase,
  updateAppSettingsInSupabase,
  updateMerchantSafeProfileInSupabase,
  upsertAdBannerInSupabase,
  upsertMerchantAdBookingInSupabase,
  upsertSafeProfileInSupabase,
  verifyPaymentViaEdgeFunction,
} from './services/supabaseMarketplace';
import { AuthModal } from './components/AuthModal';
import { AuthPage } from './components/AuthPage';
import { RequestWizardModal } from './components/RequestWizardModal';
import { SettingsHubModal } from './components/SettingsHubModal';
import {
  CustomerFlow,
  type CustomerSubView,
  type RequireAuthRequest,
} from './components/CustomerFlow';
import { CustomerNavDrawer } from './components/CustomerNavDrawer';
import { MerchantFlow } from './components/MerchantFlow';
import { MerchantOnboarding } from './components/MerchantOnboarding';
import { AdminFlow } from './components/AdminFlow';
// [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
import {
  ENABLE_PREVIEW_LOGIN_MODE,
  buildCustomerPreviewAppState,
  buildMerchantPreviewAppState,
  isPreviewSessionActive,
  stripPreviewMockDataFromState,
} from './utils/previewAuthMock';

function loadInitialState(): AppState {
  const storedBans = loadBannedAccountsFromStorage();
  const baseState: AppState = {
    ...INITIAL_STATE,
    bannedAccounts: storedBans,
  };
  const sweptAds = sweepExpiredMerchantAdsInState(baseState);
  return sweepUnopened24hRefundsInState(sweptAds).nextState;
}

export function App() {
  const [state, setState] = useState<AppState>(loadInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [urlReferralCode] = useState<string>(() =>
    typeof window !== 'undefined' ? extractReferralCodeFromUrl(window.location.search) : ''
  );

  const [schemaReady, setSchemaReady] = useState(false);
  const schemaReadyRef = useRef(false);
  schemaReadyRef.current = schemaReady;

  const [supabaseUserId, setSupabaseUserId] = useState<string | null>(null);
  const supabaseUserIdRef = useRef<string | null>(null);
  supabaseUserIdRef.current = supabaseUserId;

  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardCategoryId, setWizardCategoryId] = useState<string | undefined>(undefined);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authScreenOpen, setAuthScreenOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState('');
  const [authBanMessage, setAuthBanMessage] = useState('');
  const [authPreferredRole, setAuthPreferredRole] = useState<Role>('customer');
  const [pendingPostAuthAction, setPendingPostAuthAction] = useState<
    | { type: 'wizard'; categoryId?: string }
    | { type: 'switch_role'; role: Role }
    | { type: 'settings'; tab?: string }
    | { type: 'customer_view'; subView: CustomerSubView }
    | null
  >(null);
  const [customerSubView, setCustomerSubView] = useState<CustomerSubView>('home');
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<string | undefined>(undefined);
  const [dismissedBannerIds, setDismissedBannerIds] = useState<string[]>([]);

  const refreshFromSupabase = useCallback(async () => {
    // [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
    if (isPreviewSessionActive(stateRef.current.session)) return;

    const res = await fetchMarketplaceSnapshot(stateRef.current);
    setSchemaReady(res.schemaReady);
    if (res.schemaReady) {
      setState((prev) => {
        if (isPreviewSessionActive(prev.session)) return prev;
        const merged: AppState = {
          ...res.state,
          bannedAccounts:
            prev.bannedAccounts.length > 0
              ? prev.bannedAccounts
              : loadBannedAccountsFromStorage(),
          // Keep active demo UI authentication if user is previewing without Supabase Auth session
          session: supabaseUserIdRef.current ? res.state.session : prev.session,
        };
        const afterAds = sweepExpiredMerchantAdsInState(merged);
        return sweepUnopened24hRefundsInState(afterAds).nextState;
      });
    }
  }, []);

  useEffect(() => {
    let active = true;

    const applyAuthSession = (
      authSession: { user?: { id: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> } } | null
    ) => {
      if (!active) return;
      const user = authSession?.user ?? null;
      supabaseUserIdRef.current = user?.id ?? null;
      setSupabaseUserId(user?.id ?? null);

      if (user) {
        const sessionBan = checkAccountBanStatus(
          stateRef.current.bannedAccounts,
          { userId: user.id, email: user.email },
          stateRef.current.merchants
        );
        if (sessionBan.banned) {
          void signOutSupabase();
          supabaseUserIdRef.current = null;
          setSupabaseUserId(null);
          setAuthBanMessage(
            sessionBan.message ||
              'تم إيقاف حسابك وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
          );
          setAuthScreenOpen(true);
          setState((prev) => ({
            ...prev,
            session: { ...prev.session, isAuthenticated: false },
          }));
          return;
        }

        const pendingRole =
          typeof window !== 'undefined'
            ? window.sessionStorage.getItem(OAUTH_PENDING_ROLE_KEY)
            : null;
        const metaName =
          (user.user_metadata?.full_name as string | undefined) ||
          (user.user_metadata?.name as string | undefined) ||
          user.email?.split('@')[0] ||
          'مستخدم مناقصة';

        setState((prev) => {
          const basePrev = stripPreviewMockDataFromState(prev);
          const resolvedRole = basePrev.session.isAuthenticated
            ? basePrev.session.role
            : resolvePendingOAuthRole(pendingRole, undefined);

          let nextMerchants = basePrev.merchants;
          let nextActiveMerchantId = basePrev.session.activeMerchantId;
          let resolvedOnboarding = basePrev.session.onboardingCompleted;

          if (resolvedRole === 'merchant') {
            const saved = findSavedMerchantSnapshot({
              userId: user.id,
              email: user.email,
            });
            const existing = basePrev.merchants.find((m) => m.id === user.id);
            if (!existing) {
              const placeholderMerchant: Merchant = saved
                ? {
                    id: user.id,
                    shopName: saved.shopName,
                    ownerName: saved.ownerName || metaName,
                    phone: saved.phone || '',
                    city: saved.city || 'دمشق',
                    district: saved.district || 'المزة',
                    districts:
                      saved.districts && saved.districts.length > 0
                        ? saved.districts
                        : [saved.district || 'المزة'],
                    location: saved.location ?? resolveMerchantMapLocation({
                      city: saved.city || 'دمشق',
                      districts:
                        saved.districts && saved.districts.length > 0
                          ? saved.districts
                          : [saved.district || 'المزة'],
                    }),
                    categoryIds: saved.categoryIds,
                    subCategoryIds: saved.subCategoryIds,
                    verified: false,
                    verificationStatus: 'unverified',
                    commercialRecord: saved.commercialRecord || '',
                    rating: 5.0,
                    completedDeals: 0,
                    winRatePercent: 0,
                    pointsBalance: 100,
                    weeklyPointsCap: 150,
                    weeklyPointsSpent: 0,
                    isAvailable: true,
                    onboardingCompleted: true,
                    avatar: saved.avatar || DEFAULT_MERCHANT_AVATAR,
                    savedTemplates: [],
                  }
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
                    avatar: DEFAULT_MERCHANT_AVATAR,
                    savedTemplates: [],
                  };
              nextMerchants = [placeholderMerchant, ...basePrev.merchants];
              resolvedOnboarding = Boolean(placeholderMerchant.onboardingCompleted);
            } else {
              resolvedOnboarding = Boolean(existing.onboardingCompleted);
            }
            nextActiveMerchantId = user.id;
          }

          return {
            ...basePrev,
            merchants: nextMerchants,
            session: {
              ...basePrev.session,
              isAuthenticated: true,
              role: resolvedRole,
              email: user.email ?? basePrev.session.email,
              displayName: metaName,
              activeCustomerId: user.id,
              activeMerchantId: nextActiveMerchantId,
              onboardingCompleted: resolvedOnboarding,
              authProvider:
                user.app_metadata?.provider === 'google'
                  ? 'google'
                  : basePrev.session.authProvider,
            },
          };
        });

        if (
          typeof window !== 'undefined' &&
          (window.location.hash.includes('access_token=') ||
            window.location.search.includes('code='))
        ) {
          window.history.replaceState(
            {},
            document.title,
            stripOAuthParamsFromUrl(window.location.href)
          );
        }
      }

      refreshFromSupabase();
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        applyAuthSession(data.session);
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, authSession) => {
      applyAuthSession(authSession);
    });

    const handleCrossTabSync = () => {
      void supabase.auth.getSession().then(({ data }) => {
        if (data.session?.user && data.session.user.id !== supabaseUserIdRef.current) {
          applyAuthSession(data.session);
        }
      });
    };

    window.addEventListener('storage', handleCrossTabSync);
    window.addEventListener('focus', handleCrossTabSync);

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
      window.removeEventListener('storage', handleCrossTabSync);
      window.removeEventListener('focus', handleCrossTabSync);
    };
  }, [refreshFromSupabase]);

  useEffect(() => {
    if (!schemaReady) return;
    const unsubscribeRealtime = subscribeToMarketplaceChanges(() => {
      refreshFromSupabase();
    });
    return () => {
      unsubscribeRealtime();
    };
  }, [schemaReady, refreshFromSupabase]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setState((prev) => {
        const afterAds = sweepExpiredMerchantAdsInState(prev);
        return sweepUnopened24hRefundsInState(afterAds).nextState;
      });
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!state.session.isAuthenticated || state.session.role === 'admin') return;
    const banStatus = checkAccountBanStatus(
      state.bannedAccounts,
      {
        userId:
          state.session.role === 'merchant'
            ? state.session.activeMerchantId || state.session.activeCustomerId
            : state.session.activeCustomerId,
        phone: state.session.phone,
        email: state.session.email,
      },
      state.merchants
    );
    if (banStatus.banned) {
      void signOutSupabase();
      setSupabaseUserId(null);
      setActiveRequestId(null);
      setWizardOpen(false);
      setSettingsOpen(false);
      setAuthModalOpen(false);
      setAuthBanMessage(
        banStatus.message ||
          'تم إيقاف حسابك وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
      );
      setAuthScreenOpen(true);
      setState((prev) => ({
        ...prev,
        session: {
          ...prev.session,
          isAuthenticated: false,
        },
      }));
    }
  }, [
    state.session.isAuthenticated,
    state.session.role,
    state.session.activeCustomerId,
    state.session.activeMerchantId,
    state.session.phone,
    state.session.email,
    state.bannedAccounts,
    state.merchants,
  ]);

  const isGuest = !state.session.isAuthenticated;
  const activeRole = isGuest ? 'customer' : state.session.role;
  const activeMerchant =
    state.merchants.find((m) => m.id === state.session.activeMerchantId) ??
    state.merchants[0];
  const visibleMarketplaceRequests = filterVisibleRequestsForMarketplace(
    state.requests,
    state.bannedAccounts
  );
  const visibleMarketplaceQuotes = filterVisibleQuotesForMarketplace(
    state.quotes,
    state.bannedAccounts,
    state.merchants
  );
  const merchantHasAdActionRequired =
    Boolean(activeMerchant) &&
    state.adminSettings.paidMerchantAdsEnabled &&
    state.merchantAdBookings.some(
      (b) => b.merchantId === activeMerchant!.id && b.status === 'awaiting_creative'
    );

  const requireAuthForAction = (
    req:
      | RequireAuthRequest
      | {
          role?: Role;
          reason: string;
          pendingAction?:
            | { type: 'wizard'; categoryId?: string }
            | { type: 'switch_role'; role: Role }
            | { type: 'settings'; tab?: string }
            | { type: 'customer_view'; subView: CustomerSubView }
            | null;
        }
  ) => {
    setAuthPreferredRole(req.role ?? 'customer');
    setAuthPromptReason(req.reason);
    setPendingPostAuthAction(req.pendingAction ?? null);
    setAuthScreenOpen(true);
  };

  const handleSelectCustomerSubViewFromDrawer = (nextSubView: CustomerSubView) => {
    setCustomerDrawerOpen(false);
    if (!stateRef.current.session.isAuthenticated) {
      const reasonMap: Record<CustomerSubView, string> = {
        home: 'سجّل دخولك لمتابعة حسابك.',
        active_requests: 'سجّل دخولك لعرض طلباتك النشطة ومتابعة عروض الأسعار الواردة لك.',
        messages: 'سجّل دخولك للوصول إلى المحادثات المباشرة والمحمية مع التجار.',
        history: 'سجّل دخولك لاستعراض سجل طلباتك السابقة وتقييماتك.',
      };
      requireAuthForAction({
        role: 'customer',
        reason: reasonMap[nextSubView],
        pendingAction: { type: 'customer_view', subView: nextSubView },
      });
      return;
    }
    setActiveRequestId(null);
    setCustomerSubView(nextSubView);
  };

  const handleSwitchRole = (role: Role) => {
    setCustomerDrawerOpen(false);
    if (!stateRef.current.session.isAuthenticated) {
      if (role === 'customer') {
        setActiveRequestId(null);
        setCustomerSubView('home');
        return;
      }
      requireAuthForAction({
        role,
        reason:
          role === 'merchant'
            ? 'سجّل دخولك أو أنشئ حساب تاجر / ورشة للوصول إلى لوحة التاجر وتقديم عروض الأسعار.'
            : 'سجّل دخولك للوصول إلى لوحة الإدارة.',
        pendingAction: { type: 'switch_role', role },
      });
      return;
    }
    if (role !== 'admin' && stateRef.current.session.role !== 'admin') {
      const switchBan = checkAccountBanStatus(
        stateRef.current.bannedAccounts,
        {
          userId:
            role === 'merchant'
              ? stateRef.current.session.activeMerchantId || stateRef.current.session.activeCustomerId
              : stateRef.current.session.activeCustomerId,
          phone: stateRef.current.session.phone,
          email: stateRef.current.session.email,
        },
        stateRef.current.merchants
      );
      if (switchBan.banned) {
        void signOutSupabase();
        setSupabaseUserId(null);
        setAuthBanMessage(
          switchBan.message ||
            'تم إيقاف حسابك وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
        );
        setAuthScreenOpen(true);
        setState((prev) => ({
          ...prev,
          session: { ...prev.session, isAuthenticated: false },
        }));
        return;
      }
    }
    setState((prev) => ({
      ...prev,
      session: {
        ...prev.session,
        role,
      },
    }));
    if (role !== 'customer') {
      setActiveRequestId(null);
    }
  };

  const handleOpenWizard = (catId?: string) => {
    if (!stateRef.current.session.isAuthenticated) {
      requireAuthForAction({
        role: 'customer',
        reason:
          'سجّل دخولك أو أنشئ حسابك مجاناً خلال ثوانٍ لإرسال طلب التسعيرة واستلام عروض التجار المختصين.',
        pendingAction: { type: 'wizard', categoryId: catId },
      });
      return;
    }
    setWizardCategoryId(catId);
    setWizardOpen(true);
  };

  const handleCreateRequest = async (newReq: MarketplaceRequest, imageFiles?: File[]) => {
    const current = stateRef.current;
    const quota = canCustomerCreateOpenRequest({
      requests: current.requests,
      customerId: newReq.customerId,
      maxOpenRequestsPerCustomer: current.adminSettings.maxOpenRequestsPerCustomer,
    });
    if (!quota.allowed) return;
    const quality = validateCustomerRequestSubmission({
      city: newReq.city,
      district: newReq.district,
      title: newReq.title,
      description: newReq.notes,
      validCities: SYRIAN_CITIES,
      hasVoiceNote: Boolean(newReq.voiceNoteUrl),
      attachmentsCount: Math.max(
        newReq.attachmentsCount,
        imageFiles?.length ?? 0,
        newReq.imageUrls?.length ?? 0
      ),
    });
    if (!quality.valid) return;

    setState((prev) => ({
      ...prev,
      requests: [newReq, ...prev.requests],
    }));
    setActiveRequestId(newReq.id);
    handleSwitchRole('customer');

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      const res = await createRequestInSupabase(newReq, imageFiles ?? []);
      if (res.ok && (res.data?.imageUrls?.length || res.data?.voiceNoteUrl)) {
        const urls = res.data.imageUrls;
        const voiceUrl = res.data.voiceNoteUrl;
        setState((prev) => ({
          ...prev,
          requests: prev.requests.map((r) =>
            r.id === newReq.id
              ? {
                  ...r,
                  imageUrls: urls.length > 0 ? urls : r.imageUrls,
                  attachmentsCount: Math.max(r.attachmentsCount, urls.length),
                  voiceNoteUrl: voiceUrl ?? r.voiceNoteUrl,
                }
              : r
          ),
        }));
      }
      if (res.ok) refreshFromSupabase();
    }
  };

  const handleCreateDirectAdRequest = async (newReq: MarketplaceRequest) => {
    const current = stateRef.current;
    const quota = canCustomerCreateOpenRequest({
      requests: current.requests,
      customerId: newReq.customerId,
      maxOpenRequestsPerCustomer: current.adminSettings.maxOpenRequestsPerCustomer,
    });
    if (!quota.allowed) return;
    const quality = validateCustomerRequestSubmission({
      city: newReq.city,
      district: newReq.district,
      title: newReq.title,
      description: newReq.notes,
      validCities: SYRIAN_CITIES,
      hasVoiceNote: Boolean(newReq.voiceNoteUrl),
      attachmentsCount: Math.max(newReq.attachmentsCount, newReq.imageUrls?.length ?? 0),
    });
    if (!quality.valid) return;

    setState((prev) => ({
      ...prev,
      requests: [newReq, ...prev.requests],
    }));

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      const res = await createRequestInSupabase(newReq, []);
      if (res.ok) refreshFromSupabase();
    }
  };

  const handleSendMessage = (
    requestId: string,
    quoteId: string,
    rawText: string,
    senderRole: 'customer' | 'merchant' = 'customer',
    customSenderName?: string
  ) => {
    const sanitized = sanitizeChatMessage(rawText);
    const senderName =
      customSenderName ??
      (senderRole === 'customer'
        ? state.session.displayName
        : activeMerchant?.shopName || 'تاجر مناقصة');

    const newMsg = {
      id: `msg_${Date.now()}`,
      requestId,
      quoteId,
      senderRole,
      senderName,
      originalText: rawText,
      text: sanitized.sanitizedText,
      wasMasked: sanitized.wasMasked,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      const nextFlags = sanitized.wasMasked
        ? [
            {
              id: `flag_${Date.now()}`,
              type: 'anti_bypass' as const,
              severity: 'high' as const,
              actorName: senderName,
              actorRole: senderRole,
              requestId,
              snippet: rawText,
              reason: sanitized.flaggedReasons.join(' · '),
              status: 'open' as const,
              createdAt: new Date().toISOString(),
            },
            ...prev.flaggedAlerts,
          ]
        : prev.flaggedAlerts;

      let nextState: AppState = {
        ...prev,
        messages: [...prev.messages, newMsg],
        flaggedAlerts: nextFlags,
      };
      if (senderRole === 'customer') {
        nextState = markCustomerPostAwardInteractionInState(nextState, requestId);
      }
      return nextState;
    });

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void sendMessageInSupabase(newMsg, supabaseUserIdRef.current);
    }

    return { wasMasked: sanitized.wasMasked };
  };

  const handleMarkCustomerPostAwardInteraction = (requestId: string) => {
    setState((prev) => markCustomerPostAwardInteractionInState(prev, requestId));
  };

  const handleAcceptOffer = (requestId: string, quoteId: string): { error?: string } => {
    const validation = acceptOfferWithValidationInState(stateRef.current, requestId, quoteId);
    if (validation.error) {
      return { error: validation.error };
    }
    setState(validation.nextState);
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void acceptOfferViaRpc(requestId, quoteId).then((res) => {
        if (res.ok && res.data?.merchant_phone) {
          const phone = res.data.merchant_phone;
          setState((prev) => ({
            ...prev,
            quotes: prev.quotes.map((q) =>
              q.id === quoteId ? { ...q, merchantPhone: phone } : q
            ),
          }));
        }
        if (res.ok) refreshFromSupabase();
      });
    }
    return {};
  };

  const handleSubmitReview = (requestId: string, rating: number, review: string) => {
    setState((prev) => {
      const req = prev.requests.find((r) => r.id === requestId);
      const quote = prev.quotes.find((q) => q.id === req?.awardedQuoteId);
      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId
            ? { ...r, customerRating: rating, customerReview: review }
            : r
        ),
        merchants: quote
          ? prev.merchants.map((m) =>
              m.id === quote.merchantId
                ? {
                    ...m,
                    rating: Number(((m.rating * 4 + rating) / 5).toFixed(1)),
                  }
                : m
            )
          : prev.merchants,
      };
    });

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void supabase
        .from('requests')
        .update({ customer_rating: rating, customer_review: review })
        .eq('id', requestId);
    }
  };

  const handleSubmitQuote = async (payload: {
    requestId: string;
    merchantId: string;
    price: number;
    currency: Currency;
    deliveryHours: number;
    deliveryLabel: string;
    warranty: string;
    notes: string;
    imageUrls?: string[];
  }): Promise<{ error?: string; quote?: import('./types').Quote }> => {
    const result = submitQuoteToState(stateRef.current, payload);
    if (result.error) {
      return { error: result.error };
    }

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      const rpcRes = await submitQuoteViaRpc(payload);
      if (!rpcRes.ok && !rpcRes.schemaMissing) {
        return { error: rpcRes.error };
      }
      if (rpcRes.ok) {
        setState(result.nextState);
        void refreshFromSupabase();
        return { quote: result.quote };
      }
    }

    setState(result.nextState);
    return { quote: result.quote };
  };

  const handleSaveTemplate = (merchantId: string, template: QuoteTemplate) => {
    setState((prev) => {
      const nextMerchants = prev.merchants.map((m) =>
        m.id === merchantId
          ? { ...m, savedTemplates: [template, ...m.savedTemplates] }
          : m
      );
      const updated = nextMerchants.find((m) => m.id === merchantId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void updateMerchantSafeProfileInSupabase(merchantId, {
          savedTemplates: updated.savedTemplates,
        });
      }
      return { ...prev, merchants: nextMerchants };
    });
  };

  const handleSubmitTopUp = async (payload: {
    merchantId: string;
    packageId: string;
    transactionRef: string;
    receiptNote: string;
    receiptFile?: File;
  }): Promise<{ error?: string; message?: string }> => {
    const merch = stateRef.current.merchants.find((m) => m.id === payload.merchantId);
    const pkg = stateRef.current.pointPackages.find((p) => p.id === payload.packageId);
    if (!merch || !pkg) {
      return { error: 'تعذر العثور على بيانات الباقة أو التاجر.' };
    }

    const currency = pkg.primaryCurrency ?? ('USD' as const);

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      const edgeRes = await verifyPaymentViaEdgeFunction({
        merchantId: merch.id,
        packageId: pkg.id,
        providerTransactionId: payload.transactionRef.trim(),
        currency,
        receiptNote: payload.receiptNote,
        receiptFile: payload.receiptFile,
      });

      if (edgeRes.ok && edgeRes.data) {
        if (edgeRes.data.transaction) {
          const tx = {
            ...edgeRes.data.transaction,
            merchantName: merch.shopName,
            packageName: `${pkg.name} (${pkg.points} نقطة)`,
          };
          setState((prev) => ({
            ...prev,
            paymentTransactions: [
              tx,
              ...prev.paymentTransactions.filter((t) => t.id !== tx.id),
            ],
            merchants:
              typeof edgeRes.data?.newBalance === 'number'
                ? prev.merchants.map((m) =>
                    m.id === merch.id
                      ? { ...m, pointsBalance: edgeRes.data!.newBalance! }
                      : m
                  )
                : prev.merchants,
          }));
        }
        void refreshFromSupabase();
        return { message: edgeRes.data.message };
      }

      if (!edgeRes.functionMissing) {
        return { error: edgeRes.error };
      }

      // Graceful fallback when verify-payment Edge Function isn't deployed yet
      const localCheck = submitPaymentTransactionInState(stateRef.current, {
        merchantId: merch.id,
        packageId: pkg.id,
        providerTransactionId: payload.transactionRef,
        receiptNote: payload.receiptNote,
        receiptImageUrl: edgeRes.data?.receiptImageUrl,
      });
      if (localCheck.error) {
        return { error: localCheck.error };
      }
      const createdTopUp = localCheck.nextState.topUpRequests[0];
      if (createdTopUp) {
        const res = await submitTopUpInSupabase(createdTopUp, payload.receiptFile);
        if (!res.ok && !res.schemaMissing) {
          return { error: res.error };
        }
      }
      setState(localCheck.nextState);
      void refreshFromSupabase();
      return {};
    }

    const res = submitPaymentTransactionInState(stateRef.current, {
      merchantId: merch.id,
      packageId: pkg.id,
      providerTransactionId: payload.transactionRef,
      receiptNote: payload.receiptNote,
    });
    if (res.error) {
      return { error: res.error };
    }
    setState(res.nextState);
    return {
      message:
        res.modeUsed === 'manual_fallback'
          ? 'تم تسجيل الحوالة للمراجعة السريعة من لوحة الإدارة (وضع API بانتظار ربط مفاتيح الخادم).'
          : 'تم إرسال إثبات الحوالة بنجاح بوضع المراجعة السريعة من لوحة الإدارة.',
    };
  };

  const handleCompleteAuth = (payload: {
    userId?: string;
    role: Role;
    phone: string;
    phoneVerified?: boolean;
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
    provider: 'phone' | 'email' | 'google' | 'apple';
  }) => {
    const resolvedUserId = payload.userId || supabaseUserIdRef.current || undefined;
    if (payload.role !== 'admin') {
      const authBan = checkAccountBanStatus(
        stateRef.current.bannedAccounts,
        {
          userId: resolvedUserId,
          phone: payload.phone,
          email: payload.email,
        },
        stateRef.current.merchants
      );
      if (authBan.banned) {
        void signOutSupabase();
        setSupabaseUserId(null);
        setAuthModalOpen(false);
        setAuthBanMessage(
          authBan.message ||
            'تم إيقاف هذا الحساب وحظره نهائياً لمخالفة سياسة منصة مناقصة.'
        );
        setAuthScreenOpen(true);
        setState((prev) => ({
          ...prev,
          session: { ...prev.session, isAuthenticated: false },
        }));
        return;
      }
    }
    setAuthBanMessage('');
    if (resolvedUserId) {
      setSupabaseUserId(resolvedUserId);
    }
    const isPhoneVerified = payload.phoneVerified ?? payload.provider === 'phone';
    const cleanPayloadDistricts =
      payload.districts && payload.districts.length > 0
        ? Array.from(new Set(payload.districts.map((d) => d.trim()).filter(Boolean)))
        : payload.district
          ? [payload.district]
          : [];
    const resolvedLocation =
      payload.location ??
      resolveMerchantMapLocation({
        city: payload.city,
        districts: cleanPayloadDistricts,
      });

    setState((rawPrev) => {
      const prev = stripPreviewMockDataFromState(rawPrev);
      let nextMerchants = prev.merchants;
      let nextMerchantId = prev.session.activeMerchantId;
      let resolvedOnboarding = true;
      let registeredNewMerchant: Merchant | undefined;

      if (payload.role === 'merchant') {
        const saved = findSavedMerchantSnapshot({
          userId: resolvedUserId,
          phone: payload.provider === 'phone' ? payload.phone : undefined,
          email: payload.email,
        });
        const existingMerch =
          (resolvedUserId
            ? prev.merchants.find((m) => m.id === resolvedUserId)
            : undefined) ??
          (saved ? prev.merchants.find((m) => m.id === saved.id) : undefined);

        if (existingMerch) {
          if (saved && saved.onboardingCompleted && !existingMerch.onboardingCompleted) {
            nextMerchants = prev.merchants.map((m) =>
              m.id === existingMerch.id
                ? {
                    ...m,
                    shopName: saved.shopName,
                    categoryIds: saved.categoryIds,
                    subCategoryIds: saved.subCategoryIds ?? m.subCategoryIds,
                    avatar: saved.avatar || m.avatar,
                    city: saved.city || m.city,
                    district: saved.district || m.district,
                    districts:
                      saved.districts && saved.districts.length > 0
                        ? saved.districts
                        : [saved.district || m.district],
                    location: saved.location ?? m.location ?? resolvedLocation,
                    phoneVerified: isPhoneVerified || m.phoneVerified,
                    onboardingCompleted: true,
                  }
                : m
            );
            resolvedOnboarding = true;
          } else {
            if (isPhoneVerified && !existingMerch.phoneVerified) {
              nextMerchants = prev.merchants.map((m) =>
                m.id === existingMerch.id ? { ...m, phoneVerified: true } : m
              );
            }
            resolvedOnboarding = Boolean(existingMerch.onboardingCompleted);
          }
          nextMerchantId = existingMerch.id;
        } else if (saved && saved.onboardingCompleted) {
          const restoredId = saved.id || resolvedUserId || `merch_${Date.now()}`;
          const restoredMerchant: Merchant = {
            id: restoredId,
            shopName: saved.shopName,
            ownerName: saved.ownerName || payload.displayName,
            phone: saved.phone || payload.phone,
            phoneVerified: isPhoneVerified,
            referralCode: generateUniqueReferralCode(prev.merchants, restoredId),
            city: saved.city || payload.city,
            district: saved.district || payload.district,
            districts:
              saved.districts && saved.districts.length > 0
                ? saved.districts
                : [saved.district || payload.district],
            location: saved.location ?? resolvedLocation,
            categoryIds: saved.categoryIds,
            subCategoryIds: saved.subCategoryIds,
            verified: false,
            verificationStatus: 'unverified',
            commercialRecord: saved.commercialRecord || payload.commercialRecord || '',
            rating: 5.0,
            completedDeals: 0,
            winRatePercent: 0,
            pointsBalance: 100,
            weeklyPointsCap: 150,
            weeklyPointsSpent: 0,
            isAvailable: true,
            onboardingCompleted: true,
            avatar: saved.avatar || DEFAULT_MERCHANT_AVATAR,
            savedTemplates: [],
          };
          nextMerchants = [restoredMerchant, ...prev.merchants];
          nextMerchantId = restoredMerchant.id;
          resolvedOnboarding = true;
          registeredNewMerchant = restoredMerchant;
        } else {
          const hasCompleteProfile = Boolean(
            payload.shopName?.trim() && payload.categoryId
          );
          const createdId = resolvedUserId || `merch_${Date.now()}`;
          const newMerchant: Merchant = {
            id: createdId,
            shopName: payload.shopName?.trim() || '',
            ownerName: payload.displayName,
            phone: payload.phone,
            phoneVerified: isPhoneVerified,
            referralCode: generateUniqueReferralCode(prev.merchants, createdId),
            city: payload.city,
            district: cleanPayloadDistricts[0] || payload.district,
            districts: cleanPayloadDistricts,
            location: resolvedLocation,
            categoryIds: payload.categoryId ? [payload.categoryId] : [],
            subCategoryIds: payload.subCategoryIds ?? [],
            verified: false,
            verificationStatus: 'unverified',
            commercialRecord: payload.commercialRecord || '',
            rating: 5.0,
            completedDeals: 0,
            winRatePercent: 0,
            pointsBalance: 100,
            weeklyPointsCap: 150,
            weeklyPointsSpent: 0,
            isAvailable: true,
            onboardingCompleted: hasCompleteProfile,
            avatar: DEFAULT_MERCHANT_AVATAR,
            savedTemplates: [],
          };
          nextMerchants = [newMerchant, ...prev.merchants];
          nextMerchantId = newMerchant.id;
          resolvedOnboarding = hasCompleteProfile;
          registeredNewMerchant = newMerchant;
        }
      }

      const nextBaseState: AppState = {
        ...prev,
        merchants: nextMerchants,
        session: {
          ...prev.session,
          isAuthenticated: true,
          role: payload.role,
          phone: payload.phone,
          phoneVerified: isPhoneVerified,
          email: payload.email ?? prev.session.email,
          displayName: payload.displayName,
          city: payload.city,
          district: payload.district,
          activeCustomerId: resolvedUserId || prev.session.activeCustomerId,
          activeMerchantId: nextMerchantId,
          onboardingCompleted: resolvedOnboarding,
          authProvider: payload.provider,
        },
      };

      if (payload.role === 'merchant' && registeredNewMerchant && payload.referralCode) {
        const refRes = registerMerchantReferralInState(nextBaseState, {
          invitedMerchant: registeredNewMerchant,
          referralCode: payload.referralCode,
        });
        if (!refRes.error) {
          return refRes.nextState;
        }
      }

      return nextBaseState;
    });

    setAuthScreenOpen(false);
    setAuthPromptReason('');
    if (pendingPostAuthAction) {
      if (pendingPostAuthAction.type === 'wizard' && payload.role === 'customer') {
        setWizardCategoryId(pendingPostAuthAction.categoryId);
        setWizardOpen(true);
      } else if (pendingPostAuthAction.type === 'settings' && payload.role !== 'admin') {
        setSettingsInitialTab(pendingPostAuthAction.tab);
        setSettingsOpen(true);
      } else if (
        pendingPostAuthAction.type === 'customer_view' &&
        payload.role === 'customer'
      ) {
        setActiveRequestId(null);
        setCustomerSubView(pendingPostAuthAction.subView);
      }
      setPendingPostAuthAction(null);
    }

    if (
      resolvedUserId &&
      payload.role !== 'admin' &&
      (payload.role !== 'merchant' || Boolean(payload.shopName?.trim()))
    ) {
      void upsertSafeProfileInSupabase({
        userId: resolvedUserId,
        role: payload.role,
        displayName: payload.displayName,
        phone: payload.phone,
        email: payload.email,
        city: payload.city,
        district: cleanPayloadDistricts[0] || payload.district,
        districts: cleanPayloadDistricts,
        location: resolvedLocation,
        shopName: payload.shopName,
        categoryIds: payload.categoryId ? [payload.categoryId] : [],
        subCategoryIds: payload.subCategoryIds,
        commercialRecord: payload.commercialRecord,
      }).then((res) => {
        if (res.ok) refreshFromSupabase();
      });
    }
  };

  const handleCompleteMerchantOnboarding = (payload: {
    merchantId: string;
    avatar?: string;
    categoryIds: string[];
    subCategoryIds?: string[];
    shopName: string;
    city: string;
    district: string;
    districts?: string[];
    location?: MerchantMapLocation;
    referralCode?: string;
  }) => {
    const res = completeMerchantOnboardingInState(stateRef.current, {
      ...payload,
      phoneVerified: stateRef.current.session.phoneVerified ?? true,
    });
    if (res.error || !res.updatedMerchant) return;

    let finalState = res.nextState;
    let updated = res.updatedMerchant;

    if (payload.referralCode && !updated.referredByMerchantId) {
      const refRes = registerMerchantReferralInState(finalState, {
        invitedMerchant: updated,
        referralCode: payload.referralCode,
      });
      if (!refRes.error) {
        finalState = refRes.nextState;
        updated =
          finalState.merchants.find((m) => m.id === updated.id) ?? updated;
      }
    }

    // Ensure any pending referral entry displays the newly entered shopName
    if ((finalState.referrals ?? []).some((r) => r.invitedMerchantId === updated.id)) {
      finalState = {
        ...finalState,
        referrals: finalState.referrals.map((r) =>
          r.invitedMerchantId === updated.id
            ? { ...r, invitedShopName: updated.shopName }
            : r
        ),
      };
    }

    setState(finalState);
    saveMerchantOnboardingSnapshot({
      id: updated.id,
      phone: updated.phone || stateRef.current.session.phone,
      email: stateRef.current.session.email,
      shopName: updated.shopName,
      ownerName: updated.ownerName,
      city: updated.city,
      district: updated.district,
      districts: updated.districts,
      location: updated.location,
      categoryIds: updated.categoryIds,
      subCategoryIds: updated.subCategoryIds,
      avatar: updated.avatar,
      commercialRecord: updated.commercialRecord,
      onboardingCompleted: true,
    });

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void upsertSafeProfileInSupabase({
        userId: supabaseUserIdRef.current,
        role: 'merchant',
        displayName: updated.ownerName || stateRef.current.session.displayName,
        phone: updated.phone || stateRef.current.session.phone,
        email: stateRef.current.session.email,
        city: updated.city,
        district: updated.district,
        districts: updated.districts,
        location: updated.location,
        shopName: updated.shopName,
        categoryIds: updated.categoryIds,
        subCategoryIds: updated.subCategoryIds,
        commercialRecord: updated.commercialRecord,
      }).then((r) => {
        if (r.ok) {
          void updateMerchantSafeProfileInSupabase(updated.id, {
            avatar: updated.avatar,
            location: updated.location,
          });
          refreshFromSupabase();
        }
      });
    }
  };

  const handleRunAutoRefundSweep = () => {
    const { nextState, refundedCount } = sweepUnopened24hRefundsInState(stateRef.current);
    let count = refundedCount;
    let working = nextState;

    // Also close any legacy open unopened requests past 24h
    const nowMs = Date.now();
    for (const req of working.requests) {
      if (
        !req.openedByCustomer &&
        req.status === 'open' &&
        nowMs - Date.parse(req.createdAt) >= 24 * 3600 * 1000
      ) {
        const next = refundUnopenedRequestInState(working, req.id, { mode: 'auto_24h' });
        if (next !== working) {
          working = next;
          count += 1;
        }
      }
    }

    if (count > 0) {
      setState(working);
    }
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void refundExpiredRequestsViaRpc().then((res) => {
        if (res.ok) refreshFromSupabase();
      });
    }
    return count;
  };

  const handleDismissMerchantNotification = (notificationId: string) => {
    setState((prev) => dismissMerchantNotificationInState(prev, notificationId));
  };

  const handleRefundSingleRequest = (requestId: string, ticketId?: string): boolean => {
    const target = stateRef.current.requests.find((r) => r.id === requestId);
    if (!target || target.status === 'expired' || target.refundStatus === 'approved') {
      return false;
    }
    const nextCheck = refundUnopenedRequestInState(stateRef.current, requestId, {
      mode: 'admin_manual',
    });
    if (nextCheck === stateRef.current) {
      return false;
    }

    const replyText =
      'تمت الموافقة على استرداد نقاط الاعتماد وإرجاعها إلى رصيد التاجر (مع إبقاء 1 نقطة الدخول ثابتة).';
    setState((prev) => {
      let next = refundUnopenedRequestInState(prev, requestId, { mode: 'admin_manual' });
      if (ticketId) {
        next = resolveSupportTicketInState(next, ticketId, replyText);
      }
      return next;
    });
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void refundExpiredRequestsViaRpc(requestId).then((res) => {
        if (res.ok) refreshFromSupabase();
      });
      if (ticketId) {
        void resolveSupportTicketInSupabase(ticketId, replyText);
      }
    }
    return true;
  };

  const handleRejectRefundCase = (payload: {
    requestId?: string;
    ticketId?: string;
  }): boolean => {
    let changed = false;
    if (payload.requestId) {
      const target = stateRef.current.requests.find((r) => r.id === payload.requestId);
      if (
        target &&
        target.refundStatus !== 'rejected' &&
        target.refundStatus !== 'approved' &&
        (target.refundStatus === 'pending_review' ||
          (target.status === 'open' && !target.openedByCustomer) ||
          (target.status === 'awarded' && !target.customerInteractedAfterAward))
      ) {
        changed = true;
      }
    }
    if (payload.ticketId) {
      const ticket = stateRef.current.supportTickets.find((t) => t.id === payload.ticketId);
      if (ticket && ticket.status === 'open') {
        changed = true;
      }
    }
    if (!changed) return false;

    const replyText = 'تمت مراجعة الحالة الاستثنائية وإغلاقها وفق سياسة النقاط.';
    setState((prev) => {
      let next = prev;
      if (payload.requestId) {
        next = rejectRefundRequestInState(next, payload.requestId);
      }
      if (payload.ticketId) {
        next = resolveSupportTicketInState(next, payload.ticketId, replyText);
      }
      return next;
    });
    if (payload.ticketId && schemaReadyRef.current && supabaseUserIdRef.current) {
      void resolveSupportTicketInSupabase(payload.ticketId, replyText);
    }
    return true;
  };

  const handleLogoutToLoginPage = () => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
      } catch {
        // ignore
      }
    }
    void signOutSupabase();
    supabaseUserIdRef.current = null;
    setSupabaseUserId(null);
    setActiveRequestId(null);
    setCustomerSubView('home');
    setCustomerDrawerOpen(false);
    setWizardOpen(false);
    setSettingsOpen(false);
    setPendingPostAuthAction(null);
    setAuthPromptReason('');
    setAuthBanMessage('');
    setAuthScreenOpen(true);
    setState((prev) => {
      const cleaned = stripPreviewMockDataFromState(prev);
      return {
        ...cleaned,
        session: {
          ...cleaned.session,
          isAuthenticated: false,
          authProvider: undefined,
        },
      };
    });
  };

  // [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
  const handleEnterMerchantPreview = () => {
    if (!ENABLE_PREVIEW_LOGIN_MODE) return;
    supabaseUserIdRef.current = null;
    setSupabaseUserId(null);
    setActiveRequestId(null);
    setCustomerSubView('home');
    setCustomerDrawerOpen(false);
    setWizardOpen(false);
    setSettingsOpen(false);
    setAuthModalOpen(false);
    setAuthScreenOpen(false);
    setPendingPostAuthAction(null);
    setAuthPromptReason('');
    setAuthBanMessage('');
    setDismissedBannerIds([]);
    setState((prev) => buildMerchantPreviewAppState(prev));
  };

  // [TEMP PREVIEW MODE - DELETE BEFORE PRODUCTION]
  const handleEnterCustomerPreview = () => {
    if (!ENABLE_PREVIEW_LOGIN_MODE) return;
    supabaseUserIdRef.current = null;
    setSupabaseUserId(null);
    setActiveRequestId(null);
    setCustomerSubView('home');
    setCustomerDrawerOpen(false);
    setWizardOpen(false);
    setSettingsOpen(false);
    setAuthModalOpen(false);
    setAuthScreenOpen(false);
    setPendingPostAuthAction(null);
    setAuthPromptReason('');
    setAuthBanMessage('');
    setDismissedBannerIds([]);
    setState((prev) => buildCustomerPreviewAppState(prev));
  };

  const handleInstantDemoEnter = (role: Role) => {
    if (role !== 'admin') {
      setAuthPreferredRole(role);
      setAuthScreenOpen(true);
      return;
    }
    setState((rawPrev) => {
      const prev = stripPreviewMockDataFromState(rawPrev);
      return {
        ...prev,
        session: {
          ...prev.session,
          isAuthenticated: true,
          role: 'admin',
          displayName: prev.session.displayName || 'مدير منصة مناقصة',
        },
      };
    });
    setAuthScreenOpen(false);
    setAuthPromptReason('');
    setPendingPostAuthAction(null);
  };

  const handleDismissBanner = (bannerId: string) => {
    setDismissedBannerIds((prev) =>
      prev.includes(bannerId) ? prev : [...prev, bannerId]
    );
  };

  const handleCreateAdBanner = (ad: Omit<AdBanner, 'id' | 'createdAt'>) => {
    const newAd: AdBanner = {
      ...ad,
      id: `ad_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      adBanners: [newAd, ...prev.adBanners],
    }));
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void upsertAdBannerInSupabase(newAd);
    }
  };

  const handleUpdateAdBanner = (adId: string, partial: Partial<AdBanner>) => {
    setState((prev) => {
      const nextBanners = prev.adBanners.map((ad) =>
        ad.id === adId ? { ...ad, ...partial } : ad
      );
      const updated = nextBanners.find((ad) => ad.id === adId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void upsertAdBannerInSupabase(updated);
      }
      return { ...prev, adBanners: nextBanners };
    });
    setDismissedBannerIds((prev) => prev.filter((id) => id !== adId));
  };

  const handleDeleteAdBanner = (adId: string) => {
    setState((prev) => ({
      ...prev,
      adBanners: prev.adBanners.filter((ad) => ad.id !== adId),
    }));
    setDismissedBannerIds((prev) => prev.filter((id) => id !== adId));
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void deleteAdBannerInSupabase(adId);
    }
  };

  const handleToggleAdBanner = (adId: string) => {
    setState((prev) => {
      const next = toggleAdBannerActiveInState(prev, adId);
      const updated = next.adBanners.find((ad) => ad.id === adId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void upsertAdBannerInSupabase(updated);
      }
      return next;
    });
    setDismissedBannerIds((prev) => prev.filter((id) => id !== adId));
  };

  const handleCancelAdBanner = (adId: string) => {
    setState((prev) => {
      const next = cancelAdBannerInState(prev, adId);
      const updated = next.adBanners.find((ad) => ad.id === adId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void upsertAdBannerInSupabase(updated);
      }
      return next;
    });
    setDismissedBannerIds((prev) => prev.filter((id) => id !== adId));
  };

  const handleBanAccount = (payload: {
    role: 'customer' | 'merchant';
    accountId: string;
    displayName: string;
    phone?: string;
    email?: string;
    reason?: string;
  }) => {
    const currentSnapshot = stateRef.current;
    const { nextState, record } = banAccountInState(currentSnapshot, payload);
    saveBannedAccountsToStorage(nextState.bannedAccounts);

    const normBanPhone = normalizeAccountPhoneForBan(payload.phone);
    const curSession = currentSnapshot.session;
    const curPhone = normalizeAccountPhoneForBan(curSession.phone);
    const matchedActiveSession =
      curSession.isAuthenticated &&
      curSession.role !== 'admin' &&
      (curSession.activeCustomerId === payload.accountId ||
        curSession.activeMerchantId === payload.accountId ||
        (Boolean(normBanPhone) && Boolean(curPhone) && normBanPhone === curPhone) ||
        (Boolean(payload.email) &&
          Boolean(curSession.email) &&
          (payload.email ?? '').trim().toLowerCase() ===
            (curSession.email ?? '').trim().toLowerCase()));

    setState({
      ...nextState,
      session: matchedActiveSession
        ? {
            ...nextState.session,
            isAuthenticated: false,
          }
        : nextState.session,
    });

    if (matchedActiveSession) {
      void signOutSupabase();
      setSupabaseUserId(null);
      setActiveRequestId(null);
      setWizardOpen(false);
      setSettingsOpen(false);
      setAuthModalOpen(false);
      setAuthBanMessage(formatBannedAccountMessage(record));
      setAuthScreenOpen(true);
    }

    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      if (payload.role === 'merchant') {
        void adminAdjustMerchantViaRpc(payload.accountId, 0, false);
      }
      for (const ad of nextState.adBanners) {
        if (ad.merchantId === payload.accountId) {
          void upsertAdBannerInSupabase(ad);
        }
      }
    }
  };

  const handleUnbanAccount = (bannedId: string) => {
    setState((prev) => {
      const next = unbanAccountInState(prev, bannedId);
      saveBannedAccountsToStorage(next.bannedAccounts);
      return next;
    });
  };

  const handleOpenSettings = (tab?: string) => {
    if (!stateRef.current.session.isAuthenticated) {
      requireAuthForAction({
        role: 'customer',
        reason: 'سجّل دخولك أولاً للوصول إلى إعدادات حسابك.',
        pendingAction: { type: 'settings', tab },
      });
      return;
    }
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  };

  const handleToggleMerchantAvailability = (merchantId: string) => {
    setState((prev) => {
      const nextMerchants = prev.merchants.map((m) =>
        m.id === merchantId ? { ...m, isAvailable: !(m.isAvailable ?? true) } : m
      );
      const updated = nextMerchants.find((m) => m.id === merchantId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void updateMerchantSafeProfileInSupabase(merchantId, {
          isAvailable: updated.isAvailable,
        });
      }
      return { ...prev, merchants: nextMerchants };
    });
  };

  const handleUpdateCustomerProfile = (partial: {
    displayName: string;
    phone: string;
    email: string;
    city: string;
    district: string;
  }) => {
    setState((prev) => ({
      ...prev,
      session: {
        ...prev.session,
        ...partial,
      },
    }));
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void upsertSafeProfileInSupabase({
        userId: supabaseUserIdRef.current,
        role: stateRef.current.session.role,
        displayName: partial.displayName,
        phone: partial.phone,
        email: partial.email,
        city: partial.city,
        district: partial.district,
        notifications: stateRef.current.session.notifications,
      });
    }
  };

  const handleUpdateNotifications = (prefs: NotificationPreferences) => {
    setState((prev) => ({
      ...prev,
      session: {
        ...prev.session,
        notifications: prefs,
      },
    }));
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      const s = stateRef.current.session;
      void upsertSafeProfileInSupabase({
        userId: supabaseUserIdRef.current,
        role: s.role,
        displayName: s.displayName,
        phone: s.phone,
        email: s.email,
        city: s.city,
        district: s.district,
        notifications: prefs,
      });
    }
  };

  const handleUpdateMerchantProfile = (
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
  ) => {
    const normalizedPartial =
      partial.districts && partial.districts.length > 0
        ? {
            ...partial,
            districts: Array.from(
              new Set(partial.districts.map((d) => d.trim()).filter(Boolean))
            ),
            district: partial.district ?? partial.districts[0],
          }
        : partial;

    setState((prev) => {
      const nextMerchants = prev.merchants.map((m) =>
        m.id === merchantId ? { ...m, ...normalizedPartial } : m
      );
      const updated = nextMerchants.find((m) => m.id === merchantId);
      if (updated && updated.onboardingCompleted) {
        saveMerchantOnboardingSnapshot({
          id: updated.id,
          phone: updated.phone || prev.session.phone,
          email: prev.session.email,
          shopName: updated.shopName,
          ownerName: updated.ownerName,
          city: updated.city,
          district: updated.district,
          districts: updated.districts,
          location: updated.location,
          categoryIds: updated.categoryIds,
          subCategoryIds: updated.subCategoryIds,
          avatar: updated.avatar,
          commercialRecord: updated.commercialRecord,
          onboardingCompleted: true,
        });
      }
      return {
        ...prev,
        merchants: nextMerchants,
      };
    });
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void updateMerchantSafeProfileInSupabase(merchantId, normalizedPartial);
    }
  };

  const handleSubmitMerchantVerification = (
    merchantId: string,
    payload: {
      idDocumentImageUrl: string;
      selfieImageUrl: string;
      commercialRecord?: string;
      location?: MerchantMapLocation;
    }
  ): { error?: string } => {
    const res = submitMerchantVerificationInState(stateRef.current, {
      merchantId,
      ...payload,
    });
    if (res.error) {
      return { error: res.error };
    }
    setState(res.nextState);
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void updateMerchantSafeProfileInSupabase(merchantId, {
        verificationStatus: 'pending',
        idDocumentImageUrl: payload.idDocumentImageUrl,
        selfieImageUrl: payload.selfieImageUrl,
        commercialRecord: payload.commercialRecord,
        location: payload.location,
      });
    }
    return {};
  };

  const handleReviewMerchantVerification = (
    merchantId: string,
    approve: boolean,
    rejectionReason?: string
  ): { error?: string } => {
    const res = reviewMerchantVerificationInState(stateRef.current, {
      merchantId,
      approve,
      rejectionReason,
    });
    if (res.error) {
      return { error: res.error };
    }
    setState(res.nextState);
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void updateMerchantSafeProfileInSupabase(merchantId, {
        verificationStatus: approve ? 'verified' : 'rejected',
        verificationRejectionReason: approve ? '' : rejectionReason?.trim(),
      });
      void adminAdjustMerchantViaRpc(merchantId, 0, approve);
    }
    return {};
  };

  const handleDeleteTemplate = (merchantId: string, templateId: string) => {
    setState((prev) => {
      const nextMerchants = prev.merchants.map((m) =>
        m.id === merchantId
          ? {
              ...m,
              savedTemplates: m.savedTemplates.filter((t) => t.id !== templateId),
            }
          : m
      );
      const updated = nextMerchants.find((m) => m.id === merchantId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void updateMerchantSafeProfileInSupabase(merchantId, {
          savedTemplates: updated.savedTemplates,
        });
      }
      return { ...prev, merchants: nextMerchants };
    });
  };

  const handleSubmitTicket = (payload: {
    type: SupportTicketType;
    subject: string;
    message: string;
  }) => {
    const isMerchant = activeRole === 'merchant';
    setState((prev) => {
      const next = createSupportTicketInState(prev, {
        senderRole: isMerchant ? 'merchant' : 'customer',
        senderId: isMerchant
          ? activeMerchant?.id || prev.session.activeMerchantId || prev.session.activeCustomerId
          : supabaseUserIdRef.current || prev.session.activeCustomerId,
        senderName: isMerchant
          ? activeMerchant?.shopName || prev.session.displayName || 'تاجر مناقصة'
          : prev.session.displayName,
        senderPhone: isMerchant ? activeMerchant?.phone || prev.session.phone : prev.session.phone,
        city: isMerchant ? activeMerchant?.city || prev.session.city : prev.session.city,
        type: payload.type,
        subject: payload.subject,
        message: payload.message,
      });
      const createdTicket = next.supportTickets[0];
      if (schemaReadyRef.current && supabaseUserIdRef.current && createdTicket) {
        void createSupportTicketInSupabase(createdTicket);
      }
      return next;
    });
  };

  const handleResolveTicket = (ticketId: string, adminReply?: string) => {
    setState((prev) => resolveSupportTicketInState(prev, ticketId, adminReply));
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void resolveSupportTicketInSupabase(ticketId, adminReply);
    }
  };

  const handleSaveAdPricingTiers = (tiers: AdPricingTier[]) => {
    setState((prev) => ({
      ...prev,
      adPricingTiers: tiers,
    }));
    if (schemaReadyRef.current && supabaseUserIdRef.current) {
      void saveAdPricingTiersInSupabase(tiers);
    }
  };

  const handleBookMerchantAd = async (payload: {
    merchantId: string;
    tierId: string;
    transactionRef: string;
    receiptNote: string;
  }): Promise<{ error?: string }> => {
    const normalizedRef = payload.transactionRef.trim().toLowerCase();
    const hasLocalDuplicate = stateRef.current.merchantAdBookings.some(
      (b) => b.transactionRef.trim().toLowerCase() === normalizedRef
    );
    if (hasLocalDuplicate) {
      return {
        error: 'رقم الحوالة (Transaction Ref) مستخدم مسبقاً! يرجى التحقق وإدخال رقم عملية فريد.',
      };
    }

    const tier = stateRef.current.adPricingTiers.find((t) => t.id === payload.tierId);
    if (!tier) {
      return { error: 'الباقة الإعلانية المحددة غير متوفرة.' };
    }

    const nextState = createMerchantAdBookingInState(stateRef.current, {
      merchantId: payload.merchantId,
      tier,
      transactionRef: payload.transactionRef.trim(),
      receiptNote: payload.receiptNote,
    });
    const createdBooking = nextState.merchantAdBookings[0];

    if (schemaReadyRef.current && supabaseUserIdRef.current && createdBooking) {
      const res = await upsertMerchantAdBookingInSupabase(createdBooking);
      if (!res.ok && !res.schemaMissing) {
        return { error: res.error };
      }
    }

    setState(nextState);
    return {};
  };

  const handleConfirmMerchantAdPayment = (bookingId: string) => {
    setState((prev) => {
      const next = confirmMerchantAdPaymentInState(prev, bookingId);
      const updated = next.merchantAdBookings.find((b) => b.id === bookingId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void upsertMerchantAdBookingInSupabase(updated);
      }
      return next;
    });
  };

  const handleSubmitMerchantAdCreative = (
    bookingId: string,
    creative: {
      adTitle: string;
      adDescription: string;
      adImageDataUrl: string;
      adActionLabel?: string;
    }
  ) => {
    setState((prev) => {
      const next = submitMerchantAdCreativeInState(prev, bookingId, creative);
      const updated = next.merchantAdBookings.find((b) => b.id === bookingId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void upsertMerchantAdBookingInSupabase(updated);
      }
      return next;
    });
  };

  const handlePublishMerchantAd = (bookingId: string) => {
    setState((prev) => {
      const next = publishMerchantAdInState(prev, bookingId);
      const updatedBooking = next.merchantAdBookings.find((b) => b.id === bookingId);
      const liveBanner = updatedBooking?.liveBannerId
        ? next.adBanners.find((b) => b.id === updatedBooking.liveBannerId)
        : undefined;
      if (schemaReadyRef.current && supabaseUserIdRef.current) {
        if (updatedBooking) void upsertMerchantAdBookingInSupabase(updatedBooking);
        if (liveBanner) void upsertAdBannerInSupabase(liveBanner);
      }
      return next;
    });
  };

  const handleRejectMerchantAd = (bookingId: string) => {
    setState((prev) => {
      const next = rejectMerchantAdInState(prev, bookingId);
      const updated = next.merchantAdBookings.find((b) => b.id === bookingId);
      if (schemaReadyRef.current && supabaseUserIdRef.current && updated) {
        void upsertMerchantAdBookingInSupabase(updated);
      }
      return next;
    });
  };

  if (!state.session.isAuthenticated && authScreenOpen) {
    return (
      <AuthPage
        categories={state.categories}
        merchants={state.merchants}
        bannedAccounts={state.bannedAccounts}
        initialBanMessage={authBanMessage}
        referralEnabled={state.adminSettings.referralEnabled}
        initialRole={authPreferredRole}
        initialReferralCode={urlReferralCode}
        authPromptReason={authPromptReason}
        onBackToBrowse={() => {
          setAuthScreenOpen(false);
          setAuthPromptReason('');
          setAuthBanMessage('');
          setPendingPostAuthAction(null);
        }}
        onCompleteAuth={handleCompleteAuth}
        onInstantDemoEnter={handleInstantDemoEnter}
        onEnterMerchantPreview={
          ENABLE_PREVIEW_LOGIN_MODE ? handleEnterMerchantPreview : undefined
        }
        onEnterCustomerPreview={
          ENABLE_PREVIEW_LOGIN_MODE ? handleEnterCustomerPreview : undefined
        }
      />
    );
  }

  if (
    !isGuest &&
    activeRole === 'merchant' &&
    activeMerchant &&
    activeMerchant.onboardingCompleted === false
  ) {
    return (
      <MerchantOnboarding
        merchant={activeMerchant}
        merchants={state.merchants}
        referralEnabled={state.adminSettings.referralEnabled}
        initialReferralCode={urlReferralCode}
        categories={state.categories}
        onComplete={handleCompleteMerchantOnboarding}
        onLogout={handleLogoutToLoginPage}
      />
    );
  }

  const roleGradientClass =
    activeRole === 'merchant'
      ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/40 to-[#F8FAFC]'
      : activeRole === 'admin'
        ? 'bg-gradient-to-br from-[#EEF2FF] via-[#F1F5F9] to-[#F8FAFC]'
        : 'bg-gradient-to-br from-[#F0F9FF] via-[#F0FDF4] to-[#F8FAFC]';

  const roleDisplayLabel = isGuest
    ? 'التصفح الحر'
    : activeRole === 'merchant'
      ? 'واجهة التاجر'
      : activeRole === 'admin'
        ? 'لوحة الإدارة'
        : 'واجهة الزبون';

  return (
    <div
      data-role-theme={activeRole}
      className={`min-h-screen overflow-x-hidden pb-20 text-slate-900 transition-colors duration-300 md:pb-8 ${roleGradientClass}`}
    >
      {/* Clean Consistent Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 shadow-xs backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
          {/* Top-Right Cluster (Start in RTL): Customer Hamburger Menu / Merchant Settings + Brand Wordmark */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {activeRole === 'customer' && (
              <button
                type="button"
                onClick={() => setCustomerDrawerOpen(true)}
                aria-label="القائمة الجانبية"
                aria-expanded={customerDrawerOpen}
                data-testid="customer-menu-btn"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-800 transition-colors hover:border-emerald-400 hover:bg-emerald-50/70 hover:text-emerald-800"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}

            {!isGuest && activeRole === 'merchant' && (
              <button
                type="button"
                onClick={() => handleOpenSettings()}
                aria-label="الإعدادات"
                data-testid="top-settings-gear"
                className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 whitespace-nowrap"
              >
                <Settings className="h-4 w-4 text-slate-700" />
                <span>الإعدادات</span>
                {merchantHasAdActionRequired && (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-600"
                  />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveRequestId(null);
                setCustomerSubView('home');
                if (!isGuest && activeRole === 'admin') {
                  handleSwitchRole('customer');
                }
              }}
              className="flex items-baseline gap-2 text-right whitespace-nowrap shrink-0"
            >
              <span className="text-xl font-extrabold tracking-tight text-slate-900">مناقصة</span>
              <span className="hidden text-xs font-semibold text-slate-500 sm:inline">
                · {roleDisplayLabel}
              </span>
            </button>
          </div>

          {/* Center: Demo Role Switcher */}
          <nav
            aria-label="تبديل واجهة العرض"
            className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 md:flex"
          >
            <button
              type="button"
              onClick={() => handleSwitchRole('customer')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                activeRole === 'customer'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              واجهة الزبون
            </button>
            <button
              type="button"
              onClick={() => handleSwitchRole('merchant')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                activeRole === 'merchant'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>واجهة التاجر</span>
              {!isGuest &&
                Boolean(activeMerchant) &&
                (() => {
                  const count = visibleMarketplaceRequests.filter(
                    (r) =>
                      r.status === 'open' &&
                      r.isDirectAdRequest &&
                      r.targetMerchantId === activeMerchant!.id &&
                      !visibleMarketplaceQuotes.some(
                        (q) => q.requestId === r.id && q.merchantId === activeMerchant!.id
                      )
                  ).length;
                  return count > 0 ? (
                    <span
                      data-testid="merchant-nav-ad-badge"
                      className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 font-mono-tabular text-[10px] font-extrabold text-white"
                    >
                      {count}
                    </span>
                  ) : null;
                })()}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchRole('admin')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                activeRole === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              لوحة الإدارة
            </button>
          </nav>

          {/* Top-Left Cluster (End in RTL): Active Account / Guest Login CTA */}
          <div className="flex items-center gap-2 shrink-0">
            {isGuest ? (
              <button
                type="button"
                data-testid="guest-login-cta"
                onClick={() =>
                  requireAuthForAction({
                    role: 'customer',
                    reason:
                      'سجّل دخولك أو أنشئ حسابك مجاناً لطلب التسعيرات أو الانضمام كتاجر.',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>تسجيل الدخول / إنشاء حساب</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="max-w-[100px] truncate sm:max-w-none">
                    {activeRole === 'merchant'
                      ? activeMerchant?.ownerName || state.session.displayName || 'التاجر'
                      : state.session.displayName || 'حسابي'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleLogoutToLoginPage}
                  aria-label="صفحة تسجيل الدخول"
                  title="صفحة تسجيل الدخول / خروج"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">خروج</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Spacious Centered Main Workspace */}
      <main
        className={`mx-auto px-4 py-6 sm:px-6 ${
          activeRole === 'admin' ? 'max-w-7xl' : 'max-w-5xl'
        }`}
      >
        {(isGuest || activeRole === 'customer') && (
          <CustomerFlow
            isGuest={isGuest}
            onRequireAuth={requireAuthForAction}
            subView={customerSubView}
            onChangeSubView={setCustomerSubView}
            requests={visibleMarketplaceRequests}
            quotes={visibleMarketplaceQuotes}
            messages={state.messages}
            categories={state.categories}
            merchants={state.merchants
              .filter((m) => !m.banned)
              .map((m) => ({
                id: m.id,
                shopName: m.shopName,
                verified: m.verified,
                city: m.city,
                categoryIds: m.categoryIds,
              }))}
            customerId={state.session.activeCustomerId}
            customerName={state.session.displayName}
            customerPhone={state.session.phone}
            defaultCity={state.session.city}
            defaultDistrict={state.session.district}
            adminSettings={state.adminSettings}
            adBanners={state.adBanners}
            dismissedBannerIds={dismissedBannerIds}
            onDismissBanner={handleDismissBanner}
            activeRequestId={activeRequestId}
            onSelectRequest={setActiveRequestId}
            onOpenWizard={handleOpenWizard}
            onCreateDirectAdRequest={handleCreateDirectAdRequest}
            onSendMessage={(reqId, qId, text) =>
              handleSendMessage(reqId, qId, text, 'customer')
            }
            onAcceptOffer={handleAcceptOffer}
            onMarkPostAwardInteraction={handleMarkCustomerPostAwardInteraction}
            onSubmitReview={handleSubmitReview}
          />
        )}

        {!isGuest && activeRole === 'merchant' && (
          activeMerchant ? (
            <MerchantFlow
              merchant={activeMerchant}
              requests={visibleMarketplaceRequests}
              quotes={visibleMarketplaceQuotes}
              messages={state.messages}
              categories={state.categories}
              adminSettings={state.adminSettings}
              adBanners={state.adBanners}
              merchantNotifications={state.merchantNotifications}
              dismissedBannerIds={dismissedBannerIds}
              onDismissBanner={handleDismissBanner}
              onDismissMerchantNotification={handleDismissMerchantNotification}
              onOpenSettingsTab={(tab) => handleOpenSettings(tab)}
              onToggleAvailability={handleToggleMerchantAvailability}
              onSubmitQuote={handleSubmitQuote}
              onSaveTemplate={handleSaveTemplate}
              onSendMessage={(reqId, qId, text, role, name) =>
                handleSendMessage(reqId, qId, text, role, name)
              }
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <h2 className="text-base font-bold text-slate-900">
                لا يوجد ملف تاجر مفعّل لهذا الحساب بعد
              </h2>
              <p className="mt-1.5 text-xs text-slate-500">
                سجّل الدخول أو أنشئ حساب تاجر / ورشة جديداً لتحديد تخصصاتك وموقعك والبدء باستلام الطلبات.
              </p>
              <button
                type="button"
                onClick={() =>
                  requireAuthForAction({
                    role: 'merchant',
                    reason: 'أكمل تسجيل حساب التاجر أو الورشة للوصول إلى لوحة التاجر.',
                  })
                }
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <span>إنشاء / تسجيل حساب تاجر</span>
              </button>
            </div>
          )
        )}

        {!isGuest && activeRole === 'admin' && (
          <AdminFlow
            requests={state.requests}
            quotes={state.quotes}
            merchants={state.merchants}
            bannedAccounts={state.bannedAccounts}
            pointPackages={state.pointPackages}
            topUpRequests={state.topUpRequests}
            paymentTransactions={state.paymentTransactions}
            flaggedAlerts={state.flaggedAlerts}
            categories={state.categories}
            adminSettings={state.adminSettings}
            adBanners={state.adBanners}
            supportTickets={state.supportTickets}
            referrals={state.referrals}
            onBanAccount={handleBanAccount}
            onUnbanAccount={handleUnbanAccount}
            onUpdateSettings={(partial: Partial<AdminSettings>) => {
              setState((prev) => {
                const nextSettings = { ...prev.adminSettings, ...partial };
                if (schemaReadyRef.current && supabaseUserIdRef.current) {
                  void updateAppSettingsInSupabase(nextSettings);
                }
                return {
                  ...prev,
                  adminSettings: nextSettings,
                };
              });
            }}
            onSavePointPackages={(packages: PointPackage[]) => {
              setState((prev) => savePointPackagesInState(prev, packages));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void savePointPackagesInSupabase(packages);
              }
            }}
            onProcessTopUp={(topUpId, approve) => {
              setState((prev) => approveTopUpInState(prev, topUpId, approve));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void processTopUpViaRpc(topUpId, approve).then((res) => {
                  if (res.ok) refreshFromSupabase();
                });
              }
            }}
            onProcessPaymentTransaction={(txId, approve) => {
              setState((prev) => processPaymentTransactionInState(prev, txId, approve));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void processPaymentTransactionViaRpc(txId, approve).then((res) => {
                  if (res.ok) refreshFromSupabase();
                });
              }
            }}
            onToggleMerchantVerified={(merchantId, verified) => {
              setState((prev) => verifyMerchantInState(prev, merchantId, verified));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void adminAdjustMerchantViaRpc(merchantId, 0, verified);
              }
            }}
            onReviewMerchantVerification={handleReviewMerchantVerification}
            onAdjustMerchantPoints={(merchantId, delta) => {
              setState((prev) => ({
                ...prev,
                merchants: prev.merchants.map((m) =>
                  m.id === merchantId
                    ? { ...m, pointsBalance: Math.max(0, m.pointsBalance + delta) }
                    : m
                ),
                walletLedger: [
                  {
                    id: `led_adm_${Date.now()}`,
                    merchantId,
                    type: 'admin_adjust',
                    amount: delta,
                    description: 'تعديل رصيد النقاط من لوحة الإدارة',
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.walletLedger,
                ],
              }));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void adminAdjustMerchantViaRpc(merchantId, delta);
              }
            }}
            onResolveFlag={(flagId, status) => {
              setState((prev) => ({
                ...prev,
                flaggedAlerts: prev.flaggedAlerts.map((f) =>
                  f.id === flagId ? { ...f, status } : f
                ),
              }));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void supabase.from('flagged_alerts').update({ status }).eq('id', flagId);
              }
            }}
            onSaveCategory={(category: CategoryConfig) => {
              setState((prev) => saveCategoryInState(prev, category));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void saveCategoryInSupabase(category);
              }
            }}
            onSetCategoryAvailability={(
              categoryId: string,
              availabilityStatus: CategoryAvailabilityStatus
            ) => {
              setState((prev) =>
                setCategoryAvailabilityInState(prev, categoryId, availabilityStatus)
              );
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void setCategoryAvailabilityInSupabase(categoryId, availabilityStatus);
              }
            }}
            onSetSubCategoryAvailability={(
              categoryId: string,
              subCategoryId: string,
              availabilityStatus: CategoryAvailabilityStatus
            ) => {
              let updatedCategory: CategoryConfig | undefined;
              setState((prev) => {
                const next = setSubCategoryAvailabilityInState(
                  prev,
                  categoryId,
                  subCategoryId,
                  availabilityStatus
                );
                updatedCategory = next.categories.find((c) => c.id === categoryId);
                return next;
              });
              if (schemaReadyRef.current && supabaseUserIdRef.current && updatedCategory) {
                void saveCategoryInSupabase(updatedCategory);
              }
            }}
            onToggleCategoryActive={(categoryId: string) => {
              const target = stateRef.current.categories.find((c) => c.id === categoryId);
              const nextActive = target ? !(target.active !== false) : true;
              setState((prev) => toggleCategoryActiveInState(prev, categoryId));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void toggleCategoryInSupabase(categoryId, nextActive);
              }
            }}
            onDeleteCategory={(categoryId: string) => {
              setState((prev) => deleteCategoryInState(prev, categoryId));
              if (schemaReadyRef.current && supabaseUserIdRef.current) {
                void deleteCategoryInSupabase(categoryId);
              }
            }}
            onRunAutoRefundSweep={handleRunAutoRefundSweep}
            onRefundSingleRequest={handleRefundSingleRequest}
            onRejectRefundCase={handleRejectRefundCase}
            onCreateAdBanner={handleCreateAdBanner}
            onUpdateAdBanner={handleUpdateAdBanner}
            onDeleteAdBanner={handleDeleteAdBanner}
            onToggleAdBanner={handleToggleAdBanner}
            onCancelAdBanner={handleCancelAdBanner}
            onResolveTicket={handleResolveTicket}
            adPricingTiers={state.adPricingTiers}
            merchantAdBookings={state.merchantAdBookings}
            onSaveAdPricingTiers={handleSaveAdPricingTiers}
            onConfirmMerchantAdPayment={handleConfirmMerchantAdPayment}
            onPublishMerchantAd={handlePublishMerchantAd}
            onRejectMerchantAd={handleRejectMerchantAd}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="التنقل السفلي للموبايل"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white px-2 py-2 md:hidden"
      >
        <button
          type="button"
          onClick={() => {
            handleSwitchRole('customer');
            setActiveRequestId(null);
            setCustomerSubView('home');
          }}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            activeRole === 'customer' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <User className="h-4 w-4" />
          <span>الزبون</span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchRole('merchant')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            activeRole === 'merchant' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <Store className="h-4 w-4" />
          <span>التاجر</span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchRole('admin')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            activeRole === 'admin' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>الإدارة</span>
        </button>

        {activeRole === 'merchant' && !isGuest && (
          <button
            type="button"
            onClick={() => handleOpenSettings()}
            className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold text-slate-600"
          >
            <Settings className="h-4 w-4" />
            <span>الإعدادات</span>
          </button>
        )}
      </nav>

      {/* Customer Right-Side Slide-Over Drawer */}
      <CustomerNavDrawer
        isOpen={activeRole === 'customer' && customerDrawerOpen}
        onClose={() => setCustomerDrawerOpen(false)}
        isGuest={isGuest}
        displayName={state.session.displayName}
        city={state.session.city}
        district={state.session.district}
        activeSubView={customerSubView}
        openRequestsCount={
          visibleMarketplaceRequests.filter((r) => r.status === 'open').length
        }
        messagesCount={visibleMarketplaceQuotes.length}
        historyCount={
          visibleMarketplaceRequests.filter(
            (r) => r.status === 'awarded' || r.status === 'expired'
          ).length
        }
        onOpenSettingsTab={(tab) => handleOpenSettings(tab)}
        onSelectSubView={handleSelectCustomerSubViewFromDrawer}
      />

      {/* Modals */}
      <RequestWizardModal
        isOpen={wizardOpen}
        initialCategoryId={wizardCategoryId}
        categories={state.categories}
        adminSettings={state.adminSettings}
        customerId={state.session.activeCustomerId}
        customerName={state.session.displayName}
        customerPhone={state.session.phone}
        defaultCity={state.session.city}
        defaultDistrict={state.session.district}
        openRequestsCount={
          visibleMarketplaceRequests.filter(
            (r) => r.customerId === state.session.activeCustomerId && r.status === 'open'
          ).length
        }
        onClose={() => {
          setWizardOpen(false);
          setWizardCategoryId(undefined);
        }}
        onCreateRequest={handleCreateRequest}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        categories={state.categories}
        merchants={state.merchants}
        bannedAccounts={state.bannedAccounts}
        referralEnabled={state.adminSettings.referralEnabled}
        initialRole={activeRole}
        initialReferralCode={urlReferralCode}
        onCompleteAuth={handleCompleteAuth}
        onEnterMerchantPreview={
          ENABLE_PREVIEW_LOGIN_MODE ? handleEnterMerchantPreview : undefined
        }
        onEnterCustomerPreview={
          ENABLE_PREVIEW_LOGIN_MODE ? handleEnterCustomerPreview : undefined
        }
      />

      {activeRole !== 'admin' && (
        <SettingsHubModal
          isOpen={settingsOpen}
          role={activeRole}
          initialTab={settingsInitialTab}
          onClose={() => setSettingsOpen(false)}
          categories={state.categories}
          supportTickets={state.supportTickets}
          onSubmitTicket={handleSubmitTicket}
          session={state.session}
          onUpdateCustomerProfile={handleUpdateCustomerProfile}
          onUpdateNotifications={handleUpdateNotifications}
          merchant={activeMerchant}
          allMerchants={state.merchants}
          pointPackages={state.pointPackages}
          topUpRequests={state.topUpRequests}
          walletLedger={state.walletLedger}
          referrals={state.referrals}
          adminSettings={state.adminSettings}
          onSwitchMerchant={(merchantId) =>
            setState((prev) => ({
              ...prev,
              session: { ...prev.session, activeMerchantId: merchantId },
            }))
          }
          onUpdateMerchantProfile={handleUpdateMerchantProfile}
          onSubmitVerification={handleSubmitMerchantVerification}
          onUpdateWeeklyCap={(merchantId, cap) => {
            setState((prev) => ({
              ...prev,
              merchants: prev.merchants.map((m) =>
                m.id === merchantId ? { ...m, weeklyPointsCap: cap } : m
              ),
            }));
            if (schemaReadyRef.current && supabaseUserIdRef.current) {
              void updateMerchantSafeProfileInSupabase(merchantId, {
                weeklyPointsCap: cap,
              });
            }
          }}
          onSubmitTopUp={handleSubmitTopUp}
          onSaveTemplate={handleSaveTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          adBanners={state.adBanners}
          adPricingTiers={state.adPricingTiers}
          merchantAdBookings={state.merchantAdBookings}
          onBookMerchantAd={handleBookMerchantAd}
          onSubmitMerchantAdCreative={handleSubmitMerchantAdCreative}
        />
      )}
    </div>
  );
}

export default App;
