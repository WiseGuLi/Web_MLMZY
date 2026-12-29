// Cloudflare Pages Function: proxy the B2 directory-listing Worker.
// The Worker only allows the production site origin, so the browser calls this
// same-origin endpoint instead of the Worker directly.

const LIST_URL = 'https://b2-list.wise-gulily.workers.dev/';
const PREFIX = '革命文艺/美术图片/';
const CATEGORIES = ['雕塑', '绘画', '年画', '宣传画'];

function jsonResponse(data, status = 200, cache = 'no-store') {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': cache,
            'X-Content-Type-Options': 'nosniff'
        }
    });
}

export async function onRequestGet(context) {
    const url = new URL(context.request.url);
    const category = (url.searchParams.get('category') || '宣传画').trim();
    if (CATEGORIES.indexOf(category) === -1) {
        return jsonResponse({ error: 'Unknown category', images: [] }, 400);
    }

    const cache = (typeof caches !== 'undefined' && caches.default) ? caches.default : null;
    const cacheKey = cache
        ? new Request(url.origin + '/api/art-images?category=' + encodeURIComponent(category), { method: 'GET' })
        : null;
    if (cache && cacheKey) {
        try {
            const cached = await cache.match(cacheKey);
            if (cached) return cached;
        } catch (err) {}
    }

    const prefix = PREFIX + category + '/';
    let payload;
    try {
        const response = await fetch(LIST_URL + '?prefix=' + encodeURIComponent(prefix), {
            headers: { Accept: 'application/json' }
        });
        if (!response.ok) {
            return jsonResponse({ error: 'B2 listing HTTP ' + response.status, images: [] }, 502);
        }
        payload = await response.json();
    } catch (error) {
        return jsonResponse({ error: 'B2 listing unavailable', images: [] }, 502);
    }

    const list = Array.isArray(payload)
        ? payload
        : (payload && (payload.files || payload.objects)) || [];

    const images = [];
    for (const item of list) {
        const name = String((item && item.name) || '');
        if (!name.startsWith(prefix)) continue;
        const rest = name.slice(prefix.length);
        const parts = rest.split('/');
        if (parts.length < 1 || !parts[parts.length - 1]) continue;
        if (!/\.(webp|wepb)$/i.test(name)) continue;
        images.push({
            category,
            name: parts[parts.length - 1],
            key: name,
            url: item.url || ''
        });
    }

    images.sort(function (a, b) {
        return a.name.localeCompare(b.name, 'zh-CN', { numeric: true });
    });

    const out = jsonResponse({ images, count: images.length, category }, 200, 'public, max-age=300, s-maxage=900');
    if (cache && cacheKey) {
        const putPromise = cache.put(cacheKey, out.clone()).catch(() => {});
        if (context && typeof context.waitUntil === 'function') {
            context.waitUntil(putPromise);
        }
    }
    return out;
}
