// Cloudflare Pages Function: /api/votes
// 绑定变量名: VOTE_DB（若未单独绑定，则自动回退读取 FEEDBACK_DB）
// GET  -> 返回公开投票列表、各选项票数与当前用户已投状态
// POST -> 提交投票（每个投票每名用户限投 1 次：IP 哈希 + HttpOnly 投票凭证 Cookie + 浏览器特征三重防重复）

function jsonResponse(payload, status, extraHeaders) {
    const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    if (extraHeaders) {
        for (const [k, v] of Object.entries(extraHeaders)) {
            headers.set(k, v);
        }
    }
    return new Response(JSON.stringify(payload), { status, headers });
}

async function sha256Hex(input) {
    const data = new TextEncoder().encode(String(input || ''));
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex.slice(0, 32);
}

function parseCookie(header, name) {
    if (!header) return '';
    const parts = header.split(';');
    for (let i = 0; i < parts.length; i++) {
        const idx = parts[i].indexOf('=');
        if (idx === -1) continue;
        const k = parts[i].slice(0, idx).trim();
        if (k === name) return decodeURIComponent(parts[i].slice(idx + 1).trim());
    }
    return '';
}

function getClientIp(request) {
    return (
        request.headers.get('CF-Connecting-IP') ||
        (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
        'unknown'
    );
}

function getDb(env) {
    if (!env) return null;
    return env.VOTE_DB || env.FEEDBACK_DB || null;
}

async function loadPollsWithState(db, ipHash, tokenHash) {
    const pollsRes = await db
        .prepare(
            "SELECT id, title, description, status, created_at FROM votes ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30"
        )
        .all();
    const polls = Array.isArray(pollsRes && pollsRes.results) ? pollsRes.results : [];
    if (!polls.length) return [];

    const optionsRes = await db
        .prepare(
            'SELECT id, vote_id, label, sort_order, votes_count FROM vote_options ORDER BY sort_order ASC, id ASC'
        )
        .all();
    const options = Array.isArray(optionsRes && optionsRes.results) ? optionsRes.results : [];

    const votedMap = Object.create(null);
    if (ipHash || tokenHash) {
        const ballotRes = await db
            .prepare(
                'SELECT vote_id, option_id FROM vote_ballots WHERE ip_hash = ? OR (token_hash != "" AND token_hash = ?)'
            )
            .bind(ipHash || '', tokenHash || '')
            .all();
        const ballots = Array.isArray(ballotRes && ballotRes.results) ? ballotRes.results : [];
        for (let i = 0; i < ballots.length; i++) {
            votedMap[ballots[i].vote_id] = ballots[i].option_id;
        }
    }

    const optByVote = Object.create(null);
    for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        if (!optByVote[opt.vote_id]) optByVote[opt.vote_id] = [];
        optByVote[opt.vote_id].push({
            id: opt.id,
            label: opt.label,
            votes_count: Number(opt.votes_count) || 0
        });
    }

    return polls.map((poll) => {
        const list = optByVote[poll.id] || [];
        const total = list.reduce((sum, item) => sum + item.votes_count, 0);
        const votedOptionId = votedMap[poll.id] || null;
        return {
            id: poll.id,
            title: poll.title,
            description: poll.description || '',
            status: poll.status || 'open',
            created_at: poll.created_at || '',
            total_votes: total,
            voted_option_id: votedOptionId,
            options: list
        };
    });
}

export async function onRequestGet(context) {
    const db = getDb(context.env);
    if (!db) {
        return jsonResponse({ ok: true, configured: false, polls: [] }, 200);
    }

    const salt = (context.env && context.env.VOTE_SALT) || 'mlmzy-vote-v1';
    const ipHash = await sha256Hex(salt + ':ip:' + getClientIp(context.request));
    const rawToken = parseCookie(context.request.headers.get('Cookie') || '', 'mlmzy_voter_id');
    const tokenHash = rawToken ? await sha256Hex(salt + ':tok:' + rawToken) : '';

    try {
        const polls = await loadPollsWithState(db, ipHash, tokenHash);
        return jsonResponse({ ok: true, configured: true, polls }, 200);
    } catch (err) {
        const msg = String((err && err.message) || '');
        if (/no such table/i.test(msg)) {
            return jsonResponse({ ok: true, configured: false, polls: [] }, 200);
        }
        return jsonResponse({ ok: false, error: '读取投票列表失败，请稍后再试。' }, 500);
    }
}

export async function onRequestPost(context) {
    const db = getDb(context.env);
    if (!db) {
        return jsonResponse({ ok: false, error: '投票数据库尚未配置（VOTE_DB）。' }, 503);
    }

    let body;
    try {
        body = await context.request.json();
    } catch (err) {
        return jsonResponse({ ok: false, error: '请求格式错误。' }, 400);
    }

    const voteId = Number(body && body.vote_id);
    const optionId = Number(body && body.option_id);
    const clientFp = body && typeof body.fp === 'string' ? body.fp.slice(0, 64) : '';

    if (!Number.isInteger(voteId) || voteId <= 0 || !Number.isInteger(optionId) || optionId <= 0) {
        return jsonResponse({ ok: false, error: '请选择有效的投票选项。' }, 400);
    }

    const salt = (context.env && context.env.VOTE_SALT) || 'mlmzy-vote-v1';
    const ipHash = await sha256Hex(salt + ':ip:' + getClientIp(context.request));
    const ua = context.request.headers.get('User-Agent') || '';
    const lang = context.request.headers.get('Accept-Language') || '';
    const fpHash = await sha256Hex(salt + ':fp:' + ua + '|' + lang + '|' + clientFp);

    let voterToken = parseCookie(context.request.headers.get('Cookie') || '', 'mlmzy_voter_id');
    let needSetCookie = false;
    if (!voterToken || voterToken.length < 16) {
        voterToken = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        needSetCookie = true;
    }
    const tokenHash = await sha256Hex(salt + ':tok:' + voterToken);

    try {
        const poll = await db
            .prepare('SELECT id, status FROM votes WHERE id = ?')
            .bind(voteId)
            .first();
        if (!poll) {
            return jsonResponse({ ok: false, error: '该投票不存在或已被删除。' }, 404);
        }
        if (poll.status !== 'open') {
            return jsonResponse({ ok: false, error: '该投票已截止，无法继续投票。' }, 403);
        }

        const opt = await db
            .prepare('SELECT id FROM vote_options WHERE id = ? AND vote_id = ?')
            .bind(optionId, voteId)
            .first();
        if (!opt) {
            return jsonResponse({ ok: false, error: '无效的投票选项。' }, 400);
        }

        const existing = await db
            .prepare(
                'SELECT id, option_id FROM vote_ballots WHERE vote_id = ? AND (ip_hash = ? OR token_hash = ? OR fp_hash = ?) LIMIT 1'
            )
            .bind(voteId, ipHash, tokenHash, fpHash)
            .first();
        if (existing) {
            const polls = await loadPollsWithState(db, ipHash, tokenHash);
            return jsonResponse(
                { ok: false, error: '您已经参与过该投票了，每个投票仅可投一次。', alreadyVoted: true, polls },
                409
            );
        }

        await db.batch([
            db
                .prepare(
                    "INSERT INTO vote_ballots (vote_id, option_id, ip_hash, token_hash, fp_hash, created_at) VALUES (?, ?, ?, ?, ?, datetime('now', '+8 hours'))"
                )
                .bind(voteId, optionId, ipHash, tokenHash, fpHash),
            db
                .prepare('UPDATE vote_options SET votes_count = votes_count + 1 WHERE id = ? AND vote_id = ?')
                .bind(optionId, voteId)
        ]);

        const polls = await loadPollsWithState(db, ipHash, tokenHash);
        const isHttps = new URL(context.request.url).protocol === 'https:';
        const extraHeaders = {};
        if (needSetCookie) {
            extraHeaders['Set-Cookie'] =
                'mlmzy_voter_id=' +
                encodeURIComponent(voterToken) +
                '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax' +
                (isHttps ? '; Secure' : '');
        }

        return jsonResponse({ ok: true, message: '投票成功，感谢参与！', polls }, 200, extraHeaders);
    } catch (err) {
        const msg = String((err && err.message) || '');
        if (/UNIQUE constraint failed/i.test(msg)) {
            return jsonResponse(
                { ok: false, error: '您已经参与过该投票了，每个投票仅可投一次。', alreadyVoted: true },
                409
            );
        }
        return jsonResponse({ ok: false, error: '投票提交失败，请稍后再试。' }, 500);
    }
}
