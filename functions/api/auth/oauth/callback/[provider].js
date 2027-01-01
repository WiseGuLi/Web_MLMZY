// Cloudflare Pages Function: GET /api/auth/oauth/callback/:provider
// 处理 Microsoft / GitHub / Google 授权回调（登录 / 首次零邮箱注册 / 绑定）

import {
    buildSessionCookie,
    createDeviceSession,
    isHttpsRequest,
    normalizeRememberDays,
    parseCookie,
    signSessionToken,
    validateUsername,
    verifySessionToken
} from '../../../../_auth-utils.js';
import {
    OAUTH_NOPASS_MARKER,
    OAUTH_PENDING_COOKIE,
    OAUTH_STATE_COOKIE,
    appendQueryParams,
    buildTempCookie,
    clearTempCookie,
    ensureUserOAuthTable,
    exchangeCodeForProfile,
    getProviderConfig,
    makePlaceholderEmail,
    sanitizeReturnTo,
    sanitizeSuggestedUsername,
    tryStoreRemoteAvatar
} from '../../../../_oauth-utils.js';

function redirectWithCookies(origin, pathStr, cookies) {
    const headers = new Headers({
        Location: new URL(pathStr, origin).toString(),
        'Cache-Control': 'no-store'
    });
    (cookies || []).forEach((c) => headers.append('Set-Cookie', c));
    return new Response(null, { status: 302, headers });
}

export async function onRequestGet(context) {
    const env = context.env || {};
    const db = env.USERS_DB;
    const secret = env.AUTH_JWT_SECRET;
    const url = new URL(context.request.url);
    const isHttps = isHttpsRequest(context.request);
    const clearState = clearTempCookie(OAUTH_STATE_COOKIE, isHttps);

    const provider = String((context.params && context.params.provider) || '').trim().toLowerCase();
    const providerCfg = getProviderConfig(provider);
    if (!providerCfg || !db || !secret) {
        return redirectWithCookies(url.origin, appendQueryParams('/', { oauth_err: '第三方登录服务配置异常。' }), [clearState]);
    }

    const oauthError = url.searchParams.get('error');
    const code = url.searchParams.get('code') || '';
    const stateRaw = url.searchParams.get('state') || '';
    const cookieNonce = parseCookie(context.request, OAUTH_STATE_COOKIE);

    const state = stateRaw ? await verifySessionToken(stateRaw, secret) : null;
    const returnTo = sanitizeReturnTo((state && state.returnTo) || '/');

    if (oauthError) {
        return redirectWithCookies(url.origin, appendQueryParams(returnTo, { oauth_err: '您已取消第三方授权。' }), [clearState]);
    }
    if (!state || !code || !cookieNonce || state.nonce !== cookieNonce || state.provider !== provider) {
        return redirectWithCookies(url.origin, appendQueryParams(returnTo, { oauth_err: '授权校验已过期或无效，请重新点击登录。' }), [clearState]);
    }

    try {
        const redirectUri = `${url.origin}/api/auth/oauth/callback/${provider}`;
        const profile = await exchangeCodeForProfile(provider, code, redirectUri, env);
        await ensureUserOAuthTable(db);

        // 1. 账号绑定模式（已登录用户绑定第三方，严格一对一：每家仅绑 1 个）
        if (state.mode === 'bind' && Number(state.uid) > 0) {
            const uid = Number(state.uid);
            const selfBound = await db
                .prepare('SELECT provider_user_id FROM user_oauth_links WHERE user_id = ? AND provider = ?')
                .bind(uid, provider)
                .first();
            if (selfBound) {
                return redirectWithCookies(
                    url.origin,
                    appendQueryParams(returnTo, { oauth_err: `当前账号已绑定${providerCfg.label}，如需更换请先解绑。` }),
                    [clearState]
                );
            }
            const occupied = await db
                .prepare('SELECT user_id FROM user_oauth_links WHERE provider = ? AND provider_user_id = ?')
                .bind(provider, profile.providerUserId)
                .first();
            if (occupied && Number(occupied.user_id) !== uid) {
                return redirectWithCookies(
                    url.origin,
                    appendQueryParams(returnTo, { oauth_err: `该${providerCfg.label}已绑定其他本站账号，无法重复绑定。` }),
                    [clearState]
                );
            }
            await db
                .prepare(
                    'INSERT INTO user_oauth_links (user_id, provider, provider_user_id, provider_label) VALUES (?, ?, ?, ?)'
                )
                .bind(uid, provider, profile.providerUserId, profile.providerLabel || '')
                .run();
            return redirectWithCookies(
                url.origin,
                appendQueryParams(returnTo, { oauth_ok: `bound_${provider}` }),
                [clearState]
            );
        }

        // 2. 登录 / 注册模式：先查是否已有关联账号
        const existingLink = await db
            .prepare('SELECT user_id FROM user_oauth_links WHERE provider = ? AND provider_user_id = ?')
            .bind(provider, profile.providerUserId)
            .first();

        const rememberDays = normalizeRememberDays(state.rememberDays);

        if (existingLink && Number(existingLink.user_id) > 0) {
            const userRow = await db
                .prepare('SELECT id, username, status FROM users WHERE id = ?')
                .bind(Number(existingLink.user_id))
                .first();
            if (!userRow) {
                await db.prepare('DELETE FROM user_oauth_links WHERE provider = ? AND provider_user_id = ?').bind(provider, profile.providerUserId).run().catch(() => {});
            } else {
                if (userRow.status !== 'active') {
                    return redirectWithCookies(
                        url.origin,
                        appendQueryParams(returnTo, { oauth_err: '该账号已被停用，如有疑问请联系站长。' }),
                        [clearState]
                    );
                }
                await db
                    .prepare("UPDATE users SET last_login_at = datetime('now', '+8 hours') WHERE id = ?")
                    .bind(userRow.id)
                    .run()
                    .catch(() => {});
                const sess = await createDeviceSession(db, Number(userRow.id), context.request, rememberDays);
                const token = await signSessionToken(
                    {
                        uid: Number(userRow.id),
                        sid: sess.sid,
                        tv: sess.tokenVersion,
                        u: String(userRow.username),
                        days: sess.rememberDays,
                        iat: sess.nowSec,
                        exp: sess.expiresAt
                    },
                    secret
                );
                return redirectWithCookies(
                    url.origin,
                    appendQueryParams(returnTo, { oauth_ok: 'login' }),
                    [clearState, buildSessionCookie(token, sess.rememberDays, isHttps)]
                );
            }
        }

        // 3. 首次第三方注册：按用户事前选择 + 实际返回结果决定是否直接注册或弹窗让用户自填用户名
        const wantProfile = Boolean(state.useProfile);
        const rawNick = wantProfile ? sanitizeSuggestedUsername(profile.nickname) : '';
        const nickCheck = rawNick ? validateUsername(rawNick) : { ok: false };
        let canAutoCreate = false;

        if (wantProfile && nickCheck.ok) {
            const taken = await db
                .prepare('SELECT id FROM users WHERE username_lower = ?')
                .bind(nickCheck.usernameLower)
                .first();
            if (!taken) canAutoCreate = true;
        }

        if (canAutoCreate) {
            const placeholderEmail = await makePlaceholderEmail(provider, profile.providerUserId);
            const ins = await db
                .prepare(
                    "INSERT INTO users (username, username_lower, email, password_hash, password_salt, role, status, last_login_at) VALUES (?, ?, ?, ?, '', 'user', 'active', datetime('now', '+8 hours'))"
                )
                .bind(nickCheck.username, nickCheck.usernameLower, placeholderEmail, OAUTH_NOPASS_MARKER)
                .run();
            const newUserId = Number((ins && ins.meta && ins.meta.last_row_id) || 0);
            if (!newUserId) throw new Error('创建账号失败，请重试。');

            await db
                .prepare('INSERT INTO user_oauth_links (user_id, provider, provider_user_id, provider_label) VALUES (?, ?, ?, ?)')
                .bind(newUserId, provider, profile.providerUserId, profile.providerLabel || '')
                .run();

            if (profile.avatarUrl) {
                const av = await tryStoreRemoteAvatar(env, newUserId, profile.avatarUrl);
                if (av) {
                    await db
                        .prepare('UPDATE users SET avatar_key = ?, avatar_ver = ? WHERE id = ?')
                        .bind(av.avatarKey, av.avatarVer, newUserId)
                        .run()
                        .catch(() => {});
                }
            }

            const sess = await createDeviceSession(db, newUserId, context.request, rememberDays);
            const token = await signSessionToken(
                {
                    uid: newUserId,
                    sid: sess.sid,
                    tv: sess.tokenVersion,
                    u: nickCheck.username,
                    days: sess.rememberDays,
                    iat: sess.nowSec,
                    exp: sess.expiresAt
                },
                secret
            );
            return redirectWithCookies(
                url.origin,
                appendQueryParams(returnTo, { oauth_ok: 'registered' }),
                [clearState, buildSessionCookie(token, sess.rememberDays, isHttps)]
            );
        }

        // 需要用户自填用户名（用户选择不使用第三方资料，或对方未返回合法/未重名昵称）
        const nowSec = Math.floor(Date.now() / 1000);
        const pendingToken = await signSessionToken(
            {
                uid: 0,
                provider,
                providerUserId: profile.providerUserId,
                providerLabel: profile.providerLabel || '',
                suggestedName: wantProfile ? rawNick : '',
                avatarUrl: wantProfile ? (profile.avatarUrl || '') : '',
                rememberDays,
                iat: nowSec,
                exp: nowSec + 600
            },
            secret
        );
        return redirectWithCookies(
            url.origin,
            appendQueryParams(returnTo, { oauth_complete: '1' }),
            [clearState, buildTempCookie(OAUTH_PENDING_COOKIE, pendingToken, 600, isHttps)]
        );
    } catch (err) {
        const msg = (err && err.message) ? String(err.message) : '第三方登录失败，请稍后重试。';
        return redirectWithCookies(url.origin, appendQueryParams(returnTo, { oauth_err: msg }), [clearState]);
    }
}
