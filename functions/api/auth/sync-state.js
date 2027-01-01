// Cloudflare Pages Function: GET / PUT /api/auth/sync-state
// Beta 账号三期：云同步分项开关（外观与阅读偏好 / 收藏 / AI 聊天 / 最近浏览）
// 以及外观偏好与近 50 条最近浏览历史的云端同步（绝不存储任何 API Key）

import {
    assertSameOrigin,
    getAuthenticatedUser,
    jsonResponse
} from '../../_auth-utils.js';

const DEFAULT_PREFS = {
    settings: true,
    collections: true,
    aiChats: true,
    history: true
};

const ALLOWED_SETTING_KEYS = new Set([
    'mlmzy-appearance-theme',
    'mlmzy-appearance-font',
    'mlmzy-appearance-nav',
    'mlmzy-appearance-motion',
    'mlmzy-appearance-lang',
    'mlmzy-article-font-size',
    'mlmzy-article-line-height',
    'mlmzy-library-view-mode',
    'mlmzy-library-detail-wide',
    'mlmzy-library-detail-narrow'
]);

const MAX_HISTORY_ITEMS = 50;
const MAX_HISTORY_BYTES = 48 * 1024;
let ensuredTable = false;

async function ensureSyncStateTable(db) {
    if (ensuredTable) return;
    await db
        .prepare(
            "CREATE TABLE IF NOT EXISTS user_sync_state (user_id INTEGER PRIMARY KEY, prefs_json TEXT NOT NULL DEFAULT '{}', settings_json TEXT NOT NULL DEFAULT '{}', history_json TEXT NOT NULL DEFAULT '[]', updated_at_ts INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now', '+8 hours')))"
        )
        .run();
    ensuredTable = true;
}

function sanitizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        settings: src.settings !== false,
        collections: src.collections !== false,
        aiChats: src.aiChats !== false,
        history: src.history !== false
    };
}

function sanitizeSettings(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [k, v] of Object.entries(raw)) {
        if (!ALLOWED_SETTING_KEYS.has(k)) continue;
        const s = String(v == null ? '' : v).trim().slice(0, 64);
        if (s) out[k] = s;
    }
    return out;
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

export async function onRequestGet(context) {
    const db = context.env && context.env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }

    try {
        await ensureSyncStateTable(db);
        const row = await db
            .prepare('SELECT prefs_json, settings_json, history_json, updated_at_ts, updated_at FROM user_sync_state WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        let prefs = { ...DEFAULT_PREFS };
        let settings = {};
        let history = [];
        if (row) {
            try { prefs = sanitizePrefs(JSON.parse(row.prefs_json || '{}')); } catch {}
            try { settings = sanitizeSettings(JSON.parse(row.settings_json || '{}')); } catch {}
            try { history = sanitizeHistory(JSON.parse(row.history_json || '[]')); } catch {}
        }

        return jsonResponse({
            ok: true,
            prefs,
            settings,
            history,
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
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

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
            .prepare('SELECT prefs_json, settings_json, history_json FROM user_sync_state WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        let curPrefs = { ...DEFAULT_PREFS };
        let curSettings = {};
        let curHistory = [];
        if (existing) {
            try { curPrefs = sanitizePrefs(JSON.parse(existing.prefs_json || '{}')); } catch {}
            try { curSettings = sanitizeSettings(JSON.parse(existing.settings_json || '{}')); } catch {}
            try { curHistory = sanitizeHistory(JSON.parse(existing.history_json || '[]')); } catch {}
        }

        const nextPrefs = body && body.prefs ? sanitizePrefs(body.prefs) : curPrefs;
        const nextSettings = body && body.settings && nextPrefs.settings
            ? sanitizeSettings(body.settings)
            : curSettings;
        const nextHistory = body && Array.isArray(body.history) && nextPrefs.history
            ? sanitizeHistory(body.history)
            : curHistory;

        const nowTs = Date.now();
        await db
            .prepare(
                "INSERT INTO user_sync_state (user_id, prefs_json, settings_json, history_json, updated_at_ts, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now', '+8 hours')) " +
                "ON CONFLICT(user_id) DO UPDATE SET prefs_json = excluded.prefs_json, settings_json = excluded.settings_json, history_json = excluded.history_json, updated_at_ts = excluded.updated_at_ts, updated_at = datetime('now', '+8 hours')"
            )
            .bind(
                auth.row.id,
                JSON.stringify(nextPrefs),
                JSON.stringify(nextSettings),
                JSON.stringify(nextHistory),
                nowTs
            )
            .run();

        return jsonResponse({
            ok: true,
            prefs: nextPrefs,
            settings: nextSettings,
            historyCount: nextHistory.length,
            updatedAtTs: nowTs
        });
    } catch {
        return jsonResponse({ ok: false, error: '保存云同步状态失败。' }, 500);
    }
}
