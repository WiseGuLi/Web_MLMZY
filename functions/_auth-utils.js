// Cloudflare Pages Functions 共享认证工具库（不导出 onRequest*，不会暴露为路由）
// 依赖绑定：
//   - USERS_DB (D1: web_mlm_users)
//   - PRIVATE_R2 (R2: guli-web-mlm-private)
//   - RESEND_API_KEY / RESEND_FROM / TURNSTILE_SECRET_KEY / TURNSTILE_SITE_KEY / AUTH_JWT_SECRET

export const SESSION_COOKIE_NAME = 'mlmzy_session';
export const ALLOWED_REMEMBER_DAYS = [7, 14, 30, 60, 90];
export const DEFAULT_REMEMBER_DAYS = 30;
export const CODE_TTL_SECONDS = 600; // 验证码 10 分钟有效
export const CODE_COOLDOWN_SECONDS = 60; // 同邮箱 60 秒发送间隔
export const CODE_EMAIL_DAILY_LIMIT = 5; // 同邮箱 24 小时最多 5 次
export const CODE_IP_HOURLY_LIMIT = 10; // 同 IP 每小时最多 10 次
export const CODE_GLOBAL_DAILY_LIMIT = 90; // 全站 24 小时熔断上限（低于 Resend 100/天免费额度）
export const CODE_MAX_ATTEMPTS = 5; // 单个验证码最多输错 5 次
export const LOGIN_FAIL_WINDOW_SECONDS = 900; // 登录防爆破窗口：15 分钟
export const LOGIN_FAIL_MAX_PER_TARGET = 8; // 同账号或同 IP 15 分钟内最多输错 8 次

const RESERVED_USERNAMES = [
    'admin', 'administrator', 'root', 'system', 'sysadmin', 'superuser',
    'moderator', 'staff', 'official', 'support', 'webmaster', 'owner',
    'mlmzy', '站长', '站長', '管理员', '管理員', '官方', '系统',
    '系統', '客服', '超管', '运营', '運營', '审核', '審核', '游客', '遊客'
];

export function jsonResponse(payload, status = 200, extraHeaders = {}) {
    const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
    });
    for (const [k, v] of Object.entries(extraHeaders || {})) {
        if (Array.isArray(v)) {
            v.forEach((item) => headers.append(k, item));
        } else if (v !== undefined && v !== null) {
            headers.set(k, String(v));
        }
    }
    return new Response(JSON.stringify(payload), { status, headers });
}

export function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const enc = new TextEncoder();
    const bufA = enc.encode(a);
    const bufB = enc.encode(b);
    if (bufA.length !== bufB.length) return false;
    let diff = 0;
    for (let i = 0; i < bufA.length; i++) {
        diff |= bufA[i] ^ bufB[i];
    }
    return diff === 0;
}

export function bytesToHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
        out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
}

export function hexToBytes(hex) {
    if (typeof hex !== 'string' || hex.length % 2 !== 0) return new Uint8Array(0);
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) {
        out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
}

function base64UrlEncodeBytes(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeString(str) {
    return base64UrlEncodeBytes(new TextEncoder().encode(str));
}

function base64UrlDecodeToBytes(str) {
    if (typeof str !== 'string' || !str) return null;
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    try {
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
}

export async function sha256Hex(text) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
    return bytesToHex(new Uint8Array(digest));
}

export function randomHex(byteLen = 16) {
    const buf = new Uint8Array(byteLen);
    crypto.getRandomValues(buf);
    return bytesToHex(buf);
}

export function generateSixDigitCode() {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
}

export async function hashPassword(password, saltHex = '') {
    const salt = saltHex ? hexToBytes(saltHex) : (() => {
        const b = new Uint8Array(16);
        crypto.getRandomValues(b);
        return b;
    })();
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            salt,
            iterations: 100000,
            hash: 'SHA-256'
        },
        keyMaterial,
        256
    );
    return {
        saltHex: bytesToHex(salt),
        hashHex: bytesToHex(new Uint8Array(derived))
    };
}

export async function verifyPassword(password, saltHex, expectedHashHex) {
    if (!password || !saltHex || !expectedHashHex) return false;
    const { hashHex } = await hashPassword(password, saltHex);
    return constantTimeEqual(hashHex, expectedHashHex);
}

export function normalizeRememberDays(value) {
    const n = Number(value);
    return ALLOWED_REMEMBER_DAYS.includes(n) ? n : DEFAULT_REMEMBER_DAYS;
}

export function validateEmail(raw) {
    const email = String(raw || '').trim().toLowerCase();
    if (!email) return { ok: false, error: '请输入邮箱地址。' };
    if (email.length < 5 || email.length > 120) {
        return { ok: false, error: '邮箱地址长度不正确。' };
    }
    const re = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
    if (!re.test(email)) {
        return { ok: false, error: '邮箱格式不正确，请检查后再试。' };
    }
    return { ok: true, email };
}

export function validateUsername(raw) {
    const username = String(raw || '').trim();
    if (!username) return { ok: false, error: '请输入用户名。' };
    const chars = Array.from(username);
    if (chars.length < 2 || chars.length > 16) {
        return { ok: false, error: '用户名长度需为 2～16 个字符。' };
    }
    if (!/^[\u4e00-\u9fffA-Za-z0-9_]+$/.test(username)) {
        return { ok: false, error: '用户名仅支持中文、英文字母、数字和下划线。' };
    }
    const lower = username.toLowerCase();
    for (const word of RESERVED_USERNAMES) {
        if (lower === word || (word.length >= 2 && lower.includes(word))) {
            return { ok: false, error: '该用户名包含系统保留词，请换一个名称。' };
        }
    }
    return { ok: true, username, usernameLower: lower };
}

export function validatePassword(raw) {
    const password = typeof raw === 'string' ? raw : '';
    if (!password) return { ok: false, error: '请输入密码。' };
    if (password.length < 8 || password.length > 20) {
        return { ok: false, error: '密码长度需为 8～20 位。' };
    }
    if (!/^[\x21-\x7E]{8,20}$/.test(password)) {
        return { ok: false, error: '密码仅支持英文字母、数字和常见符号，不能包含空格或中文。' };
    }
    const hasDigit = /\d/.test(password);
    const hasLetterOrSymbol = /[A-Za-z]|[^A-Za-z0-9]/.test(password);
    if (!hasDigit || !hasLetterOrSymbol) {
        return { ok: false, error: '密码需同时包含数字，以及字母或特殊符号（如下划线）。' };
    }
    return { ok: true, password };
}

export function getClientIp(request) {
    const cfIp = request.headers.get('CF-Connecting-IP');
    if (cfIp) return cfIp.trim();
    const xff = request.headers.get('X-Forwarded-For');
    if (xff) return xff.split(',')[0].trim();
    return '0.0.0.0';
}

export function isHttpsRequest(request) {
    try {
        return new URL(request.url).protocol === 'https:';
    } catch {
        return true;
    }
}

/**
 * 同源校验（防御跨站 CSRF 伪造状态变更请求）：
 * 若请求带了 Origin 头，必须与当前站点同源；同时允许同站浏览器正常发出的无 Origin 请求（配合 SameSite=Lax Cookie）。
 */
export function assertSameOrigin(request) {
    const origin = request.headers.get('Origin');
    if (!origin) return { ok: true };
    try {
        const reqOrigin = new URL(request.url).origin;
        if (new URL(origin).origin === reqOrigin) return { ok: true };
    } catch {}
    return {
        ok: false,
        response: jsonResponse({ ok: false, error: '非法跨站请求，已拦截。' }, 403)
    };
}

/**
 * 解析 D1 中存的 UTC+8 时间字符串（YYYY-MM-DD HH:MM:SS）为毫秒时间戳
 */
export function parseUtc8TimestampMs(str) {
    if (!str || typeof str !== 'string') return 0;
    const iso = str.trim().replace(' ', 'T') + '+08:00';
    const ts = Date.parse(iso);
    return Number.isFinite(ts) ? ts : 0;
}

async function hmacSign(data, secret) {
    const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(String(secret)),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
    return base64UrlEncodeBytes(new Uint8Array(sig));
}

export async function signSessionToken(payload, secret) {
    const headerB64 = base64UrlEncodeString(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payloadB64 = base64UrlEncodeString(JSON.stringify(payload));
    const sigB64 = await hmacSign(`${headerB64}.${payloadB64}`, secret);
    return `${headerB64}.${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(token, secret) {
    if (!token || !secret || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = await hmacSign(`${headerB64}.${payloadB64}`, secret);
    if (!constantTimeEqual(sigB64, expectedSig)) return null;
    const raw = base64UrlDecodeToBytes(payloadB64);
    if (!raw) return null;
    try {
        const payload = JSON.parse(new TextDecoder().decode(raw));
        const nowSec = Math.floor(Date.now() / 1000);
        if (!payload || typeof payload.uid !== 'number' || typeof payload.exp !== 'number') {
            return null;
        }
        if (payload.exp <= nowSec) return null;
        return payload;
    } catch {
        return null;
    }
}

export function parseCookie(request, name) {
    const header = request.headers.get('Cookie') || '';
    if (!header) return '';
    const parts = header.split(';');
    for (const part of parts) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const k = part.slice(0, idx).trim();
        if (k === name) {
            return decodeURIComponent(part.slice(idx + 1).trim());
        }
    }
    return '';
}

export function buildSessionCookie(token, rememberDays, isHttps) {
    const maxAge = normalizeRememberDays(rememberDays) * 86400;
    const attrs = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${maxAge}`
    ];
    if (isHttps) attrs.push('Secure');
    return attrs.join('; ');
}

export function buildClearSessionCookie(isHttps) {
    const attrs = [
        `${SESSION_COOKIE_NAME}=`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=0'
    ];
    if (isHttps) attrs.push('Secure');
    return attrs.join('; ');
}

export function formatPublicUser(row, rememberDays = DEFAULT_REMEMBER_DAYS) {
    const hasAvatar = Boolean(row && row.avatar_key);
    const avatarVer = Number((row && row.avatar_ver) || 0);
    return {
        id: Number(row.id),
        username: String(row.username || ''),
        email: String(row.email || ''),
        hasAvatar,
        avatarVer,
        avatarUrl: hasAvatar ? `/api/auth/avatar?v=${avatarVer}` : '',
        role: String(row.role || 'user'),
        createdAt: String(row.created_at || ''),
        lastLoginAt: String(row.last_login_at || ''),
        rememberDays: normalizeRememberDays(rememberDays)
    };
}

export async function getSessionPayload(context) {
    const secret = context.env && context.env.AUTH_JWT_SECRET;
    if (!secret) return null;
    const token = parseCookie(context.request, SESSION_COOKIE_NAME);
    if (!token) return null;
    return await verifySessionToken(token, secret);
}

export async function getAuthenticatedUser(context) {
    const payload = await getSessionPayload(context);
    if (!payload) return { ok: false, reason: 'no_session', payload: null, row: null };
    const db = context.env && context.env.USERS_DB;
    if (!db) return { ok: false, reason: 'no_db', payload, row: null };
    const row = await db
        .prepare(
            'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
        )
        .bind(payload.uid)
        .first();
    if (!row) return { ok: false, reason: 'not_found', payload, row: null };
    if (row.status !== 'active') return { ok: false, reason: 'disabled', payload, row };
    return { ok: true, reason: 'ok', payload, row };
}

export async function verifyTurnstileToken(token, ip, env) {
    const secret = env && env.TURNSTILE_SECRET_KEY;
    if (!secret) {
        return { ok: false, error: '服务端尚未配置人机验证密钥（TURNSTILE_SECRET_KEY）。' };
    }
    const clean = String(token || '').trim();
    if (!clean) {
        return { ok: false, error: '请先完成人机验证后再发送验证码。' };
    }
    const form = new URLSearchParams();
    form.set('secret', String(secret));
    form.set('response', clean);
    if (ip && ip !== '0.0.0.0') form.set('remoteip', ip);

    try {
        const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString()
        });
        const data = await res.json();
        if (data && data.success === true) {
            return { ok: true };
        }
        return { ok: false, error: '人机验证未通过或已过期，请刷新验证后重试。' };
    } catch {
        return { ok: false, error: '无法连接人机验证服务，请稍后再试。' };
    }
}

export function authorizeAdmin(context) {
    const expected = context.env && context.env.ADMIN_PASSWORD;
    if (!expected) {
        return {
            ok: false,
            response: jsonResponse(
                { ok: false, error: '尚未在 Cloudflare Pages 环境变量中设置 ADMIN_PASSWORD。' },
                503
            )
        };
    }
    const provided = context.request.headers.get('X-Admin-Password') || '';
    if (!provided || !constantTimeEqual(provided, String(expected))) {
        return {
            ok: false,
            response: jsonResponse({ ok: false, error: '管理密码不正确。' }, 401)
        };
    }
    return { ok: true };
}
