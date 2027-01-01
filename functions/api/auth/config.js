// Cloudflare Pages Function: GET /api/auth/config
// 下发公开的前端认证配置（如 Turnstile Site Key 与免登录天数选项）

import {
    ALLOWED_REMEMBER_DAYS,
    DEFAULT_REMEMBER_DAYS,
    jsonResponse
} from '../../_auth-utils.js';
import { getEnabledOAuthProviders } from '../../_oauth-utils.js';

export async function onRequestGet(context) {
    const env = context.env || {};
    return jsonResponse({
        ok: true,
        turnstileSiteKey: String(env.TURNSTILE_SITE_KEY || '').trim(),
        rememberDaysOptions: ALLOWED_REMEMBER_DAYS,
        defaultRememberDays: DEFAULT_REMEMBER_DAYS,
        hasAvatarStorage: Boolean(env.PRIVATE_R2),
        oauthProviders: getEnabledOAuthProviders(env)
    });
}
