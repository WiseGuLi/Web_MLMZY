// Cloudflare Pages Function: GET / DELETE /api/auth/sessions
// 多设备会话管理：查看当前已登录设备、下线指定设备、一键退出其他全部设备

import {
    DEFAULT_REMEMBER_DAYS,
    MAX_ACTIVE_DEVICES,
    assertSameOrigin,
    buildSessionCookie,
    createDeviceSession,
    ensureUserSessionsTable,
    getAuthenticatedUser,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    revokeOtherSessions,
    signSessionToken
} from '../../_auth-utils.js';

export async function onRequestGet(context) {
    const db = context.env && context.env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);

    const auth = await getAuthenticatedUser(context);
    if (!auth.ok || !auth.row) {
        return jsonResponse({ ok: false, error: '请先登录。' }, 401);
    }

    try {
        await ensureUserSessionsTable(db);
        const nowSec = Math.floor(Date.now() / 1000);
        await db
            .prepare('DELETE FROM user_sessions WHERE user_id = ? AND expires_at <= ?')
            .bind(auth.row.id, nowSec)
            .run()
            .catch(() => {});

        const currentSid = auth.payload && auth.payload.sid ? String(auth.payload.sid) : '';
        const listRes = await db
            .prepare(
                'SELECT id, device_label, ip_masked, created_at, last_seen_at, expires_at FROM user_sessions WHERE user_id = ? ORDER BY last_seen_at DESC, created_at DESC'
            )
            .bind(auth.row.id)
            .all();
        const rows = Array.isArray(listRes && listRes.results) ? listRes.results : [];
        const items = rows.map((r) => ({
            id: String(r.id),
            deviceLabel: String(r.device_label || '未知设备'),
            ipMasked: String(r.ip_masked || ''),
            createdAt: String(r.created_at || ''),
            lastSeenAt: String(r.last_seen_at || ''),
            isCurrent: Boolean(currentSid && String(r.id) === currentSid)
        }));

        return jsonResponse({
            ok: true,
            maxDevices: MAX_ACTIVE_DEVICES,
            items
        });
    } catch {
        return jsonResponse({ ok: false, error: '读取设备列表失败。' }, 500);
    }
}

export async function onRequestDelete(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db || !env.AUTH_JWT_SECRET) {
        return jsonResponse({ ok: false, error: '认证服务尚未配置完成。' }, 503);
    }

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

    const currentSid = auth.payload && auth.payload.sid ? String(auth.payload.sid) : '';

    try {
        await ensureUserSessionsTable(db);

        if (body && body.allOthers) {
            const days = normalizeRememberDays((auth.payload && auth.payload.days) || DEFAULT_REMEMBER_DAYS);
            const nextTv = await revokeOtherSessions(db, Number(auth.row.id), currentSid);

            let activeSid = currentSid;
            let nowSec = Math.floor(Date.now() / 1000);
            let exp = (auth.payload && auth.payload.exp) || (nowSec + days * 86400);
            if (!activeSid) {
                const newSess = await createDeviceSession(db, Number(auth.row.id), context.request, days);
                activeSid = newSess.sid;
                nowSec = newSess.nowSec;
                exp = newSess.expiresAt;
            }

            const freshToken = await signSessionToken(
                {
                    uid: Number(auth.row.id),
                    sid: activeSid,
                    tv: nextTv,
                    u: String(auth.row.username),
                    days,
                    iat: nowSec,
                    exp
                },
                env.AUTH_JWT_SECRET
            );

            return jsonResponse(
                { ok: true, message: '已下线所有其他设备，仅保留当前设备在线。' },
                200,
                { 'Set-Cookie': buildSessionCookie(freshToken, days, isHttpsRequest(context.request)) }
            );
        }

        const targetSid = String((body && body.sessionId) || '').trim();
        if (!targetSid) {
            return jsonResponse({ ok: false, error: '缺少设备会话编号。' }, 400);
        }
        if (currentSid && targetSid === currentSid) {
            return jsonResponse({ ok: false, error: '不能在这里踢出当前设备，请直接使用退出登录。' }, 400);
        }

        await db
            .prepare('DELETE FROM user_sessions WHERE id = ? AND user_id = ?')
            .bind(targetSid, auth.row.id)
            .run();

        return jsonResponse({ ok: true, message: '该设备已强制下线。' });
    } catch {
        return jsonResponse({ ok: false, error: '操作设备会话失败。' }, 500);
    }
}
