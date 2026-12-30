// Cloudflare Pages Function: POST /api/auth/reset-password
// 忘记密码重置：校验邮箱验证码 -> 更新密码哈希 -> 全端设备强制退出登录

import {
    assertSameOrigin,
    buildClearSessionCookie,
    hashPassword,
    isHttpsRequest,
    jsonResponse,
    revokeAllSessions,
    validateEmail,
    validatePassword,
    verifyEmailCode
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    if (!env.AUTH_JWT_SECRET) return jsonResponse({ ok: false, error: '认证密钥尚未配置（AUTH_JWT_SECRET）。' }, 503);

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const emailCheck = validateEmail(body && body.email);
    if (!emailCheck.ok) return jsonResponse({ ok: false, error: emailCheck.error }, 400);

    const passCheck = validatePassword(body && body.newPassword);
    if (!passCheck.ok) return jsonResponse({ ok: false, error: passCheck.error }, 400);

    try {
        const user = await db
            .prepare('SELECT id, status FROM users WHERE email = ?')
            .bind(emailCheck.email)
            .first();
        if (!user) return jsonResponse({ ok: false, error: '未找到该邮箱对应的注册账号。' }, 404);
        if (user.status !== 'active') return jsonResponse({ ok: false, error: '该账号已被停用，无法重置密码。' }, 403);

        const codeCheck = await verifyEmailCode(
            db,
            emailCheck.email,
            'reset_password',
            body && body.code,
            env.AUTH_JWT_SECRET
        );
        if (!codeCheck.ok) return jsonResponse({ ok: false, error: codeCheck.error }, codeCheck.status);

        const { saltHex, hashHex } = await hashPassword(passCheck.password);
        await db
            .prepare(
                "UPDATE users SET password_hash = ?, password_salt = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
            )
            .bind(hashHex, saltHex, user.id)
            .run();

        await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeCheck.codeRowId).run();

        // 密码重置后，强制所有已登录设备退出
        await revokeAllSessions(db, Number(user.id));

        return jsonResponse(
            { ok: true, message: '密码已重置，所有已登录设备均已自动退出，请使用新密码登录。' },
            200,
            { 'Set-Cookie': buildClearSessionCookie(isHttpsRequest(context.request)) }
        );
    } catch {
        return jsonResponse({ ok: false, error: '重置密码时发生服务异常，请稍后重试。' }, 500);
    }
}
