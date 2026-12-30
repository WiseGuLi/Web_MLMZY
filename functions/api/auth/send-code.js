// Cloudflare Pages Function: POST /api/auth/send-code
// 支持 4 种用途：register / reset_password / change_email / delete_account
// 全部强校验 Turnstile + 60 秒冷却 + 单邮箱 5 次/天 + 单 IP 10 次/时 + 全站 90 封/天熔断

import {
    CODE_COOLDOWN_SECONDS,
    CODE_EMAIL_DAILY_LIMIT,
    CODE_GLOBAL_DAILY_LIMIT,
    CODE_IP_HOURLY_LIMIT,
    CODE_TTL_SECONDS,
    assertSameOrigin,
    generateSixDigitCode,
    getAuthenticatedUser,
    getClientIp,
    jsonResponse,
    sha256Hex,
    validateEmail,
    verifyTurnstileToken
} from '../../_auth-utils.js';

const PURPOSE_META = {
    register: {
        subjectPrefix: '您的注册验证码：',
        heading: '您的注册邮箱验证码',
        intro: '您好！您正在「马列毛主义学习站」注册账号，请在页面中输入下方 6 位数字验证码完成验证：',
        hint: '10 分钟内有效 · 仅限本次注册使用'
    },
    reset_password: {
        subjectPrefix: '您的重置密码验证码：',
        heading: '重置登录密码验证码',
        intro: '您好！您正在申请重置「马列毛主义学习站」账号的登录密码，请在页面中输入下方 6 位数字验证码：',
        hint: '10 分钟内有效 · 重置密码后所有设备将自动退出登录'
    },
    change_email: {
        subjectPrefix: '您的换绑邮箱验证码：',
        heading: '换绑安全邮箱验证码',
        intro: '您好！您正在为「马列毛主义学习站」账号绑定此新邮箱，请在页面中输入下方 6 位数字验证码确认：',
        hint: '10 分钟内有效 · 换绑后其他已登录设备将自动退出'
    },
    delete_account: {
        subjectPrefix: '您的注销账号验证码：',
        heading: '注销账号确认验证码',
        intro: '您好！您正在申请永久注销「马列毛主义学习站」账号（注销后账号、头像与云端记录将不可恢复）。如确认本人操作，请输入下方 6 位数字验证码：',
        hint: '10 分钟内有效 · 如非本人操作请立即修改密码'
    }
};

function buildVerificationEmailHtml(code, meta) {
    const logoUrl = 'https://www.mlmzy.org/icons/pwa/icon-192.png';
    return (
        '<!DOCTYPE html>' +
        '<html lang="zh-CN">' +
        '<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>' +
        '<body style="margin:0;padding:0;background-color:#f5f2eb;font-family:\'PingFang SC\',\'Microsoft YaHei\',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d1b19;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f2eb;padding:28px 14px;">' +
        '<tr><td align="center">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background-color:#fffefb;border:1px solid #e2ddd2;border-radius:10px;overflow:hidden;">' +
        '<tr><td style="height:4px;background-color:#9e1414;font-size:0;line-height:0;">&nbsp;</td></tr>' +
        '<tr><td style="padding:26px 28px 18px;border-bottom:1px solid #eee8dd;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
        '<td width="52" valign="middle">' +
        '<img src="' + logoUrl + '" width="44" height="44" alt="马列毛主义学习站" style="display:block;width:44px;height:44px;border-radius:8px;border:1px solid #e8e1d5;" />' +
        '</td>' +
        '<td valign="middle" style="padding-left:6px;">' +
        '<div style="font-size:18px;font-weight:700;color:#9e1414;line-height:1.3;letter-spacing:0.5px;">马列毛主义学习站</div>' +
        '<div style="font-size:14px;color:#68625b;margin-top:2px;line-height:1.4;">公益理论文献库 · 账号邮箱验证</div>' +
        '</td>' +
        '</tr></table>' +
        '</td></tr>' +
        '<tr><td style="padding:26px 28px 24px;">' +
        '<h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#1d1b19;line-height:1.4;">' + meta.heading + '</h1>' +
        '<p style="margin:0 0 18px;font-size:15px;line-height:1.75;color:#302d2a;">' + meta.intro + '</p>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 22px;">' +
        '<tr><td align="center" style="padding:20px 16px;background-color:#faf6ef;border:1px dashed #cfa99e;border-radius:8px;">' +
        '<div style="font-size:36px;font-weight:800;letter-spacing:10px;color:#9e1414;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;line-height:1.2;padding-left:10px;">' + code + '</div>' +
        '<div style="margin-top:8px;font-size:14px;color:#7a6f66;">' + meta.hint + '</div>' +
        '</td></tr></table>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#faf9f5;border:1px solid #ece6dc;border-radius:6px;">' +
        '<tr><td style="padding:12px 14px;font-size:14px;line-height:1.7;color:#68625b;">' +
        '• 请勿将验证码转发或告知他人，任何向您索要验证码的行为均为冒充。<br/>' +
        '• 如非本人操作，请直接忽略本邮件。<br/>' +
        '• 本站为公益学习网站，承诺永久免费、不收取任何费用。' +
        '</td></tr></table>' +
        '</td></tr>' +
        '<tr><td style="padding:16px 28px 22px;background-color:#faf9f5;border-top:1px solid #eee8dd;text-align:center;">' +
        '<div style="font-size:14px;color:#8a8278;">本邮件由系统自动发送，请勿直接回复 · <a href="https://www.mlmzy.org/" style="color:#9e1414;text-decoration:none;">www.mlmzy.org</a></div>' +
        '</td></tr>' +
        '</table>' +
        '</td></tr></table>' +
        '</body></html>'
    );
}

export async function onRequestPost(context) {
    const originCheck = assertSameOrigin(context.request);
    if (!originCheck.ok) return originCheck.response;

    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db) return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    if (!env.RESEND_API_KEY || !env.RESEND_FROM) {
        return jsonResponse({ ok: false, error: '发信服务尚未配置完成（RESEND_API_KEY / RESEND_FROM）。' }, 503);
    }
    if (!env.AUTH_JWT_SECRET) {
        return jsonResponse({ ok: false, error: '认证密钥尚未配置（AUTH_JWT_SECRET）。' }, 503);
    }

    let body = null;
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ ok: false, error: '请求格式无效。' }, 400);
    }

    const purpose = String((body && body.purpose) || 'register').trim();
    const meta = PURPOSE_META[purpose];
    if (!meta) {
        return jsonResponse({ ok: false, error: '不支持的验证码用途。' }, 400);
    }

    let email = '';
    let authUser = null;
    if (purpose === 'change_email' || purpose === 'delete_account') {
        const auth = await getAuthenticatedUser(context);
        if (!auth.ok || !auth.row) {
            return jsonResponse({ ok: false, error: '请先登录后再执行此操作。' }, 401);
        }
        authUser = auth.row;
    }

    if (purpose === 'delete_account') {
        email = String(authUser.email || '').trim().toLowerCase();
    } else {
        const emailCheck = validateEmail(body && body.email);
        if (!emailCheck.ok) return jsonResponse({ ok: false, error: emailCheck.error }, 400);
        email = emailCheck.email;
    }

    const ip = getClientIp(context.request);
    const turnstile = await verifyTurnstileToken(body && body.turnstileToken, ip, env);
    if (!turnstile.ok) {
        return jsonResponse({ ok: false, error: turnstile.error }, 400);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const ipHash = await sha256Hex(`${ip}|${env.AUTH_JWT_SECRET}`);

    try {
        // 1. 按用途校验邮箱存在性
        const existingUser = await db
            .prepare('SELECT id, status FROM users WHERE email = ?')
            .bind(email)
            .first();

        if (purpose === 'register') {
            if (existingUser) {
                return jsonResponse({ ok: false, error: '该邮箱已被注册，请直接登录。' }, 409);
            }
        } else if (purpose === 'reset_password') {
            if (!existingUser) {
                return jsonResponse({ ok: false, error: '未找到该邮箱对应的注册账号，请核对邮箱地址。' }, 404);
            }
            if (existingUser.status !== 'active') {
                return jsonResponse({ ok: false, error: '该账号已被停用，无法重置密码。' }, 403);
            }
        } else if (purpose === 'change_email') {
            if (email === String(authUser.email || '').toLowerCase()) {
                return jsonResponse({ ok: false, error: '新邮箱不能与当前绑定邮箱相同。' }, 400);
            }
            if (existingUser) {
                return jsonResponse({ ok: false, error: '该邮箱已被其他账号使用，请换一个邮箱。' }, 409);
            }
        }

        // 2. 同邮箱 60 秒冷却检查（跨所有用途统一冷却，防轰炸）
        const latestCode = await db
            .prepare('SELECT created_at_ts FROM email_codes WHERE email = ? ORDER BY id DESC LIMIT 1')
            .bind(email)
            .first();
        if (latestCode && nowSec - Number(latestCode.created_at_ts || 0) < CODE_COOLDOWN_SECONDS) {
            const waitLeft = CODE_COOLDOWN_SECONDS - (nowSec - Number(latestCode.created_at_ts || 0));
            return jsonResponse(
                { ok: false, error: `发送过于频繁，请 ${waitLeft} 秒后再试。`, retryAfter: waitLeft },
                429
            );
        }

        // 3. 同邮箱 24 小时发送上限
        const emailDaily = await db
            .prepare('SELECT COUNT(*) AS cnt FROM email_codes WHERE email = ? AND created_at_ts >= ?')
            .bind(email, nowSec - 86400)
            .first();
        if (Number((emailDaily && emailDaily.cnt) || 0) >= CODE_EMAIL_DAILY_LIMIT) {
            return jsonResponse(
                { ok: false, error: '该邮箱今日获取验证码次数已达上限，请明天再试。' },
                429
            );
        }

        // 4. 同 IP 每小时发送上限
        const ipHourly = await db
            .prepare('SELECT COUNT(*) AS cnt FROM email_codes WHERE ip_hash = ? AND created_at_ts >= ?')
            .bind(ipHash, nowSec - 3600)
            .first();
        if (Number((ipHourly && ipHourly.cnt) || 0) >= CODE_IP_HOURLY_LIMIT) {
            return jsonResponse(
                { ok: false, error: '当前网络请求验证码过于频繁，请稍后再试。' },
                429
            );
        }

        // 4b. 全站 24 小时 Resend 熔断保护（90 封/天）
        const globalDaily = await db
            .prepare('SELECT COUNT(*) AS cnt FROM email_codes WHERE created_at_ts >= ?')
            .bind(nowSec - 86400)
            .first();
        if (Number((globalDaily && globalDaily.cnt) || 0) >= CODE_GLOBAL_DAILY_LIMIT) {
            return jsonResponse(
                { ok: false, error: '今日全站邮件验证码额度已达上限，请明天再试。' },
                429
            );
        }

        // 清理 7 天前已过期历史验证码
        await db
            .prepare('DELETE FROM email_codes WHERE created_at_ts < ?')
            .bind(nowSec - 7 * 86400)
            .run()
            .catch(() => {});

        // 5. 生成 6 位验证码并入库
        const code = generateSixDigitCode();
        const codeHash = await sha256Hex(`${email}|${purpose}|${code}|${env.AUTH_JWT_SECRET}`);
        const expiresAt = nowSec + CODE_TTL_SECONDS;

        await db
            .prepare('UPDATE email_codes SET used = 1 WHERE email = ? AND purpose = ? AND used = 0')
            .bind(email, purpose)
            .run();

        const inserted = await db
            .prepare(
                'INSERT INTO email_codes (email, purpose, code_hash, ip_hash, attempts, expires_at, used, created_at_ts) VALUES (?, ?, ?, ?, 0, ?, 0, ?)'
            )
            .bind(email, purpose, codeHash, ipHash, expiresAt, nowSec)
            .run();
        const codeRowId = inserted && inserted.meta ? inserted.meta.last_row_id : null;

        // 6. 调用 Resend 发信
        const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${String(env.RESEND_API_KEY).trim()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: String(env.RESEND_FROM).trim(),
                to: [email],
                subject: '【马列毛主义学习站】' + meta.subjectPrefix + code,
                html: buildVerificationEmailHtml(code, meta),
                text: `${meta.intro} ${code}（10 分钟内有效）。如非本人操作请忽略。`
            })
        });

        if (!resendRes.ok) {
            let errDetail = '';
            try {
                const errJson = await resendRes.json();
                errDetail = (errJson && (errJson.message || errJson.name)) ? String(errJson.message || errJson.name) : '';
            } catch {}
            if (codeRowId) {
                await db.prepare('DELETE FROM email_codes WHERE id = ?').bind(codeRowId).run().catch(() => {});
            }
            return jsonResponse(
                {
                    ok: false,
                    error: '验证码邮件发送失败，请检查邮箱地址或稍后再试。' + (errDetail ? `（${errDetail}）` : '')
                },
                502
            );
        }

        return jsonResponse({
            ok: true,
            message: '验证码已发送至邮箱，10 分钟内有效（若未收到请检查垃圾箱）。',
            cooldown: CODE_COOLDOWN_SECONDS
        });
    } catch {
        return jsonResponse({ ok: false, error: '发送验证码时发生服务异常，请稍后重试。' }, 500);
    }
}
