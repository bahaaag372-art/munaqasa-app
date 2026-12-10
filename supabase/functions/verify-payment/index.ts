// Supabase Edge Function: verify-payment
// Verifies merchant top-up payments in either:
// 1. 'manual' mode: fast Admin Dashboard review queue ('pending')
// 2. 'api' mode: automated verification via ShamCash API secrets with strict amount & replay checks

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface VerifyPaymentRequestBody {
  package_id?: string;
  provider_transaction_id?: string;
  provider?: string;
  currency?: 'USD' | 'SYP';
  receipt_note?: string;
  receipt_image_url?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isSafeHttpsGatewayUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return jsonResponse(
      { ok: false, error: 'إعدادات الخادم غير مكتملة (Supabase environment missing).' },
      500
    );
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ ok: false, error: 'يرجى تسجيل الدخول أولاً لإتمام عملية الشحن.' }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ ok: false, error: 'انتهت جلسة الدخول أو الرمز غير صالح.' }, 401);
  }

  let body: VerifyPaymentRequestBody;
  try {
    body = (await req.json()) as VerifyPaymentRequestBody;
  } catch {
    return jsonResponse({ ok: false, error: 'صيغة الطلب غير صالحة (JSON).' }, 400);
  }

  const packageId = typeof body.package_id === 'string' ? body.package_id.trim() : '';
  const providerTransactionId =
    typeof body.provider_transaction_id === 'string' ? body.provider_transaction_id.trim() : '';
  const provider = body.provider === 'shamcash' || !body.provider ? 'shamcash' : '';
  const receiptNote =
    typeof body.receipt_note === 'string' ? body.receipt_note.trim().slice(0, 400) : '';
  const receiptImageUrl =
    typeof body.receipt_image_url === 'string' ? body.receipt_image_url.trim().slice(0, 1000) : null;

  if (!packageId) {
    return jsonResponse({ ok: false, error: 'يرجى اختيار باقة النقاط.' }, 400);
  }

  if (
    providerTransactionId.length < 4 ||
    providerTransactionId.length > 100 ||
    !/^[A-Za-z0-9._:/-]+$/.test(providerTransactionId)
  ) {
    return jsonResponse(
      { ok: false, error: 'رقم الحوالة غير صالح (4 إلى 100 محرفاً بالإنجليزية والأرقام).' },
      400
    );
  }

  if (!provider) {
    return jsonResponse({ ok: false, error: 'مزود الدفع غير مدعوم حالياً.' }, 400);
  }

  // 1. Verify merchant profile exists
  const { data: merchantProfile, error: profileErr } = await adminClient
    .from('profiles')
    .select('id, role, shop_name, display_name, points_balance, is_verified')
    .eq('id', user.id)
    .maybeSingle();

  if (profileErr || !merchantProfile) {
    return jsonResponse({ ok: false, error: 'تعذر العثور على ملف التاجر.' }, 403);
  }

  if (merchantProfile.role !== 'merchant' && merchantProfile.role !== 'admin') {
    return jsonResponse({ ok: false, error: 'شحن الباقات مخصص لحسابات التجار فقط.' }, 403);
  }

  // 2. Check duplicate provider_transaction_id across payment_transactions and topup_requests
  const [{ data: existingTx }, { data: existingTopUp }] = await Promise.all([
    adminClient
      .from('payment_transactions')
      .select('id, status')
      .ilike('provider_transaction_id', providerTransactionId)
      .maybeSingle(),
    adminClient
      .from('topup_requests')
      .select('id, status')
      .ilike('transaction_ref', providerTransactionId)
      .maybeSingle(),
  ]);

  if (existingTx || existingTopUp) {
    return jsonResponse(
      {
        ok: false,
        code: 'DUPLICATE_TRANSACTION_ID',
        error: 'رقم الحوالة (provider_transaction_id) مستخدم مسبقاً! يرجى التحقق وإدخال رقم عملية فريد.',
      },
      409
    );
  }

  // 3. Read authoritative package & app settings from DB (never trust client-submitted price/points)
  const [{ data: pkg, error: pkgErr }, { data: settings }] = await Promise.all([
    adminClient
      .from('point_packages')
      .select('id, name, points, price_usd, price_syp, primary_currency, active, grants_verified_badge')
      .eq('id', packageId)
      .maybeSingle(),
    adminClient
      .from('app_settings')
      .select('sham_cash_enabled, sham_cash_disabled_message, payment_verification_mode, sham_cash_api_merchant_code')
      .limit(1)
      .maybeSingle(),
  ]);

  if (pkgErr || !pkg || pkg.active === false) {
    return jsonResponse({ ok: false, error: 'الباقة المختارة غير متوفرة حالياً.' }, 404);
  }

  if (settings && settings.sham_cash_enabled === false) {
    return jsonResponse(
      {
        ok: false,
        error: settings.sham_cash_disabled_message || 'بوابة شام كاش متوقفة مؤقتاً.',
      },
      403
    );
  }

  const selectedCurrency: 'USD' | 'SYP' =
    body.currency === 'SYP' || body.currency === 'USD'
      ? body.currency
      : pkg.primary_currency === 'SYP'
        ? 'SYP'
        : 'USD';

  const expectedAmount =
    selectedCurrency === 'SYP' ? Number(pkg.price_syp) : Number(pkg.price_usd);
  const pointsAmount = Number(pkg.points);
  const verificationMode: 'manual' | 'api' =
    settings?.payment_verification_mode === 'api' ? 'api' : 'manual';

  const merchantName =
    String(merchantProfile.shop_name || merchantProfile.display_name || 'تاجر مناقصة');
  const packageLabel = `${pkg.name} (${pointsAmount} نقطة)`;
  const txId = `ptx_${crypto.randomUUID().replaceAll('-', '')}`;
  const topUpId = `topup_${crypto.randomUUID().replaceAll('-', '')}`;
  const nowIso = new Date().toISOString();

  // Helper to record pending transaction + linked topup_requests row for Admin fast review
  const createPendingReviewRecord = async (
    modeTag: 'manual' | 'api_awaiting_secrets',
    extraMeta: Record<string, unknown> = {}
  ) => {
    const rawResponse = {
      mode: modeTag,
      currency: selectedCurrency,
      expected_amount: expectedAmount,
      receipt_note: receiptNote || null,
      submitted_at: nowIso,
      ...extraMeta,
    };

    const { data: insertedTx, error: txInsertErr } = await adminClient
      .from('payment_transactions')
      .insert({
        id: txId,
        merchant_id: user.id,
        package_id: pkg.id,
        points_amount: pointsAmount,
        amount: expectedAmount,
        provider,
        provider_transaction_id: providerTransactionId,
        status: 'pending',
        raw_response: rawResponse,
        created_at: nowIso,
      })
      .select('*')
      .single();

    if (txInsertErr) {
      if (txInsertErr.code === '23505') {
        return jsonResponse(
          {
            ok: false,
            code: 'DUPLICATE_TRANSACTION_ID',
            error: 'رقم الحوالة مستخدم مسبقاً.',
          },
          409
        );
      }
      return jsonResponse({ ok: false, error: 'تعذر تسجيل معاملة الدفع.' }, 500);
    }

    await adminClient.from('topup_requests').insert({
      id: topUpId,
      merchant_id: user.id,
      merchant_name: merchantName,
      package_id: pkg.id,
      package_name: packageLabel,
      points: pointsAmount,
      amount_usd: Number(pkg.price_usd),
      amount_syp: Number(pkg.price_syp),
      currency: selectedCurrency,
      transaction_ref: providerTransactionId,
      receipt_note: receiptNote || 'تحويل شام كاش',
      receipt_image_url: receiptImageUrl,
      status: 'pending',
      created_at: nowIso,
    });

    return jsonResponse({
      ok: true,
      mode: modeTag === 'manual' ? 'manual' : 'manual_fallback',
      status: 'pending',
      message:
        modeTag === 'manual'
          ? 'تم استلام الحوالة بنجاح وهي الآن بوضع المراجعة السريعة من لوحة الإدارة.'
          : 'الربط الآلي عبر API مفعل ولكن مفاتيح ShamCash غير مضبوطة على الخادم بعد؛ تم تحويل الحوالة للمراجعة السريعة في لوحة الإدارة.',
      transaction: insertedTx,
    });
  };

  // 4A. Manual Review Mode
  if (verificationMode === 'manual') {
    return await createPendingReviewRecord('manual');
  }

  // 4B. Automated ShamCash API Mode (uses server-side Supabase Secrets only)
  const shamCashBaseUrl = Deno.env.get('SHAMCASH_API_BASE_URL')?.trim() || '';
  const shamCashApiKey = Deno.env.get('SHAMCASH_API_KEY')?.trim() || '';
  const shamCashApiSecret = Deno.env.get('SHAMCASH_API_SECRET')?.trim() || '';

  if (!shamCashBaseUrl || !shamCashApiKey) {
    return await createPendingReviewRecord('api_awaiting_secrets', {
      fallback: 'manual_review',
    });
  }

  if (!isSafeHttpsGatewayUrl(shamCashBaseUrl)) {
    return jsonResponse(
      { ok: false, error: 'رابط بوابة ShamCash API غير مهيأ بشكل آمن (HTTPS مطلوب).' },
      500
    );
  }

  // Call external ShamCash verification endpoint
  let gatewayJson: Record<string, unknown> = {};
  let gatewayOk = false;
  try {
    const verifyEndpoint = `${shamCashBaseUrl.replace(/\/+$/, '')}/transactions/verify`;
    const gatewayRes = await fetch(verifyEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${shamCashApiKey}`,
        'X-API-Key': shamCashApiKey,
        ...(shamCashApiSecret ? { 'X-API-Secret': shamCashApiSecret } : {}),
        ...(settings?.sham_cash_api_merchant_code
          ? { 'X-Merchant-Code': String(settings.sham_cash_api_merchant_code) }
          : {}),
      },
      body: JSON.stringify({
        transaction_id: providerTransactionId,
        expected_amount: expectedAmount,
        currency: selectedCurrency,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    gatewayOk = gatewayRes.ok;
    const textPayload = await gatewayRes.text();
    try {
      gatewayJson = textPayload ? (JSON.parse(textPayload) as Record<string, unknown>) : {};
    } catch {
      gatewayJson = { raw_text: textPayload.slice(0, 500), http_status: gatewayRes.status };
    }
  } catch (err) {
    const { data: failedTx } = await adminClient
      .from('payment_transactions')
      .insert({
        id: txId,
        merchant_id: user.id,
        package_id: pkg.id,
        points_amount: pointsAmount,
        amount: expectedAmount,
        provider,
        provider_transaction_id: providerTransactionId,
        status: 'failed',
        raw_response: {
          mode: 'api',
          gateway_error: err instanceof Error ? err.message : 'Network timeout',
          checked_at: nowIso,
        },
        created_at: nowIso,
      })
      .select('*')
      .maybeSingle();

    return jsonResponse(
      {
        ok: false,
        mode: 'api',
        status: 'failed',
        error: 'تعذر الاتصال ببوابة ShamCash API للتحقق من الحوالة.',
        transaction: failedTx,
      },
      502
    );
  }

  // Validate ShamCash gateway status & exact paid amount/currency
  const gatewayStatus = String(gatewayJson.status ?? '').toLowerCase();
  const isVerifiedByGateway =
    gatewayOk &&
    (gatewayJson.verified === true ||
      gatewayStatus === 'completed' ||
      gatewayStatus === 'paid' ||
      gatewayStatus === 'success');
  const paidAmount = Number(
    gatewayJson.paid_amount ?? gatewayJson.amount ?? gatewayJson.value ?? NaN
  );
  const paidCurrency =
    typeof gatewayJson.currency === 'string'
      ? gatewayJson.currency.trim().toUpperCase()
      : selectedCurrency;
  const amountMatches =
    Number.isFinite(paidAmount) && Math.abs(paidAmount - expectedAmount) <= 0.01;
  const currencyMatches = paidCurrency === selectedCurrency;

  if (!isVerifiedByGateway || !amountMatches || !currencyMatches) {
    const { data: failedTx, error: failedErr } = await adminClient
      .from('payment_transactions')
      .insert({
        id: txId,
        merchant_id: user.id,
        package_id: pkg.id,
        points_amount: pointsAmount,
        amount: expectedAmount,
        provider,
        provider_transaction_id: providerTransactionId,
        status: 'failed',
        raw_response: {
          mode: 'api',
          gateway_response: gatewayJson,
          expected_amount: expectedAmount,
          expected_currency: selectedCurrency,
          amount_matches: amountMatches,
          currency_matches: currencyMatches,
          checked_at: nowIso,
        },
        created_at: nowIso,
      })
      .select('*')
      .maybeSingle();

    if (failedErr?.code === '23505') {
      return jsonResponse(
        { ok: false, code: 'DUPLICATE_TRANSACTION_ID', error: 'رقم الحوالة مستخدم مسبقاً.' },
        409
      );
    }

    return jsonResponse(
      {
        ok: false,
        mode: 'api',
        status: 'failed',
        error: !amountMatches || !currencyMatches
          ? 'قيمة الحوالة أو العملة في ShamCash لا تطابق قيمة الباقة المطلوبة.'
          : 'لم يتم تأكيد الحوالة من قبل بوابة ShamCash.',
        transaction: failedTx,
      },
      422
    );
  }

  // 5. Verified match! Record completed transaction and credit merchant points
  const { data: completedTx, error: completeInsertErr } = await adminClient
    .from('payment_transactions')
    .insert({
      id: txId,
      merchant_id: user.id,
      package_id: pkg.id,
      points_amount: pointsAmount,
      amount: expectedAmount,
      provider,
      provider_transaction_id: providerTransactionId,
      status: 'completed',
      raw_response: {
        mode: 'api',
        gateway_response: gatewayJson,
        verified_at: nowIso,
      },
      created_at: nowIso,
    })
    .select('*')
    .single();

  if (completeInsertErr) {
    if (completeInsertErr.code === '23505') {
      return jsonResponse(
        { ok: false, code: 'DUPLICATE_TRANSACTION_ID', error: 'رقم الحوالة مستخدم مسبقاً.' },
        409
      );
    }
    return jsonResponse({ ok: false, error: 'تعذر حفظ معاملة الدفع المؤكدة.' }, 500);
  }

  const nextBalance = Number(merchantProfile.points_balance ?? 0) + pointsAmount;
  const grantBadge = Boolean(pkg.grants_verified_badge);

  await adminClient
    .from('profiles')
    .update({
      points_balance: nextBalance,
      ...(grantBadge ? { is_verified: true, verification_status: 'verified' } : {}),
    })
    .eq('id', user.id);

  await adminClient.from('topup_requests').insert({
    id: topUpId,
    merchant_id: user.id,
    merchant_name: merchantName,
    package_id: pkg.id,
    package_name: packageLabel,
    points: pointsAmount,
    amount_usd: Number(pkg.price_usd),
    amount_syp: Number(pkg.price_syp),
    currency: selectedCurrency,
    transaction_ref: providerTransactionId,
    receipt_note: receiptNote || 'تأكيد تلقائي عبر ShamCash API',
    receipt_image_url: receiptImageUrl,
    status: 'approved',
    reviewed_by: 'shamcash_api',
    reviewed_at: nowIso,
    created_at: nowIso,
  });

  await adminClient.from('point_ledger').insert({
    id: `led_${crypto.randomUUID().replaceAll('-', '')}`,
    merchant_id: user.id,
    type: 'topup',
    amount: pointsAmount,
    description: `شحن تلقائي (${packageLabel}) · ShamCash #${providerTransactionId}`,
    reference_id: txId,
    created_at: nowIso,
  });

  return jsonResponse({
    ok: true,
    mode: 'api',
    status: 'completed',
    new_balance: nextBalance,
    message: 'تم التحقق من الحوالة عبر ShamCash API وإضافة النقاط لمحفظتك فوراً.',
    transaction: completedTx,
  });
});
