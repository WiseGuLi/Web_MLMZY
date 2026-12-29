// Cloudflare Pages Function: POST /api/auth/logout
// 退出登录，清除 HttpOnly 会话 Cookie

import {
    buildClearSessionCookie,
    isHttpsRequest,
    jsonResponse
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const cookie = buildClearSessionCookie(isHttpsRequest(context.request));
    return jsonResponse(
        { ok: true, message: '已退出登录。' },
        200,
        { 'Set-Cookie': cookie }
    );
}
