// Cloudflare Pages Function: GET / PUT / DELETE /api/auth/ai-chats
// AI 聊天记录云同步：
//   - 仅保留最近 14 天内的对话，超期自动清理
//   - 单用户上限 30 个会话 & 400 KB，绝不撑爆 D1
//   - 严格字段白名单清洗，物理杜绝存储用户 API Key 或密钥

import {
    AI_CHAT_MAX_BYTES,
    AI_CHAT_MAX_SESSIONS,
    AI_CHAT_RETENTION_DAYS,
    assertSameOrigin,
    ensureUserAiChatsTable,
    getAuthenticatedUser,
    jsonResponse
} from '../../_auth-utils.js';

const RETENTION_MS = AI_CHAT_RETENTION_DAYS * 86400 * 1000;
const MAX_MESSAGES_PER_SESSION = 80;
const MAX_TEXT_PER_MESSAGE = 16000;

function sanitizeChats(rawList, cutoffMs) {
    if (!Array.isArray(rawList)) return [];
    const cleaned = [];

    for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || '').trim().slice(0, 64);
        if (!id) continue;

        const createdAt = Number(item.createdAt) || Date.now();
        const updatedAt = Number(item.updatedAt) || createdAt;
        // 仅保留 14 天内更新的对话
        if (updatedAt < cutoffMs) continue;

        const rawMsgs = Array.isArray(item.messages) ? item.messages : [];
        if (!rawMsgs.length) continue;

        const msgs = [];
        const sliceMsgs = rawMsgs.slice(-MAX_MESSAGES_PER_SESSION);
        for (const m of sliceMsgs) {
            if (!m || typeof m !== 'object') continue;
            const role = m.role === 'user' ? 'user' : (m.role === 'assistant' ? 'assistant' : '');
            if (!role) continue;
            const entry = {
                role,
                content: String(m.content || '').slice(0, MAX_TEXT_PER_MESSAGE),
                createdAt: Number(m.createdAt) || updatedAt
            };
            if (typeof m.reasoning === 'string' && m.reasoning) {
                entry.reasoning = m.reasoning.slice(0, 8000);
            }
            if (typeof m.elapsedMs === 'number' && m.elapsedMs > 0) {
                entry.elapsedMs = Math.round(m.elapsedMs);
            }
            if (m.error) entry.error = true;
            if (m.tokens && typeof m.tokens === 'object') {
                entry.tokens = {
                    prompt: Math.max(0, Math.round(Number(m.tokens.prompt) || 0)),
                    completion: Math.max(0, Math.round(Number(m.tokens.completion) || 0)),
                    total: Math.max(0, Math.round(Number(m.tokens.total) || 0)),
                    estimated: Boolean(m.tokens.estimated)
                };
            }
            msgs.push(entry);
        }
        if (!msgs.length) continue;

        cleaned.push({
            id,
            title: String(item.title || '新对话').trim().slice(0, 80),
            createdAt,
            updatedAt,
            totalTokens: Math.max(0, Math.round(Number(item.totalTokens) || 0)),
            promptTokens: Math.max(0, Math.round(Number(item.promptTokens) || 0)),
            completionTokens: Math.max(0, Math.round(Number(item.completionTokens) || 0)),
            messages: msgs
        });
    }

    // 按最近更新时间降序，仅保留最近 AI_CHAT_MAX_SESSIONS 个会话
    cleaned.sort((a, b) => b.updatedAt - a.updatedAt);
    const capped = cleaned.slice(0, AI_CHAT_MAX_SESSIONS);

    // 体积上限 400 KB：超出时从最旧会话开始淘汰
    const enc = new TextEncoder();
    while (capped.length > 0 && enc.encode(JSON.stringify(capped)).length > AI_CHAT_MAX_BYTES) {
        capped.pop();
    }
    return capped;
}

export async function onRequestGet(context) {
    const db = context.env && context.env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }

    try {
        await ensureUserAiChatsTable(db);
        const row = await db
            .prepare('SELECT chats_json, updated_at_ts, updated_at FROM user_ai_chats WHERE user_id = ?')
            .bind(auth.row.id)
            .first();

        const cutoffMs = Date.now() - RETENTION_MS;
        let parsed = [];
        if (row && row.chats_json) {
            try { parsed = JSON.parse(String(row.chats_json)); } catch {}
        }
        const chats = sanitizeChats(parsed, cutoffMs);

        return jsonResponse({
            ok: true,
            chats,
            updatedAtTs: Number((row && row.updated_at_ts) || 0),
            updatedAt: String((row && row.updated_at) || ''),
            retentionDays: AI_CHAT_RETENTION_DAYS,
            maxSessions: AI_CHAT_MAX_SESSIONS,
            maxBytes: AI_CHAT_MAX_BYTES
        });
    } catch {
        return jsonResponse({ ok: false, error: '拉取云端 AI 聊天记录失败。' }, 500);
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
        const rawText = await context.request.text();
        if (rawText.length > AI_CHAT_MAX_BYTES * 2) {
            return jsonResponse({ ok: false, error: '请求数据过大，已拦截。' }, 413);
        }
        body = JSON.parse(rawText);
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    try {
        await ensureUserAiChatsTable(db);
        const nowMs = Date.now();
        const nowSec = Math.floor(nowMs / 1000);
        const cutoffMs = nowMs - RETENTION_MS;
        const chats = sanitizeChats(body && body.chats, cutoffMs);
        const jsonStr = JSON.stringify(chats);
        const byteLen = new TextEncoder().encode(jsonStr).length;

        await db
            .prepare(
                "INSERT INTO user_ai_chats (user_id, chats_json, updated_at_ts, updated_at) VALUES (?, ?, ?, datetime('now', '+8 hours')) " +
                "ON CONFLICT(user_id) DO UPDATE SET chats_json = excluded.chats_json, updated_at_ts = excluded.updated_at_ts, updated_at = datetime('now', '+8 hours')"
            )
            .bind(auth.row.id, jsonStr, nowSec)
            .run();

        // 顺手清理全表超过 14 天未更新的过期云端记录，释放 D1 空间
        await db
            .prepare('DELETE FROM user_ai_chats WHERE updated_at_ts < ?')
            .bind(nowSec - AI_CHAT_RETENTION_DAYS * 86400)
            .run()
            .catch(() => {});

        return jsonResponse({
            ok: true,
            count: chats.length,
            bytes: byteLen,
            retentionDays: AI_CHAT_RETENTION_DAYS
        });
    } catch {
        return jsonResponse({ ok: false, error: '同步 AI 聊天记录至云端失败。' }, 500);
    }
}

export async function onRequestDelete(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const db = context.env && context.env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }

    try {
        await ensureUserAiChatsTable(db);
        await db.prepare('DELETE FROM user_ai_chats WHERE user_id = ?').bind(auth.row.id).run();
        return jsonResponse({ ok: true, message: '云端 AI 聊天记录已清空。' });
    } catch {
        return jsonResponse({ ok: false, error: '清空云端聊天记录失败。' }, 500);
    }
}
