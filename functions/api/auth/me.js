// Cloudflare Pages Function: GET /api/auth/me
// 查询当前登录用户状态、设备会话有效性及最新资料

import {
    DEFAULT_REMEMBER_DAYS,
    buildClearSessionCookie,
    buildSessionCookie,
    createDeviceSession,
    formatPublicUser,
    getAuthenticatedUser,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    signSessionToken
} from '../../_auth-utils.js';
import { getUserOAuthLinks } from '../../_oauth-utils.js';

export async function onRequestGet(context) {
    const auth = await getAuthenticatedUser(context);
    if (!auth.ok) {
        if (auth.reason === 'db_error') {
            return jsonResponse({ ok: false, error: '账号服务临时异常，请稍后重试。' }, 500);
        }
        const headers = {};
        if (auth.reason === 'not_found' || auth.reason === 'disabled' || auth.reason === 'session_revoked') {
            headers['Set-Cookie'] = buildClearSessionCookie(isHttpsRequest(context.request));
        }
        return jsonResponse(
            {
                ok: true,
                loggedIn: false,
                disabled: auth.reason === 'disabled',
                revoked: auth.reason === 'session_revoked',
                user: null
            },
            200,
            headers
        );
    }

    const days = normalizeRememberDays((auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS);
    const extraHeaders = {};

    // 无缝升级一期旧 Cookie（无 sid）：自动补登当前设备会话并续签 Cookie，无需用户重新登录
    if (auth.payload && !auth.payload.sid && context.env && context.env.USERS_DB && context.env.AUTH_JWT_SECRET) {
        try {
            const sess = await createDeviceSession(context.env.USERS_DB, Number(auth.row.id), context.request, days);
            const newToken = await signSessionToken(
                {
                    uid: Number(auth.row.id),
                    sid: sess.sid,
                    tv: sess.tokenVersion,
                    u: String(auth.row.username),
                    days: sess.rememberDays,
                    iat: sess.nowSec,
                    exp: auth.payload.exp || sess.expiresAt
                },
                context.env.AUTH_JWT_SECRET
            );
            extraHeaders['Set-Cookie'] = buildSessionCookie(newToken, sess.rememberDays, isHttpsRequest(context.request));
        } catch {}
    }

    const oauthLinks = context.env && context.env.USERS_DB
        ? await getUserOAuthLinks(context.env.USERS_DB, Number(auth.row.id))
        : [];

    return jsonResponse(
        {
            ok: true,
            loggedIn: true,
            user: formatPublicUser(auth.row, days, {
                usernameChangedAt: auth.security ? auth.security.usernameChangedAt : '',
                oauthLinks
            })
        },
        200,
        extraHeaders
    );
}
