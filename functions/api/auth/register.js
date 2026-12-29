// Cloudflare Pages Function: POST /api/auth/register
// 校验邮箱验证码 + 用户名唯一 + 密码强度，创建账号并自动签发登录 Cookie

import {
    CODE_MAX_ATTEMPTS,
    assertSameOrigin,
    buildSessionCookie,
    constantTimeEqual,
    formatPublicUser,
    hashPassword,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    sha256Hex,
    signSessionToken,
    validateEmail,
    validatePassword,
    validateUsername
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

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

    const emailCheck = validateEmail(body && body.email);
    if (!emailCheck.ok) return jsonResponse({ ok: false, error: emailCheck.error }, 400);

    const userCheck = validateUsername(body && body.username);
    if (!userCheck.ok) return jsonResponse({ ok: false, error: userCheck.error }, 400);

    const passCheck = validatePassword(body && body.password);
    if (!passCheck.ok) return jsonResponse({ ok: false, error: passCheck.error }, 400);

    const code = String((body && body.code) || '').trim();
    if (!/^\d{6}$/.test(code)) {
        return jsonResponse({ ok: false, error: '请输入 6 位数字邮箱验证码。' }, 400);
    }

    const rememberDays = normalizeRememberDays(body && body.rememberDays);
    const nowSec = Math.floor(Date.now() / 1000);

    try {
        // 1. 验证邮箱验证码
        const codeRow = await db
            .prepare(
                "SELECT id, code_hash, attempts, expires_at FROM email_codes WHERE email = ? AND purpose = 'register' AND used = 0 ORDER BY id DESC LIMIT 1"
            )
            .bind(emailCheck.email)
            .first();

        if (!codeRow) {
            return jsonResponse({ ok: false, error: '请先获取邮箱验证码。' }, 400);
        }
        if (nowSec > Number(codeRow.expires_at || 0)) {
            await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeRow.id).run();
            return jsonResponse({ ok: false, error: '验证码已过期，请重新获取。' }, 400);
        }
        if (Number(codeRow.attempts || 0) >= CODE_MAX_ATTEMPTS) {
            await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeRow.id).run();
            return jsonResponse({ ok: false, error: '验证码输错次数过多，请重新获取。' }, 400);
        }

        const expectedCodeHash = await sha256Hex(
            `${emailCheck.email}|register|${code}|${env.AUTH_JWT_SECRET}`
        );
        if (!constantTimeEqual(expectedCodeHash, String(codeRow.code_hash || ''))) {
            const nextAttempts = Number(codeRow.attempts || 0) + 1;
            const markUsed = nextAttempts >= CODE_MAX_ATTEMPTS ? 1 : 0;
            await db
                .prepare('UPDATE email_codes SET attempts = ?, used = ? WHERE id = ?')
                .bind(nextAttempts, markUsed, codeRow.id)
                .run();
            return jsonResponse(
                {
                    ok: false,
                    error: markUsed
                        ? '验证码输错次数过多，请重新获取验证码。'
                        : '邮箱验证码不正确，请核对后再试。'
                },
                400
            );
        }

        // 2. 查重：邮箱或用户名（忽略大小写）均不可重复
        const dupEmail = await db
            .prepare('SELECT id FROM users WHERE email = ?')
            .bind(emailCheck.email)
            .first();
        if (dupEmail) {
            return jsonResponse({ ok: false, error: '该邮箱已被注册，请直接登录。' }, 409);
        }

        const dupUser = await db
            .prepare('SELECT id FROM users WHERE username_lower = ?')
            .bind(userCheck.usernameLower)
            .first();
        if (dupUser) {
            return jsonResponse({ ok: false, error: '该用户名已被使用，请换一个试试。' }, 409);
        }

        // 3. 加盐哈希密码并写入用户表
        const { saltHex, hashHex } = await hashPassword(passCheck.password);
        const inserted = await db
            .prepare(
                "INSERT INTO users (username, username_lower, email, password_hash, password_salt, last_login_at) VALUES (?, ?, ?, ?, ?, datetime('now', '+8 hours'))"
            )
            .bind(userCheck.username, userCheck.usernameLower, emailCheck.email, hashHex, saltHex)
            .run();

        const userId = Number(inserted && inserted.meta ? inserted.meta.last_row_id : 0);
        if (!userId) {
            return jsonResponse({ ok: false, error: '创建账号失败，请稍后重试。' }, 500);
        }

        // 标记验证码已使用并初始化设置表占位
        await db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').bind(codeRow.id).run();
        await db
            .prepare("INSERT OR IGNORE INTO user_settings (user_id, settings_json) VALUES (?, '{}')")
            .bind(userId)
            .run()
            .catch(() => {});

        const newRow = await db
            .prepare(
                'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
            )
            .bind(userId)
            .first();

        // 4. 签发签名 HttpOnly Cookie（自动登录）
        const token = await signSessionToken(
            {
                uid: userId,
                u: userCheck.username,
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
                message: '注册成功，已自动登录！',
                user: formatPublicUser(newRow, rememberDays)
            },
            201,
            { 'Set-Cookie': cookie }
        );
    } catch (err) {
        const msg = String((err && err.message) || '');
        if (/UNIQUE/i.test(msg)) {
            if (/email/i.test(msg)) {
                return jsonResponse({ ok: false, error: '该邮箱已被注册，请直接登录。' }, 409);
            }
            return jsonResponse({ ok: false, error: '该用户名已被使用，请换一个试试。' }, 409);
        }
        return jsonResponse({ ok: false, error: '注册过程中发生服务异常，请稍后重试。' }, 500);
    }
}
