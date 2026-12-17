export type Role = 'customer' | 'merchant' | 'admin';

export type RequestTier = 'tier1' | 'tier2' | 'tier3';

export type Currency = 'SYP' | 'USD';

export type RequestStatus = 'open' | 'awarded' | 'expired';

export type QuoteStatus = 'pending' | 'accepted' | 'rejected';

export type TopUpStatus = 'pending' | 'approved' | 'rejected';

export type FlagSeverity = 'low' | 'medium' | 'high';

export type CategoryAvailabilityStatus = 'active' | 'preparing_for_customer' | 'hidden';

export interface SubCategoryConfig {
  id: string;
  name: string;
  active?: boolean;
  availabilityStatus?: CategoryAvailabilityStatus;
  defaultPointCost?: number;
}

export interface GuidedQuestion {
  id: string;
  label: string;
  options: string[];
}

export interface CategoryConfig {
  id: string;
  name: string;
  description: string;
  iconName: string;
  imageUrl?: string;
  defaultTier: RequestTier;
  defaultPointCost?: number;
  requireVerifiedMerchant?: boolean;
  active?: boolean;
  availabilityStatus?: CategoryAvailabilityStatus;
  subCategories?: SubCategoryConfig[];
  questions: GuidedQuestion[];
}

export interface RequestAnswer {
  questionId: string;
  questionLabel: string;
  answer: string;
}

export interface ChatMessage {
  id: string;
  requestId: string;
  quoteId: string;
  senderRole: 'customer' | 'merchant';
  senderName: string;
  originalText: string;
  text: string;
  wasMasked: boolean;
  createdAt: string;
}

export interface Quote {
  id: string;
  requestId: string;
  merchantId: string;
  merchantName: string;
  merchantAvatar: string;
  merchantVerified: boolean;
  merchantRating: number;
  merchantDealsCount: number;
  merchantPhone: string;
  merchantLocation: string;
  price: number;
  currency: Currency;
  deliveryHours: number;
  deliveryLabel: string;
  warranty: string;
  notes: string;
  pointsSpent: number;
  entryPointsSpent?: number;
  awardPointsCost?: number;
  awardPointsSpent?: number;
  imageUrls?: string[];
  status: QuoteStatus;
  createdAt: string;
}

export interface MarketplaceRequest {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  categoryId: string;
  categoryName: string;
  subCategoryId?: string;
  subCategoryName?: string;
  city: string;
  district: string;
  title: string;
  notes: string;
  answers: RequestAnswer[];
  tier: RequestTier;
  durationHours: 2 | 12 | 24;
  maxBids: number;
  status: RequestStatus;
  openedByCustomer: boolean;
  refundStatus?: 'pending_review' | 'approved' | 'rejected';
  awardedQuoteId?: string;
  awardedAt?: string;
  customerInteractedAfterAward?: boolean;
  refundReason?: string;
  refundRequestedAt?: string;
  refundRequestedByMerchantId?: string;
  customerRating?: number;
  customerReview?: string;
  imageUrls?: string[];
  attachmentsCount: number;
  voiceNoteUrl?: string;
  voiceNoteDurationSec?: number;
  workScope?: 'materials_and_labor' | 'labor_only' | 'site_inspection';
  workScopeLabel?: string;
  transportRoute?: {
    originCity: string;
    originDistrict: string;
    destinationCity: string;
    destinationDistrict: string;
  };
  isUrgent?: boolean;
  isDirectAdRequest?: boolean;
  targetMerchantId?: string;
  targetMerchantName?: string;
  sourceAdId?: string;
  sourceAdTitle?: string;
  createdAt: string;
  expiresAt: string;
}

export interface QuoteTemplate {
  id: string;
  title: string;
  warranty: string;
  deliveryHours: number;
  deliveryLabel: string;
  notes: string;
}

export interface WalletLedgerEntry {
  id: string;
  merchantId: string;
  type: 'topup' | 'spend' | 'refund' | 'admin_adjust' | 'referral_bonus';
  amount: number;
  description: string;
  createdAt: string;
}

export type ReferralStatus =
  | 'pending_activation'
  | 'activated_and_topped_up'
  | 'completed_rewarded';

export interface MerchantReferral {
  id: string;
  inviterMerchantId: string;
  inviterCode: string;
  invitedMerchantId: string;
  invitedShopName: string;
  invitedPhone: string;
  status: ReferralStatus;
  adminApproved: boolean;
  hasApprovedTopUp: boolean;
  rewardPoints: number;
  createdAt: string;
  completedAt?: string;
}

export interface MerchantNotification {
  id: string;
  merchantId: string;
  requestId: string;
  type: 'auto_refund_24h' | 'manual_refund_approved' | 'manual_refund_rejected';
  title: string;
  message: string;
  refundedPoints: number;
  read: boolean;
  createdAt: string;
}

export interface MerchantMapLocation {
  lat: number;
  lng: number;
  addressNote?: string;
}

export interface Merchant {
  id: string;
  shopName: string;
  ownerName: string;
  phone: string;
  city: string;
  district: string;
  districts?: string[];
  location?: MerchantMapLocation;
  categoryIds: string[];
  subCategoryIds?: string[];
  verified: boolean;
  verificationStatus: 'verified' | 'pending' | 'rejected' | 'unverified';
  commercialRecord: string;
  idDocumentImageUrl?: string;
  selfieImageUrl?: string;
  verificationSubmittedAt?: string;
  verificationReviewedAt?: string;
  verificationRejectionReason?: string;
  rating: number;
  completedDeals: number;
  winRatePercent: number;
  pointsBalance: number;
  weeklyPointsCap: number;
  weeklyPointsSpent: number;
  isAvailable?: boolean;
  onboardingCompleted?: boolean;
  phoneVerified?: boolean;
  banned?: boolean;
  bannedReason?: string;
  bannedAt?: string;
  referralCode?: string;
  referredByMerchantId?: string;
  referredByCode?: string;
  avatar: string;
  savedTemplates: QuoteTemplate[];
}

export interface BannedAccount {
  id: string;
  role: 'customer' | 'merchant';
  accountId: string;
  displayName: string;
  phone: string;
  email?: string;
  reason: string;
  bannedAt: string;
}

export interface PointPackage {
  id: string;
  name: string;
  points: number;
  priceUsd: number;
  priceSyp: number;
  primaryCurrency?: Currency;
  active?: boolean;
  perks: string;
  grantsVerifiedBadge?: boolean;
  priorityAlerts?: boolean;
}

export interface TopUpRequest {
  id: string;
  merchantId: string;
  merchantName: string;
  packageId: string;
  packageName: string;
  points: number;
  amountUsd: number;
  amountSyp: number;
  currency?: Currency;
  transactionRef: string;
  receiptNote?: string;
  receiptImageUrl?: string;
  status: TopUpStatus;
  createdAt: string;
}

export type PaymentProvider = 'shamcash';

export type PaymentTransactionStatus = 'pending' | 'completed' | 'failed' | 'rejected';

export type PaymentVerificationMode = 'manual' | 'api';

export interface PaymentTransaction {
  id: string;
  merchantId: string;
  packageId: string;
  pointsAmount: number;
  amount: number;
  provider: PaymentProvider;
  providerTransactionId: string;
  status: PaymentTransactionStatus;
  rawResponse: Record<string, unknown>;
  createdAt: string;
  merchantName?: string;
  packageName?: string;
}

export interface FlaggedAlert {
  id: string;
  type: 'anti_bypass' | 'fake_bid' | 'anomaly';
  severity: FlagSeverity;
  actorName: string;
  actorRole: 'customer' | 'merchant';
  requestId: string;
  snippet: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface AdminPerformanceTargets {
  monthlyRequests: number;
  activeMerchants: number;
  pointsRevenueUsd: number;
}

export interface AdminSettings {
  shamCashEnabled: boolean;
  shamCashWalletId: string;
  shamCashDisabledMessage: string;
  shamCashCustomQrDataUrl?: string;
  aiFeaturesEnabled: boolean;
  paidMerchantAdsEnabled: boolean;
  maxBidsPerRequest: number;
  maxOpenRequestsPerCustomer: number;
  tierCosts: Record<RequestTier, number>;
  requireVerifiedForTier3: boolean;
  exchangeRateSypPerUsd: number;
  paymentVerificationMode: PaymentVerificationMode;
  shamCashApiMerchantCode?: string;
  referralEnabled?: boolean;
  referralRewardPoints?: number;
  voiceNotesEnabled?: boolean;
  maxVoiceNoteSeconds?: number;
  performanceTargets?: AdminPerformanceTargets;
}

export type AdTargetAudience = 'customers' | 'merchants' | 'all';

export type AdBannerPlacement = 'top_strip' | 'hero' | 'both';

export type AdMediaType = 'image' | 'video';

export interface AdBanner {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  mediaType?: AdMediaType;
  videoUrl?: string;
  targetAudience: AdTargetAudience;
  placement?: AdBannerPlacement;
  merchantId?: string;
  merchantName?: string;
  active: boolean;
  cancelled?: boolean;
  actionLabel?: string;
  createdAt: string;
  expiresAt?: string;
  merchantAdId?: string;
}

export interface AdPricingTier {
  id: string;
  name: string;
  durationDays: number;
  priceAmount: number;
  currency: Currency;
  targetAudience: AdTargetAudience;
  active: boolean;
}

export type MerchantAdStatus =
  | 'pending_payment'
  | 'awaiting_creative'
  | 'pending_review'
  | 'live'
  | 'expired'
  | 'rejected';

export interface MerchantAdBooking {
  id: string;
  merchantId: string;
  merchantName: string;
  merchantPhone: string;
  tierId: string;
  tierName: string;
  durationDays: number;
  priceAmount: number;
  currency: Currency;
  targetAudience: AdTargetAudience;
  transactionRef: string;
  receiptNote?: string;
  status: MerchantAdStatus;
  adTitle?: string;
  adDescription?: string;
  adImageDataUrl?: string;
  adActionLabel?: string;
  merchantNotified?: boolean;
  liveBannerId?: string;
  createdAt: string;
  paidConfirmedAt?: string;
  publishedAt?: string;
  expiresAt?: string;
}

export type SupportTicketType = 'complaint' | 'suggestion' | 'inquiry';

export type SupportTicketStatus = 'open' | 'resolved';

export interface SupportTicket {
  id: string;
  senderRole: 'customer' | 'merchant';
  senderId: string;
  senderName: string;
  senderPhone: string;
  city: string;
  type: SupportTicketType;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface NotificationPreferences {
  newQuotes: boolean;
  chatMessages: boolean;
  promos: boolean;
}

export interface AuthSession {
  isAuthenticated: boolean;
  role: Role;
  phone: string;
  email?: string;
  displayName: string;
  city: string;
  district: string;
  activeMerchantId: string;
  activeCustomerId: string;
  onboardingCompleted: boolean;
  phoneVerified?: boolean;
  authProvider?: 'phone' | 'email' | 'google' | 'apple' | 'demo';
  notifications?: NotificationPreferences;
}

export interface AppState {
  categories: CategoryConfig[];
  requests: MarketplaceRequest[];
  quotes: Quote[];
  messages: ChatMessage[];
  merchants: Merchant[];
  bannedAccounts: BannedAccount[];
  pointPackages: PointPackage[];
  topUpRequests: TopUpRequest[];
  paymentTransactions: PaymentTransaction[];
  walletLedger: WalletLedgerEntry[];
  flaggedAlerts: FlaggedAlert[];
  adBanners: AdBanner[];
  adPricingTiers: AdPricingTier[];
  merchantAdBookings: MerchantAdBooking[];
  supportTickets: SupportTicket[];
  merchantNotifications: MerchantNotification[];
  referrals: MerchantReferral[];
  adminSettings: AdminSettings;
  session: AuthSession;
}
