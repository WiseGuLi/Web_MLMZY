// Cloudflare Pages Function: POST /api/auth/login
// 支持用户名或邮箱 + 密码登录，并支持自选 7/14/30/60/90 天免登录时长

import {
    buildSessionCookie,
    formatPublicUser,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    signSessionToken,
    verifyPassword
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    }
    if (!env.AUTH_JWT_SECRET) {
        return jsonResponse({ ok: false, error: '认证密钥尚未配置（AUTH_JWT_SECRET）。' }, 503);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const identifier = String((body && body.identifier) || '').trim();
    const password = typeof (body && body.password) === 'string' ? body.password : '';
    if (!identifier || !password) {
        return jsonResponse({ ok: false, error: '请输入用户名（或邮箱）和密码。' }, 400);
    }

    const rememberDays = normalizeRememberDays(body && body.rememberDays);
    const lower = identifier.toLowerCase();
    const isEmail = lower.includes('@');

    try {
        const row = await db
            .prepare(
                isEmail
                    ? 'SELECT id, username, email, password_hash, password_salt, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE email = ?'
                    : 'SELECT id, username, email, password_hash, password_salt, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE username_lower = ?'
            )
            .bind(lower)
            .first();

        if (!row) {
            return jsonResponse({ ok: false, error: '用户名/邮箱或密码不正确。' }, 401);
        }

        const valid = await verifyPassword(password, row.password_salt, row.password_hash);
        if (!valid) {
            return jsonResponse({ ok: false, error: '用户名/邮箱或密码不正确。' }, 401);
        }

        if (row.status !== 'active') {
            return jsonResponse({ ok: false, error: '该账号已被停用，如有疑问请联系站长。' }, 403);
        }

        await db
            .prepare("UPDATE users SET last_login_at = datetime('now', '+8 hours') WHERE id = ?")
            .bind(row.id)
            .run()
            .catch(() => {});

        const freshRow = await db
            .prepare(
                'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
            )
            .bind(row.id)
            .first();

        const nowSec = Math.floor(Date.now() / 1000);
        const token = await signSessionToken(
            {
                uid: Number(row.id),
                u: String(row.username),
                days: rememberDays,
                iat: nowSec,
                exp: nowSec + rememberDays * 86400
            },
            env.AUTH_JWT_SECRET
        );
        const cookie = buildSessionCookie(token, rememberDays, isHttpsRequest(context.request));

        return jsonResponse(
            {
                ok: true,
                message: '登录成功！',
                user: formatPublicUser(freshRow || row, rememberDays)
            },
            200,
            { 'Set-Cookie': cookie }
        );
    } catch {
        return jsonResponse({ ok: false, error: '登录时发生服务异常，请稍后重试。' }, 500);
    }
}
