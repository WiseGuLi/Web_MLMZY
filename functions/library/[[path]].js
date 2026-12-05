// Cloudflare Pages Function: serve the library shell for path-based routes
// such as /library/列宁/ and /library/non-zh/藏文/.

export async function onRequestGet(context) {
    try {
        if (!context.env || !context.env.ASSETS) return context.next();

        const assetUrl = new URL('/library/index.html', context.request.url);
        const assetResponse = await context.env.ASSETS.fetch(
            new Request(assetUrl.toString(), {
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
