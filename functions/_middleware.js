// Cloudflare Pages Middleware (精简版)
// 仅作用于 _routes.json 放行的动态路由（/api/*、/library/*、/article/*、/feedback/*）。
// 普通静态页面、/components/* 与 /data/* 均不经过 Worker（0 Worker 消耗）；
// 暗色防闪屏与组件版本号已直接静态内联至各页面 <head>。

const SHARED_VER = '149';

export async function onRequest(context) {
    const response = await context.next();
    const contentType = response.headers.get('Content-Type') || '';

    if ((response.status === 200 || response.status === 404) && contentType.includes('text/html')) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'private, no-cache');
        headers.set('X-Site-Ver', SHARED_VER);
        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }

    return response;
}
