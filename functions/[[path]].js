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
    const isSharedComponent =
        url.pathname === '/components/site-font.css' ||
        url.pathname === '/components/site-font.js' ||
        url.pathname === '/components/nav.html' ||
        url.pathname === '/components/nav.js';

    if (contentType.includes('text/html')) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-cache');
        headers.delete('Content-Length');
        const htmlResponse = new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });

        if (typeof HTMLRewriter === 'function' && !url.pathname.startsWith('/components/')) {
            const SHARED_VER = '100';
            const antiFlashSnippet =
                '<meta name="color-scheme" content="light dark">' +
                '<style id="anti-flash-dark">html[data-theme="dark"],html[data-theme="dark"] body{background:#121214!important;color:#f1f1f4!important;color-scheme:dark!important}</style>' +
                '<script>(function(){try{' +
                'var t=localStorage.getItem("mlmzy-appearance-theme")||"system";' +
                'var d=t==="dark"||(t!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);' +
                'var r=document.documentElement;' +
                'r.setAttribute("data-theme-pref",t);' +
                'r.setAttribute("data-theme",d?"dark":"light");' +
                'if(d){r.style.backgroundColor="#121214";r.style.colorScheme="dark";}' +
                'var f=window.fetch;' +
                'if(f&&!f.__mlmzyVer){var w=function(u,o){' +
                'if(typeof u==="string"&&(u.indexOf("/components/nav.html")===0||u.indexOf("/components/footer.html")===0)){' +
                'u=u.split("?")[0]+"?v=' + SHARED_VER + '";}' +
                'return f.call(this,u,o);};w.__mlmzyVer=1;window.fetch=w;}' +
                '}catch(e){}})();</script>';

            return new HTMLRewriter()
                .on('head', {
                    element(el) {
                        el.prepend(antiFlashSnippet, { html: true });
                    }
                })
                .on('link[href^="/components/site-font.css"]', {
                    element(el) {
                        el.setAttribute('href', `/components/site-font.css?v=${SHARED_VER}`);
                    }
                })
                .on('script[src^="/components/site-font.js"]', {
                    element(el) {
                        el.setAttribute('src', `/components/site-font.js?v=${SHARED_VER}`);
                    }
                })
                .on('script[src^="/components/nav.js"]', {
                    element(el) {
                        el.setAttribute('src', `/components/nav.js?v=${SHARED_VER}`);
                    }
                })
                .transform(htmlResponse);
        }

        return htmlResponse;
    }

    if (isSharedComponent) {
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
