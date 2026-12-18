// Cloudflare Pages Function: serve static assets, but block direct browser
// navigation to source/data files. Normal <script>, <link> and fetch() requests
// still load because they are not navigation requests.

const BLOCKED_ASSET = /\.(?:js|css|ya?ml|csv)$/i;

const LEGACY_REDIRECTS = {
    '/tutorial/navigation': '/navigation/',
    '/tutorial/navigation/': '/navigation/'
};

function isAssetNavigation(request) {
    const destination = request.headers.get('Sec-Fetch-Dest') || '';
    if (destination === 'script' || destination === 'style') return false;

    const mode = request.headers.get('Sec-Fetch-Mode') || '';
    if (mode === 'navigate') return true;

    const accept = request.headers.get('Accept') || '';
    return /text\/html/i.test(accept);
}

async function notFoundResponse(context, url) {
    const asset = await context.env.ASSETS.fetch(
        new Request(new URL('/404.html', url.origin).toString(), {
            method: 'GET',
            headers: { Accept: 'text/html' }
        })
    );

    return new Response(asset.body, {
        status: 404,
        headers: {
            'Content-Type': 'text/html; charset=UTF-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
        }
    });
}

export async function onRequest(context) {
    const request = context.request;
    const url = new URL(request.url);

    if (!context.env || !context.env.ASSETS) return context.next();

    // Preserve the legacy tutorial redirects even when the catch-all Function
    // handles the request instead of _redirects.
    if (request.method === 'GET' || request.method === 'HEAD') {
        if (url.pathname === '/tutorial/navigation/search' ||
            url.pathname === '/tutorial/navigation/search/') {
            const target = new URL('/navigation/', url.origin);
            target.search = url.search || '?=';
            return Response.redirect(target.toString(), 301);
        }

        const redirectTarget = LEGACY_REDIRECTS[url.pathname];
        if (redirectTarget) {
            return Response.redirect(
                new URL(redirectTarget + url.search, url.origin).toString(),
                301
            );
        }
    }

    if (BLOCKED_ASSET.test(url.pathname) && isAssetNavigation(request)) {
        return notFoundResponse(context, url);
    }

    const response = await context.env.ASSETS.fetch(request);
    if (response.status === 404) {
        return notFoundResponse(context, url);
    }

    const contentType = response.headers.get('Content-Type') || '';
    if (contentType.includes('text/html')) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-cache');
        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }

    return response;
}
