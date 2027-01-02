// Cloudflare Pages Function: POST /api/auth/delete-account
// 用户自助注销账号：
// - 邮箱密码账号：核验当前密码 + 绑定邮箱 6 位验证码
// - 零邮箱第三方账号（无密码）：核验输入当前用户名 + Turnstile 人机验证，无需密码

import {
    assertSameOrigin,
    buildClearSessionCookie,
    getAuthenticatedUser,
    getClientIp,
    isHttpsRequest,
    jsonResponse,
    verifyEmailCode,
    verifyPassword,
    verifyTurnstileToken
} from '../../_auth-utils.js';
import { OAUTH_NOPASS_MARKER, isPlaceholderEmail } from '../../_oauth-utils.js';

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
        return jsonResponse({ ok: false, error: '请先登录后再注销账号。' }, 401);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    try {
        const cred = await db
            .prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
            .bind(auth.row.id)
            .first();
        const email = String(auth.row.email || '').trim().toLowerCase();
        const isOAuthNoPass =
            !cred ||
            cred.password_hash === OAUTH_NOPASS_MARKER ||
            !cred.password_salt ||
            isPlaceholderEmail(email);

        if (isOAuthNoPass) {
            const confirmUsername = String((body && body.confirmUsername) || '').trim();
            if (!confirmUsername || confirmUsername !== String(auth.row.username || '')) {
                return jsonResponse({ ok: false, error: '请准确输入您当前的用户名以确认注销。' }, 400);
            }
            const tsCheck = await verifyTurnstileToken(body && body.turnstileToken, getClientIp(context.request), env);
            if (!tsCheck.ok) {
                return jsonResponse({ ok: false, error: tsCheck.error }, 400);
            }
        } else {
            const currentPassword = typeof (body && body.currentPassword) === 'string' ? body.currentPassword : '';
            if (!currentPassword || currentPassword.length > 64) {
                return jsonResponse({ ok: false, error: '请输入当前登录密码。' }, 400);
            }
            if (!(await verifyPassword(currentPassword, cred.password_salt, cred.password_hash))) {
                return jsonResponse({ ok: false, error: '当前密码不正确。' }, 400);
            }

            const codeCheck = await verifyEmailCode(
                db,
                email,
                'delete_account',
                body && body.code,
                env.AUTH_JWT_SECRET
            );
            if (!codeCheck.ok) return jsonResponse({ ok: false, error: codeCheck.error }, codeCheck.status);
        }

        // 1. 删除私有 R2 中的自定义头像
        const bucket = env.PRIVATE_R2;
        if (auth.row.avatar_key && bucket) {
            await bucket.delete(String(auth.row.avatar_key)).catch(() => {});
        }

        // 2. 清理关联表与账号记录
        const uid = Number(auth.row.id);
        await db.prepare('DELETE FROM user_oauth_links WHERE user_id = ?').bind(uid).run().catch(() => {});
        await db.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(uid).run().catch(() => {});
        await db.prepare('DELETE FROM user_ai_chats WHERE user_id = ?').bind(uid).run().catch(() => {});
        await db.prepare('DELETE FROM user_collections WHERE user_id = ?').bind(uid).run().catch(() => {});
        await db.prepare('DELETE FROM user_sync_state WHERE user_id = ?').bind(uid).run().catch(() => {});
        await db.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(uid).run().catch(() => {});
        await db.prepare('DELETE FROM user_security WHERE user_id = ?').bind(uid).run().catch(() => {});
        if (!isPlaceholderEmail(email)) {
            await db.prepare('DELETE FROM email_codes WHERE email = ?').bind(email).run().catch(() => {});
        }
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();

        return jsonResponse(
            { ok: true, message: '账号已永久注销，您的相关个人数据与私有头像已彻底清除。' },
            200,
            { 'Set-Cookie': buildClearSessionCookie(isHttpsRequest(context.request)) }
        );
    } catch {
        return jsonResponse({ ok: false, error: '注销账号时发生服务异常，请稍后重试。' }, 500);
    }
}
