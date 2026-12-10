-- ============================================================================
-- مناقصة (Munaqasa) — Complete Supabase PostgreSQL Schema, RLS, RPCs, Storage & Seed
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. CORE TABLES
-- ----------------------------------------------------------------------------

-- App Settings (singleton row: id = 'default')
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  sham_cash_enabled boolean NOT NULL DEFAULT true,
  sham_cash_wallet_id text NOT NULL DEFAULT 'SHAM-963-0944812055',
  sham_cash_disabled_message text NOT NULL DEFAULT 'خدمة الشحن التلقائي عبر QR شام كاش متوقفة مؤقتاً، يرجى التواصل مع الدعم الفني لشحن رصيدك',
  sham_cash_custom_qr_url text,
  ai_features_enabled boolean NOT NULL DEFAULT true,
  paid_merchant_ads_enabled boolean NOT NULL DEFAULT true,
  max_bids_per_request integer NOT NULL DEFAULT 5 CHECK (max_bids_per_request BETWEEN 2 AND 20),
  tier1_cost integer NOT NULL DEFAULT 8 CHECK (tier1_cost >= 1),
  tier2_cost integer NOT NULL DEFAULT 18 CHECK (tier2_cost >= 1),
  tier3_cost integer NOT NULL DEFAULT 35 CHECK (tier3_cost >= 1),
  require_verified_for_tier3 boolean NOT NULL DEFAULT true,
  exchange_rate_syp_per_usd integer NOT NULL DEFAULT 14000 CHECK (exchange_rate_syp_per_usd >= 1),
  payment_verification_mode text NOT NULL DEFAULT 'manual' CHECK (payment_verification_mode IN ('manual', 'api')),
  sham_cash_api_merchant_code text,
  performance_targets jsonb NOT NULL DEFAULT '{"monthlyRequests":8,"activeMerchants":4,"pointsRevenueUsd":50}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Idempotent column upgrades for existing installations
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS payment_verification_mode text NOT NULL DEFAULT 'manual';
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS sham_cash_api_merchant_code text;
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS performance_targets jsonb NOT NULL DEFAULT '{"monthlyRequests":8,"activeMerchants":4,"pointsRevenueUsd":50}'::jsonb;
DO $$
BEGIN
  ALTER TABLE public.app_settings
    ADD CONSTRAINT app_settings_payment_verification_mode_check
    CHECK (payment_verification_mode IN ('manual', 'api'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- User & Merchant Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id text PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'merchant', 'admin')),
  display_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text,
  city text NOT NULL DEFAULT 'دمشق',
  district text NOT NULL DEFAULT 'المزة',
  shop_name text,
  owner_name text,
  category_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_verified boolean NOT NULL DEFAULT false,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('verified', 'pending', 'unverified')),
  commercial_record text,
  rating numeric(3,2) NOT NULL DEFAULT 5.0,
  completed_deals integer NOT NULL DEFAULT 0 CHECK (completed_deals >= 0),
  win_rate_percent integer NOT NULL DEFAULT 0 CHECK (win_rate_percent BETWEEN 0 AND 100),
  points_balance integer NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  weekly_points_cap integer NOT NULL DEFAULT 150 CHECK (weekly_points_cap >= 0),
  weekly_points_spent integer NOT NULL DEFAULT 0 CHECK (weekly_points_spent >= 0),
  is_available boolean NOT NULL DEFAULT true,
  avatar_url text,
  saved_templates jsonb NOT NULL DEFAULT '[]'::jsonb,
  notifications jsonb NOT NULL DEFAULT '{"newQuotes":true,"chatMessages":true,"promos":true}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Dynamic Service Categories & Smart Questions
CREATE TABLE IF NOT EXISTS public.categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon_name text NOT NULL DEFAULT 'Wrench',
  default_tier text NOT NULL DEFAULT 'tier2' CHECK (default_tier IN ('tier1', 'tier2', 'tier3')),
  default_point_cost integer CHECK (default_point_cost IS NULL OR default_point_cost >= 1),
  require_verified_merchant boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  availability_status text NOT NULL DEFAULT 'active' CHECK (availability_status IN ('active', 'preparing_for_customer', 'hidden')),
  sub_categories jsonb,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Customer Quote Requests
CREATE TABLE IF NOT EXISTS public.requests (
  id text PRIMARY KEY,
  customer_id text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL DEFAULT '',
  category_id text NOT NULL REFERENCES public.categories(id) ON UPDATE CASCADE,
  category_name text NOT NULL,
  city text NOT NULL,
  district text NOT NULL,
  title text NOT NULL,
  notes text NOT NULL DEFAULT '',
  answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  tier text NOT NULL DEFAULT 'tier2' CHECK (tier IN ('tier1', 'tier2', 'tier3')),
  duration_hours integer NOT NULL DEFAULT 24 CHECK (duration_hours IN (2, 12, 24)),
  max_bids integer NOT NULL DEFAULT 5 CHECK (max_bids >= 1),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'awarded', 'expired')),
  opened_by_customer boolean NOT NULL DEFAULT true,
  awarded_quote_id text,
  customer_rating integer CHECK (customer_rating IS NULL OR customer_rating BETWEEN 1 AND 5),
  customer_review text,
  image_urls text[] NOT NULL DEFAULT ARRAY[]::text[],
  attachments_count integer NOT NULL DEFAULT 0 CHECK (attachments_count >= 0),
  is_direct_ad_request boolean NOT NULL DEFAULT false,
  target_merchant_id text,
  target_merchant_name text,
  source_ad_id text,
  source_ad_title text,
  refund_status text CHECK (refund_status IS NULL OR refund_status IN ('pending_review', 'approved', 'rejected')),
  awarded_at timestamptz,
  customer_interacted_after_award boolean NOT NULL DEFAULT false,
  refund_reason text,
  refund_requested_at timestamptz,
  refund_requested_by_merchant_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS is_direct_ad_request boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS target_merchant_id text,
  ADD COLUMN IF NOT EXISTS target_merchant_name text,
  ADD COLUMN IF NOT EXISTS source_ad_id text,
  ADD COLUMN IF NOT EXISTS source_ad_title text,
  ADD COLUMN IF NOT EXISTS refund_status text,
  ADD COLUMN IF NOT EXISTS awarded_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_interacted_after_award boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS refund_reason text,
  ADD COLUMN IF NOT EXISTS refund_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS refund_requested_by_merchant_id text;

-- Merchant Price Quotes (merchant_phone is protected via quotes_safe view + column REVOKE)
CREATE TABLE IF NOT EXISTS public.quotes (
  id text PRIMARY KEY,
  request_id text NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  merchant_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  merchant_name text NOT NULL,
  merchant_avatar text,
  merchant_verified boolean NOT NULL DEFAULT false,
  merchant_rating numeric(3,2) NOT NULL DEFAULT 5.0,
  merchant_deals_count integer NOT NULL DEFAULT 0,
  merchant_phone text NOT NULL DEFAULT '',
  merchant_location text NOT NULL DEFAULT '',
  price numeric(14,2) NOT NULL CHECK (price > 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('SYP', 'USD')),
  delivery_hours integer NOT NULL DEFAULT 24 CHECK (delivery_hours >= 1),
  delivery_label text NOT NULL,
  warranty text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  points_spent integer NOT NULL DEFAULT 0 CHECK (points_spent >= 0),
  entry_points_spent integer NOT NULL DEFAULT 1 CHECK (entry_points_spent >= 0),
  award_points_cost integer NOT NULL DEFAULT 0 CHECK (award_points_cost >= 0),
  award_points_spent integer NOT NULL DEFAULT 0 CHECK (award_points_spent >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, merchant_id)
);

ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS entry_points_spent integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS award_points_cost integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS award_points_spent integer NOT NULL DEFAULT 0;

-- Anti-Bypass Protected Chat Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id text PRIMARY KEY,
  request_id text NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  quote_id text NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  sender_id text,
  sender_role text NOT NULL CHECK (sender_role IN ('customer', 'merchant')),
  sender_name text NOT NULL,
  original_text text NOT NULL,
  text text NOT NULL,
  was_masked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Dynamic Point Packages
CREATE TABLE IF NOT EXISTS public.point_packages (
  id text PRIMARY KEY,
  name text NOT NULL,
  points integer NOT NULL CHECK (points > 0),
  price_usd numeric(12,2) NOT NULL CHECK (price_usd > 0),
  price_syp bigint NOT NULL CHECK (price_syp > 0),
  primary_currency text NOT NULL DEFAULT 'USD' CHECK (primary_currency IN ('SYP', 'USD')),
  active boolean NOT NULL DEFAULT true,
  perks text NOT NULL DEFAULT '',
  grants_verified_badge boolean NOT NULL DEFAULT false,
  priority_alerts boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Sham Cash Top-Up Requests (UNIQUE transaction_ref prevents replay/duplicate submissions)
CREATE TABLE IF NOT EXISTS public.topup_requests (
  id text PRIMARY KEY,
  merchant_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  merchant_name text NOT NULL,
  package_id text NOT NULL REFERENCES public.point_packages(id),
  package_name text NOT NULL,
  points integer NOT NULL CHECK (points > 0),
  amount_usd numeric(12,2) NOT NULL,
  amount_syp bigint NOT NULL,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('SYP', 'USD')),
  transaction_ref text NOT NULL UNIQUE,
  receipt_note text,
  receipt_image_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Payment Gateway Transactions (ShamCash API-compatible audit & verification log)
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id text PRIMARY KEY DEFAULT ('ptx_' || replace(gen_random_uuid()::text, '-', '')),
  merchant_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id text NOT NULL REFERENCES public.point_packages(id),
  points_amount integer NOT NULL CHECK (points_amount > 0),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  provider text NOT NULL DEFAULT 'shamcash',
  provider_transaction_id text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'rejected')),
  raw_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Immutable Audit Ledger for Bid Points
CREATE TABLE IF NOT EXISTS public.point_ledger (
  id text PRIMARY KEY,
  merchant_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('topup', 'spend', 'refund', 'admin_adjust')),
  amount integer NOT NULL,
  description text NOT NULL,
  reference_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Admin & Paid Merchant Announcement Banners
CREATE TABLE IF NOT EXISTS public.ads_and_banners (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  image_url text NOT NULL DEFAULT '',
  target_audience text NOT NULL DEFAULT 'all' CHECK (target_audience IN ('customers', 'merchants', 'all')),
  placement text NOT NULL DEFAULT 'top_strip' CHECK (placement IN ('top_strip', 'hero', 'both')),
  merchant_id text,
  merchant_name text,
  active boolean NOT NULL DEFAULT true,
  cancelled boolean NOT NULL DEFAULT false,
  action_label text,
  merchant_ad_id text,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ads_and_banners
  ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT 'top_strip',
  ADD COLUMN IF NOT EXISTS merchant_id text,
  ADD COLUMN IF NOT EXISTS merchant_name text,
  ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;

-- Paid Merchant Ad Pricing Tiers
CREATE TABLE IF NOT EXISTS public.ad_pricing_tiers (
  id text PRIMARY KEY,
  name text NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days >= 1),
  price_amount numeric(14,2) NOT NULL CHECK (price_amount > 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('SYP', 'USD')),
  target_audience text NOT NULL DEFAULT 'all' CHECK (target_audience IN ('customers', 'merchants', 'all')),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

-- Paid Merchant Ad Bookings (UNIQUE transaction_ref prevents duplicate Sham Cash claims)
CREATE TABLE IF NOT EXISTS public.merchant_ad_bookings (
  id text PRIMARY KEY,
  merchant_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  merchant_name text NOT NULL,
  merchant_phone text NOT NULL DEFAULT '',
  tier_id text NOT NULL,
  tier_name text NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days >= 1),
  price_amount numeric(14,2) NOT NULL,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('SYP', 'USD')),
  target_audience text NOT NULL DEFAULT 'all' CHECK (target_audience IN ('customers', 'merchants', 'all')),
  transaction_ref text NOT NULL UNIQUE,
  receipt_note text,
  status text NOT NULL DEFAULT 'pending_payment' CHECK (
    status IN ('pending_payment', 'awaiting_creative', 'pending_review', 'live', 'expired', 'rejected')
  ),
  ad_title text,
  ad_description text,
  ad_image_url text,
  ad_action_label text,
  merchant_notified boolean NOT NULL DEFAULT false,
  live_banner_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_confirmed_at timestamptz,
  published_at timestamptz,
  expires_at timestamptz
);

-- Customer & Merchant Support Tickets
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id text PRIMARY KEY,
  sender_role text NOT NULL CHECK (sender_role IN ('customer', 'merchant')),
  sender_id text NOT NULL,
  sender_name text NOT NULL,
  sender_phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT 'دمشق',
  type text NOT NULL CHECK (type IN ('complaint', 'suggestion', 'inquiry')),
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  admin_reply text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

-- AI & Anti-Bypass Flagged Alerts
CREATE TABLE IF NOT EXISTS public.flagged_alerts (
  id text PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('anti_bypass', 'fake_bid', 'anomaly')),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  actor_name text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('customer', 'merchant')),
  request_id text NOT NULL,
  snippet text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_requests_status_city ON public.requests (status, city, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotes_request_id ON public.quotes (request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotes_merchant_id ON public.quotes (merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_quote_id ON public.messages (quote_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_topup_status ON public.topup_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_merchant ON public.payment_transactions (merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_status ON public.payment_transactions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_merchant ON public.point_ledger (merchant_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. SECURITY HELPER FUNCTIONS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()::text
      AND role = 'admin'
  );
$$;

-- Protect sensitive columns (points_balance, is_verified, verification_status, role)
-- from direct client tampering on public.profiles
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.bypass_profile_guard', true) = 'true' OR public.is_admin() THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF NEW.points_balance IS DISTINCT FROM OLD.points_balance
     OR NEW.weekly_points_spent IS DISTINCT FROM OLD.weekly_points_spent
     OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
     OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.completed_deals IS DISTINCT FROM OLD.completed_deals THEN
    RAISE EXCEPTION 'تعديل رصيد النقاط أو حالة التوثيق مسموح فقط عبر الخادم أو لوحة الإدارة';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_sensitive_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_sensitive_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_sensitive_columns();

-- Auto-create profile row when a Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requested_role text;
  v_safe_role text;
BEGIN
  v_requested_role := COALESCE(NEW.raw_user_meta_data->>'role', 'customer');
  -- Only allow customer/merchant via self-signup; promote designated owner email to admin
  IF NEW.email = 'bahaaag372@gmail.com' THEN
    v_safe_role := 'admin';
  ELSIF v_requested_role = 'merchant' THEN
    v_safe_role := 'merchant';
  ELSE
    v_safe_role := 'customer';
  END IF;

  INSERT INTO public.profiles (
    id, role, display_name, phone, email, city, district, shop_name, owner_name,
    is_verified, verification_status, points_balance
  )
  VALUES (
    NEW.id::text,
    v_safe_role,
    COALESCE(NEW.raw_user_meta_data->>'display_name', COALESCE(NEW.email, NEW.phone, 'مستخدم مناقصة')),
    COALESCE(NEW.phone, COALESCE(NEW.raw_user_meta_data->>'phone', '')),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'city', 'دمشق'),
    COALESCE(NEW.raw_user_meta_data->>'district', 'المزة'),
    NEW.raw_user_meta_data->>'shop_name',
    COALESCE(NEW.raw_user_meta_data->>'display_name', ''),
    false,
    CASE WHEN v_safe_role = 'merchant' THEN 'pending' ELSE 'unverified' END,
    CASE WHEN v_safe_role = 'merchant' THEN 100 ELSE 0 END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- Server-side anti-bypass chat sanitizer trigger
CREATE OR REPLACE FUNCTION public.sanitize_chat_message_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text;
  v_masked boolean := false;
BEGIN
  v_clean := NEW.original_text;

  -- Mask Syrian phone patterns (+963 / 09...) and external links
  IF v_clean ~ '(\+?963[\s\-]?9[0-9\s\-]{7,10}|09[0-9\s\-]{7,10}|https?://|www\.|wa\.me|t\.me)' THEN
    v_masked := true;
    v_clean := regexp_replace(v_clean, '(\+?963[\s\-]?9[0-9\s\-]{7,10}|09[0-9\s\-]{7,10})', '[تم إخفاء الرقم لحماية حقوقك]', 'gi');
    v_clean := regexp_replace(v_clean, '(https?://\S+|www\.\S+|wa\.me/\S+|t\.me/\S+)', '[تم إخفاء الرابط لحماية حقوقك]', 'gi');
  END IF;

  NEW.text := v_clean;
  NEW.was_masked := NEW.was_masked OR v_masked;

  IF NEW.was_masked THEN
    INSERT INTO public.flagged_alerts (
      id, type, severity, actor_name, actor_role, request_id, snippet, reason, status
    )
    VALUES (
      'flag_' || replace(gen_random_uuid()::text, '-', ''),
      'anti_bypass',
      'high',
      NEW.sender_name,
      NEW.sender_role,
      NEW.request_id,
      left(NEW.original_text, 400),
      'رصد تلقائي لمحاولة تمرير رقم هاتف أو رابط خارجي عبر المحادثة',
      'open'
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sanitize_chat_message ON public.messages;
CREATE TRIGGER trg_sanitize_chat_message
  BEFORE INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.sanitize_chat_message_trigger();

-- ----------------------------------------------------------------------------
-- 3. PHONE-MASKED SAFE VIEWS (Anti-Bypass Protection)
-- ----------------------------------------------------------------------------

-- Non-PII public merchant showcase (omits phone, email, points_balance)
CREATE OR REPLACE VIEW public.merchant_directory AS
SELECT
  id,
  shop_name,
  owner_name,
  city,
  district,
  category_ids,
  is_verified,
  verification_status,
  commercial_record,
  rating,
  completed_deals,
  win_rate_percent,
  weekly_points_cap,
  weekly_points_spent,
  is_available,
  avatar_url,
  saved_templates
FROM public.profiles
WHERE role = 'merchant';

-- Quotes view that strictly hides merchant_phone until quote status = 'accepted'
CREATE OR REPLACE VIEW public.quotes_safe AS
SELECT
  q.id,
  q.request_id,
  q.merchant_id,
  q.merchant_name,
  q.merchant_avatar,
  q.merchant_verified,
  q.merchant_rating,
  q.merchant_deals_count,
  CASE
    WHEN q.status = 'accepted'
      OR q.merchant_id = auth.uid()::text
      OR public.is_admin()
    THEN q.merchant_phone
    ELSE NULL
  END AS merchant_phone,
  q.merchant_location,
  q.price,
  q.currency,
  q.delivery_hours,
  q.delivery_label,
  q.warranty,
  q.notes,
  q.points_spent,
  q.entry_points_spent,
  q.award_points_cost,
  q.award_points_spent,
  q.status,
  q.created_at
FROM public.quotes q;

-- Requests view that strictly hides customer_phone until quote is accepted
CREATE OR REPLACE VIEW public.requests_safe AS
SELECT
  r.id,
  r.customer_id,
  r.customer_name,
  CASE
    WHEN r.customer_id = auth.uid()::text
      OR public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.quotes q
        WHERE q.request_id = r.id
          AND q.merchant_id = auth.uid()::text
          AND q.status = 'accepted'
      )
    THEN r.customer_phone
    ELSE NULL
  END AS customer_phone,
  r.category_id,
  r.category_name,
  r.city,
  r.district,
  r.title,
  r.notes,
  r.answers,
  r.tier,
  r.duration_hours,
  r.max_bids,
  r.status,
  r.opened_by_customer,
  r.awarded_quote_id,
  r.customer_rating,
  r.customer_review,
  r.image_urls,
  r.attachments_count,
  r.is_direct_ad_request,
  r.target_merchant_id,
  r.target_merchant_name,
  r.source_ad_id,
  r.source_ad_title,
  r.refund_status,
  r.awarded_at,
  r.customer_interacted_after_award,
  r.refund_reason,
  r.refund_requested_at,
  r.refund_requested_by_merchant_id,
  r.created_at,
  r.expires_at
FROM public.requests r;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.app_settings, public.categories, public.point_packages, public.ads_and_banners, public.ad_pricing_tiers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.app_settings, public.categories, public.point_packages, public.ads_and_banners, public.ad_pricing_tiers TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.requests, public.quotes, public.messages, public.topup_requests, public.merchant_ad_bookings, public.support_tickets TO authenticated;
GRANT SELECT ON public.point_ledger TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flagged_alerts TO authenticated;

GRANT SELECT ON public.merchant_directory TO anon, authenticated;
GRANT SELECT ON public.quotes_safe TO anon, authenticated;
GRANT SELECT ON public.requests_safe TO anon, authenticated;

-- Prevent raw column leaks on quotes & requests directly
REVOKE SELECT (merchant_phone) ON public.quotes FROM anon, authenticated;
REVOKE SELECT (customer_phone) ON public.requests FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. SERVER-SIDE ATOMIC RPC FUNCTIONS (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 4A. Submit Quote & Deduct Stage-1 Non-Refundable 1-Point Entry Fee Atomically
CREATE OR REPLACE FUNCTION public.submit_quote_with_points(
  p_request_id text,
  p_merchant_id text,
  p_price numeric,
  p_currency text,
  p_delivery_hours integer,
  p_delivery_label text,
  p_warranty text,
  p_notes text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.requests%ROWTYPE;
  v_merchant public.profiles%ROWTYPE;
  v_category public.categories%ROWTYPE;
  v_settings public.app_settings%ROWTYPE;
  v_bids_count integer;
  v_already_quoted boolean;
  v_point_cost integer;
  v_entry_cost integer := 1;
  v_award_cost integer;
  v_require_verified boolean;
  v_quote_id text;
BEGIN
  IF auth.uid() IS NULL OR (auth.uid()::text <> p_merchant_id AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'غير مصرح لك بتقديم عرض باسم هذا التاجر';
  END IF;

  SELECT * INTO v_settings FROM public.app_settings WHERE id = 'default';
  SELECT * INTO v_req FROM public.requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'الطلب غير موجود';
  END IF;

  IF v_req.status <> 'open' THEN
    RAISE EXCEPTION 'تم إغلاق هذا الطلب ولا يمكن تقديم عروض جديدة';
  END IF;

  IF v_req.target_merchant_id IS NOT NULL AND v_req.target_merchant_id <> p_merchant_id THEN
    RAISE EXCEPTION 'هذا الطلب الخاص موجّه للتاجر المعلن فقط';
  END IF;

  SELECT count(*) INTO v_bids_count FROM public.quotes WHERE request_id = p_request_id;
  IF v_bids_count >= v_req.max_bids THEN
    RAISE EXCEPTION 'اكتمل الحد الأقصى للعروض (%) لهذا الطلب', v_req.max_bids;
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM public.quotes WHERE request_id = p_request_id AND merchant_id = p_merchant_id
  ) INTO v_already_quoted;
  IF v_already_quoted THEN
    RAISE EXCEPTION 'لقد قدمت عرض سعر مسبقاً على هذا الطلب';
  END IF;

  SELECT * INTO v_merchant FROM public.profiles WHERE id = p_merchant_id FOR UPDATE;
  IF NOT FOUND OR v_merchant.role <> 'merchant' THEN
    RAISE EXCEPTION 'حساب التاجر غير موجود';
  END IF;

  SELECT * INTO v_category FROM public.categories WHERE id = v_req.category_id;

  v_point_cost := COALESCE(
    v_category.default_point_cost,
    CASE v_req.tier
      WHEN 'tier1' THEN v_settings.tier1_cost
      WHEN 'tier2' THEN v_settings.tier2_cost
      ELSE v_settings.tier3_cost
    END
  );
  v_award_cost := GREATEST(0, v_point_cost - v_entry_cost);

  v_require_verified := COALESCE(v_category.require_verified_merchant, false)
    OR (v_req.tier = 'tier3' AND v_settings.require_verified_for_tier3);

  IF v_require_verified AND NOT v_merchant.is_verified THEN
    RAISE EXCEPTION 'يتطلب هذا الطلب شارة تاجر موثق';
  END IF;

  IF v_merchant.points_balance < v_entry_cost THEN
    RAISE EXCEPTION 'رصيد النقاط غير كافٍ (مطلوب % نقطة رسوم دخول للمناقصة)', v_entry_cost;
  END IF;

  v_quote_id := 'q_' || replace(gen_random_uuid()::text, '-', '');

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET points_balance = points_balance - v_entry_cost,
      weekly_points_spent = weekly_points_spent + v_entry_cost
  WHERE id = p_merchant_id;

  INSERT INTO public.quotes (
    id, request_id, merchant_id, merchant_name, merchant_avatar,
    merchant_verified, merchant_rating, merchant_deals_count,
    merchant_phone, merchant_location, price, currency,
    delivery_hours, delivery_label, warranty, notes,
    points_spent, entry_points_spent, award_points_cost, award_points_spent, status
  )
  VALUES (
    v_quote_id,
    p_request_id,
    v_merchant.id,
    COALESCE(v_merchant.shop_name, v_merchant.display_name),
    v_merchant.avatar_url,
    v_merchant.is_verified,
    v_merchant.rating,
    v_merchant.completed_deals,
    v_merchant.phone,
    v_merchant.city || ' - ' || v_merchant.district,
    p_price,
    p_currency,
    GREATEST(1, p_delivery_hours),
    p_delivery_label,
    p_warranty,
    p_notes,
    v_entry_cost,
    v_entry_cost,
    v_award_cost,
    0,
    'pending'
  );

  INSERT INTO public.point_ledger (id, merchant_id, type, amount, description, reference_id)
  VALUES (
    'led_' || replace(gen_random_uuid()::text, '-', ''),
    p_merchant_id,
    'spend',
    -v_entry_cost,
    'رسوم دخول مناقصة (' || v_entry_cost || ' نقطة - غير مستردة) على طلب: ' || v_req.title,
    v_quote_id
  );

  RETURN jsonb_build_object(
    'quote_id', v_quote_id,
    'points_spent', v_entry_cost,
    'entry_points_spent', v_entry_cost,
    'award_points_cost', v_award_cost,
    'new_balance', v_merchant.points_balance - v_entry_cost
  );
END;
$$;

-- 4B. Accept Quote Offer Atomically (Stage 2 Acceptance Points Deduction & Unlocks Merchant Phone)
CREATE OR REPLACE FUNCTION public.accept_quote_offer(
  p_request_id text,
  p_quote_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.requests%ROWTYPE;
  v_quote public.quotes%ROWTYPE;
  v_merchant public.profiles%ROWTYPE;
  v_award_cost integer := 0;
  v_entry_paid integer := 1;
BEGIN
  SELECT * INTO v_req FROM public.requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'الطلب غير موجود';
  END IF;

  IF auth.uid() IS NULL OR (auth.uid()::text <> v_req.customer_id AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'غير مصرح لك باعتماد عرض لهذا الطلب';
  END IF;

  IF v_req.status <> 'open' THEN
    RAISE EXCEPTION 'هذا الطلب لم يعد مفتوحاً للاعتماد';
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id AND request_id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'العرض غير موجود';
  END IF;

  SELECT * INTO v_merchant FROM public.profiles WHERE id = v_quote.merchant_id FOR UPDATE;
  v_entry_paid := COALESCE(v_quote.entry_points_spent, 1);
  v_award_cost := CASE WHEN COALESCE(v_quote.award_points_spent, 0) > 0 THEN 0 ELSE COALESCE(v_quote.award_points_cost, 0) END;

  IF v_award_cost > 0 AND v_merchant.points_balance < v_award_cost THEN
    RAISE EXCEPTION 'رصيد نقاط التاجر غير كافٍ لإتمام خصم نقاط الاعتماد (% نقطة)', v_award_cost;
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.requests
  SET status = 'awarded',
      awarded_quote_id = p_quote_id,
      opened_by_customer = true,
      awarded_at = now(),
      customer_interacted_after_award = false
  WHERE id = p_request_id;

  UPDATE public.quotes
  SET status = CASE WHEN id = p_quote_id THEN 'accepted' ELSE 'rejected' END,
      award_points_spent = CASE WHEN id = p_quote_id THEN COALESCE(NULLIF(award_points_spent, 0), v_award_cost) ELSE award_points_spent END,
      points_spent = CASE WHEN id = p_quote_id THEN v_entry_paid + COALESCE(NULLIF(award_points_spent, 0), v_award_cost) ELSE points_spent END
  WHERE request_id = p_request_id;

  UPDATE public.profiles
  SET points_balance = points_balance - v_award_cost,
      weekly_points_spent = weekly_points_spent + v_award_cost,
      completed_deals = completed_deals + 1
  WHERE id = v_quote.merchant_id;

  IF v_award_cost > 0 THEN
    INSERT INTO public.point_ledger (id, merchant_id, type, amount, description, reference_id)
    VALUES (
      'led_' || replace(gen_random_uuid()::text, '-', ''),
      v_quote.merchant_id,
      'spend',
      -v_award_cost,
      'خصم نقاط اعتماد العرض (' || v_award_cost || ' نقطة) على طلب: ' || v_req.title,
      p_quote_id
    );
  END IF;

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'quote_id', p_quote_id,
    'merchant_phone', v_quote.merchant_phone,
    'award_points_charged', v_award_cost
  );
END;
$$;

-- 4C. Approve / Reject Sham Cash Top-Up Request (Admin Only)
CREATE OR REPLACE FUNCTION public.approve_topup_request(
  p_topup_id text,
  p_approve boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_topup public.topup_requests%ROWTYPE;
  v_pkg public.point_packages%ROWTYPE;
  v_new_balance integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'هذه العملية مخصصة لإدارة منصة مناقصة فقط';
  END IF;

  SELECT * INTO v_topup FROM public.topup_requests WHERE id = p_topup_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'طلب الشحن غير موجود';
  END IF;

  IF v_topup.status <> 'pending' THEN
    RAISE EXCEPTION 'تمت معالجة طلب الشحن هذا مسبقاً';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.topup_requests
    SET status = 'rejected',
        reviewed_by = auth.uid()::text,
        reviewed_at = now()
    WHERE id = p_topup_id;

    UPDATE public.payment_transactions
    SET status = 'rejected',
        raw_response = COALESCE(raw_response, '{}'::jsonb) || jsonb_build_object(
          'reviewed_by', auth.uid()::text,
          'reviewed_at', now(),
          'review_decision', 'rejected'
        )
    WHERE provider_transaction_id = v_topup.transaction_ref
      AND status = 'pending';

    RETURN jsonb_build_object('status', 'rejected', 'topup_id', p_topup_id);
  END IF;

  SELECT * INTO v_pkg FROM public.point_packages WHERE id = v_topup.package_id;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET points_balance = points_balance + v_topup.points,
      is_verified = CASE WHEN COALESCE(v_pkg.grants_verified_badge, false) THEN true ELSE is_verified END,
      verification_status = CASE WHEN COALESCE(v_pkg.grants_verified_badge, false) THEN 'verified' ELSE verification_status END
  WHERE id = v_topup.merchant_id
  RETURNING points_balance INTO v_new_balance;

  UPDATE public.topup_requests
  SET status = 'approved',
      reviewed_by = auth.uid()::text,
      reviewed_at = now()
  WHERE id = p_topup_id;

  UPDATE public.payment_transactions
  SET status = 'completed',
      raw_response = COALESCE(raw_response, '{}'::jsonb) || jsonb_build_object(
        'reviewed_by', auth.uid()::text,
        'reviewed_at', now(),
        'review_decision', 'completed'
      )
  WHERE provider_transaction_id = v_topup.transaction_ref
    AND status = 'pending';

  INSERT INTO public.point_ledger (id, merchant_id, type, amount, description, reference_id)
  VALUES (
    'led_' || replace(gen_random_uuid()::text, '-', ''),
    v_topup.merchant_id,
    'topup',
    v_topup.points,
    'شحن ' || v_topup.package_name || ' · حوّالة #' || v_topup.transaction_ref,
    v_topup.id
  );

  RETURN jsonb_build_object(
    'status', 'approved',
    'topup_id', p_topup_id,
    'new_balance', v_new_balance
  );
END;
$$;

-- 4C-bis. Approve / Reject Payment Transaction Directly (Admin Only, Idempotent)
CREATE OR REPLACE FUNCTION public.process_payment_transaction(
  p_tx_id text,
  p_approve boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.payment_transactions%ROWTYPE;
  v_pkg public.point_packages%ROWTYPE;
  v_topup public.topup_requests%ROWTYPE;
  v_new_balance integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'هذه العملية مخصصة لإدارة منصة مناقصة فقط';
  END IF;

  SELECT * INTO v_tx FROM public.payment_transactions WHERE id = p_tx_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'معاملة الدفع غير موجودة';
  END IF;

  IF v_tx.status <> 'pending' THEN
    RAISE EXCEPTION 'تمت معالجة معاملة الدفع هذه مسبقاً';
  END IF;

  SELECT * INTO v_topup
  FROM public.topup_requests
  WHERE transaction_ref = v_tx.provider_transaction_id
  FOR UPDATE;

  IF NOT p_approve THEN
    UPDATE public.payment_transactions
    SET status = 'rejected',
        raw_response = COALESCE(raw_response, '{}'::jsonb) || jsonb_build_object(
          'reviewed_by', auth.uid()::text,
          'reviewed_at', now(),
          'review_decision', 'rejected'
        )
    WHERE id = p_tx_id;

    IF v_topup.id IS NOT NULL AND v_topup.status = 'pending' THEN
      UPDATE public.topup_requests
      SET status = 'rejected',
          reviewed_by = auth.uid()::text,
          reviewed_at = now()
      WHERE id = v_topup.id;
    END IF;

    RETURN jsonb_build_object('status', 'rejected', 'transaction_id', p_tx_id);
  END IF;

  SELECT * INTO v_pkg FROM public.point_packages WHERE id = v_tx.package_id;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET points_balance = points_balance + v_tx.points_amount,
      is_verified = CASE WHEN COALESCE(v_pkg.grants_verified_badge, false) THEN true ELSE is_verified END,
      verification_status = CASE WHEN COALESCE(v_pkg.grants_verified_badge, false) THEN 'verified' ELSE verification_status END
  WHERE id = v_tx.merchant_id
  RETURNING points_balance INTO v_new_balance;

  UPDATE public.payment_transactions
  SET status = 'completed',
      raw_response = COALESCE(raw_response, '{}'::jsonb) || jsonb_build_object(
        'reviewed_by', auth.uid()::text,
        'reviewed_at', now(),
        'review_decision', 'completed'
      )
  WHERE id = p_tx_id;

  IF v_topup.id IS NOT NULL AND v_topup.status = 'pending' THEN
    UPDATE public.topup_requests
    SET status = 'approved',
        reviewed_by = auth.uid()::text,
        reviewed_at = now()
    WHERE id = v_topup.id;
  END IF;

  INSERT INTO public.point_ledger (id, merchant_id, type, amount, description, reference_id)
  VALUES (
    'led_' || replace(gen_random_uuid()::text, '-', ''),
    v_tx.merchant_id,
    'topup',
    v_tx.points_amount,
    'شحن ' || COALESCE(v_pkg.name, v_tx.package_id) || ' · حوّالة #' || v_tx.provider_transaction_id,
    v_tx.id
  );

  RETURN jsonb_build_object(
    'status', 'completed',
    'transaction_id', p_tx_id,
    'new_balance', v_new_balance
  );
END;
$$;

-- 4D. Auto-Refund Acceptance Points for 24h Unopened Requests or Admin Manual Review (keeps 1-pt entry fee non-refundable)
CREATE OR REPLACE FUNCTION public.refund_expired_request_points(
  p_request_id text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
  v_quote RECORD;
  v_award_refund integer;
  v_refunded_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'هذه العملية مخصصة لإدارة منصة مناقصة فقط';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  FOR v_req IN
    SELECT *
    FROM public.requests
    WHERE status <> 'expired'
      AND COALESCE(refund_status, '') NOT IN ('approved', 'rejected')
      AND (p_request_id IS NULL OR id = p_request_id)
      AND (
        refund_status = 'pending_review'
        OR (
          status = 'awarded'
          AND customer_interacted_after_award = false
          AND (p_request_id IS NOT NULL OR COALESCE(awarded_at, created_at) <= now() - interval '24 hours')
        )
        OR (
          status = 'open'
          AND (opened_by_customer = false OR is_direct_ad_request = true)
          AND (p_request_id IS NOT NULL OR created_at <= now() - interval '24 hours' OR expires_at <= now())
        )
      )
    FOR UPDATE
  LOOP
    FOR v_quote IN
      SELECT * FROM public.quotes WHERE request_id = v_req.id
    LOOP
      v_award_refund := CASE
        WHEN COALESCE(v_quote.award_points_spent, 0) > 0 THEN v_quote.award_points_spent
        ELSE GREATEST(0, COALESCE(v_quote.points_spent, 0) - COALESCE(v_quote.entry_points_spent, 1))
      END;

      IF v_award_refund > 0 THEN
        UPDATE public.profiles
        SET points_balance = points_balance + v_award_refund
        WHERE id = v_quote.merchant_id;

        INSERT INTO public.point_ledger (id, merchant_id, type, amount, description, reference_id)
        VALUES (
          'led_' || replace(gen_random_uuid()::text, '-', ''),
          v_quote.merchant_id,
          'refund',
          v_award_refund,
          'استرداد نقاط الاعتماد (مع إبقاء 1 نقطة رسوم الدخول): ' || v_req.title,
          v_req.id
        );
      END IF;
    END LOOP;

    UPDATE public.requests
    SET status = 'expired',
        refund_status = 'approved'
    WHERE id = v_req.id;

    v_refunded_count := v_refunded_count + 1;
  END LOOP;

  RETURN v_refunded_count;
END;
$$;

-- 4E. Admin Merchant Adjustment RPC
CREATE OR REPLACE FUNCTION public.admin_adjust_merchant(
  p_merchant_id text,
  p_points_delta integer DEFAULT 0,
  p_set_verified boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'غير مصرح';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET points_balance = GREATEST(0, points_balance + p_points_delta),
      is_verified = COALESCE(p_set_verified, is_verified),
      verification_status = CASE
        WHEN p_set_verified IS TRUE THEN 'verified'
        WHEN p_set_verified IS FALSE THEN 'unverified'
        ELSE verification_status
      END
  WHERE id = p_merchant_id;

  IF p_points_delta <> 0 THEN
    INSERT INTO public.point_ledger (id, merchant_id, type, amount, description, reference_id)
    VALUES (
      'led_' || replace(gen_random_uuid()::text, '-', ''),
      p_merchant_id,
      'admin_adjust',
      p_points_delta,
      'تعديل رصيد النقاط من لوحة الإدارة',
      p_merchant_id
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_quote_with_points(text, text, numeric, text, integer, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_quote_offer(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_topup_request(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_payment_transaction(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refund_expired_request_points(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_merchant(text, integer, boolean) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. STRICT ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topup_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.point_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ads_and_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_pricing_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_ad_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flagged_alerts ENABLE ROW LEVEL SECURITY;

-- app_settings
DROP POLICY IF EXISTS app_settings_read ON public.app_settings;
CREATE POLICY app_settings_read ON public.app_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS app_settings_admin_write ON public.app_settings;
CREATE POLICY app_settings_admin_write ON public.app_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- profiles
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin ON public.profiles FOR SELECT
  USING (auth.uid()::text = id OR public.is_admin());
DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self ON public.profiles FOR INSERT
  WITH CHECK (auth.uid()::text = id AND role IN ('customer', 'merchant') AND points_balance = 0 AND is_verified = false);
DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles FOR UPDATE
  USING (auth.uid()::text = id OR public.is_admin())
  WITH CHECK (auth.uid()::text = id OR public.is_admin());

-- categories
DROP POLICY IF EXISTS categories_public_read ON public.categories;
CREATE POLICY categories_public_read ON public.categories FOR SELECT
  USING (active = true OR public.is_admin());
DROP POLICY IF EXISTS categories_admin_write ON public.categories;
CREATE POLICY categories_admin_write ON public.categories FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- requests
DROP POLICY IF EXISTS requests_read_open_or_owner ON public.requests;
CREATE POLICY requests_read_open_or_owner ON public.requests FOR SELECT
  USING (status = 'open' OR customer_id = auth.uid()::text OR public.is_admin());
DROP POLICY IF EXISTS requests_insert_owner ON public.requests;
CREATE POLICY requests_insert_owner ON public.requests FOR INSERT
  WITH CHECK (auth.uid()::text = customer_id);
DROP POLICY IF EXISTS requests_update_owner_or_admin ON public.requests;
CREATE POLICY requests_update_owner_or_admin ON public.requests FOR UPDATE
  USING (auth.uid()::text = customer_id OR public.is_admin())
  WITH CHECK (auth.uid()::text = customer_id OR public.is_admin());

-- quotes (merchants submit strictly via submit_quote_with_points RPC)
DROP POLICY IF EXISTS quotes_read_participants ON public.quotes;
CREATE POLICY quotes_read_participants ON public.quotes FOR SELECT
  USING (
    merchant_id = auth.uid()::text
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.requests r WHERE r.id = request_id AND r.customer_id = auth.uid()::text)
  );
DROP POLICY IF EXISTS quotes_admin_write ON public.quotes;
CREATE POLICY quotes_admin_write ON public.quotes FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- messages
DROP POLICY IF EXISTS messages_read_participants ON public.messages;
CREATE POLICY messages_read_participants ON public.messages FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.requests r WHERE r.id = request_id AND r.customer_id = auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND q.merchant_id = auth.uid()::text)
  );
DROP POLICY IF EXISTS messages_insert_participants ON public.messages;
CREATE POLICY messages_insert_participants ON public.messages FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.requests r WHERE r.id = request_id AND r.customer_id = auth.uid()::text)
      OR EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND q.merchant_id = auth.uid()::text)
    )
  );

-- point_packages
DROP POLICY IF EXISTS point_packages_read ON public.point_packages;
CREATE POLICY point_packages_read ON public.point_packages FOR SELECT
  USING (active = true OR public.is_admin());
DROP POLICY IF EXISTS point_packages_admin_write ON public.point_packages;
CREATE POLICY point_packages_admin_write ON public.point_packages FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- topup_requests
DROP POLICY IF EXISTS topup_read_own_or_admin ON public.topup_requests;
CREATE POLICY topup_read_own_or_admin ON public.topup_requests FOR SELECT
  USING (merchant_id = auth.uid()::text OR public.is_admin());
DROP POLICY IF EXISTS topup_insert_own ON public.topup_requests;
CREATE POLICY topup_insert_own ON public.topup_requests FOR INSERT
  WITH CHECK (merchant_id = auth.uid()::text AND status = 'pending');
DROP POLICY IF EXISTS topup_admin_update ON public.topup_requests;
CREATE POLICY topup_admin_update ON public.topup_requests FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- payment_transactions (inserts & API completions are executed server-side via verify-payment Edge Function;
-- merchants can read their own rows and admins can inspect/update via RPC)
DROP POLICY IF EXISTS payment_tx_read_own_or_admin ON public.payment_transactions;
CREATE POLICY payment_tx_read_own_or_admin ON public.payment_transactions FOR SELECT
  USING (merchant_id = auth.uid()::text OR public.is_admin());
DROP POLICY IF EXISTS payment_tx_admin_update ON public.payment_transactions;
CREATE POLICY payment_tx_admin_update ON public.payment_transactions FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- point_ledger (read-only for owner/admin; writes only via RPCs)
DROP POLICY IF EXISTS ledger_read_own_or_admin ON public.point_ledger;
CREATE POLICY ledger_read_own_or_admin ON public.point_ledger FOR SELECT
  USING (merchant_id = auth.uid()::text OR public.is_admin());

-- ads_and_banners & ad_pricing_tiers
DROP POLICY IF EXISTS ads_read_active_or_admin ON public.ads_and_banners;
CREATE POLICY ads_read_active_or_admin ON public.ads_and_banners FOR SELECT
  USING (active = true OR public.is_admin());
DROP POLICY IF EXISTS ads_admin_write ON public.ads_and_banners;
CREATE POLICY ads_admin_write ON public.ads_and_banners FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS ad_tiers_read_active_or_admin ON public.ad_pricing_tiers;
CREATE POLICY ad_tiers_read_active_or_admin ON public.ad_pricing_tiers FOR SELECT
  USING (active = true OR public.is_admin());
DROP POLICY IF EXISTS ad_tiers_admin_write ON public.ad_pricing_tiers;
CREATE POLICY ad_tiers_admin_write ON public.ad_pricing_tiers FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- merchant_ad_bookings
DROP POLICY IF EXISTS ad_bookings_read_own_or_admin ON public.merchant_ad_bookings;
CREATE POLICY ad_bookings_read_own_or_admin ON public.merchant_ad_bookings FOR SELECT
  USING (merchant_id = auth.uid()::text OR public.is_admin());
DROP POLICY IF EXISTS ad_bookings_insert_own ON public.merchant_ad_bookings;
CREATE POLICY ad_bookings_insert_own ON public.merchant_ad_bookings FOR INSERT
  WITH CHECK (merchant_id = auth.uid()::text AND status = 'pending_payment');
DROP POLICY IF EXISTS ad_bookings_update_own_or_admin ON public.merchant_ad_bookings;
CREATE POLICY ad_bookings_update_own_or_admin ON public.merchant_ad_bookings FOR UPDATE
  USING (
    public.is_admin()
    OR (merchant_id = auth.uid()::text AND status = 'awaiting_creative')
  )
  WITH CHECK (
    public.is_admin()
    OR (merchant_id = auth.uid()::text AND status = 'pending_review')
  );

-- support_tickets
DROP POLICY IF EXISTS tickets_read_own_or_admin ON public.support_tickets;
CREATE POLICY tickets_read_own_or_admin ON public.support_tickets FOR SELECT
  USING (sender_id = auth.uid()::text OR public.is_admin());
DROP POLICY IF EXISTS tickets_insert_own ON public.support_tickets;
CREATE POLICY tickets_insert_own ON public.support_tickets FOR INSERT
  WITH CHECK (sender_id = auth.uid()::text AND status = 'open');
DROP POLICY IF EXISTS tickets_admin_update ON public.support_tickets;
CREATE POLICY tickets_admin_update ON public.support_tickets FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- flagged_alerts
DROP POLICY IF EXISTS flags_admin_only ON public.flagged_alerts;
CREATE POLICY flags_admin_only ON public.flagged_alerts FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('request-images', 'request-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('ad-banners', 'ad-banners', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('payment-receipts', 'payment-receipts', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS storage_public_read_images ON storage.objects;
CREATE POLICY storage_public_read_images ON storage.objects FOR SELECT
  USING (bucket_id IN ('request-images', 'ad-banners'));

DROP POLICY IF EXISTS storage_auth_upload_images ON storage.objects;
CREATE POLICY storage_auth_upload_images ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('request-images', 'ad-banners'));

DROP POLICY IF EXISTS storage_receipts_read ON storage.objects;
CREATE POLICY storage_receipts_read ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-receipts'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
  );

DROP POLICY IF EXISTS storage_receipts_insert ON storage.objects;
CREATE POLICY storage_receipts_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payment-receipts'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- ----------------------------------------------------------------------------
-- 7. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE
    public.requests,
    public.quotes,
    public.messages,
    public.topup_requests,
    public.point_ledger,
    public.ads_and_banners,
    public.merchant_ad_bookings,
    public.support_tickets,
    public.categories,
    public.point_packages,
    public.app_settings,
    public.profiles;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_transactions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 8. INITIAL SEED DATA
-- ----------------------------------------------------------------------------

INSERT INTO public.app_settings (
  id, sham_cash_enabled, sham_cash_wallet_id, ai_features_enabled,
  paid_merchant_ads_enabled, max_bids_per_request, tier1_cost, tier2_cost, tier3_cost,
  require_verified_for_tier3, exchange_rate_syp_per_usd, payment_verification_mode, sham_cash_api_merchant_code
)
VALUES (
  'default', true, 'SHAM-963-0944812055', true, true, 5, 8, 18, 35, true, 14000, 'manual', ''
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categories (
  id, name, description, icon_name, default_tier, require_verified_merchant, active, questions, sort_order
)
VALUES
  (
    'cat_maintenance',
    'صيانة منزلية',
    'تكييف، سباكة، كهرباء منزلية، وصيانة أعطال طارئة',
    'Wrench',
    'tier1',
    false,
    true,
    '[
      {"id":"q_maint_type","label":"نوع الخدمة المطلوبة","options":["تكييف سبليت / شباك","تمديدات صحية وسباكة","كهرباء منزلية وإنارة"]},
      {"id":"q_maint_issue","label":"طبيعة العمل أو العطل","options":["عطل مفاجئ / تصليح","صيانة وتنظيف دوري","تركيب جهاز جديد"]},
      {"id":"q_maint_floor","label":"الطابق وإمكانية الوصول","options":["طابق أرضي - ثاني","طابق ثالث - خامس","متوفر مصعد / فيلا"]}
    ]'::jsonb,
    1
  ),
  (
    'cat_electronics',
    'إلكترونيات وموبايلات',
    'لابتوبات، هواتف ذكية، شاشات، وصيانة بوردات وهاردوير',
    'Smartphone',
    'tier2',
    false,
    true,
    '[
      {"id":"q_elec_device","label":"نوع الجهاز","options":["لابتوب / كمبيوتر","موبايل ذكي","شاشة أو جهاز لوحي"]},
      {"id":"q_elec_scope","label":"نوع الطلب","options":["صيانة وهاردوير","شراء جهاز جديد","قطع تبديل أصلية"]},
      {"id":"q_elec_priority","label":"الأولوية الأهم بالنسبة لك","options":["ضمان وكفالة حقيقية","أفضل سعر متاح","تسليم وإنجاز فوري"]}
    ]'::jsonb,
    2
  ),
  (
    'cat_solar',
    'طاقة شمسية وكهرباء',
    'منظومات إنفرتر، ألواح شمسية، وبطاريات ليثيوم وأنبوبية',
    'Sun',
    'tier2',
    false,
    true,
    '[
      {"id":"q_solar_power","label":"استطاعة المنظومة المطلوبة","options":["3KW (منزلي خفيف)","5KW (منزلي متكامل)","10KW فأكثر (تجاري/صناعي)"]},
      {"id":"q_solar_battery","label":"نوع البطاريات المفضل","options":["ليثيوم LiFePO4","بطاريات أنبوبية Tubular","تبديل ألواح / إنفرتر فقط"]},
      {"id":"q_solar_mount","label":"مكان التركيب","options":["سطح مبنى سكني","تركيب أرضي / مزرعة","منشأة تجارية / مكتب"]}
    ]'::jsonb,
    3
  ),
  (
    'cat_furniture',
    'أثاث ومفروشات',
    'تفصيل وتنجيد كنب، مطابخ، غرف نوم، وأعمال نجارة حديثة',
    'Armchair',
    'tier2',
    false,
    true,
    '[
      {"id":"q_furn_item","label":"نوع الأثاث أو المفروشات","options":["طقم كنب / صالون","غرفة نوم كاملة","مطبخ خشب أو ألمنيوم"]},
      {"id":"q_furn_spec","label":"المقاس والتفصيل","options":["تفصيل حسب الطلب","موديل جاهز قياسي","تجديد وتنجيد قطعة حالية"]},
      {"id":"q_furn_finish","label":"مستوى الخشب والتشطيب","options":["اقتصادي عملي","ممتاز (زان / قماش تركي)","فاخر (درجة أولى)"]}
    ]'::jsonb,
    4
  ),
  (
    'cat_printing',
    'طباعة وتغليف',
    'علب كرتونية، أكياس ورقية، بروشورات، وطباعة تجارية بالجملة',
    'Printer',
    'tier3',
    true,
    true,
    '[
      {"id":"q_print_type","label":"نوع المطبوعات","options":["علب كرتونية وتغليف منتجات","بروشورات وكروت شخصية","لافتات وبنرات إعلانية"]},
      {"id":"q_print_qty","label":"الكمية المطلوبة","options":["أقل من 500 قطعة","500 - 2000 قطعة","جملة (+5000 قطعة)"]},
      {"id":"q_print_design","label":"حالة التصميم والتشطيب","options":["التصميم جاهز للطباعة","نحتاج تصميم مع سلوفان","طباعة فاخرة + بصمة ذهبية"]}
    ]'::jsonb,
    5
  ),
  (
    'cat_contracting',
    'تعهدات وإكساء',
    'متعهدو إكساء عام، بناء، صحية، كهرباء، بلاط، جبسمبورد، دهان وعزل',
    'Hammer',
    'tier2',
    false,
    true,
    '[
      {"id":"q_cont_scope","label":"طبيعة المشروع المطلوب","options":["إكساء كامل / تسليم مفتاح","إكساء جزئي أو مرحلة محددة","ترميم وتعديلات إنشائية"]},
      {"id":"q_cont_area","label":"المساحة أو حجم الورشة","options":["أقل من 70 م² / غرفة","70 - 150 م² (شقة متوسطة)","أكثر من 150 م² / فيلا أو محل"]},
      {"id":"q_cont_materials","label":"توريد المواد","options":["أجرة يد + مواد كاملة","أجرة عمل فقط (المواد مؤمنة)","معاينة واتفاق في الموقع"]}
    ]'::jsonb,
    6
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.point_packages (
  id, name, points, price_usd, price_syp, primary_currency, active, perks, grants_verified_badge, priority_alerts, sort_order
)
VALUES
  ('pkg_starter', 'باقة البداية', 100, 12, 168000, 'USD', true, 'مناسبة لتقديم 5–12 عرض سعر سريع', false, false, 1),
  ('pkg_silver', 'الباقة الفضية', 350, 35, 490000, 'USD', true, 'تتضمن تفعيل شارة "تاجر موثق" تلقائياً', true, false, 2),
  ('pkg_gold', 'الباقة الذهبية', 1000, 85, 1190000, 'USD', true, 'أولوية التنبيهات الفورية للطلبات الكبيرة + شارة موثق', true, true, 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ad_pricing_tiers (id, name, duration_days, price_amount, currency, target_audience, active, sort_order)
VALUES
  ('ad_tier_3d', 'ظهور مميز · 3 أيام', 3, 15, 'USD', 'customers', true, 1),
  ('ad_tier_7d', 'باقة الأسبوع الذهبية · 7 أيام', 7, 350000, 'SYP', 'all', true, 2),
  ('ad_tier_30d', 'رعاية شهرية شاملة · 30 يوماً', 30, 95, 'USD', 'all', true, 3)
ON CONFLICT (id) DO NOTHING;


-- ----------------------------------------------------------------------------
-- 9. MANUAL ADMIN PROMOTION (Optional Helper alongside Auth Trigger)
-- ----------------------------------------------------------------------------
-- After a user signs up via Email/Google, you can also promote them manually:
-- UPDATE public.profiles
-- SET role = 'admin', updated_at = now()
-- WHERE lower(email) = lower('bahaaag372@gmail.com');

