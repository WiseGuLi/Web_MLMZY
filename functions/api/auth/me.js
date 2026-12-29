// Cloudflare Pages Function: GET /api/auth/me
// 查询当前登录用户状态与最新资料（头像版本号、停用状态等）

import {
    DEFAULT_REMEMBER_DAYS,
    buildClearSessionCookie,
    formatPublicUser,
    getAuthenticatedUser,
    isHttpsRequest,
    jsonResponse
} from '../../_auth-utils.js';

export async function onRequestGet(context) {
    const auth = await getAuthenticatedUser(context);
    if (!auth.ok) {
        const headers = {};
        if (auth.reason === 'not_found' || auth.reason === 'disabled') {
            headers['Set-Cookie'] = buildClearSessionCookie(isHttpsRequest(context.request));
        }
        return jsonResponse(
            {
                ok: true,
                loggedIn: false,
                disabled: auth.reason === 'disabled',
                user: null
            },
            200,
            headers
        );
    }
    const days = (auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS;
    return jsonResponse({
        ok: true,
        loggedIn: true,
        user: formatPublicUser(auth.row, days)
    });
}
