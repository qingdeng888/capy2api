import { CAPY_FAPI, CAPY_APP_ORIGIN } from './capy/adapters/capy/endpoints.mjs';
import { UA } from './capy/adapters/capy/client-version.mjs';
import { CapyError } from './capy/domain/errors.mjs';

function bearerOf(value) {
  return String(value || '').replace(/^Bearer\s+/iu, '').trim();
}

function clerkErrorMessage(env, fallback) {
  const first = Array.isArray(env?.errors) ? env.errors[0] : null;
  if (!first) return fallback;
  return first.long_message || first.longMessage || first.message || fallback;
}

async function fapiCall(fetchImpl, path, { method = 'POST', form, clientJwt = '', origin = '' } = {}) {
  const headers = {
    accept: 'application/json',
    'user-agent': UA,
  };
  if (origin) headers.origin = origin;
  if (clientJwt) headers.authorization = `Bearer ${bearerOf(clientJwt)}`;
  let body;
  if (form !== undefined) {
    headers['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(form).toString();
  }
  const res = await fetchImpl(`${CAPY_FAPI}${path}`, { method, headers, body, signal: AbortSignal.timeout(30000) });
  const rotated = bearerOf(res.headers.get('authorization') || '');
  const text = await res.text();
  let env = null;
  try {
    env = text ? JSON.parse(text) : null;
  } catch {}
  if (!res.ok || (env && Array.isArray(env.errors) && env.errors.length)) {
    throw new CapyError('sign_in_required', clerkErrorMessage(env, `Clerk ${method} ${path} → HTTP ${res.status}`), { status: res.status });
  }
  return { env: env || {}, rotated: rotated && rotated !== 'null' ? rotated : '' };
}

function extractAttempt(env) {
  const resp = env?.response || env || {};
  return {
    attemptId: String(resp.id || resp.sign_in?.id || env?.client?.sign_in?.id || ''),
    status: String(resp.status || env?.client?.sign_in?.status || ''),
    clientId: String(env?.client?.id || ''),
  };
}

function extractSuccess(env) {
  const resp = env?.response || {};
  let sessionId = String(resp.created_session_id || '');
  let userId = '';
  const sessions = Array.isArray(env?.client?.sessions) ? env.client.sessions : [];
  for (const s of sessions) {
    if (!s || !s.id) continue;
    if (!sessionId) sessionId = s.id;
    if (s.id === sessionId) userId = String(s.user_id || '');
  }
  const status = String(env?.client?.sign_in?.status || resp.status || '');
  return { status, sessionId, userId, clientId: String(env?.client?.id || '') };
}

function ensureEmail(email) {
  const text = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
    throw new CapyError('invalid_request', '请输入有效的邮箱地址');
  }
  return text;
}

/**
 * Clerk email+password sign-in. Returns {clientJwt, sessionId, userId}.
 * Two steps on purpose: identify, then submit the password factor.
 */
export async function signInWithPassword(fetchImpl, email, password) {
  const identifier = ensureEmail(email);
  if (!password) throw new CapyError('invalid_request', '请输入密码');
  const identify = await fapiCall(fetchImpl, '/v1/client/sign_ins', {
    method: 'POST',
    form: { identifier },
  });
  const attempt = extractAttempt(identify.env);
  if (!attempt.attemptId) throw new CapyError('upstream_error', 'Clerk 没有返回登录 attempt id');
  if (attempt.status === 'needs_identifier') {
    throw new CapyError('sign_in_required', 'Capy 不认识这个邮箱，请确认账号存在');
  }
  const clientJwt = identify.rotated;
  if (!clientJwt) throw new CapyError('upstream_error', 'Clerk 没有返回客户端令牌');
  const attemptRes = await fapiCall(fetchImpl, `/v1/client/sign_ins/${encodeURIComponent(attempt.attemptId)}/attempt_first_factor`, {
    method: 'POST',
    form: { strategy: 'password', password: String(password) },
    clientJwt,
  });
  const result = extractSuccess(attemptRes.env);
  if (result.status && result.status !== 'complete') {
    throw new CapyError('sign_in_required', `账号需要额外验证（${result.status}），请改用验证码/Cookie 登录`);
  }
  if (!result.sessionId) throw new CapyError('upstream_error', '登录完成但没有返回 Clerk 会话');
  return {
    clientJwt: attemptRes.rotated || clientJwt,
    sessionId: result.sessionId,
    userId: result.userId,
    source: 'password',
  };
}

/** Send a Clerk email verification code. Returns {attemptId, clientJwt, status, supported}. */
export async function startEmailCode(fetchImpl, email) {
  const identifier = ensureEmail(email);
  const res = await fapiCall(fetchImpl, '/v1/client/sign_ins', {
    method: 'POST',
    form: { identifier, strategy: 'email_code' },
  });
  const attempt = extractAttempt(res.env);
  if (!attempt.attemptId) throw new CapyError('upstream_error', 'Clerk 没有返回验证 attempt id');
  if (!res.rotated) throw new CapyError('upstream_error', 'Clerk 没有返回客户端令牌');
  const factors = Array.isArray(res.env?.response?.supported_first_factors)
    ? res.env.response.supported_first_factors.map((f) => f?.strategy).filter(Boolean)
    : [];
  return {
    attemptId: attempt.attemptId,
    clientJwt: res.rotated,
    status: attempt.status,
    factors,
  };
}

/** Complete the email code sign-in. */
export async function verifyEmailCode(fetchImpl, attemptId, clientJwt, code) {
  if (!attemptId || !clientJwt) throw new CapyError('invalid_request', '验证码登录状态已失效，请重新发送验证码');
  const trimmed = String(code || '').trim();
  if (!trimmed) throw new CapyError('invalid_request', '请输入邮箱验证码');
  const res = await fapiCall(fetchImpl, `/v1/client/sign_ins/${encodeURIComponent(attemptId)}/attempt_first_factor`, {
    method: 'POST',
    form: { strategy: 'email_code', code: trimmed },
    clientJwt,
  });
  const result = extractSuccess(res.env);
  if (result.status && result.status !== 'complete') {
    throw new CapyError('sign_in_required', `验证码登录还需要额外步骤（${result.status}），请改用密码/Cookie 登录`);
  }
  if (!result.sessionId) throw new CapyError('upstream_error', '验证完成但没有返回 Clerk 会话');
  return {
    clientJwt: res.rotated || clientJwt,
    sessionId: result.sessionId,
    userId: result.userId,
    source: 'email_code',
  };
}

export { CAPY_APP_ORIGIN };
