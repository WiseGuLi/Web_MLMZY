// Cloudflare Pages Function: /api/admin/collect
// 管理员审核网站名称征集接口（仅“显示 / 不显示”两个状态）
// 需要环境变量：
//   - COLLECT_DB      (D1 数据库 web_mlm_collect)
//   - ADMIN_PASSWORD  (Cloudflare Pages 后台配置的 Secret 密码)

import { authorizeAdminGuarded } from './_admin-guard.js';

const VALID_STATUSES = ['pending', 'shown', 'hidden'];
const PATCH_STATUSES = ['shown', 'hidden'];

function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
}

function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const enc = new TextEncoder();
    const bufA = enc.encode(a);
    const bufB = enc.encode(b);
    if (bufA.length !== bufB.length) return false;
    let diff = 0;
    for (let i = 0; i < bufA.length; i++) {
        diff |= bufA[i] ^ bufB[i];
    }
    return diff === 0;
}

function authorize(context) {
    const expected = context.env && context.env.ADMIN_PASSWORD;
    if (!expected) {
        return {
            ok: false,
            response: jsonResponse(
                { ok: false, error: '尚未在 Cloudflare Pages 环境变量中设置 ADMIN_PASSWORD。' },
                503
            )
        };
    }
    const provided = context.request.headers.get('X-Admin-Password') || '';
    if (!provided || !constantTimeEqual(provided, String(expected))) {
        return {
            ok: false,
            response: jsonResponse({ ok: false, error: '管理密码不正确。' }, 401)
        };
    }
    return { ok: true };
}

async function purgePublicCollectCache(context) {
    try {
        if (typeof caches === 'undefined' || !caches.default) return;
        const currentOrigin = new URL(context.request.url).origin;
        const origins = Array.from(new Set([currentOrigin, 'https://mlmzy.org', 'https://www.mlmzy.org']));
        await Promise.all(
            origins.map((origin) =>
                caches.default.delete(new Request(origin + '/api/collect?v=1', { method: 'GET' }))
            )
        );
    } catch (err) {}
}

export async function onRequestGet(context) {
    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.COLLECT_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '征集数据库尚未绑定（COLLECT_DB）。' }, 503);
    }

    const url = new URL(context.request.url);
    const statusParam = (url.searchParams.get('status') || 'pending').trim();
    const filterValid = VALID_STATUSES.includes(statusParam);

    try {
        const countsResult = await db
            .prepare('SELECT status, COUNT(*) AS cnt FROM name_submissions GROUP BY status')
            .all();

        const counts = { all: 0, pending: 0, hidden: 0, shown: 0 };
        const countRows = Array.isArray(countsResult && countsResult.results) ? countsResult.results : [];
        for (const row of countRows) {
            const key = String(row.status || '');
            const n = Number(row.cnt || 0);
            if (Object.prototype.hasOwnProperty.call(counts, key)) {
                counts[key] = n;
            }
            counts.all += n;
        }

        const listResult = filterValid
            ? await db
                  .prepare(
                      'SELECT id, nickname, site_name, note, status, created_at FROM name_submissions WHERE status = ? ORDER BY id DESC LIMIT 200'
                  )
                  .bind(statusParam)
                  .all()
            : await db
                  .prepare(
                      'SELECT id, nickname, site_name, note, status, created_at FROM name_submissions ORDER BY id DESC LIMIT 200'
                  )
                  .all();

        const items = Array.isArray(listResult && listResult.results) ? listResult.results : [];
        return jsonResponse({ ok: true, counts, items }, 200);
    } catch (err) {
        return jsonResponse({ ok: false, error: '读取征集数据失败，请确认已创建 name_submissions 表。' }, 500);
    }
}

export async function onRequestPatch(context) {
    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.COLLECT_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '征集数据库尚未绑定（COLLECT_DB）。' }, 503);
    }

    let body;
    try {
        body = await context.request.json();
    } catch (err) {
        return jsonResponse({ ok: false, error: '请求格式错误。' }, 400);
    }

    const id = Number(body && body.id);
    const status = typeof (body && body.status) === 'string' ? body.status.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, error: '无效的记录 ID。' }, 400);
    }
    if (!PATCH_STATUSES.includes(status)) {
        return jsonResponse({ ok: false, error: '状态仅支持显示（shown）或不显示（hidden）。' }, 400);
    }

    try {
        await db.prepare('UPDATE name_submissions SET status = ? WHERE id = ?').bind(status, id).run();
        await purgePublicCollectCache(context);
        return jsonResponse({ ok: true, id, status }, 200);
    } catch (err) {
        return jsonResponse({ ok: false, error: '更新状态失败，请稍后重试。' }, 500);
    }
}
