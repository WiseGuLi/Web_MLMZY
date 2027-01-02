// Cloudflare Pages Functions 共享工具：站长后台防爆破鉴权守卫
// 规则：同 IP 15 分钟内允许输错 5 次；连续输错 5 次自动锁定 30 分钟，返回 429。
// 仅存储客户端 IP 的不可逆 SHA-256 哈希，不存明文 IP。

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 30 * 60 * 1000;

let ensuredGuardTable = false;

function jsonResp(payload, status, extraHeaders) {
    const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    };
    if (extraHeaders) {
        for (const [k, v] of Object.entries(extraHeaders)) headers[k] = v;
    }
    return new Response(JSON.stringify(payload), { status, headers });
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

function getClientIp(request) {
    const cfIp = request.headers.get('CF-Connecting-IP');
    if (cfIp) return cfIp.trim();
    const xff = request.headers.get('X-Forwarded-For');
    if (xff) return xff.split(',')[0].trim();
    return '0.0.0.0';
}

async function hashIp(ip) {
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(String(ip || '0.0.0.0') + '|mlmzy-admin-guard-v1')
    );
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function pickGuardDb(env) {
    if (!env) return null;
    return env.USERS_DB || env.FEEDBACK_DB || env.COLLECT_DB || null;
}

async function ensureGuardTable(db) {
    if (ensuredGuardTable || !db) return;
    await db
        .prepare(
            'CREATE TABLE IF NOT EXISTS admin_login_attempts (ip_hash TEXT PRIMARY KEY, fail_count INTEGER NOT NULL DEFAULT 0, first_fail_ts INTEGER NOT NULL DEFAULT 0, locked_until_ts INTEGER NOT NULL DEFAULT 0)'
        )
        .run();
    ensuredGuardTable = true;
}

export async function authorizeAdminGuarded(context) {
    const expected = context.env && context.env.ADMIN_PASSWORD;
    if (!expected) {
        return {
            ok: false,
            response: jsonResp(
                { ok: false, error: '尚未在 Cloudflare Pages 环境变量中设置 ADMIN_PASSWORD。' },
                503
            )
        };
    }

    const db = pickGuardDb(context.env);
    const now = Date.now();
    let ipHash = '';
    let existing = null;

    if (db) {
        try {
            await ensureGuardTable(db);
            ipHash = await hashIp(getClientIp(context.request));
            existing = await db
                .prepare('SELECT fail_count, first_fail_ts, locked_until_ts FROM admin_login_attempts WHERE ip_hash = ?')
                .bind(ipHash)
                .first();
            if (existing && Number(existing.locked_until_ts || 0) > now) {
                const remainSec = Math.max(1, Math.ceil((Number(existing.locked_until_ts) - now) / 1000));
                const remainMin = Math.max(1, Math.ceil(remainSec / 60));
                return {
                    ok: false,
                    response: jsonResp(
                        {
                            ok: false,
                            error: `管理密码输错次数过多，已临时锁定，请 ${remainMin} 分钟后再试。`
                        },
                        429,
                        { 'Retry-After': String(remainSec) }
                    )
                };
            }
        } catch {}
    }

    const provided = context.request.headers.get('X-Admin-Password') || '';
    if (!provided || !constantTimeEqual(provided, String(expected))) {
        let nextCount = 1;
        if (db && ipHash) {
            try {
                const inWindow = existing && now - Number(existing.first_fail_ts || 0) <= WINDOW_MS;
                nextCount = inWindow ? Number(existing.fail_count || 0) + 1 : 1;
                const firstTs = inWindow ? Number(existing.first_fail_ts || now) : now;
                const lockedUntil = nextCount >= MAX_FAILS ? now + LOCK_MS : 0;
                await db
                    .prepare(
                        'INSERT INTO admin_login_attempts (ip_hash, fail_count, first_fail_ts, locked_until_ts) VALUES (?, ?, ?, ?) ON CONFLICT(ip_hash) DO UPDATE SET fail_count = excluded.fail_count, first_fail_ts = excluded.first_fail_ts, locked_until_ts = excluded.locked_until_ts'
                    )
                    .bind(ipHash, nextCount, firstTs, lockedUntil)
                    .run();
                if (lockedUntil > now) {
                    return {
                        ok: false,
                        response: jsonResp(
                            { ok: false, error: '管理密码连续输错 5 次，已锁定 30 分钟。' },
                            429,
                            { 'Retry-After': String(Math.floor(LOCK_MS / 1000)) }
                        )
                    };
                }
            } catch {}
        }
        const left = Math.max(1, MAX_FAILS - nextCount);
        return {
            ok: false,
            response: jsonResp(
                { ok: false, error: `管理密码不正确（15 分钟内还剩 ${left} 次机会）。` },
                401
            )
        };
    }

    if (db && ipHash && existing) {
        await db
            .prepare('DELETE FROM admin_login_attempts WHERE ip_hash = ?')
            .bind(ipHash)
            .run()
            .catch(() => {});
    }

    return { ok: true };
}
