// Cloudflare Pages Function: POST /api/auth/change-username
// 账号中心修改用户名：遵守 2~16 字规则、保留词屏蔽、唯一判重与 30 天冷却

import {
    DEFAULT_REMEMBER_DAYS,
    USERNAME_CHANGE_COOLDOWN_DAYS,
    assertSameOrigin,
    ensureUserSecurityTable,
    formatPublicUser,
    getAuthenticatedUser,
    jsonResponse,
    parseUtc8TimestampMs,
    validateUsername
} from '../../_auth-utils.js';

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const db = context.env && context.env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录后再修改用户名。' }, 401);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const userCheck = validateUsername(body && body.username);
    if (!userCheck.ok) return jsonResponse({ ok: false, error: userCheck.error }, 400);

    if (userCheck.username === auth.row.username) {
        return jsonResponse({ ok: false, error: '新用户名与当前用户名相同。' }, 400);
    }

    // 检查 30 天修改冷却期
    const lastChangedStr = auth.security ? auth.security.usernameChangedAt : '';
    if (lastChangedStr) {
        const lastMs = parseUtc8TimestampMs(lastChangedStr);
        const cooldownMs = USERNAME_CHANGE_COOLDOWN_DAYS * 86400 * 1000;
        if (lastMs && Date.now() - lastMs < cooldownMs) {
            const leftDays = Math.ceil((cooldownMs - (Date.now() - lastMs)) / (86400 * 1000));
            return jsonResponse(
                { ok: false, error: `用户名每 ${USERNAME_CHANGE_COOLDOWN_DAYS} 天仅可修改一次，还需等待约 ${leftDays} 天。` },
                429
            );
        }
    }

    try {
        const dup = await db
            .prepare('SELECT id FROM users WHERE username_lower = ? AND id != ?')
            .bind(userCheck.usernameLower, auth.row.id)
            .first();
        if (dup) {
            return jsonResponse({ ok: false, error: '该用户名已被其他用户使用，请换一个试试。' }, 409);
        }

        await ensureUserSecurityTable(db);
        await db
            .prepare(
                "UPDATE users SET username = ?, username_lower = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
            )
            .bind(userCheck.username, userCheck.usernameLower, auth.row.id)
            .run();

        await db
            .prepare(
                "UPDATE user_security SET username_changed_at = datetime('now', '+8 hours') WHERE user_id = ?"
            )
            .bind(auth.row.id)
            .run();

        const freshRow = await db
            .prepare(
                'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?'
            )
            .bind(auth.row.id)
            .first();
        const secRow = await db
            .prepare('SELECT username_changed_at FROM user_security WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        const days = (auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS;
        return jsonResponse({
            ok: true,
            message: '用户名已修改成功！',
            user: formatPublicUser(freshRow || auth.row, days, {
                usernameChangedAt: secRow ? secRow.username_changed_at : ''
            })
        });
    } catch (err) {
        if (/UNIQUE/i.test(String((err && err.message) || ''))) {
            return jsonResponse({ ok: false, error: '该用户名已被使用，请换一个试试。' }, 409);
        }
        return jsonResponse({ ok: false, error: '修改用户名失败，请稍后重试。' }, 500);
    }
}
