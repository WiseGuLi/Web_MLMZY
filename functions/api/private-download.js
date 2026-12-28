// Cloudflare Pages Function: /api/private-download
// 私有 R2 存储桶（guli-web-mlm-private）保密书籍密钥验证与短时效下载接口
//
// 【总开关】当前保持 false（暂不启用），启用前所有请求均返回 404，不影响线上任何功能。
// 准备好后将下方改为 true，并在 Cloudflare Pages 中完成以下绑定即可生效：
//   1. R2 存储桶绑定：变量名 PRIVATE_R2 -> 存储桶 guli-web-mlm-private
//   2. 环境变量（Secret）：PRIVATE_BOOK_KEY -> 真正的第二重下载密钥（多个密钥可用英文逗号分隔）
//   3. 可选环境变量（Secret）：PRIVATE_SIGN_SECRET -> 签名盐值（不填则自动从 PRIVATE_BOOK_KEY 派生）
//   4. 建议在 Cloudflare WAF -> Rate limiting rules 为 /api/private-download 配置「每 10 秒 1~2 次」限速

const ENABLE_PRIVATE_DOWNLOAD_API = true;

const TOKEN_TTL_SECONDS = 600; // 10 分钟有效（允许网络不稳定用户重试/续传，过期作废）

function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
}

function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const enc = new TextEncoder();
    const bufA = enc.encode(a);
    const bufB = enc.encode(b);
    if (bufA.length !== bufB.length) return false;
    let diff = 0;
    for (let i = 0; i < bufA.length; i++) {
        diff |= bufA[i] ^ bufB[i];
    }
    return diff === 0;
}

function toBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
    const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

async function hashClientIp(request) {
    const rawIp =
        request.headers.get('CF-Connecting-IP') ||
        (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
        'unknown';
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode('mlmzy-private-ip-v1:' + rawIp)
    );
    return toBase64Url(new Uint8Array(digest)).slice(0, 16);
}

async function hmacSign(secret, message) {
    const enc = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message));
    return toBase64Url(new Uint8Array(sig));
}

function normalizeSafeR2Key(rawPath) {
    const clean = String(rawPath || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!clean || !clean.startsWith('文库/') || clean.includes('..') || clean.includes('\0')) {
        return '';
    }
    return clean;
}

function getSigningSecret(env) {
    const explicit = env && env.PRIVATE_SIGN_SECRET ? String(env.PRIVATE_SIGN_SECRET) : '';
    if (explicit) return explicit;
    return 'mlmzy-sign-v1:' + String((env && env.PRIVATE_BOOK_KEY) || '');
}

export async function onRequestPost(context) {
    if (!ENABLE_PRIVATE_DOWNLOAD_API) {
        return jsonResponse({ ok: false, error: '该功能尚未启用。' }, 404);
    }

    const bucket = context.env && context.env.PRIVATE_R2;
    const rawKeys = context.env && context.env.PRIVATE_BOOK_KEY ? String(context.env.PRIVATE_BOOK_KEY) : '';
    if (!bucket || !rawKeys) {
        return jsonResponse({ ok: false, error: '私有下载服务尚未完成环境变量配置。' }, 503);
    }

    let body;
    try {
        body = await context.request.json();
    } catch (err) {
        return jsonResponse({ ok: false, error: '请求格式错误。' }, 400);
    }

    const fileKey = normalizeSafeR2Key(body && body.path);
    const providedKey = typeof (body && body.key) === 'string' ? body.key.trim() : '';

    if (!fileKey) {
        return jsonResponse({ ok: false, error: '无效的文件路径。' }, 400);
    }
    if (!providedKey) {
        return jsonResponse({ ok: false, error: '请输入下载密钥。' }, 400);
    }

    const validKeys = rawKeys
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
    const matched = validKeys.some((expected) => constantTimeEqual(providedKey, expected));
    if (!matched) {
        return jsonResponse({ ok: false, error: '密钥不正确，请检查后重试。' }, 401);
    }

    try {
        const head = await bucket.head(fileKey);
        if (!head) {
            return jsonResponse({ ok: false, error: '私有存储桶中暂未找到该文献文件。' }, 404);
        }

        const ipHash = await hashClientIp(context.request);
        const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
        const payloadJson = JSON.stringify({ p: fileKey, e: exp, i: ipHash });
        const payloadB64 = toBase64Url(new TextEncoder().encode(payloadJson));
        const sig = await hmacSign(getSigningSecret(context.env), payloadB64);
        const token = payloadB64 + '.' + sig;

        return jsonResponse(
            {
                ok: true,
                downloadUrl: '/api/private-download?token=' + encodeURIComponent(token),
                expiresIn: TOKEN_TTL_SECONDS
            },
            200
        );
    } catch (err) {
        return jsonResponse({ ok: false, error: '生成下载链接失败，请稍后再试。' }, 500);
    }
}

export async function onRequestGet(context) {
    if (!ENABLE_PRIVATE_DOWNLOAD_API) {
        return jsonResponse({ ok: false, error: '该功能尚未启用。' }, 404);
    }

    const bucket = context.env && context.env.PRIVATE_R2;
    const rawKeys = context.env && context.env.PRIVATE_BOOK_KEY ? String(context.env.PRIVATE_BOOK_KEY) : '';
    if (!bucket || !rawKeys) {
        return jsonResponse({ ok: false, error: '私有下载服务尚未配置。' }, 503);
    }

    const url = new URL(context.request.url);
    const token = (url.searchParams.get('token') || '').trim();
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return jsonResponse({ ok: false, error: '下载链接无效，请重新验证密钥。' }, 400);
    }

    const expectedSig = await hmacSign(getSigningSecret(context.env), parts[0]);
    if (!constantTimeEqual(parts[1], expectedSig)) {
        return jsonResponse({ ok: false, error: '下载链接签名无效，请重新验证密钥。' }, 403);
    }

    let payload;
    try {
        payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    } catch (err) {
        return jsonResponse({ ok: false, error: '下载链接已损坏。' }, 400);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || typeof payload.e !== 'number' || nowSec > payload.e) {
        return jsonResponse({ ok: false, error: '下载链接已过期，请返回页面重新验证密钥。' }, 410);
    }

    const currentIpHash = await hashClientIp(context.request);
    if (!payload.i || !constantTimeEqual(String(payload.i), currentIpHash)) {
        return jsonResponse({ ok: false, error: '该下载链接仅限原验证设备使用，请重新验证密钥。' }, 403);
    }

    const fileKey = normalizeSafeR2Key(payload.p);
    if (!fileKey) {
        return jsonResponse({ ok: false, error: '无效的文件路径。' }, 400);
    }

    const object = await bucket.get(fileKey);
    if (!object) {
        return jsonResponse({ ok: false, error: '文件不存在或已移动。' }, 404);
    }

    const fileName = fileKey.split('/').pop() || 'download';
    const extMatch = fileName.match(/\.[a-zA-Z0-9]+$/);
    const asciiFallback = 'download' + (extMatch ? extMatch[0] : '');
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('Content-Disposition', 'attachment; filename="' + asciiFallback + '"; filename*=UTF-8\'\'' + encodeURIComponent(fileName));
    headers.set('Cache-Control', 'private, no-store');
    if (typeof object.size === 'number') {
        headers.set('Content-Length', String(object.size));
    }

    return new Response(object.body, { status: 200, headers });
}
