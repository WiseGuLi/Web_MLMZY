// Cloudflare Pages Function: POST /api/auth/send-code
// 校验 Turnstile 人机验证 + 邮箱格式 + 防刷限频，生成 6 位验证码并通过 Resend 发送

import {
    CODE_COOLDOWN_SECONDS,
    CODE_EMAIL_DAILY_LIMIT,
    CODE_IP_HOURLY_LIMIT,
    CODE_TTL_SECONDS,
    generateSixDigitCode,
    getClientIp,
    jsonResponse,
    sha256Hex,
    validateEmail,
    verifyTurnstileToken
} from '../../_auth-utils.js';

function buildVerificationEmailHtml(code) {
    return (
        '<!DOCTYPE html><html lang="zh-CN"><body style="margin:0;padding:24px;background:#faf9f5;font-family:system-ui,-apple-system,Segoe UI,Roboto,Microsoft YaHei,sans-serif;color:#1d1b19;">' +
        '<div style="max-width:520px;margin:0 auto;background:#fffefb;border:1px solid #e2ddd2;border-top:4px solid #9e1414;border-radius:8px;padding:28px 24px;">' +
        '<p style="margin:0 0 8px;color:#9e1414;font-size:14px;font-weight:700;letter-spacing:0.06em;">★ 马列毛主义学习站</p>' +
        '<h1 style="margin:0 0 16px;font-size:20px;line-height:1.4;color:#1d1b19;">注册邮箱验证码</h1>' +
        '<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#302d2a;">您好！您正在注册「马列毛主义学习站」账号，本次邮箱验证码为：</p>' +
        '<div style="margin:20px 0;padding:16px;background:#f7f3ec;border:1px dashed #c8b8a6;border-radius:6px;text-align:center;">' +
        '<span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#9e1414;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">' + code + '</span>' +
        '</div>' +
        '<p style="margin:0 0 10px;font-size:14px;line-height:1.7;color:#68625b;">验证码 <strong>10 分钟内</strong>有效，请勿将验证码泄露给他人。</p>' +
        '<p style="margin:0;font-size:14px;line-height:1.7;color:#68625b;">如非本人操作，请直接忽略此邮件。本站为公益理论学习网站，不收取任何费用。</p>' +
        '</div></body></html>'
    );
}

export async function onRequestPost(context) {
    const env = context.env || {};
    const db = env.USERS_DB;
    if (!db) {
        return jsonResponse({ ok: false, error: '账号数据库尚未绑定（USERS_DB）。' }, 503);
    }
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

    const emailCheck = validateEmail(body && body.email);
    if (!emailCheck.ok) {
        return jsonResponse({ ok: false, error: emailCheck.error }, 400);
    }
    const email = emailCheck.email;

    const ip = getClientIp(context.request);
    const turnstile = await verifyTurnstileToken(body && body.turnstileToken, ip, env);
    if (!turnstile.ok) {
        return jsonResponse({ ok: false, error: turnstile.error }, 400);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const ipHash = await sha256Hex(`${ip}|${env.AUTH_JWT_SECRET}`);

    try {
        // 1. 检查邮箱是否已被注册
        const existingUser = await db
            .prepare('SELECT id FROM users WHERE email = ?')
            .bind(email)
            .first();
        if (existingUser) {
            return jsonResponse({ ok: false, error: '该邮箱已被注册，请直接登录。' }, 409);
        }

        // 2. 同邮箱 60 秒冷却检查
        const latestCode = await db
            .prepare(
                "SELECT created_at_ts FROM email_codes WHERE email = ? AND purpose = 'register' ORDER BY id DESC LIMIT 1"
            )
            .bind(email)
            .first();
        if (latestCode && nowSec - Number(latestCode.created_at_ts || 0) < CODE_COOLDOWN_SECONDS) {
            const waitLeft = CODE_COOLDOWN_SECONDS - (nowSec - Number(latestCode.created_at_ts || 0));
            return jsonResponse(
                { ok: false, error: `发送过于频繁，请 ${waitLeft} 秒后再试。`, retryAfter: waitLeft },
                429
            );
        }

        // 3. 同邮箱 24 小时发送上限检查
        const emailDaily = await db
            .prepare(
                "SELECT COUNT(*) AS cnt FROM email_codes WHERE email = ? AND purpose = 'register' AND created_at_ts >= ?"
            )
            .bind(email, nowSec - 86400)
            .first();
        if (Number((emailDaily && emailDaily.cnt) || 0) >= CODE_EMAIL_DAILY_LIMIT) {
            return jsonResponse(
                { ok: false, error: '该邮箱今日获取验证码次数已达上限，请明天再试。' },
                429
            );
        }

        // 4. 同 IP 每小时发送上限检查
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

        // 5. 生成 6 位验证码并入库（使旧未用验证码失效）
        const code = generateSixDigitCode();
        const codeHash = await sha256Hex(`${email}|register|${code}|${env.AUTH_JWT_SECRET}`);
        const expiresAt = nowSec + CODE_TTL_SECONDS;

        await db
            .prepare("UPDATE email_codes SET used = 1 WHERE email = ? AND purpose = 'register' AND used = 0")
            .bind(email)
            .run();

        const inserted = await db
            .prepare(
                "INSERT INTO email_codes (email, purpose, code_hash, ip_hash, attempts, expires_at, used, created_at_ts) VALUES (?, 'register', ?, ?, 0, ?, 0, ?)"
            )
            .bind(email, codeHash, ipHash, expiresAt, nowSec)
            .run();
        const codeRowId = inserted && inserted.meta ? inserted.meta.last_row_id : null;

        // 6. 调用 Resend API 发送邮件
        const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${String(env.RESEND_API_KEY).trim()}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: String(env.RESEND_FROM).trim(),
                to: [email],
                subject: '【马列毛主义学习站】您的注册验证码：' + code,
                html: buildVerificationEmailHtml(code),
                text: `您好！您正在注册「马列毛主义学习站」，邮箱验证码为：${code}（10 分钟内有效）。如非本人操作请忽略。`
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
            message: '验证码已发送至您的邮箱，10 分钟内有效（若未收到请检查垃圾箱）。',
            cooldown: CODE_COOLDOWN_SECONDS
        });
    } catch (err) {
        return jsonResponse({ ok: false, error: '发送验证码时发生服务异常，请稍后重试。' }, 500);
    }
}
