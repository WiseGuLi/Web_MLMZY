// Cloudflare Pages Function: POST /api/auth/oauth/unbind
// 支持解绑任意第三方账号（microsoft / github / google）或解绑邮箱（email）
// 强约束：邮箱 + 第三方登录方式合计至少保留 1 种，防止账号被锁死

import {
    assertSameOrigin,
    formatPublicUser,
    getAuthenticatedUser,
    jsonResponse
} from '../../../_auth-utils.js';
import {
    OAUTH_NOPASS_MARKER,
    ensureUserOAuthTable,
    getUserOAuthLinks,
    isPlaceholderEmail,
    makePlaceholderEmail
} from '../../../_oauth-utils.js';

export async function onRequestPost(context) {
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

    const provider = String((body && body.provider) || '').trim().toLowerCase();
    if (!['microsoft', 'github', 'google', 'email'].includes(provider)) {
        return jsonResponse({ ok: false, error: '不支持的解绑目标。' }, 400);
    }

    try {
        await ensureUserOAuthTable(db);
        const uid = Number(auth.row.id);
        const links = await getUserOAuthLinks(db, uid);
        const hasEmail = !isPlaceholderEmail(auth.row.email);
        const totalMethods = (hasEmail ? 1 : 0) + links.length;

        if (totalMethods <= 1) {
            return jsonResponse(
                { ok: false, error: '至少需要保留 1 种登录方式（邮箱或第三方账号），请先绑定其他方式后再解绑。' },
                400
            );
        }

        if (provider === 'email') {
            if (!hasEmail) {
                return jsonResponse({ ok: false, error: '当前账号尚未绑定邮箱。' }, 400);
            }
            const firstLink = links[0];
            const placeholder = await makePlaceholderEmail(firstLink.provider, `u${uid}_${Date.now()}`);
            await db
                .prepare("UPDATE users SET email = ?, password_hash = ?, password_salt = '' WHERE id = ?")
                .bind(placeholder, OAUTH_NOPASS_MARKER, uid)
                .run();
        } else {
            const exists = links.some((l) => l.provider === provider);
            if (!exists) {
                return jsonResponse({ ok: false, error: '当前账号未绑定该第三方平台。' }, 400);
            }
            await db
                .prepare('DELETE FROM user_oauth_links WHERE user_id = ? AND provider = ?')
                .bind(uid, provider)
                .run();
        }

        const updatedRow = await db
            .prepare('SELECT id, username, email, password_hash, avatar_key, avatar_ver, role, status, created_at, last_login_at FROM users WHERE id = ?')
            .bind(uid)
            .first();
        const updatedLinks = await getUserOAuthLinks(db, uid);

        return jsonResponse({
            ok: true,
            user: formatPublicUser(updatedRow, auth.payload && auth.payload.days, {
                usernameChangedAt: auth.security ? auth.security.usernameChangedAt : '',
                oauthLinks: updatedLinks
            })
        });
    } catch {
        return jsonResponse({ ok: false, error: '解绑失败，请稍后重试。' }, 500);
    }
}
