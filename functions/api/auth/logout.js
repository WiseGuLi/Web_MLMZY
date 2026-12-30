// Cloudflare Pages Function: POST /api/auth/logout
// 退出登录：注销当前设备会话并清除 HttpOnly Cookie

import {
    assertSameOrigin,
    buildClearSessionCookie,
    ensureUserSessionsTable,
    getSessionPayload,
    isHttpsRequest,
    jsonResponse
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    try {
        const payload = await getSessionPayload(context);
        const db = context.env && context.env.USERS_DB;
        if (payload && payload.sid && db) {
            await ensureUserSessionsTable(db);
            await db
                .prepare('DELETE FROM user_sessions WHERE id = ? AND user_id = ?')
                .bind(String(payload.sid), Number(payload.uid))
                .run();
        }
    } catch {}

    const cookie = buildClearSessionCookie(isHttpsRequest(context.request));
    return jsonResponse(
        { ok: true, message: '已退出登录。' },
        200,
        { 'Set-Cookie': cookie }
    );
}
