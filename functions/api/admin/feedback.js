// Cloudflare Pages Function: /api/admin/feedback
// 管理员专属审核接口（无 10 分钟缓存、无提交冷却）
// 需要环境变量：
//   - FEEDBACK_DB     (D1 数据库 web_mlm_feedback)
//   - ADMIN_PASSWORD  (Cloudflare Pages 后台配置的 Secret 密码)

import { authorizeAdminGuarded } from './_admin-guard.js';

const VALID_STATUSES = ['pending', 'considering', 'done', 'rejected'];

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

async function purgePublicFeedbackCache(context) {
    try {
        if (typeof caches === 'undefined' || !caches.default) return;
        const currentOrigin = new URL(context.request.url).origin;
        const origins = Array.from(new Set([currentOrigin, 'https://mlmzy.org', 'https://www.mlmzy.org']));
        await Promise.all(
            origins.map((origin) =>
                caches.default.delete(new Request(origin + '/api/feedback?v=1', { method: 'GET' }))
            )
        );
    } catch (err) {}
}

export async function onRequestGet(context) {
    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.FEEDBACK_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '反馈数据库尚未绑定（FEEDBACK_DB）。' }, 503);
    }

    const url = new URL(context.request.url);
    const statusParam = (url.searchParams.get('status') || 'pending').trim();
    const filterValid = VALID_STATUSES.includes(statusParam);

    try {
        const countsResult = await db
            .prepare('SELECT status, COUNT(*) AS cnt FROM feedback GROUP BY status')
            .all();

        const counts = { all: 0, pending: 0, considering: 0, done: 0, rejected: 0 };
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
                      'SELECT id, content, status, reply, created_at FROM feedback WHERE status = ? ORDER BY id DESC LIMIT 100'
                  )
                  .bind(statusParam)
                  .all()
            : await db
                  .prepare('SELECT id, content, status, reply, created_at FROM feedback ORDER BY id DESC LIMIT 100')
                  .all();

        const items = Array.isArray(listResult && listResult.results) ? listResult.results : [];
        return jsonResponse({ ok: true, counts, items }, 200);
    } catch (err) {
        return jsonResponse({ ok: false, error: '读取反馈数据失败。' }, 500);
    }
}

export async function onRequestPatch(context) {
    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.FEEDBACK_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '反馈数据库尚未绑定（FEEDBACK_DB）。' }, 503);
    }

    let body;
    try {
        body = await context.request.json();
    } catch (err) {
        return jsonResponse({ ok: false, error: '请求格式错误。' }, 400);
    }

    const id = Number(body && body.id);
    const status = typeof (body && body.status) === 'string' ? body.status.trim() : '';
    const reply = typeof (body && body.reply) === 'string' ? body.reply.trim().slice(0, 500) : null;

    if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, error: '无效的记录 ID。' }, 400);
    }
    if (status && !VALID_STATUSES.includes(status)) {
        return jsonResponse({ ok: false, error: '无效的状态值。' }, 400);
    }
    if (!status && reply === null) {
        return jsonResponse({ ok: false, error: '未提供要更新的字段。' }, 400);
    }

    try {
        if (status && reply !== null) {
            await db.prepare('UPDATE feedback SET status = ?, reply = ? WHERE id = ?').bind(status, reply, id).run();
        } else if (status) {
            await db.prepare('UPDATE feedback SET status = ? WHERE id = ?').bind(status, id).run();
        } else {
            await db.prepare('UPDATE feedback SET reply = ? WHERE id = ?').bind(reply, id).run();
        }

        await purgePublicFeedbackCache(context);
        return jsonResponse({ ok: true, id, status: status || undefined, reply }, 200);
    } catch (err) {
        return jsonResponse({ ok: false, error: '更新失败，请稍后重试。' }, 500);
    }
}

export async function onRequestDelete(context) {
    const auth = await authorizeAdminGuarded(context);
    if (!auth.ok) return auth.response;

    const db = context.env && context.env.FEEDBACK_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '反馈数据库尚未绑定（FEEDBACK_DB）。' }, 503);
    }

    let body;
    try {
        body = await context.request.json();
    } catch (err) {
        return jsonResponse({ ok: false, error: '请求格式错误。' }, 400);
    }

    const id = Number(body && body.id);
    if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, error: '无效的记录 ID。' }, 400);
    }

    try {
        await db.prepare('DELETE FROM feedback WHERE id = ?').bind(id).run();
        await purgePublicFeedbackCache(context);
        return jsonResponse({ ok: true, id }, 200);
    } catch (err) {
        return jsonResponse({ ok: false, error: '删除失败，请稍后重试。' }, 500);
    }
}
