// Cloudflare Pages Function: POST /api/auth/change-password
// 账号中心修改密码：核验原密码 -> 更新密码 -> 自动下线其他全部设备并保持本机在线

import {
    DEFAULT_REMEMBER_DAYS,
    assertSameOrigin,
    buildSessionCookie,
    createDeviceSession,
    getAuthenticatedUser,
    hashPassword,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    revokeOtherSessions,
    signSessionToken,
    validatePassword,
    verifyPassword
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db || !env.AUTH_JWT_SECRET) {
        return jsonResponse({ ok: false, error: '认证服务尚未配置完成。' }, 503);
    }

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录后再修改密码。' }, 401);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const currentPassword = typeof (body && body.currentPassword) === 'string' ? body.currentPassword : '';
    if (!currentPassword || currentPassword.length > 64) {
        return jsonResponse({ ok: false, error: '请输入正确的当前密码。' }, 400);
    }

    const newPassCheck = validatePassword(body && body.newPassword);
    if (!newPassCheck.ok) return jsonResponse({ ok: false, error: newPassCheck.error }, 400);

    if (currentPassword === newPassCheck.password) {
        return jsonResponse({ ok: false, error: '新密码不能与当前密码相同。' }, 400);
    }

    try {
        const cred = await db
            .prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
            .bind(auth.row.id)
            .first();
        if (!cred || !(await verifyPassword(currentPassword, cred.password_salt, cred.password_hash))) {
            return jsonResponse({ ok: false, error: '当前密码不正确。' }, 400);
        }

        const { saltHex, hashHex } = await hashPassword(newPassCheck.password);
        await db
            .prepare(
                "UPDATE users SET password_hash = ?, password_salt = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
            )
            .bind(hashHex, saltHex, auth.row.id)
            .run();

        const keepSid = auth.payload && auth.payload.sid ? String(auth.payload.sid) : '';
        const days = normalizeRememberDays((auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS);
        const nextTv = await revokeOtherSessions(db, Number(auth.row.id), keepSid);

        // 若当前是一期旧 Cookie（无 sid），补签一条当前设备会话
        let activeSid = keepSid;
        let nowSec = Math.floor(Date.now() / 1000);
        let exp = (auth.payload && auth.payload.exp) || (nowSec + days * 86400);
        if (!activeSid) {
            const newSess = await createDeviceSession(db, Number(auth.row.id), context.request, days);
            activeSid = newSess.sid;
            nowSec = newSess.nowSec;
            exp = newSess.expiresAt;
        }

        const freshToken = await signSessionToken(
            {
                uid: Number(auth.row.id),
                sid: activeSid,
                tv: nextTv,
                u: String(auth.row.username),
                days,
                iat: nowSec,
                exp
            },
            env.AUTH_JWT_SECRET
        );

        return jsonResponse(
            { ok: true, message: '密码修改成功！其他已登录设备已自动退出登录。' },
            200,
            { 'Set-Cookie': buildSessionCookie(freshToken, days, isHttpsRequest(context.request)) }
        );
    } catch {
        return jsonResponse({ ok: false, error: '修改密码时发生服务异常，请稍后重试。' }, 500);
    }
}
