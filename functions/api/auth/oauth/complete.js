// Cloudflare Pages Function: GET / POST /api/auth/oauth/complete
// 当用户未采用第三方昵称（或对方未返回有效/未重名昵称）时，由用户自填用户名完成零邮箱注册

import {
    assertSameOrigin,
    buildSessionCookie,
    createDeviceSession,
    formatPublicUser,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    parseCookie,
    signSessionToken,
    validateUsername,
    verifySessionToken
} from '../../../_auth-utils.js';
import {
    OAUTH_NOPASS_MARKER,
    OAUTH_PENDING_COOKIE,
    clearTempCookie,
    ensureUserOAuthTable,
    getProviderConfig,
    getUserOAuthLinks,
    makePlaceholderEmail,
    tryStoreRemoteAvatar
} from '../../../_oauth-utils.js';

export async function onRequestGet(context) {
    const secret = context.env && context.env.AUTH_JWT_SECRET;
    if (!secret) return jsonResponse({ ok: false, error: '认证服务未配置。' }, 503);
    const raw = parseCookie(context.request, OAUTH_PENDING_COOKIE);
    const pending = raw ? await verifySessionToken(raw, secret) : null;
    if (!pending || !pending.provider || !pending.providerUserId) {
        return jsonResponse({ ok: false, error: '注册会话已过期，请重新点击第三方登录。' }, 400);
    }
    const cfg = getProviderConfig(pending.provider);
    return jsonResponse({
        ok: true,
        provider: pending.provider,
        providerLabel: cfg ? cfg.label : pending.provider,
        suggestedName: String(pending.suggestedName || ''),
        hasRemoteAvatar: Boolean(pending.avatarUrl)
    });
}

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const env = context.env || {};
    const db = env.USERS_DB;
    const secret = env.AUTH_JWT_SECRET;
    if (!db || !secret) return jsonResponse({ ok: false, error: '账号服务尚未配置完成。' }, 503);

    const isHttps = isHttpsRequest(context.request);
    const raw = parseCookie(context.request, OAUTH_PENDING_COOKIE);
    const pending = raw ? await verifySessionToken(raw, secret) : null;
    if (!pending || !pending.provider || !pending.providerUserId) {
        return jsonResponse({ ok: false, error: '注册会话已过期，请重新点击第三方登录。' }, 400);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const uCheck = validateUsername(body && body.username);
    if (!uCheck.ok) return jsonResponse({ ok: false, error: uCheck.error }, 400);
    const useAvatar = Boolean(body && body.useAvatar && pending.avatarUrl);

    try {
        await ensureUserOAuthTable(db);
        const dupLink = await db
            .prepare('SELECT user_id FROM user_oauth_links WHERE provider = ? AND provider_user_id = ?')
            .bind(pending.provider, pending.providerUserId)
            .first();
        if (dupLink) {
            return jsonResponse({ ok: false, error: '该第三方账号已完成注册，请直接重新点击登录。' }, 409);
        }

        const taken = await db
            .prepare('SELECT id FROM users WHERE username_lower = ?')
            .bind(uCheck.usernameLower)
            .first();
        if (taken) {
            return jsonResponse({ ok: false, error: '该用户名已被占用，请换一个试试。' }, 409);
        }

        const placeholderEmail = await makePlaceholderEmail(pending.provider, pending.providerUserId);
        const ins = await db
            .prepare(
                "INSERT INTO users (username, username_lower, email, password_hash, password_salt, role, status, last_login_at) VALUES (?, ?, ?, ?, '', 'user', 'active', datetime('now', '+8 hours'))"
            )
            .bind(uCheck.username, uCheck.usernameLower, placeholderEmail, OAUTH_NOPASS_MARKER)
            .run();
        const newUserId = Number((ins && ins.meta && ins.meta.last_row_id) || 0);
        if (!newUserId) return jsonResponse({ ok: false, error: '创建账号失败，请重试。' }, 500);

        await db
            .prepare('INSERT INTO user_oauth_links (user_id, provider, provider_user_id, provider_label) VALUES (?, ?, ?, ?)')
            .bind(newUserId, pending.provider, pending.providerUserId, pending.providerLabel || '')
            .run();

        let avatarKey = '';
        let avatarVer = 0;
        if (useAvatar) {
            const av = await tryStoreRemoteAvatar(env, newUserId, pending.avatarUrl);
            if (av) {
                avatarKey = av.avatarKey;
                avatarVer = av.avatarVer;
                await db
                    .prepare('UPDATE users SET avatar_key = ?, avatar_ver = ? WHERE id = ?')
                    .bind(avatarKey, avatarVer, newUserId)
                    .run()
                    .catch(() => {});
            }
        }

        const rememberDays = normalizeRememberDays(pending.rememberDays);
        const sess = await createDeviceSession(db, newUserId, context.request, rememberDays);
        const token = await signSessionToken(
            {
                uid: newUserId,
                sid: sess.sid,
                tv: sess.tokenVersion,
                u: uCheck.username,
                days: sess.rememberDays,
                iat: sess.nowSec,
                exp: sess.expiresAt
            },
            secret
        );

        const row = await db
            .prepare('SELECT id, username, email, password_hash, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?')
            .bind(newUserId)
            .first();
        const oauthLinks = await getUserOAuthLinks(db, newUserId);

        const headers = new Headers({
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        headers.append('Set-Cookie', clearTempCookie(OAUTH_PENDING_COOKIE, isHttps));
        headers.append('Set-Cookie', buildSessionCookie(token, sess.rememberDays, isHttps));

        return new Response(
            JSON.stringify({
                ok: true,
                user: formatPublicUser(row, sess.rememberDays, { oauthLinks })
            }),
            { status: 200, headers }
        );
    } catch {
        return jsonResponse({ ok: false, error: '完成注册失败，请稍后重试。' }, 500);
    }
}
