// Cloudflare Pages Function: POST /api/auth/register
// 校验邮箱验证码 + 用户名唯一 + 密码强度，创建账号、登记设备会话并自动登录

import {
    assertSameOrigin,
    buildSessionCookie,
    createDeviceSession,
    formatPublicUser,
    hashPassword,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    signSessionToken,
    validateEmail,
    validatePassword,
    validateUsername,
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

    const userCheck = validateUsername(body && body.username);
    if (!userCheck.ok) return jsonResponse({ ok: false, error: userCheck.error }, 400);

    const passCheck = validatePassword(body && body.password);
    if (!passCheck.ok) return jsonResponse({ ok: false, error: passCheck.error }, 400);

    const rememberDays = normalizeRememberDays(body && body.rememberDays);

    try {
        const codeCheck = await verifyEmailCode(db, emailCheck.email, 'register', body && body.code, env.AUTH_JWT_SECRET);
        if (!codeCheck.ok) return jsonResponse({ ok: false, error: codeCheck.error }, codeCheck.status);

        const dupEmail = await db.prepare('SELECT id FROM users WHERE email = ?').bind(emailCheck.email).first();
        if (dupEmail) return jsonResponse({ ok: false, error: '该邮箱已被注册，请直接登录。' }, 409);

        const dupUser = await db.prepare('SELECT id FROM users WHERE username_lower = ?').bind(userCheck.usernameLower).first();
        if (dupUser) return jsonResponse({ ok: false, error: '该用户名已被使用，请换一个试试。' }, 409);

        const { saltHex, hashHex } = await hashPassword(passCheck.password);
        const inserted = await db
            .prepare(
                "INSERT INTO users (username, username_lower, email, password_hash, password_salt, last_login_at) VALUES (?, ?, ?, ?, ?, datetime('now', '+8 hours'))"
            )
            .bind(userCheck.username, userCheck.usernameLower, emailCheck.email, hashHex, saltHex)
            .run();

        const userId = Number(inserted && inserted.meta ? inserted.meta.last_row_id : 0);
        if (!userId) return jsonResponse({ ok: false, error: '创建账号失败，请稍后重试。' }, 500);

        await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeCheck.codeRowId).run();
        await db.prepare("INSERT OR IGNORE INTO user_settings (user_id, settings_json) VALUES (?, '{}')").bind(userId).run().catch(() => {});

        const newRow = await db
            .prepare(
                'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
            )
            .bind(userId)
            .first();

        const sess = await createDeviceSession(db, userId, context.request, rememberDays);
        const token = await signSessionToken(
            {
                uid: userId,
                sid: sess.sid,
                tv: sess.tokenVersion,
                u: userCheck.username,
                days: sess.rememberDays,
                iat: sess.nowSec,
                exp: sess.expiresAt
            },
            env.AUTH_JWT_SECRET
        );
        const cookie = buildSessionCookie(token, sess.rememberDays, isHttpsRequest(context.request));

        return jsonResponse(
            {
                ok: true,
                message: '注册成功，已自动登录！',
                user: formatPublicUser(newRow, sess.rememberDays)
            },
            201,
            { 'Set-Cookie': cookie }
        );
    } catch (err) {
        const msg = String((err && err.message) || '');
        if (/UNIQUE/i.test(msg)) {
            if (/email/i.test(msg)) return jsonResponse({ ok: false, error: '该邮箱已被注册，请直接登录。' }, 409);
            return jsonResponse({ ok: false, error: '该用户名已被使用，请换一个试试。' }, 409);
        }
        return jsonResponse({ ok: false, error: '注册过程中发生服务异常，请稍后重试。' }, 500);
    }
}
