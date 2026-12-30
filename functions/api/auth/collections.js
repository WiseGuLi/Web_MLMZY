// GET / PUT / DELETE /api/auth/collections
// Beta 收藏夹云同步接口（复用 web_mlm_users D1 数据库，单账号上限 300 条 / 120KB）

import {
    assertSameOrigin,
    ensureUserCollectionsTable,
    getAuthenticatedUser,
    jsonResponse
} from '../../_auth-utils.js';

const MAX_ITEMS = 300;
const MAX_JSON_BYTES = 120 * 1024;
const ALLOWED_TYPES = new Set(['article', 'book', 'quote']);

function cleanStr(val, maxLen) {
    return String(val == null ? '' : val).trim().slice(0, maxLen);
}

function isSafeUrl(url) {
    const s = String(url || '').trim();
    return !s || s.startsWith('/');
}

function sanitizeItems(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    const now = Date.now();

    for (let i = 0; i < raw.length && out.length < MAX_ITEMS; i++) {
        const it = raw[i];
        if (!it || typeof it !== 'object') continue;
        const type = cleanStr(it.type, 16);
        if (!ALLOWED_TYPES.has(type)) continue;
        const id = cleanStr(it.id, 240);
        const title = cleanStr(it.title, 360);
        if (!id || !title || seen.has(id)) continue;
        seen.add(id);

        const url = cleanStr(it.url, 400);
        const createdAt = Number(it.createdAt);
        out.push({
            id,
            type,
            title,
            url: isSafeUrl(url) ? url : '',
            author: cleanStr(it.author, 120),
            meta: cleanStr(it.meta, 120),
            source: cleanStr(it.source, 200),
            createdAt: Number.isFinite(createdAt) && createdAt > 0 ? Math.floor(createdAt) : now
        });
    }

    out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return out;
}

export async function onRequestGet(context) {
    const { env } = context;
    const auth = await getAuthenticatedUser(context);
    if (!auth || !auth.ok || !auth.row) return jsonResponse({ ok: false, error: '请先登录账号。' }, 401);

    try {
        await ensureUserCollectionsTable(env.USERS_DB);
        const row = await env.USERS_DB
            .prepare('SELECT items_json, updated_at_ts, updated_at FROM user_collections WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        let items = [];
        if (row && row.items_json) {
            try {
                items = sanitizeItems(JSON.parse(row.items_json));
            } catch {
                items = [];
            }
        }

        return jsonResponse({
            ok: true,
            items,
            count: items.length,
            maxItems: MAX_ITEMS,
            updatedAtTs: row ? Number(row.updated_at_ts || 0) : 0,
            updatedAt: row ? String(row.updated_at || '') : ''
        });
    } catch {
        return jsonResponse({ ok: false, error: '读取云端收藏失败，请稍后重试。' }, 500);
    }
}

export async function onRequestPut(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const { env } = context;
    const auth = await getAuthenticatedUser(context);
    if (!auth || !auth.ok || !auth.row) return jsonResponse({ ok: false, error: '请先登录账号。' }, 401);

    let body;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式不正确。' }, 400);
    }

    const items = sanitizeItems(body && body.items);
    const serialized = JSON.stringify(items);
    const byteLen = new TextEncoder().encode(serialized).length;
    if (byteLen > MAX_JSON_BYTES) {
        return jsonResponse({ ok: false, error: '收藏数据体积超出单账号上限（120 KB），请精简后重试。' }, 413);
    }

    try {
        await ensureUserCollectionsTable(env.USERS_DB);
        const nowTs = Date.now();
        await env.USERS_DB
            .prepare(
                "INSERT INTO user_collections (user_id, items_json, item_count, updated_at_ts, updated_at) VALUES (?, ?, ?, ?, datetime('now', '+8 hours')) " +
                "ON CONFLICT(user_id) DO UPDATE SET items_json = excluded.items_json, item_count = excluded.item_count, updated_at_ts = excluded.updated_at_ts, updated_at = datetime('now', '+8 hours')"
            )
            .bind(auth.row.id, serialized, items.length, nowTs)
            .run();

        return jsonResponse({
            ok: true,
            items,
            count: items.length,
            maxItems: MAX_ITEMS,
            updatedAtTs: nowTs
        });
    } catch {
        return jsonResponse({ ok: false, error: '同步收藏到云端失败，请稍后重试。' }, 500);
    }
}

export async function onRequestDelete(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const { env } = context;
    const auth = await getAuthenticatedUser(context);
    if (!auth || !auth.ok || !auth.row) return jsonResponse({ ok: false, error: '请先登录账号。' }, 401);

    try {
        await ensureUserCollectionsTable(env.USERS_DB);
        await env.USERS_DB
            .prepare('DELETE FROM user_collections WHERE user_id = ?')
            .bind(auth.row.id)
            .run();
        return jsonResponse({ ok: true, count: 0 });
    } catch {
        return jsonResponse({ ok: false, error: '清空云端收藏失败，请稍后重试。' }, 500);
    }
}
