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

// 二期安全与云同步常量
export const MAX_ACTIVE_DEVICES = 3; // 单账号最多同时在线设备数（超出自动踢出最早设备）
export const USERNAME_CHANGE_COOLDOWN_DAYS = 30; // 用户名每 30 天限改 1 次
export const AI_CHAT_RETENTION_DAYS = 14; // 云端 AI 聊天记录仅保留近 14 天
export const AI_CHAT_MAX_SESSIONS = 30; // 单用户云端最多保留 30 个会话
export const AI_CHAT_MAX_BYTES = 409600; // 单用户云端 AI 对话上限 400 KB（防撑爆 D1）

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
    const rawStr = String(raw || '');
    if (/\s/.test(rawStr)) {
        return { ok: false, error: '用户名不能包含空格。' };
    }
    const username = rawStr;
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

export function maskClientIp(ip) {
    const s = String(ip || '').trim();
    if (!s || s === '0.0.0.0') return '未知网络';
    if (s.includes('.')) {
        const parts = s.split('.');
        if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
    }
    if (s.includes(':')) {
        const parts = s.split(':').filter(Boolean);
        return parts.slice(0, 2).join(':') + ':*:*';
    }
    return '已脱敏';
}

export function parseDeviceLabel(uaRaw) {
    const ua = String(uaRaw || '');
    if (!ua) return '未知设备';
    if (/MLMZYApp\//i.test(ua)) return '安卓客户端 (App)';

    let os = '未知系统';
    if (/iPhone/i.test(ua)) os = 'iPhone';
    else if (/iPad/i.test(ua)) os = 'iPad';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Windows NT/i.test(ua)) os = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let browser = '浏览器';
    if (/EdgA?|Edge\//i.test(ua)) browser = 'Edge';
    else if (/MicroMessenger/i.test(ua)) browser = '微信内置浏览器';
    else if (/QQ\//i.test(ua)) browser = 'QQ 内置浏览器';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Chrome\/|CriOS\//i.test(ua)) browser = 'Chrome';
    else if (/Safari\//i.test(ua)) browser = 'Safari';

    return `${os} · ${browser}`;
}

export function isHttpsRequest(request) {
    try {
        return new URL(request.url).protocol === 'https:';
    } catch {
        return true;
    }
}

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

export function parseUtc8TimestampMs(str) {
    if (!str || typeof str !== 'string') return 0;
    const iso = str.trim().replace(' ', 'T') + '+08:00';
    const ts = Date.parse(iso);
    return Number.isFinite(ts) ? ts : 0;
}

// ===== 二期 D1 表自动初始化（每个 Worker 实例仅建表一次，避免每次读请求重复跑 DDL 争锁或浪费写额度） =====
let ensuredSecurityTable = false;
let ensuredSessionsTable = false;
let ensuredAiChatsTable = false;
let ensuredCollectionsTable = false;

export async function ensureUserSecurityTable(db) {
    if (ensuredSecurityTable) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_security (user_id INTEGER PRIMARY KEY, token_version INTEGER NOT NULL DEFAULT 1, username_changed_at TEXT NOT NULL DEFAULT '')"
        )
        .run();
    ensuredSecurityTable = true;
}

export async function ensureUserSessionsTable(db) {
    if (ensuredSessionsTable) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, device_label TEXT NOT NULL DEFAULT '', ip_masked TEXT NOT NULL DEFAULT '', expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')), last_seen_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')))"
        )
        .run();
    await db
        .prepare('CREATE INDEX IF NOT EXISTS idx_user_sessions_uid ON user_sessions (user_id, expires_at)')
        .run();
    ensuredSessionsTable = true;
}

export async function ensureUserAiChatsTable(db) {
    if (ensuredAiChatsTable) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_ai_chats (user_id INTEGER PRIMARY KEY, chats_json TEXT NOT NULL DEFAULT '[]', updated_at_ts INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')))"
        )
        .run();
    ensuredAiChatsTable = true;
}

export async function ensureUserCollectionsTable(db) {
    if (ensuredCollectionsTable) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_collections (user_id INTEGER PRIMARY KEY, items_json TEXT NOT NULL DEFAULT '[]', item_count INTEGER NOT NULL DEFAULT 0, updated_at_ts INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')))"
        )
        .run();
    ensuredCollectionsTable = true;
}

export async function getUserSecurity(db, userId) {
    await ensureUserSecurityTable(db);
    let row = await db
        .prepare('SELECT token_version, username_changed_at FROM user_security WHERE user_id = ?')
        .bind(userId)
        .first();
    if (!row) {
        await db
            .prepare("INSERT OR IGNORE INTO user_security (user_id, token_version, username_changed_at) VALUES (?, 1, '')")
            .bind(userId)
            .run();
        row = { token_version: 1, username_changed_at: '' };
    }
    return {
        tokenVersion: Number(row.token_version || 1),
        usernameChangedAt: String(row.username_changed_at || '')
    };
}

export async function bumpUserTokenVersion(db, userId) {
    const sec = await getUserSecurity(db, userId);
    const nextTv = sec.tokenVersion + 1;
    await db
        .prepare('UPDATE user_security SET token_version = ? WHERE user_id = ?')
        .bind(nextTv, userId)
        .run();
    return nextTv;
}

export async function createDeviceSession(db, userId, request, rememberDays) {
    await ensureUserSessionsTable(db);
    const sec = await getUserSecurity(db, userId);
    const nowSec = Math.floor(Date.now() / 1000);
    const days = normalizeRememberDays(rememberDays);
    const expiresAt = nowSec + days * 86400;

    const sid = randomHex(16);
    const deviceLabel = parseDeviceLabel(request.headers.get('User-Agent') || '');
    const ipMasked = maskClientIp(getClientIp(request));

    // 清理该用户已过期会话，并去重同一设备（同系统浏览器 + 同网段）的旧会话，避免重复出现两条相同设备
    await db
        .prepare('DELETE FROM user_sessions WHERE user_id = ? AND (expires_at <= ? OR (device_label = ? AND ip_masked = ?))')
        .bind(userId, nowSec, deviceLabel, ipMasked)
        .run()
        .catch(() => {});

    // 设备数上限保护：超过 MAX_ACTIVE_DEVICES 时自动挤掉最早登录的旧设备
    const existingRes = await db
        .prepare('SELECT id FROM user_sessions WHERE user_id = ? ORDER BY created_at ASC, id ASC')
        .bind(userId)
        .all();
    const existing = Array.isArray(existingRes && existingRes.results) ? existingRes.results : [];
    const overflow = existing.length - (MAX_ACTIVE_DEVICES - 1);
    if (overflow > 0) {
        for (let i = 0; i < overflow; i++) {
            await db.prepare('DELETE FROM user_sessions WHERE id = ?').bind(existing[i].id).run().catch(() => {});
        }
    }

    await db
        .prepare(
            'INSERT INTO user_sessions (id, user_id, device_label, ip_masked, expires_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(sid, userId, deviceLabel, ipMasked, expiresAt)
        .run();

    return {
        sid,
        tokenVersion: sec.tokenVersion,
        rememberDays: days,
        nowSec,
        expiresAt,
        deviceLabel,
        ipMasked,
        evictedCount: Math.max(0, overflow)
    };
}

export async function revokeOtherSessions(db, userId, keepSid) {
    await ensureUserSessionsTable(db);
    if (keepSid) {
        await db
            .prepare('DELETE FROM user_sessions WHERE user_id = ? AND id != ?')
            .bind(userId, keepSid)
            .run();
    } else {
        await db.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(userId).run();
    }
    return await bumpUserTokenVersion(db, userId);
}

export async function revokeAllSessions(db, userId) {
    await ensureUserSessionsTable(db);
    await db.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(userId).run();
    return await bumpUserTokenVersion(db, userId);
}

// ===== 通用邮箱验证码核验助手（注册 / 重置密码 / 换绑邮箱 / 注销账号共用） =====
export async function verifyEmailCode(db, email, purpose, code, secret) {
    const cleanCode = String(code || '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
        return { ok: false, status: 400, error: '请输入 6 位数字邮箱验证码。' };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const codeRow = await db
        .prepare(
            'SELECT id, code_hash, attempts, expires_at FROM email_codes WHERE email = ? AND purpose = ? AND used = 0 ORDER BY id DESC LIMIT 1'
        )
        .bind(email, purpose)
        .first();

    if (!codeRow) {
        return { ok: false, status: 400, error: '请先获取邮箱验证码。' };
    }
    if (nowSec > Number(codeRow.expires_at || 0)) {
        await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeRow.id).run();
        return { ok: false, status: 400, error: '验证码已过期，请重新获取。' };
    }
    if (Number(codeRow.attempts || 0) >= CODE_MAX_ATTEMPTS) {
        await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeRow.id).run();
        return { ok: false, status: 400, error: '验证码输错次数过多，请重新获取。' };
    }

    const expectedHash = await sha256Hex(`${email}|${purpose}|${cleanCode}|${secret}`);
    if (!constantTimeEqual(expectedHash, String(codeRow.code_hash || ''))) {
        const nextAttempts = Number(codeRow.attempts || 0) + 1;
        const markUsed = nextAttempts >= CODE_MAX_ATTEMPTS ? 1 : 0;
        await db
            .prepare('UPDATE email_codes SET attempts = ?, used = ? WHERE id = ?')
            .bind(nextAttempts, markUsed, codeRow.id)
            .run();
        return {
            ok: false,
            status: 400,
            error: markUsed ? '验证码输错次数过多，请重新获取验证码。' : '邮箱验证码不正确，请核对后再试。'
        };
    }

    return { ok: true, codeRowId: codeRow.id };
}

// ===== JWT 签名与 Cookie 管理 =====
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

export function formatPublicUser(row, rememberDays = DEFAULT_REMEMBER_DAYS, extra = {}) {
    const hasAvatar = Boolean(row && row.avatar_key);
    const avatarVer = Number((row && row.avatar_ver) || 0);
    const rawEmail = String((row && row.email) || '');
    const isPlaceholder = rawEmail.toLowerCase().startsWith('oauth:');
    const hasPassword = row && Object.prototype.hasOwnProperty.call(row, 'password_hash')
        ? Boolean(row.password_hash && row.password_hash !== 'oauth_nopass')
        : !isPlaceholder;
    return {
        id: Number(row.id),
        username: String(row.username || ''),
        email: isPlaceholder ? '' : rawEmail,
        hasEmail: !isPlaceholder && Boolean(rawEmail),
        hasPassword,
        oauthLinks: Array.isArray(extra.oauthLinks) ? extra.oauthLinks : [],
        hasAvatar,
        avatarVer,
        avatarUrl: hasAvatar ? `/api/auth/avatar?v=${avatarVer}` : '',
        role: String(row.role || 'user'),
        createdAt: String(row.created_at || ''),
        lastLoginAt: String(row.last_login_at || ''),
        rememberDays: normalizeRememberDays(rememberDays),
        usernameChangedAt: String(extra.usernameChangedAt || ''),
        maxDevices: MAX_ACTIVE_DEVICES,
        aiRetentionDays: AI_CHAT_RETENTION_DAYS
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
    if (!payload) return { ok: false, reason: 'no_session', payload: null, row: null, security: null };
    const db = context.env && context.env.USERS_DB;
    if (!db) return { ok: false, reason: 'no_db', payload, row: null, security: null };

    try {
        const row = await db
            .prepare(
                'SELECT id, username, email, password_hash, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
            )
            .bind(payload.uid)
            .first();
        if (!row) return { ok: false, reason: 'not_found', payload, row: null, security: null };
        if (row.status !== 'active') return { ok: false, reason: 'disabled', payload, row, security: null };

        // 校验 token_version（修改/重置密码后立即让所有旧端会话失效）
        const security = await getUserSecurity(db, row.id);
        const tokenTv = typeof payload.tv === 'number' ? payload.tv : 1;
        if (tokenTv !== security.tokenVersion) {
            return { ok: false, reason: 'session_revoked', payload, row, security };
        }

        // 校验设备会话存在性（二期登录签发均带 sid；被踢出或超过设备上限挤掉后立刻失效）
        if (payload.sid) {
            await ensureUserSessionsTable(db);
            const nowSec = Math.floor(Date.now() / 1000);
            const sess = await db
                .prepare('SELECT id, expires_at, last_seen_at FROM user_sessions WHERE id = ? AND user_id = ?')
                .bind(String(payload.sid), row.id)
                .first();
            if (!sess || Number(sess.expires_at || 0) <= nowSec) {
                return { ok: false, reason: 'session_revoked', payload, row, security };
            }
            // 超过 10 分钟才刷新一次 last_seen_at，节省 D1 写入额度
            const lastSeenMs = parseUtc8TimestampMs(sess.last_seen_at);
            if (!lastSeenMs || Date.now() - lastSeenMs > 600000) {
                await db
                    .prepare("UPDATE user_sessions SET last_seen_at = datetime('now', '+8 hours') WHERE id = ?")
                    .bind(sess.id)
                    .run()
                    .catch(() => {});
            }
        }

        return { ok: true, reason: 'ok', payload, row, security };
    } catch (err) {
        return {
            ok: false,
            reason: 'db_error',
            error: String((err && err.message) || 'database error'),
            payload,
            row: null,
            security: null
        };
    }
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
