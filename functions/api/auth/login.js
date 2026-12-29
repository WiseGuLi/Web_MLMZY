// Cloudflare Pages Function: POST /api/auth/login
// 支持用户名或邮箱 + 密码登录，并支持自选 7/14/30/60/90 天免登录时长

import {
    LOGIN_FAIL_MAX_PER_TARGET,
    LOGIN_FAIL_WINDOW_SECONDS,
    assertSameOrigin,
    buildSessionCookie,
    formatPublicUser,
    getClientIp,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    sha256Hex,
    signSessionToken,
    verifyPassword
} from '../../_auth-utils.js';

async function ensureLoginFailuresTable(db) {
    await db
        .prepare(
            'CREATE TABLE IF NOT EXISTS login_failures (id INTEGER PRIMARY KEY AUTOINCREMENT, ip_hash TEXT NOT NULL, target_hash TEXT NOT NULL, created_at_ts INTEGER NOT NULL)'
        )
        .run();
    await db
        .prepare(
            'CREATE INDEX IF NOT EXISTS idx_login_fail_lookup ON login_failures (ip_hash, target_hash, created_at_ts)'
        )
        .run();
}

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

    const identifier = String((body && body.identifier) || '').trim();
    const password = typeof (body && body.password) === 'string' ? body.password : '';
    if (!identifier || !password) {
        return jsonResponse({ ok: false, error: '请输入用户名（或邮箱）和密码。' }, 400);
    }
    // 防止恶意超长密码触发高耗时 PBKDF2 耗尽 CPU
    if (identifier.length > 120 || password.length > 64) {
        return jsonResponse({ ok: false, error: '用户名/邮箱或密码不正确。' }, 401);
    }

    const rememberDays = normalizeRememberDays(body && body.rememberDays);
    const lower = identifier.toLowerCase();
    const isEmail = lower.includes('@');
    const nowSec = Math.floor(Date.now() / 1000);
    const ipHash = await sha256Hex(`${getClientIp(context.request)}|${env.AUTH_JWT_SECRET}`);
    const targetHash = await sha256Hex(`${lower}|${env.AUTH_JWT_SECRET}`);

    try {
        // 登录防爆破检查：同 IP 或同账号 15 分钟内失败 >= 8 次则临时锁定（在 PBKDF2 前拦截，保护 CPU 与密码）
        try {
            const failRow = await db
                .prepare(
                    'SELECT COUNT(*) AS cnt FROM login_failures WHERE (ip_hash = ? OR target_hash = ?) AND created_at_ts >= ?'
                )
                .bind(ipHash, targetHash, nowSec - LOGIN_FAIL_WINDOW_SECONDS)
                .first();
            if (Number((failRow && failRow.cnt) || 0) >= LOGIN_FAIL_MAX_PER_TARGET) {
                return jsonResponse(
                    { ok: false, error: '密码连续错误次数过多，请 15 分钟后再试。' },
                    429
                );
            }
        } catch {
            await ensureLoginFailuresTable(db).catch(() => {});
        }

        const recordFailure = async () => {
            try {
                await ensureLoginFailuresTable(db);
                await db
                    .prepare('INSERT INTO login_failures (ip_hash, target_hash, created_at_ts) VALUES (?, ?, ?)')
                    .bind(ipHash, targetHash, nowSec)
                    .run();
                await db
                    .prepare('DELETE FROM login_failures WHERE created_at_ts < ?')
                    .bind(nowSec - 86400)
                    .run()
                    .catch(() => {});
            } catch {}
        };

        const row = await db
            .prepare(
                isEmail
                    ? 'SELECT id, username, email, password_hash, password_salt, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE email = ?'
                    : 'SELECT id, username, email, password_hash, password_salt, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE username_lower = ?'
            )
            .bind(lower)
            .first();

        if (!row) {
            await recordFailure();
            return jsonResponse({ ok: false, error: '用户名/邮箱或密码不正确。' }, 401);
        }

        const valid = await verifyPassword(password, row.password_salt, row.password_hash);
        if (!valid) {
            await recordFailure();
            return jsonResponse({ ok: false, error: '用户名/邮箱或密码不正确。' }, 401);
        }

        if (row.status !== 'active') {
            return jsonResponse({ ok: false, error: '该账号已被停用，如有疑问请联系站长。' }, 403);
        }

        // 登录成功，清空该目标的历史失败计数
        await db
            .prepare('DELETE FROM login_failures WHERE ip_hash = ? AND target_hash = ?')
            .bind(ipHash, targetHash)
            .run()
            .catch(() => {});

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
