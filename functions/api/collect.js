// Cloudflare Pages Function: /api/collect
// 绑定变量名: COLLECT_DB (D1 数据库: web_mlm_collect)
// GET  -> 返回 status = 'shown' 的已审核通过的网站名称投稿列表，带 10 分钟边缘缓存
// POST -> 接收匿名网站名称投稿（姓名/昵称可选 + 网站名称必填<=20字 + 说明/备注可选），同一用户 10 分钟内最多 1 条

const CACHE_TTL_SECONDS = 600; // 10 分钟
const RATE_LIMIT_MINUTES = 10;
const MAX_SITE_NAME_LEN = 20;
const MAX_NICKNAME_LEN = 30;
const MAX_NOTE_LEN = 200;
const MAX_PUBLIC_ITEMS = 100;
// 征集截止时间：2027 年 2 月 1 日 23:59:59（UTC+8）
const DEADLINE_TS = Date.parse('2027-02-01T23:59:59+08:00');

function jsonResponse(payload, status, extraHeaders) {
    const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8'
    });
    if (extraHeaders) {
        for (const [k, v] of Object.entries(extraHeaders)) {
            headers.set(k, v);
        }
    }
    return new Response(JSON.stringify(payload), { status, headers });
}

function charLen(str) {
    return Array.from(str).length;
}

async function hashIp(rawIp) {
    const data = new TextEncoder().encode('mlmzy-collect-v1:' + (rawIp || 'unknown'));
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex.slice(0, 32);
}

export async function onRequestGet(context) {
    const db = context.env && context.env.COLLECT_DB;
    if (!db) {
        return jsonResponse({ ok: true, configured: false, items: [] }, 200, {
            'Cache-Control': 'no-store'
        });
    }

    const cache = typeof caches !== 'undefined' ? caches.default : null;
    const cacheUrl = new URL(context.request.url);
    cacheUrl.search = '?v=1';
    const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });

    if (cache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
            return new Response(cached.body, {
                status: cached.status,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-cache'
                }
            });
        }
    }

    try {
        const result = await db
            .prepare(
                "SELECT id, nickname, site_name, note, created_at FROM name_submissions WHERE status = 'shown' ORDER BY id DESC LIMIT " +
                    MAX_PUBLIC_ITEMS
            )
            .all();

        const items = Array.isArray(result && result.results) ? result.results : [];
        const payload = { ok: true, configured: true, items, fetchedAt: Date.now() };

        if (cache) {
            const edgeResponse = jsonResponse(payload, 200, {
                'Cache-Control': 'public, max-age=' + CACHE_TTL_SECONDS
            });
            context.waitUntil(cache.put(cacheKey, edgeResponse));
        }

        return jsonResponse(payload, 200, {
            'Cache-Control': 'no-cache'
        });
    } catch (err) {
        const msg = String((err && err.message) || '');
        if (/no such table/i.test(msg)) {
            return jsonResponse({ ok: true, configured: false, items: [] }, 200, {
                'Cache-Control': 'no-store'
            });
        }
        return jsonResponse({ ok: false, error: '读取征集列表失败，请稍后再试。' }, 500, {
            'Cache-Control': 'no-store'
        });
    }
}

export async function onRequestPost(context) {
    const db = context.env && context.env.COLLECT_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '征集数据库尚未绑定（COLLECT_DB）。' }, 503, {
            'Cache-Control': 'no-store'
        });
    }

    if (Date.now() > DEADLINE_TS) {
        return jsonResponse({ ok: false, error: '本次网站名称征集已于 2027 年 2 月 1 日截止，感谢同志们的参与。' }, 400, {
            'Cache-Control': 'no-store'
        });
    }

    let body;
    try {
        body = await context.request.json();
    } catch (err) {
        return jsonResponse({ ok: false, error: '请求格式错误。' }, 400, {
            'Cache-Control': 'no-store'
        });
    }

    const nickname = (body && typeof body.nickname === 'string' ? body.nickname : '').replace(/\s+/g, ' ').trim();
    const siteName = (body && typeof body.site_name === 'string' ? body.site_name : '').replace(/\s+/g, ' ').trim();
    const note = (body && typeof body.note === 'string' ? body.note : '').replace(/\r\n?/g, '\n').trim();

    if (!siteName) {
        return jsonResponse({ ok: false, error: '请填写投稿的网站名称。' }, 400, {
            'Cache-Control': 'no-store'
        });
    }

    if (charLen(siteName) > MAX_SITE_NAME_LEN) {
        return jsonResponse(
            { ok: false, error: '投稿的网站名称不能超过 ' + MAX_SITE_NAME_LEN + ' 个字。' },
            400,
            { 'Cache-Control': 'no-store' }
        );
    }

    if (charLen(nickname) > MAX_NICKNAME_LEN) {
        return jsonResponse(
            { ok: false, error: '姓名 / 昵称不能超过 ' + MAX_NICKNAME_LEN + ' 个字。' },
            400,
            { 'Cache-Control': 'no-store' }
        );
    }

    if (charLen(note) > MAX_NOTE_LEN) {
        return jsonResponse(
            { ok: false, error: '说明 / 备注不能超过 ' + MAX_NOTE_LEN + ' 个字。' },
            400,
            { 'Cache-Control': 'no-store' }
        );
    }

    const clientIp =
        context.request.headers.get('CF-Connecting-IP') ||
        (context.request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
        'unknown';
    const ipHash = await hashIp(clientIp);

    try {
        const recent = await db
            .prepare(
                "SELECT id FROM name_submissions WHERE ip_hash = ? AND datetime(created_at) >= datetime('now', '+8 hours', '-" +
                    RATE_LIMIT_MINUTES +
                    " minutes') ORDER BY id DESC LIMIT 1"
            )
            .bind(ipHash)
            .first();

        if (recent) {
            return jsonResponse(
                { ok: false, error: '您刚刚已经投稿过了，每 10 分钟最多提交 1 条，请稍后再试。' },
                429,
                { 'Cache-Control': 'no-store' }
            );
        }

        await db
            .prepare(
                "INSERT INTO name_submissions (nickname, site_name, note, status, ip_hash, created_at) VALUES (?, ?, ?, 'pending', ?, datetime('now', '+8 hours'))"
            )
            .bind(nickname, siteName, note, ipHash)
            .run();

        return jsonResponse(
            { ok: true, message: '投稿成功！感谢同志的建议，站长审核通过后将展示在下方列表中。' },
            201,
            { 'Cache-Control': 'no-store' }
        );
    } catch (err) {
        return jsonResponse({ ok: false, error: '投稿失败，请稍后重试。' }, 500, {
            'Cache-Control': 'no-store'
        });
    }
}
