// Cloudflare Pages Function: route /article/search and the article SPA.
// The search page is a normal standalone page; all other /article/* paths
// are handled client-side by article-page.js.

export async function onRequestGet(context) {
    try {
        if (!context.env || !context.env.ASSETS) return context.next();

        const url = new URL(context.request.url);
        const isSearch = /^\/article\/search(?:\/|$)/.test(url.pathname);
        const assetPath = isSearch ? '/article/search/index.html' : '/article/index.html';
        const assetResponse = await context.env.ASSETS.fetch(
            new Request(new URL(assetPath, url.origin).toString(), {
                method: 'GET',
                headers: { Accept: 'text/html' }
            })
        );

        if (!assetResponse.ok) return context.next();

        return new Response(assetResponse.body, {
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=UTF-8',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff'
            }
        });
    } catch (error) {
        return context.next();
    }
}
