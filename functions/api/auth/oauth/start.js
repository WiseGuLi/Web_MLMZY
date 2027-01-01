// Cloudflare Pages Function: GET /api/auth/oauth/start
// 发起第三方 OAuth 2.0 登录或账号绑定跳转

import {
    getAuthenticatedUser,
    isHttpsRequest,
    jsonResponse,
    normalizeRememberDays,
    randomHex,
    signSessionToken
} from '../../../_auth-utils.js';
import {
    OAUTH_STATE_COOKIE,
    buildTempCookie,
    getProviderCredentials,
    sanitizeReturnTo
} from '../../../_oauth-utils.js';

export async function onRequestGet(context) {
    const env = context.env || {};
    if (!env.AUTH_JWT_SECRET) {
        return jsonResponse({ ok: false, error: '认证密钥尚未配置（AUTH_JWT_SECRET）。' }, 503);
    }

    const url = new URL(context.request.url);
    const provider = String(url.searchParams.get('provider') || '').trim().toLowerCase();
    const mode = url.searchParams.get('mode') === 'bind' ? 'bind' : 'login';
    const useProfile = url.searchParams.get('useProfile') === '1';
    const rememberDays = normalizeRememberDays(url.searchParams.get('rememberDays'));
    const returnTo = sanitizeReturnTo(url.searchParams.get('returnTo') || (mode === 'bind' ? '/account/' : '/'));

    const creds = getProviderCredentials(provider, env);
    if (!creds) {
        return jsonResponse({ ok: false, error: '该第三方登录方式暂未启用。' }, 400);
    }

    let bindUid = 0;
    if (mode === 'bind') {
        const auth = await getAuthenticatedUser(context);
        if (!auth.ok || !auth.row) {
            return Response.redirect(new URL('/account/?oauth_err=' + encodeURIComponent('请先登录后再绑定第三方账号。'), url.origin).toString(), 302);
        }
        bindUid = Number(auth.row.id);
    }

    const nonce = randomHex(16);
    const nowSec = Math.floor(Date.now() / 1000);
    const stateToken = await signSessionToken(
        {
            nonce,
            provider,
            mode,
            uid: bindUid,
            useProfile,
            rememberDays,
            returnTo,
            iat: nowSec,
            exp: nowSec + 600
        },
        env.AUTH_JWT_SECRET
    );

    const redirectUri = `${url.origin}/api/auth/oauth/callback/${provider}`;
    const authUrl = new URL(creds.cfg.authorizeUrl);
    authUrl.searchParams.set('client_id', creds.clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', creds.cfg.scope);
    authUrl.searchParams.set('state', stateToken);
    if (provider === 'google') {
        authUrl.searchParams.set('prompt', 'select_account');
    } else if (provider === 'microsoft') {
        authUrl.searchParams.set('response_mode', 'query');
        authUrl.searchParams.set('prompt', 'select_account');
    }

    const headers = new Headers({
        Location: authUrl.toString(),
        'Cache-Control': 'no-store'
    });
    headers.append(
        'Set-Cookie',
        buildTempCookie(OAUTH_STATE_COOKIE, nonce, 600, isHttpsRequest(context.request))
    );
    return new Response(null, { status: 302, headers });
}
