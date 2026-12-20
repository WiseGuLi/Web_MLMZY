// Cloudflare Pages Function: /api/feedback
// 绑定变量名: FEEDBACK_DB (D1 数据库: web_mlm_feedback)
// GET  -> 返回 status IN ('considering', 'done') 的公开反馈列表，带 10 分钟边缘与浏览器缓存
// POST -> 接收匿名反馈正文，同一用户（IP 哈希）10 分钟内最多提交 1 条

const CACHE_TTL_SECONDS = 600; // 10 分钟
const RATE_LIMIT_MINUTES = 10;
const MIN_CONTENT_LEN = 4;
const MAX_CONTENT_LEN = 500;
const MAX_PUBLIC_ITEMS = 20;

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

async function hashIp(rawIp) {
    const data = new TextEncoder().encode('mlmzy-feedback-v1:' + (rawIp || 'unknown'));
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex.slice(0, 32);
}

export async function onRequestGet(context) {
    const db = context.env && context.env.FEEDBACK_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '反馈数据库尚未绑定（FEEDBACK_DB）。' }, 503, {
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
                "SELECT id, content, status, reply, created_at FROM feedback WHERE status IN ('considering', 'done') ORDER BY id DESC LIMIT " +
                    MAX_PUBLIC_ITEMS
            )
            .all();

        const items = Array.isArray(result && result.results) ? result.results : [];
        const payload = { ok: true, items, fetchedAt: Date.now() };

        if (cache) {
            const edgeResponse = jsonResponse(payload, 200, {
                'Cache-Control': 'public, max-age=' + CACHE_TTL_SECONDS
            });
            context.waitUntil(cache.put(cacheKey, edgeResponse));
        }

        // 浏览器端已通过 localStorage 强制缓存 10 分钟（刷新不清空）；
        // HTTP 层返回 no-cache，确保管理员审核或清除站点数据后能立刻拉到最新结果
        return jsonResponse(payload, 200, {
            'Cache-Control': 'no-cache'
        });
    } catch (err) {
        return jsonResponse({ ok: false, error: '读取反馈列表失败，请稍后再试。' }, 500, {
            'Cache-Control': 'no-store'
        });
    }
}

export async function onRequestPost(context) {
    const db = context.env && context.env.FEEDBACK_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '反馈数据库尚未绑定（FEEDBACK_DB）。' }, 503, {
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

    const rawContent = body && typeof body.content === 'string' ? body.content : '';
    const content = rawContent.replace(/\r\n?/g, '\n').trim();

    if (content.length < MIN_CONTENT_LEN) {
        return jsonResponse(
            { ok: false, error: '请至少输入 ' + MIN_CONTENT_LEN + ' 个字，以便我们了解具体问题或建议。' },
            400,
            { 'Cache-Control': 'no-store' }
        );
    }

    if (content.length > MAX_CONTENT_LEN) {
        return jsonResponse(
            { ok: false, error: '单条反馈最多支持 ' + MAX_CONTENT_LEN + ' 字，请精简后再提交。' },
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
        // 限流：同一用户（IP 哈希）10 分钟内最多 1 条
        const recent = await db
            .prepare(
                "SELECT id FROM feedback WHERE ip_hash = ? AND datetime(created_at) >= datetime('now', '+8 hours', '-" +
                    RATE_LIMIT_MINUTES +
                    " minutes') ORDER BY id DESC LIMIT 1"
            )
            .bind(ipHash)
            .first();

        if (recent) {
            return jsonResponse(
                { ok: false, error: '您刚刚已经提交过反馈了，每 10 分钟最多提交 1 条，请稍后再试。' },
                429,
                { 'Cache-Control': 'no-store' }
            );
        }

        await db
            .prepare("INSERT INTO feedback (content, status, ip_hash) VALUES (?, 'pending', ?)")
            .bind(content, ipHash)
            .run();

        return jsonResponse(
            { ok: true, message: '提交成功！感谢你的反馈，站长审核后会决定是否公开展示。' },
            201,
            { 'Cache-Control': 'no-store' }
        );
    } catch (err) {
        return jsonResponse({ ok: false, error: '提交失败，请稍后重试。' }, 500, {
            'Cache-Control': 'no-store'
        });
    }
}
