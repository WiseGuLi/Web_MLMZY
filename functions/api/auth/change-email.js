// Cloudflare Pages Function: POST /api/auth/change-email
// 账号中心换绑邮箱：核验当前密码 + 新邮箱验证码 -> 更新邮箱并自动下线其他设备

import {
    DEFAULT_REMEMBER_DAYS,
    assertSameOrigin,
    buildSessionCookie,
    createDeviceSession,
    formatPublicUser,
    getAuthenticatedUser,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    revokeOtherSessions,
    signSessionToken,
    validateEmail,
    verifyEmailCode,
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
        return jsonResponse({ ok: false, error: '请先登录后再换绑邮箱。' }, 401);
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

    const emailCheck = validateEmail(body && body.newEmail);
    if (!emailCheck.ok) return jsonResponse({ ok: false, error: emailCheck.error }, 400);
    if (emailCheck.email === String(auth.row.email || '').toLowerCase()) {
        return jsonResponse({ ok: false, error: '新邮箱不能与当前邮箱相同。' }, 400);
    }

    try {
        const cred = await db
            .prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
            .bind(auth.row.id)
            .first();
        if (!cred || !(await verifyPassword(currentPassword, cred.password_salt, cred.password_hash))) {
            return jsonResponse({ ok: false, error: '当前密码不正确。' }, 400);
        }

        const dup = await db
            .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
            .bind(emailCheck.email, auth.row.id)
            .first();
        if (dup) {
            return jsonResponse({ ok: false, error: '该邮箱已被其他账号使用。' }, 409);
        }

        const codeCheck = await verifyEmailCode(
            db,
            emailCheck.email,
            'change_email',
            body && body.code,
            env.AUTH_JWT_SECRET
        );
        if (!codeCheck.ok) return jsonResponse({ ok: false, error: codeCheck.error }, codeCheck.status);

        await db
            .prepare("UPDATE users SET email = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?")
            .bind(emailCheck.email, auth.row.id)
            .run();
        await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeCheck.codeRowId).run();

        // 换绑邮箱后同样下线其他设备，当前设备保持登录
        const keepSid = auth.payload && auth.payload.sid ? String(auth.payload.sid) : '';
        const days = normalizeRememberDays((auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS);
        const nextTv = await revokeOtherSessions(db, Number(auth.row.id), keepSid);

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

        const freshRow = await db
            .prepare(
                'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
            )
            .bind(auth.row.id)
            .first();

        return jsonResponse(
            {
                ok: true,
                message: '邮箱已成功换绑！其他已登录设备已自动退出。',
                user: formatPublicUser(freshRow || auth.row, days, {
                    usernameChangedAt: auth.security ? auth.security.usernameChangedAt : ''
                })
            },
            200,
            { 'Set-Cookie': buildSessionCookie(freshToken, days, isHttpsRequest(context.request)) }
        );
    } catch {
        return jsonResponse({ ok: false, error: '换绑邮箱时发生服务异常，请稍后重试。' }, 500);
    }
}
