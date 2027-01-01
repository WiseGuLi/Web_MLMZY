// Cloudflare Pages Function: GET / PUT /api/auth/sync-state
// Beta 账号三期：云同步分项开关（我的收藏 / AI 对话记录 / 最近浏览 / 可选加密 AI 设置与 API Key）
// - 不再同步网站外观与阅读偏好
// - AI 设置与 API Key 默认关闭（aiConfig: false）；仅当用户手动开启时使用 AES-256-GCM 加密入库，关闭时立即清空云端密文

import {
    assertSameOrigin,
    getAuthenticatedUser,
    jsonResponse
} from '../../_auth-utils.js';

const DEFAULT_PREFS = {
    collections: true,
    aiChats: true,
    history: true,
    aiConfig: false
};

const MAX_HISTORY_ITEMS = 50;
const MAX_HISTORY_BYTES = 48 * 1024;
const MAX_AI_CONFIG_BYTES = 24 * 1024;
let ensuredTable = false;

async function ensureSyncStateTable(db) {
    if (ensuredTable) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_sync_state (user_id INTEGER PRIMARY KEY, prefs_json TEXT NOT NULL DEFAULT '{}', settings_json TEXT NOT NULL DEFAULT '{}', history_json TEXT NOT NULL DEFAULT '[]', ai_config_enc TEXT NOT NULL DEFAULT '', updated_at_ts INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')))"
        )
        .run();
    // 兼容已建旧表：若缺少 ai_config_enc 列则自动补充
    await db
        .prepare("ALTER TABLE user_sync_state ADD COLUMN ai_config_enc TEXT NOT NULL DEFAULT ''")
        .run()
        .catch(() => {});
    ensuredTable = true;
}

function toB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}

function fromB64(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

async function deriveAesKey(secret) {
    const hash = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(String(secret || '') + '|mlmzy-ai-cfg-aes-v1')
    );
    return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function encryptJson(obj, secret) {
    const key = await deriveAesKey(secret);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = new TextEncoder().encode(JSON.stringify(obj));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    return toB64(iv) + '.' + toB64(cipher);
}

async function decryptJson(encStr, secret) {
    if (!encStr || typeof encStr !== 'string' || !encStr.includes('.')) return null;
    try {
        const [ivB64, dataB64] = encStr.split('.');
        const key = await deriveAesKey(secret);
        const plain = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: fromB64(ivB64) },
            key,
            fromB64(dataB64)
        );
        return JSON.parse(new TextDecoder().decode(plain));
    } catch {
        return null;
    }
}

function sanitizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        collections: src.collections !== false,
        aiChats: src.aiChats !== false,
        history: src.history !== false,
        aiConfig: src.aiConfig === true
    };
}

function sanitizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || '').trim().slice(0, 220);
        const title = String(item.title || '').trim().slice(0, 200);
        if (!id || !title || seen.has(id)) continue;
        seen.add(id);
        let type = item.type;
        if (type !== 'article' && type !== 'book' && type !== 'quote' && type !== 'page') type = 'page';
        out.push({
            id,
            type,
            title,
            url: String(item.url || '').trim().slice(0, 320),
            author: String(item.author || '').trim().slice(0, 80),
            meta: String(item.meta || '').trim().slice(0, 80),
            excerpt: String(item.excerpt || '').trim().slice(0, 280),
            visitedAt: Number(item.visitedAt) || Date.now()
        });
        if (out.length >= MAX_HISTORY_ITEMS) break;
    }
    out.sort((a, b) => b.visitedAt - a.visitedAt);
    const enc = new TextEncoder();
    while (out.length > 0 && enc.encode(JSON.stringify(out)).length > MAX_HISTORY_BYTES) {
        out.pop();
    }
    return out;
}

function sanitizeAiConfig(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = JSON.stringify(raw);
    if (new TextEncoder().encode(text).length > MAX_AI_CONFIG_BYTES) return null;
    return {
        cfg: raw.cfg && typeof raw.cfg === 'object' ? raw.cfg : null,
        ui: raw.ui && typeof raw.ui === 'object' ? raw.ui : null
    };
}

export async function onRequestGet(context) {
    const db = context.env && context.env.USERS_DB;
    const secret = context.env && context.env.AUTH_JWT_SECRET;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }

    try {
        await ensureSyncStateTable(db);
        const row = await db
            .prepare('SELECT prefs_json, history_json, ai_config_enc, updated_at_ts, updated_at FROM user_sync_state WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        let prefs = { ...DEFAULT_PREFS };
        let history = [];
        let aiConfig = null;
        if (row) {
            try { prefs = sanitizePrefs(JSON.parse(row.prefs_json || '{}')); } catch {}
            try { history = sanitizeHistory(JSON.parse(row.history_json || '[]')); } catch {}
            if (prefs.aiConfig && row.ai_config_enc && secret) {
                aiConfig = await decryptJson(String(row.ai_config_enc), secret);
            }
        }

        return jsonResponse({
            ok: true,
            prefs,
            history,
            hasAiConfig: Boolean(aiConfig && (aiConfig.cfg || aiConfig.ui)),
            aiConfig,
            updatedAtTs: Number((row && row.updated_at_ts) || 0),
            updatedAt: String((row && row.updated_at) || '')
        });
    } catch {
        return jsonResponse({ ok: false, error: '读取云同步状态失败。' }, 500);
    }
}

export async function onRequestPut(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const db = context.env && context.env.USERS_DB;
    const secret = context.env && context.env.AUTH_JWT_SECRET;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    if (!secret) return jsonResponse({ ok: false, error: '认证密钥尚未配置。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    try {
        await ensureSyncStateTable(db);
        const existing = await db
            .prepare('SELECT prefs_json, history_json, ai_config_enc FROM user_sync_state WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        let curPrefs = { ...DEFAULT_PREFS };
        let curHistory = [];
        let curAiConfigEnc = '';
        if (existing) {
            try { curPrefs = sanitizePrefs(JSON.parse(existing.prefs_json || '{}')); } catch {}
            try { curHistory = sanitizeHistory(JSON.parse(existing.history_json || '[]')); } catch {}
            curAiConfigEnc = String(existing.ai_config_enc || '');
        }

        const nextPrefs = body && body.prefs ? sanitizePrefs(body.prefs) : curPrefs;
        const nextHistory = body && Array.isArray(body.history) && nextPrefs.history
            ? sanitizeHistory(body.history)
            : curHistory;

        let nextAiConfigEnc = curAiConfigEnc;
        if (!nextPrefs.aiConfig) {
            // 关闭开关时立即抹除云端密文
            nextAiConfigEnc = '';
        } else if (body && body.aiConfig) {
            const cleanAi = sanitizeAiConfig(body.aiConfig);
            if (cleanAi) {
                nextAiConfigEnc = await encryptJson(cleanAi, secret);
            }
        }

        const nowTs = Date.now();
        await db
            .prepare(
                "INSERT INTO user_sync_state (user_id, prefs_json, settings_json, history_json, ai_config_enc, updated_at_ts, updated_at) VALUES (?, ?, '{}', ?, ?, ?, datetime('now', '+8 hours')) " +
                "ON CONFLICT(user_id) DO UPDATE SET prefs_json = excluded.prefs_json, settings_json = '{}', history_json = excluded.history_json, ai_config_enc = excluded.ai_config_enc, updated_at_ts = excluded.updated_at_ts, updated_at = datetime('now', '+8 hours')"
            )
            .bind(
                auth.row.id,
                JSON.stringify(nextPrefs),
                JSON.stringify(nextHistory),
                nextAiConfigEnc,
                nowTs
            )
            .run();

        return jsonResponse({
            ok: true,
            prefs: nextPrefs,
            hasAiConfig: Boolean(nextAiConfigEnc),
            historyCount: nextHistory.length,
            updatedAtTs: nowTs
        });
    } catch {
        return jsonResponse({ ok: false, error: '保存云同步状态失败。' }, 500);
    }
}
