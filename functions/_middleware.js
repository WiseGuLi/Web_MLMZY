// Cloudflare Pages Global Middleware:
// Runs on EVERY route (including /library/*, /article/*, and all static pages).
// 1. Injects dark-mode anti-flash CSS + script at byte 1 of <head>.
// 2. Unifies cache-busting version (?v=SHARED_VER) across all /components/* assets
//    including nav.html and footer.html fetched via JS.
// 3. Sets Cache-Control: no-cache on HTML and /components/* so browsers always stay in sync.

const SHARED_VER = '101';

export async function onRequest(context) {
    const response = await context.next();
    const url = new URL(context.request.url);
    const contentType = response.headers.get('Content-Type') || '';
    const isComponent = url.pathname.startsWith('/components/');

    // Ensure all shared components use revalidation cache headers
    if (isComponent) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-cache');
        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }

    // Only transform 200 / 404 HTML pages (never 301/302 redirects or API JSON)
    if ((response.status === 200 || response.status === 404) && contentType.includes('text/html')) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-cache');
        headers.delete('Content-Length');

        const htmlResponse = new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });

        if (typeof HTMLRewriter === 'function') {
            const antiFlashSnippet =
                '<meta name="color-scheme" content="light dark">' +
                '<style id="anti-flash-dark">' +
                '@view-transition{navigation:auto}' +
                'html[data-theme="dark"],html[data-theme="dark"] body{background:#121214!important;color:#f1f1f4!important;color-scheme:dark!important}' +
                '</style>' +
                '<script>(function(){try{' +
                'var t=localStorage.getItem("mlmzy-appearance-theme")||"system";' +
                'var d=t==="dark"||(t!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);' +
                'var r=document.documentElement;' +
                'r.setAttribute("data-theme-pref",t);' +
                'r.setAttribute("data-theme",d?"dark":"light");' +
                'if(d){r.style.backgroundColor="#121214";r.style.colorScheme="dark";}' +
                'var f=window.fetch;' +
                'if(f&&!f.__mlmzyVer){var w=function(u,o){' +
                'if(typeof u==="string"&&u.indexOf("/components/")===0){' +
                'u=u.split("?")[0]+"?v=' + SHARED_VER + '";}' +
                'return f.call(this,u,o);};w.__mlmzyVer=1;window.fetch=w;}' +
                '}catch(e){}})();</script>';

            return new HTMLRewriter()
                .on('head', {
                    element(el) {
                        el.prepend(antiFlashSnippet, { html: true });
                    }
                })
                .on('link[href^="/components/"]', {
                    element(el) {
                        const href = el.getAttribute('href');
                        if (href) {
                            el.setAttribute('href', href.split('?')[0] + '?v=' + SHARED_VER);
                        }
                    }
                })
                .on('script[src^="/components/"]', {
                    element(el) {
                        const src = el.getAttribute('src');
                        if (src) {
                            el.setAttribute('src', src.split('?')[0] + '?v=' + SHARED_VER);
                        }
                    }
                })
                .transform(htmlResponse);
        }

        return htmlResponse;
    }

    return response;
}
