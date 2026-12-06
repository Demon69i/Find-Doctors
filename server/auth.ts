import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { Role, User } from '../src/types/index.ts';

export interface StoredUserRecord extends User {
  passwordHash?: string;
  updatedAt?: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  role: Role;
  rememberMe: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: User;
  authToken?: string;
  authSession?: SessionRecord;
}

const SESSION_COOKIE_NAME = 'finddoctor_session';
const SHORT_SESSION_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMEMBER_ME_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// Server-side session store (source of truth; never trusts client-supplied role headers)
const activeSessions = new Map<string, SessionRecord>();

/**
 * Convert Bengali numerals (০-৯) to ASCII digits (0-9).
 */
function convertBengaliDigits(input: string): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  return input.replace(/[০-৯]/g, (ch) => {
    const idx = bnDigits.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

/**
 * Normalize a Bangladeshi mobile number into canonical 11-digit local format: 01[3-9]XXXXXXXX.
 * Accepts inputs like:
 *   01712345678, 017-1234-5678, 017 1234 5678, +8801712345678, 8801712345678, 008801712345678, ০১৭১২৩৪৫৬৭৮
 * Returns null if not a valid Bangladeshi mobile number.
 */
export function normalizeBangladeshMobile(rawInput: unknown): string | null {
  if (typeof rawInput !== 'string') return null;
  const ascii = convertBengaliDigits(rawInput).trim();
  if (!ascii) return null;

  // Reject inputs that contain letters or email-like symbols
  if (/[a-zA-Z@]/.test(ascii)) return null;

  let digits = ascii.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(digits)) return null;

  if (digits.startsWith('00880')) {
    digits = digits.slice(4); // 01XXXXXXXXX
  } else if (digits.startsWith('880')) {
    digits = digits.slice(2); // 01XXXXXXXXX
  } else if (digits.length === 10 && digits.startsWith('1')) {
    digits = `0${digits}`;
  }

  if (!/^01[3-9]\d{8}$/.test(digits)) {
    return null;
  }

  return digits;
}

export function isValidBangladeshMobile(rawInput: unknown): boolean {
  return normalizeBangladeshMobile(rawInput) !== null;
}

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validate password strength:
 * - At least 8 characters (max 128)
 * - Contains at least one letter (A-Z / a-z)
 * - Contains at least one digit (0-9)
 */
export function validatePasswordStrength(password: unknown): PasswordValidationResult {
  if (typeof password !== 'string') {
    return { valid: false, error: 'Password is required.' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      error: 'Password must contain at least one letter and one number.'
    };
  }
  return { valid: true };
}

/**
 * Hash a password securely using Node's memory-hard scrypt KDF with a unique 16-byte random salt.
 * Stored format: scrypt$<saltHex>$<derivedKeyHex>
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * Verify a candidate password against a stored scrypt hash using constant-time comparison.
 */
export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || typeof password !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const storedKey = Buffer.from(keyHex, 'hex');
    const candidateKey = crypto.scryptSync(password, salt, storedKey.length, { N: 16384, r: 8, p: 1 });
    if (storedKey.length !== candidateKey.length) return false;
    return crypto.timingSafeEqual(storedKey, candidateKey);
  } catch {
    return false;
  }
}

/**
 * Hash an OTP code with salt so raw OTP codes are not stored in plaintext in memory.
 */
export function hashOtpCode(code: string, salt: string): string {
  return crypto.createHmac('sha256', salt).update(code).digest('hex');
}

export function verifyOtpCodeHash(code: string, salt: string, expectedHex: string): boolean {
  try {
    const candidate = Buffer.from(hashOtpCode(code, salt), 'hex');
    const expected = Buffer.from(expectedHex, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Strip sensitive credential fields before sending user objects to clients.
 */
export function sanitizeUser(record: StoredUserRecord): User {
  const { passwordHash: _passwordHash, updatedAt: _updatedAt, ...safeUser } = record;
  return safeUser;
}

/**
 * Create a new authenticated server-side session for a user.
 */
export function createSession(user: User, rememberMe = false): SessionRecord {
  const token = generateSecureToken(32);
  const now = Date.now();
  const ttl = rememberMe ? REMEMBER_ME_SESSION_MS : SHORT_SESSION_MS;
  const session: SessionRecord = {
    token,
    userId: user.id,
    role: user.role,
    rememberMe,
    createdAt: now,
    expiresAt: now + ttl
  };
  activeSessions.set(token, session);
  return session;
}

export function revokeSession(token?: string | null): void {
  if (!token) return;
  activeSessions.delete(token);
}

export function revokeAllUserSessions(userId: string): void {
  for (const [token, session] of activeSessions.entries()) {
    if (session.userId === userId) {
      activeSessions.delete(token);
    }
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    const val = pair.slice(eqIndex + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }

  return null;
}

export function setSessionCookie(res: Response, session: SessionRecord): void {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ];

  if (session.rememberMe) {
    parts.push(`Max-Age=${Math.floor(REMEMBER_ME_SESSION_MS / 1000)}`);
  }

  if (isProd) {
    parts.push('Secure');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isProd) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

/**
 * Middleware factory that attaches `req.authUser` strictly from a valid server-side session.
 */
export function createSessionMiddleware(resolveUserById: (id: string) => StoredUserRecord | undefined) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const token = extractSessionToken(req);
    if (!token) {
      return next();
    }

    const session = activeSessions.get(token);
    if (!session) {
      return next();
    }

    if (Date.now() > session.expiresAt) {
      activeSessions.delete(token);
      return next();
    }

    const storedUser = resolveUserById(session.userId);
    if (!storedUser) {
      activeSessions.delete(token);
      return next();
    }

    req.authSession = session;
    req.authToken = token;
    req.authUser = sanitizeUser(storedUser);
    next();
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({
      error: 'Authentication required. Please log in to continue.',
      code: 'UNAUTHENTICATED'
    });
  }
  next();
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({
        error: 'Authentication required. Please log in to continue.',
        code: 'UNAUTHENTICATED'
      });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        code: 'FORBIDDEN'
      });
    }
    next();
  };
}

/**
 * Extract normalized client IP address for rate limiting and audit logging.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * Sanitize plain user-supplied text to prevent control-character injection and stored HTML/XSS.
 */
export function sanitizeText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Iframe-safe HTTP security headers middleware.
 * Intentionally avoids X-Frame-Options: DENY so embedded previews continue to render cleanly.
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
  next();
}

/**
 * CSRF protection for cookie-authenticated state-changing API requests.
 * Validates Origin/Referer against the request host, localhost dev origins, and ALLOWED_ORIGINS.
 * Bearer-token authenticated API calls and non-cookie requests bypass CSRF origin checks safely.
 */
export function csrfProtectionMiddleware(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  if (!req.path.startsWith('/api/')) {
    return next();
  }

  // Requests using Authorization: Bearer are immune to ambient cookie CSRF
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return next();
  }

  const hasSessionCookie = (req.headers.cookie || '').includes(`${SESSION_COOKIE_NAME}=`);
  if (!hasSessionCookie) {
    return next();
  }

  const originHeader = req.headers.origin || req.headers.referer;
  if (!originHeader) {
    return next();
  }

  try {
    const originUrl = new URL(originHeader);
    const reqHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const isSameHost = reqHost && originUrl.host.toLowerCase() === reqHost.toLowerCase();
    const isLocalDev = originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1';
    const isExplicitlyAllowed = allowedOrigins.some(allowed => allowed === originUrl.origin);

    if (isSameHost || isLocalDev || isExplicitlyAllowed) {
      return next();
    }

    return res.status(403).json({
      error: 'Cross-site request blocked for security reasons.',
      code: 'CSRF_ORIGIN_MISMATCH'
    });
  } catch {
    return res.status(403).json({
      error: 'Invalid request origin header.',
      code: 'CSRF_INVALID_ORIGIN'
    });
  }
}

// Login brute-force protection & temporary cooldown store
interface LoginAttemptState {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
const loginAttemptStore = new Map<string, LoginAttemptState>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const state = loginAttemptStore.get(key);
  if (!state) return { allowed: true, retryAfterSeconds: 0 };

  if (state.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((state.lockedUntil - now) / 1000))
    };
  }

  if (now - state.windowStart > LOGIN_WINDOW_MS) {
    loginAttemptStore.delete(key);
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(key: string): { locked: boolean; remainingAttempts: number; retryAfterSeconds: number } {
  const now = Date.now();
  let state = loginAttemptStore.get(key);
  if (!state || now - state.windowStart > LOGIN_WINDOW_MS) {
    state = { failures: 0, windowStart: now, lockedUntil: 0 };
  }
  state.failures += 1;
  if (state.failures >= LOGIN_MAX_FAILURES) {
    state.lockedUntil = now + LOGIN_COOLDOWN_MS;
    loginAttemptStore.set(key, state);
    return {
      locked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(LOGIN_COOLDOWN_MS / 1000)
    };
  }
  loginAttemptStore.set(key, state);
  return {
    locked: false,
    remainingAttempts: Math.max(0, LOGIN_MAX_FAILURES - state.failures),
    retryAfterSeconds: 0
  };
}

export function clearLoginFailures(key: string): void {
  loginAttemptStore.delete(key);
}

// General sliding-window rate limiter for registration / OTP / booking endpoints
const genericRateStore = new Map<string, number[]>();

export function checkSlidingRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (genericRateStore.get(key) || []).filter(ts => ts > cutoff);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    genericRateStore.set(key, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  genericRateStore.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

