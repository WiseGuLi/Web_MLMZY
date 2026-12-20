// Cloudflare Pages Global Middleware:
// Runs on EVERY route (including /library/*, /article/*, and all static pages).
// 1. Injects full dark-mode tokens + anti-flash CSS + @view-transition + preload at byte 1 of <head>.
// 2. Unifies cache-busting version (?v=SHARED_VER) across all /components/* assets.
// 3. Gives versioned /components/* immutable long-term browser caching (0ms repeat loads),
//    while HTML stays no-cache so version bumps propagate immediately.
// 4. Adds versioned localStorage fallback + 3x retry for nav.html / footer.html so slow networks
//    never lose the top bar or footer.

const SHARED_VER = '120';
const ANDROID_VIEWPORT_SCALE = '0.95';

const DARK_TOKENS_CSS =
    '@view-transition{navigation:auto}' +
    'html[data-theme="dark"]{' +
    'color-scheme:dark;' +
    '--paper:#121214;--paper-deep:#1a1a1e;--card:#1e1e23;--surface-hover:#28282f;' +
    '--ink:#f1f1f4;--ink-soft:#d4d4dc;--muted:#a1a1ad;--line:#2f2f37;' +
    '--red:#e85d5d;--red-dark:#f47a7a;--red-fill:#b32626;--red-fill-hover:#33333c;' +
    '--red-soft:rgba(232,93,93,0.14);--on-red:#ffffff;' +
    '--quote-bg:#6b1616;--quote-bg-hover:#7d1c1c;--gold:#d6b166;' +
    '--nav-bg:rgba(18,18,20,0.88);--nav-border:rgba(255,255,255,0.09);' +
    '--nav-shadow:0 2px 14px rgba(0,0,0,0.48);--nav-ink:#e2e2ea;--nav-red:#f05e5e;' +
    '--nav-drawer-bg:#17171a;--nav-sub-mobile-bg:#1f1f24;' +
    '--nav-blue:#6fb2f7;--nav-blue-hover:#9bcaf9' +
    '}' +
    '@media(prefers-color-scheme:dark){html:not([data-theme="light"]),html:not([data-theme="light"]) body{background-color:#121214!important;color:#f1f1f4!important}}' +
    'html[data-theme="dark"],html[data-theme="dark"] body{' +
    'background-color:#121214!important;background-image:none!important;color:#f1f1f4!important' +
    '}' +
    'html[data-theme="dark"]::view-transition,html[data-theme="dark"]::view-transition-group(root),html[data-theme="dark"]::view-transition-image-pair(root){background-color:#121214}';

export async function onRequest(context) {
    const response = await context.next();
    const url = new URL(context.request.url);
    const contentType = response.headers.get('Content-Type') || '';
    const isComponent = url.pathname.startsWith('/components/');

    if (isComponent) {
        const headers = new Headers(response.headers);
        if (url.searchParams.has('v')) {
            headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
            headers.set('Cache-Control', 'no-cache');
        }
        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }

    // Only transform 200 / 404 HTML pages (never 301/302 redirects or API JSON)
    if ((response.status === 200 || response.status === 404) && contentType.includes('text/html')) {
        const cookieHeader = context.request.headers.get('Cookie') || '';
        const themeMatch = cookieHeader.match(/(?:^|;\s*)mlmzy_theme=(dark|light)(?:;|$)/);
        const isCookieDark = Boolean(themeMatch && themeMatch[1] === 'dark');
        const userAgent = context.request.headers.get('User-Agent') || '';
        const isAndroidApp = userAgent.includes('MLMZYApp/');

        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'private, no-cache');
        headers.set('Vary', 'Cookie, User-Agent');
        headers.delete('Content-Length');

        const htmlResponse = new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });

        if (typeof HTMLRewriter === 'function') {
            const extraDarkCss = isCookieDark
                ? 'html:not([data-theme="light"]),html:not([data-theme="light"]) body{background-color:#121214!important;background-image:none!important;color:#f1f1f4!important}'
                : '';
            const antiFlashSnippet =
                '<meta name="color-scheme" content="' + (isCookieDark ? 'dark' : 'light dark') + '">' +
                '<link rel="preload" as="fetch" crossorigin href="/components/nav.html?v=' + SHARED_VER + '">' +
                '<link rel="preload" as="fetch" crossorigin href="/components/footer.html?v=' + SHARED_VER + '">' +
                '<style id="anti-flash-dark">' + DARK_TOKENS_CSS + extraDarkCss + '</style>' +
                '<script>(function(){try{' +
                'var V="' + SHARED_VER + '";' +
                'var t=localStorage.getItem("mlmzy-appearance-theme")||"system";' +
                'var d=t==="dark"||(t!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);' +
                'var resolved=d?"dark":"light";' +
                'var r=document.documentElement;' +
                'if(navigator.userAgent&&navigator.userAgent.indexOf("MLMZYApp/")!==-1){r.setAttribute("data-app","android");}' +
                'r.setAttribute("data-theme-pref",t);' +
                'r.setAttribute("data-theme",resolved);' +
                'r.setAttribute("data-motion","on");try{localStorage.setItem("mlmzy-appearance-motion","on");}catch(e){}' +
                'try{document.cookie="mlmzy_theme="+resolved+"; path=/; max-age=31536000; SameSite=Lax";}catch(e){}' +
                'var m=document.querySelector("meta[name=color-scheme]");' +
                'if(d){r.style.backgroundColor="#121214";r.style.colorScheme="dark";if(m)m.setAttribute("content","dark");}' +
                'else{r.style.backgroundColor="";r.style.colorScheme="light";if(m)m.setAttribute("content","light");}' +
                'var f=window.fetch;' +
                'if(f&&!f.__mlmzyVer){' +
                'var P="mlmzy-frag:";' +
                'try{if(localStorage.getItem("mlmzy-frag-ver")!==V){' +
                'for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k&&k.indexOf(P)===0)localStorage.removeItem(k);}' +
                'localStorage.setItem("mlmzy-frag-ver",V);}}catch(e){}' +
                'var fetchRetry=function(u,o,n){return f.call(window,u,o).then(function(res){' +
                'if(!res.ok&&n>0)throw new Error(res.status);return res;' +
                '}).catch(function(err){if(n<=0)throw err;' +
                'return new Promise(function(ok){setTimeout(ok,(4-n)*450);}).then(function(){return fetchRetry(u,o,n-1);});});};' +
                'var w=function(u,o){' +
                'if(typeof u==="string"&&u.indexOf("/components/")===0){' +
                'var base=u.split("?")[0];var verUrl=base+"?v="+V;' +
                'if(base==="/components/nav.html"||base==="/components/footer.html"){' +
                'try{var cached=localStorage.getItem(P+verUrl);if(cached){' +
                'return Promise.resolve(new Response(cached,{status:200,headers:{"Content-Type":"text/html; charset=utf-8"}}));' +
                '}}catch(e){}' +
                'return fetchRetry(verUrl,o,3).then(function(res){' +
                'if(res.ok){res.clone().text().then(function(txt){if(txt&&txt.length>80){try{localStorage.setItem(P+verUrl,txt);}catch(e){}}});}' +
                'return res;});}' +
                'return f.call(this,verUrl,o);}' +
                'return f.call(this,u,o);};' +
                'w.__mlmzyVer=1;window.fetch=w;}' +
                '}catch(e){}})();</script>';

            let rewriter = new HTMLRewriter()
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
                });

            if (isCookieDark || isAndroidApp) {
                rewriter = rewriter.on('html', {
                    element(el) {
                        if (isAndroidApp) {
                            el.setAttribute('data-app', 'android');
                        }
                        if (isCookieDark) {
                            el.setAttribute('data-theme', 'dark');
                            const prevStyle = el.getAttribute('style') || '';
                            el.setAttribute('style', 'background-color:#121214;color-scheme:dark;' + prevStyle);
                        }
                    }
                });
            }


            if (isAndroidApp) {
                rewriter = rewriter.on('meta[name="viewport"]', {
                    element(el) {
                        el.setAttribute('content', 'width=device-width, initial-scale=' + ANDROID_VIEWPORT_SCALE + ', minimum-scale=' + ANDROID_VIEWPORT_SCALE);
                    }
                });
            }

            if (isCookieDark) {
                rewriter = rewriter.on('meta[name="theme-color"]', {
                    element(el) {
                        const orig = el.getAttribute('content') || '#9e1414';
                        if (!el.hasAttribute('data-light-color')) {
                            el.setAttribute('data-light-color', orig);
                        }
                        el.setAttribute('content', '#121214');
                    }
                });
            }

            return rewriter.transform(htmlResponse);
        }

        return htmlResponse;
    }

    return response;
}
