// Cloudflare Pages Function: POST /api/auth/bind-email
// 供零邮箱第三方注册用户首次绑定邮箱并设置登录密码（复用 send-code 的 change_email 验证码）

import {
    assertSameOrigin,
    formatPublicUser,
    getAuthenticatedUser,
    hashPassword,
    jsonResponse,
    randomHex,
    sha256Hex,
    validateEmail,
    validatePassword
} from '../../_auth-utils.js';
import { getUserOAuthLinks, isPlaceholderEmail } from '../../_oauth-utils.js';

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db || !env.AUTH_JWT_SECRET) {
        return jsonResponse({ ok: false, error: '账号服务尚未配置完成。' }, 503);
    }

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }
    if (!isPlaceholderEmail(auth.row.email)) {
        return jsonResponse({ ok: false, error: '当前账号已绑定邮箱，如需更换请使用“更换邮箱”功能。' }, 400);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const emailCheck = validateEmail(body && body.email);
    if (!emailCheck.ok) return jsonResponse({ ok: false, error: emailCheck.error }, 400);

    const code = String((body && body.code) || '').trim();
    if (!/^\d{6}$/.test(code)) {
        return jsonResponse({ ok: false, error: '请输入 6 位数字邮箱验证码。' }, 400);
    }

    const passCheck = validatePassword(body && body.password);
    if (!passCheck.ok) return jsonResponse({ ok: false, error: passCheck.error }, 400);

    try {
        const dup = await db
            .prepare('SELECT id FROM users WHERE email = ?')
            .bind(emailCheck.email)
            .first();
        if (dup) {
            return jsonResponse({ ok: false, error: '该邮箱已被其他账号使用。' }, 409);
        }

        const nowSec = Math.floor(Date.now() / 1000);
        const codeHash = await sha256Hex(`${emailCheck.email}|change_email|${code}|${env.AUTH_JWT_SECRET}`);
        const codeRow = await db
            .prepare(
                'SELECT id FROM email_codes WHERE email = ? AND purpose = ? AND code_hash = ? AND used = 0 AND expires_at >= ? ORDER BY id DESC LIMIT 1'
            )
            .bind(emailCheck.email, 'change_email', codeHash, nowSec)
            .first();

        if (!codeRow) {
            return jsonResponse({ ok: false, error: '验证码不正确或已过期，请重新获取。' }, 400);
        }

        const salt = randomHex(16);
        const passHash = await hashPassword(passCheck.password, salt);

        await db
            .prepare('UPDATE email_codes SET used = 1 WHERE id = ?')
            .bind(codeRow.id)
            .run();
        await db
            .prepare('UPDATE users SET email = ?, password_hash = ?, password_salt = ? WHERE id = ?')
            .bind(emailCheck.email, passHash, salt, Number(auth.row.id))
            .run();

        const updatedRow = await db
            .prepare('SELECT id, username, email, password_hash, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?')
            .bind(Number(auth.row.id))
            .first();
        const oauthLinks = await getUserOAuthLinks(db, Number(auth.row.id));

        return jsonResponse({
            ok: true,
            user: formatPublicUser(updatedRow, auth.payload && auth.payload.days, {
                usernameChangedAt: auth.security ? auth.security.usernameChangedAt : '',
                oauthLinks
            })
        });
    } catch {
        return jsonResponse({ ok: false, error: '绑定邮箱失败，请稍后重试。' }, 500);
    }
}
