// Cloudflare Pages Function: GET / POST / DELETE /api/auth/avatar
// 用户头像私有存储接口（仅已登录本人可读取/上传/删除，存放于私有 R2 桶 PRIVATE_R2）

import {
    DEFAULT_REMEMBER_DAYS,
    assertSameOrigin,
    formatPublicUser,
    getAuthenticatedUser,
    jsonResponse,
    parseUtc8TimestampMs,
    randomHex
} from '../../_auth-utils.js';

const MAX_AVATAR_BYTES = 65536; // 64 KB 硬上限（128x128 WebP 通常仅 4~15 KB）
const MIN_AVATAR_BYTES = 64;
const AVATAR_UPDATE_COOLDOWN_MS = 15000; // 15 秒冷却，防止恶意刷 R2 写入额度

function detectImageType(bytes) {
    if (!bytes || bytes.length < 12) return null;
    // WebP: RIFF....WEBP
    if (
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) {
        return { mime: 'image/webp', ext: 'webp' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
        bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
    ) {
        return { mime: 'image/png', ext: 'png' };
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return { mime: 'image/jpeg', ext: 'jpg' };
    }
    return null;
}

export async function onRequestGet(context) {
    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }
    const bucket = context.env && context.env.PRIVATE_R2;
    if (!bucket) {
        return new Response('Avatar storage not bound', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
    const key = String(auth.row.avatar_key || '');
    if (!key) {
        return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    try {
        const obj = await bucket.get(key);
        if (!obj) {
            return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
        }
        const ct = (obj.httpMetadata && obj.httpMetadata.contentType) || 'image/webp';
        return new Response(obj.body, {
            status: 200,
            headers: {
                'Content-Type': ct,
                'Cache-Control': 'private, max-age=86400',
                'CDN-Cache-Control': 'no-store',
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'X-Content-Type-Options': 'nosniff',
                'Vary': 'Cookie'
            }
        });
    } catch {
        return new Response('Error reading avatar', { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
}

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录后再上传头像。' }, 401);
    }
    const db = context.env && context.env.USERS_DB;
    const bucket = context.env && context.env.PRIVATE_R2;
    if (!db || !bucket) {
        return jsonResponse(
            { ok: false, error: '头像私有存储尚未绑定（请在 Cloudflare Pages 绑定 PRIVATE_R2 -> guli-web-mlm-private）。' },
            503
        );
    }

    // 防止高频重复上传刷 R2 Class A 写入额度
    const lastUpd = await db.prepare('SELECT updated_at, avatar_ver FROM users WHERE id = ?').bind(auth.row.id).first();
    if (lastUpd && Number(lastUpd.avatar_ver || 0) > 0) {
        const elapsed = Date.now() - parseUtc8TimestampMs(lastUpd.updated_at);
        if (elapsed >= 0 && elapsed < AVATAR_UPDATE_COOLDOWN_MS) {
            const waitSec = Math.ceil((AVATAR_UPDATE_COOLDOWN_MS - elapsed) / 1000);
            return jsonResponse({ ok: false, error: `更换头像过于频繁，请 ${waitSec} 秒后再试。` }, 429);
        }
    }

    let arrayBuf;
    try {
        arrayBuf = await context.request.arrayBuffer();
    } catch {
        return jsonResponse({ ok: false, error: '读取图片数据失败。' }, 400);
    }

    const bytes = new Uint8Array(arrayBuf);
    if (bytes.length < MIN_AVATAR_BYTES) {
        return jsonResponse({ ok: false, error: '图片文件为空或已损坏。' }, 400);
    }
    if (bytes.length > MAX_AVATAR_BYTES) {
        return jsonResponse({ ok: false, error: '压缩后的头像超出 64 KB 上限，请换一张图片重试。' }, 413);
    }

    const imgType = detectImageType(bytes);
    if (!imgType) {
        return jsonResponse({ ok: false, error: '仅支持 WebP / PNG / JPG 格式的头像图片。' }, 400);
    }

    const oldKey = String(auth.row.avatar_key || '');
    const newVer = Number(auth.row.avatar_ver || 0) + 1;
    const newKey = `avatars/u_${auth.row.id}_${randomHex(8)}.${imgType.ext}`;

    try {
        await bucket.put(newKey, bytes, {
            httpMetadata: { contentType: imgType.mime }
        });

        await db
            .prepare(
                "UPDATE users SET avatar_key = ?, avatar_ver = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
            )
            .bind(newKey, newVer, auth.row.id)
            .run();

        if (oldKey && oldKey !== newKey) {
            await bucket.delete(oldKey).catch(() => {});
        }

        const updated = Object.assign({}, auth.row, { avatar_key: newKey, avatar_ver: newVer });
        const days = (auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS;
        return jsonResponse({
            ok: true,
            message: '头像已保存！',
            user: formatPublicUser(updated, days)
        });
    } catch {
        return jsonResponse({ ok: false, error: '保存头像失败，请稍后重试。' }, 500);
    }
}

export async function onRequestDelete(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录后再操作。' }, 401);
    }
    const db = context.env && context.env.USERS_DB;
    const bucket = context.env && context.env.PRIVATE_R2;
    if (!db) {
        return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    }

    const oldKey = String(auth.row.avatar_key || '');
    const newVer = Number(auth.row.avatar_ver || 0) + 1;

    try {
        if (oldKey && bucket) {
            await bucket.delete(oldKey).catch(() => {});
        }
        await db
            .prepare(
                "UPDATE users SET avatar_key = '', avatar_ver = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?"
            )
            .bind(newVer, auth.row.id)
            .run();

        const updated = Object.assign({}, auth.row, { avatar_key: '', avatar_ver: newVer });
        const days = (auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS;
        return jsonResponse({
            ok: true,
            message: '已恢复为默认首字头像。',
            user: formatPublicUser(updated, days)
        });
    } catch {
        return jsonResponse({ ok: false, error: '恢复默认头像失败，请稍后重试。' }, 500);
    }
}
