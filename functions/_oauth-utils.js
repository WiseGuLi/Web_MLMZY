// Cloudflare Pages Functions 共享工具：三家统一 OAuth 2.0（Microsoft / GitHub / Google）
// 隐私原则：
// - 最小权限 scope（绝不申请/存储邮箱）
// - 仅当用户在跳转前明确勾选同意时，才尝试采用对方返回的昵称与头像
// - D1 表 user_oauth_links 自动建表，无需手工操作

import { sha256Hex } from './_auth-utils.js';

export const OAUTH_NOPASS_MARKER = 'oauth_nopass';
export const OAUTH_STATE_COOKIE = 'mlmzy_oauth_state';
export const OAUTH_PENDING_COOKIE = 'mlmzy_oauth_pending';

export const OAUTH_PROVIDERS = {
    microsoft: {
        id: 'microsoft',
        name: 'Microsoft',
        label: '微软账号',
        clientIdEnv: 'OAUTH_MICROSOFT_CLIENT_ID',
        clientSecretEnv: 'OAUTH_MICROSOFT_CLIENT_SECRET',
        authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        scope: 'openid profile User.Read'
    },
    github: {
        id: 'github',
        name: 'GitHub',
        label: 'GitHub 账号',
        clientIdEnv: 'OAUTH_GITHUB_CLIENT_ID',
        clientSecretEnv: 'OAUTH_GITHUB_CLIENT_SECRET',
        authorizeUrl: 'https://github.com/login/oauth/authorize',
        tokenUrl: 'https://github.com/login/oauth/access_token',
        scope: 'read:user'
    },
    google: {
        id: 'google',
        name: 'Google',
        label: 'Google 账号',
        clientIdEnv: 'OAUTH_GOOGLE_CLIENT_ID',
        clientSecretEnv: 'OAUTH_GOOGLE_CLIENT_SECRET',
        authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scope: 'openid profile'
    }
};

export function getProviderConfig(provider) {
    const key = String(provider || '').trim().toLowerCase();
    return OAUTH_PROVIDERS[key] || null;
}

export function getProviderCredentials(provider, env) {
    const cfg = getProviderConfig(provider);
    if (!cfg || !env) return null;
    const clientId = String(env[cfg.clientIdEnv] || '').trim();
    const clientSecret = String(env[cfg.clientSecretEnv] || '').trim();
    if (!clientId || !clientSecret) return null;
    return { cfg, clientId, clientSecret };
}

export function getEnabledOAuthProviders(env) {
    return {
        microsoft: Boolean(getProviderCredentials('microsoft', env)),
        github: Boolean(getProviderCredentials('github', env)),
        google: Boolean(getProviderCredentials('google', env))
    };
}

export function isPlaceholderEmail(email) {
    return String(email || '').trim().toLowerCase().startsWith('oauth:');
}

export async function makePlaceholderEmail(provider, providerUserId) {
    const h = await sha256Hex(`${provider}|${providerUserId}|mlmzy-oauth-placeholder-v1`);
    return `oauth:${provider}:${h.slice(0, 28)}`;
}

let ensuredOAuthTable = false;

export async function ensureUserOAuthTable(db) {
    if (ensuredOAuthTable || !db) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_oauth_links (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, provider TEXT NOT NULL, provider_user_id TEXT NOT NULL, provider_label TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')), UNIQUE(provider, provider_user_id), UNIQUE(user_id, provider))"
        )
        .run();
    await db
        .prepare('CREATE INDEX IF NOT EXISTS idx_oauth_user ON user_oauth_links (user_id)')
        .run()
        .catch(() => {});
    ensuredOAuthTable = true;
}

export async function getUserOAuthLinks(db, userId) {
    if (!db || !userId) return [];
    try {
        await ensureUserOAuthTable(db);
        const res = await db
            .prepare('SELECT provider, provider_label, created_at FROM user_oauth_links WHERE user_id = ? ORDER BY id ASC')
            .bind(userId)
            .all();
        const rows = Array.isArray(res && res.results) ? res.results : [];
        return rows.map((r) => ({
            provider: String(r.provider || ''),
            providerLabel: String(r.provider_label || ''),
            createdAt: String(r.created_at || '')
        }));
    } catch {
        return [];
    }
}

export function buildTempCookie(name, value, maxAgeSec, isHttps) {
    const attrs = [
        `${name}=${encodeURIComponent(value)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
    ];
    if (isHttps) attrs.push('Secure');
    return attrs.join('; ');
}

export function clearTempCookie(name, isHttps) {
    return buildTempCookie(name, '', 0, isHttps);
}

export function sanitizeReturnTo(raw) {
    const s = String(raw || '/').trim();
    if (!s.startsWith('/') || s.startsWith('//') || s.includes('\\')) return '/';
    return s.slice(0, 240);
}

export function appendQueryParams(pathStr, params) {
    const base = sanitizeReturnTo(pathStr);
    const url = new URL(base, 'https://mlmzy.invalid');
    for (const [k, v] of Object.entries(params || {})) {
        if (v !== undefined && v !== null && v !== '') {
            url.searchParams.set(k, String(v));
        }
    }
    return url.pathname + url.search + url.hash;
}

function decodeJwtPayload(jwt) {
    try {
        const parts = String(jwt || '').split('.');
        if (parts.length < 2) return null;
        let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        return null;
    }
}

export function sanitizeSuggestedUsername(raw) {
    const cleaned = String(raw || '')
        .trim()
        .replace(/[^\u4e00-\u9fffA-Za-z0-9_]/g, '')
        .slice(0, 16);
    return cleaned;
}

export async function exchangeCodeForProfile(provider, code, redirectUri, env) {
    const creds = getProviderCredentials(provider, env);
    if (!creds) throw new Error('该第三方登录尚未配置。');
    const { cfg, clientId, clientSecret } = creds;

    const form = new URLSearchParams();
    form.set('client_id', clientId);
    form.set('client_secret', clientSecret);
    form.set('code', String(code || ''));
    form.set('redirect_uri', redirectUri);
    if (provider !== 'github') {
        form.set('grant_type', 'authorization_code');
    }

    const tokenRes = await fetch(cfg.tokenUrl, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'mlmzy-web-oauth/1.0'
        },
        body: form.toString()
    });
    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData || tokenData.error || !tokenData.access_token) {
        throw new Error('向第三方平台换取授权令牌失败，请重试。');
    }

    const accessToken = String(tokenData.access_token);

    if (provider === 'github') {
        const userRes = await fetch('https://api.github.com/user', {
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/vnd.github+json',
                'User-Agent': 'mlmzy-web-oauth/1.0'
            }
        });
        const u = await userRes.json().catch(() => null);
        if (!userRes.ok || !u || !u.id) {
            throw new Error('读取 GitHub 基础身份失败，请重试。');
        }
        return {
            providerUserId: String(u.id),
            providerLabel: String(u.login || u.name || '').slice(0, 40),
            nickname: String(u.name || u.login || '').trim(),
            avatarUrl: typeof u.avatar_url === 'string' && u.avatar_url.startsWith('https://') ? u.avatar_url : ''
        };
    }

    if (provider === 'google') {
        const idClaims = decodeJwtPayload(tokenData.id_token) || {};
        let sub = String(idClaims.sub || '');
        let name = String(idClaims.name || '');
        let picture = String(idClaims.picture || '');
        if (!sub) {
            const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const u = await userRes.json().catch(() => null);
            if (!userRes.ok || !u || !u.sub) {
                throw new Error('读取 Google 基础身份失败，请重试。');
            }
            sub = String(u.sub);
            name = String(u.name || '');
            picture = String(u.picture || '');
        }
        return {
            providerUserId: sub,
            providerLabel: name.slice(0, 40),
            nickname: name.trim(),
            avatarUrl: picture.startsWith('https://') ? picture : ''
        };
    }

    if (provider === 'microsoft') {
        const idClaims = decodeJwtPayload(tokenData.id_token) || {};
        let sub = String(idClaims.oid || idClaims.sub || '');
        let name = String(idClaims.name || idClaims.preferred_username || '');
        if (!sub) {
            const userRes = await fetch('https://graph.microsoft.com/v1.0/me?$select=id,displayName', {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const u = await userRes.json().catch(() => null);
            if (!userRes.ok || !u || !u.id) {
                throw new Error('读取微软账号基础身份失败，请重试。');
            }
            sub = String(u.id);
            name = String(u.displayName || '');
        }
        return {
            providerUserId: sub,
            providerLabel: name.slice(0, 40),
            nickname: name.trim(),
            avatarUrl: '' // Microsoft Graph 头像需二进制流接口，暂不额外拉取，保持默认首字头像
        };
    }

    throw new Error('不支持的第三方登录平台。');
}

export async function tryStoreRemoteAvatar(env, userId, avatarUrl) {
    const bucket = env && env.PRIVATE_R2;
    if (!bucket || !userId || !avatarUrl || !avatarUrl.startsWith('https://')) return null;
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        let urlToFetch = avatarUrl;
        if (urlToFetch.includes('avatars.githubusercontent.com') && !urlToFetch.includes('s=')) {
            urlToFetch += (urlToFetch.includes('?') ? '&' : '?') + 's=128';
        }
        const res = await fetch(urlToFetch, {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'mlmzy-web-oauth/1.0' }
        });
        clearTimeout(timer);
        if (!res.ok) return null;
        const ct = String(res.headers.get('content-type') || '').toLowerCase();
        let ext = '';
        if (ct.includes('image/webp')) ext = 'webp';
        else if (ct.includes('image/png')) ext = 'png';
        else if (ct.includes('image/jpeg') || ct.includes('image/jpg')) ext = 'jpg';
        else return null;

        const buf = await res.arrayBuffer();
        if (!buf || buf.byteLength === 0 || buf.byteLength > 150 * 1024) return null;

        const key = `avatars/u_${userId}.${ext}`;
        await bucket.put(key, buf, {
            httpMetadata: {
                contentType: ext === 'webp' ? 'image/webp' : (ext === 'png' ? 'image/png' : 'image/jpeg')
            }
        });
        return { avatarKey: key, avatarVer: 1 };
    } catch {
        return null;
    }
}
