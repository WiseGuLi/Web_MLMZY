// Cloudflare Pages Function: GET / PATCH / DELETE /api/admin/users
// 站长后台用户管理接口（需 X-Admin-Password 鉴权）

import { assertSameOrigin, jsonResponse, revokeAllSessions } from '../../_auth-utils.js';
import { authorizeAdminGuarded } from './_admin-guard.js';

export async function onRequestGet(context) {
    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.USERS_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    }

    const url = new URL(context.request.url);

    // 管理员预览指定用户的私有头像（仅限带 X-Admin-Password 头的请求）
    const avatarUserId = Number(url.searchParams.get('avatarUserId') || 0);
    if (avatarUserId > 0) {
        const bucket = context.env && context.env.PRIVATE_R2;
        if (!bucket) return new Response('PRIVATE_R2 not bound', { status: 503 });
        const row = await db.prepare('SELECT avatar_key FROM users WHERE id = ?').bind(avatarUserId).first();
        if (!row || !row.avatar_key) return new Response('Not Found', { status: 404 });
        const obj = await bucket.get(String(row.avatar_key));
        if (!obj) return new Response('Not Found', { status: 404 });
        const ct = (obj.httpMetadata && obj.httpMetadata.contentType) || 'image/webp';
        return new Response(obj.body, {
            status: 200,
            headers: {
                'Content-Type': ct,
                'Cache-Control': 'no-store',
                'CDN-Cache-Control': 'no-store',
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'X-Content-Type-Options': 'nosniff'
            }
        });
    }

    const filter = (url.searchParams.get('status') || 'all').trim();
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();

    try {
        const statsRow = await db
            .prepare(
                "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_cnt, SUM(CASE WHEN status != 'active' THEN 1 ELSE 0 END) AS disabled_cnt, SUM(CASE WHEN avatar_key != '' THEN 1 ELSE 0 END) AS avatar_cnt FROM users"
            )
            .first();

        const counts = {
            all: Number((statsRow && statsRow.total) || 0),
            active: Number((statsRow && statsRow.active_cnt) || 0),
            disabled: Number((statsRow && statsRow.disabled_cnt) || 0),
            avatar: Number((statsRow && statsRow.avatar_cnt) || 0)
        };

        const where = [];
        const binds = [];
        if (filter === 'active') {
            where.push("status = 'active'");
        } else if (filter === 'disabled') {
            where.push("status != 'active'");
        } else if (filter === 'avatar') {
            where.push("avatar_key != ''");
        }
        if (q) {
            where.push('(username_lower LIKE ? OR email LIKE ?)');
            binds.push(`%${q}%`, `%${q}%`);
        }

        const sql =
            'SELECT id, username, email, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users' +
            (where.length ? ' WHERE ' + where.join(' AND ') : '') +
            ' ORDER BY id DESC LIMIT 200';

        const stmt = db.prepare(sql);
        const listRes = binds.length ? await stmt.bind(...binds).all() : await stmt.all();
        const rows = Array.isArray(listRes && listRes.results) ? listRes.results : [];
        const items = rows.map((r) => ({
            id: Number(r.id),
            username: String(r.username || ''),
            email: String(r.email || ''),
            hasAvatar: Boolean(r.avatar_key),
            avatarVer: Number(r.avatar_ver || 0),
            role: String(r.role || 'user'),
            status: String(r.status || 'active'),
            created_at: String(r.created_at || ''),
            last_login_at: String(r.last_login_at || '')
        }));

        return jsonResponse({ ok: true, counts, items });
    } catch {
        return jsonResponse({ ok: false, error: '读取用户列表失败，请确认已建好 users 表。' }, 500);
    }
}

export async function onRequestPatch(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.USERS_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const id = Number(body && body.id);
    const action = String((body && body.action) || '').trim();
    if (!id || !['disable', 'enable', 'reset_avatar'].includes(action)) {
        return jsonResponse({ ok: false, error: '参数无效。' }, 400);
    }

    try {
        const user = await db.prepare('SELECT id, avatar_key, avatar_ver FROM users WHERE id = ?').bind(id).first();
        if (!user) {
            return jsonResponse({ ok: false, error: '未找到该用户。' }, 404);
        }

        if (action === 'disable' || action === 'enable') {
            const nextStatus = action === 'disable' ? 'disabled' : 'active';
            await db
                .prepare("UPDATE users SET status = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?")
                .bind(nextStatus, id)
                .run();
            if (action === 'disable') {
                await revokeAllSessions(db, id).catch(() => {});
            }
            return jsonResponse({ ok: true, status: nextStatus });
        }

        if (action === 'reset_avatar') {
            const bucket = context.env && context.env.PRIVATE_R2;
            if (user.avatar_key && bucket) {
                await bucket.delete(String(user.avatar_key)).catch(() => {});
            }
            const nextVer = Number(user.avatar_ver || 0) + 1;
            await db
                .prepare(
                    "UPDATE users SET avatar_key = '', avatar_ver = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
                )
                .bind(nextVer, id)
                .run();
            return jsonResponse({ ok: true });
        }

        return jsonResponse({ ok: false, error: '不支持的操作。' }, 400);
    } catch {
        return jsonResponse({ ok: false, error: '更新用户失败。' }, 500);
    }
}

export async function onRequestDelete(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.USERS_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const id = Number(body && body.id);
    if (!id) return jsonResponse({ ok: false, error: '缺少用户 ID。' }, 400);

    try {
        const user = await db.prepare('SELECT id, avatar_key FROM users WHERE id = ?').bind(id).first();
        if (!user) return jsonResponse({ ok: false, error: '未找到该用户。' }, 404);

        const bucket = context.env && context.env.PRIVATE_R2;
        if (user.avatar_key && bucket) {
            await bucket.delete(String(user.avatar_key)).catch(() => {});
        }

        await db.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(id).run().catch(() => {});
        await db.prepare('DELETE FROM user_ai_chats WHERE user_id = ?').bind(id).run().catch(() => {});
        await db.prepare('DELETE FROM user_collections WHERE user_id = ?').bind(id).run().catch(() => {});
        await db.prepare('DELETE FROM user_sync_state WHERE user_id = ?').bind(id).run().catch(() => {});
        await db.prepare('DELETE FROM user_security WHERE user_id = ?').bind(id).run().catch(() => {});
        await db.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(id).run().catch(() => {});
        await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
        return jsonResponse({ ok: true });
    } catch {
        return jsonResponse({ ok: false, error: '删除用户失败。' }, 500);
    }
}
