/* =====================================================================
   马列毛主义学习站 · BYOK AI 学习助手（Beta v3 独立模块）
   纯浏览器直连国内外主流与自定义 AI 接口，0 消耗站长额度。
   ===================================================================== */
(function () {
    'use strict';

    if (window.__MLMZY_AI_INIT__) return;
    window.__MLMZY_AI_INIT__ = true;

    var STORAGE_CFG = 'mlmzy-ai-config-v1';
    var STORAGE_SESSIONS = 'mlmzy-ai-sessions-v1';
    var STORAGE_STATS = 'mlmzy-ai-stats-v1';
    var STORAGE_UI = 'mlmzy-ai-ui-v1';
    var STORAGE_BALL = 'mlmzy-ai-ball-v1';
    var ICON_BASE = '/icons/AI/';

    var PRESETS = {
        deepseek: {
            group: '国内常用',
            name: 'DeepSeek（深度求索）',
            shortName: 'DeepSeek',
            icon: 'deepseek.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://api.deepseek.com/v1',
            models: ['deepseek-flash', 'deepseek-v4-pro', 'deepseek-chat', 'deepseek-reasoner'],
            defaultModel: 'deepseek-flash',
            guide: '',
            keyUrl: 'https://platform.deepseek.com/api_keys'
        },
        siliconflow: {
            group: '国内常用',
            name: '硅基流动',
            shortName: '硅基流动',
            icon: 'siliconflow.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://api.siliconflow.cn/v1',
            models: ['deepseek-ai/DeepSeek-V4.1-Flash-1214', 'deepseek-ai/DeepSeek-V4-Pro', 'Qwen/Qwen3.8-Flash', 'Qwen/Qwen3.8-Max', 'zai-org/GLM-5.3-Flash'],
            defaultModel: 'deepseek-ai/DeepSeek-V4.1-Flash-1214',
            guide: '',
            keyUrl: 'https://cloud.siliconflow.cn/account/ak'
        },
        zhipu: {
            group: '国内常用',
            name: '智谱 GLM',
            shortName: '智谱 GLM',
            icon: 'zhipu.svg',
            apiType: 'openai',
            supportsStreamUsage: false,
            baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
            models: ['glm-5.3-flash', 'glm-5.3', 'glm-5.2', 'glm-4.7-flash'],
            defaultModel: 'glm-5.3-flash',
            guide: '',
            keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys'
        },
        qwen: {
            group: '国内常用',
            name: '通义千问（阿里云百炼）',
            shortName: '通义千问',
            icon: 'qwen.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            models: ['qwen3.8-flash', 'qwen4-max', 'qwen3.8-max', 'qwen3.7-plus'],
            defaultModel: 'qwen3.8-flash',
            guide: '',
            keyUrl: 'https://bailian.console.aliyun.com/'
        },
        kimi: {
            group: '国内常用',
            name: 'Kimi（月之暗面）',
            shortName: 'Kimi',
            icon: 'kimi.svg',
            apiType: 'openai',
            supportsStreamUsage: false,
            baseUrl: 'https://api.moonshot.cn/v1',
            models: ['Kimi-K3.1-Pro', 'kimi-k2-turbo-preview', 'moonshot-v1-auto'],
            defaultModel: 'Kimi-K3.1-Pro',
            guide: '',
            keyUrl: 'https://platform.moonshot.cn/console/api-keys'
        },
        openai: {
            group: '国际主流',
            name: 'OpenAI（ChatGPT）',
            shortName: 'OpenAI',
            icon: 'openai.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://api.openai.com/v1',
            models: ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra'],
            defaultModel: 'gpt-6-luna',
            guide: '',
            keyUrl: 'https://platform.openai.com/api-keys'
        },
        gemini: {
            group: '国际主流',
            name: 'Google Gemini',
            shortName: 'Gemini',
            icon: 'gemini.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
            models: ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-3.5-flash-lite'],
            defaultModel: 'gemini-3.8-flash',
            guide: '',
            keyUrl: 'https://aistudio.google.com/app/apikey'
        },
        claude: {
            group: '国际主流',
            name: 'Anthropic Claude',
            shortName: 'Claude',
            icon: 'claude.svg',
            apiType: 'anthropic',
            supportsStreamUsage: true,
            baseUrl: 'https://api.anthropic.com/v1',
            models: ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5', 'claude-fable-5-2'],
            defaultModel: 'claude-sonnet-5-6',
            guide: '',
            keyUrl: 'https://console.anthropic.com/settings/keys'
        },
        grok: {
            group: '国际主流',
            name: 'xAI（Grok）',
            shortName: 'Grok',
            icon: 'grok.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://api.x.ai/v1',
            models: ['grok-4.6', 'grok-4.7', 'grok-4.3', 'grok-4.20'],
            defaultModel: 'grok-4.6',
            guide: '',
            keyUrl: 'https://console.x.ai/'
        },
        openrouter: {
            group: '国际主流',
            name: 'OpenRouter',
            shortName: 'OpenRouter',
            icon: 'openrouter.svg',
            apiType: 'openai',
            supportsStreamUsage: true,
            baseUrl: 'https://openrouter.ai/api/v1',
            models: ['deepseek/deepseek-v4.1-flash-1214', 'google/gemini-4-neon', 'openai/gpt-6-luna', 'anthropic/claude-sonnet-5.6'],
            defaultModel: 'deepseek/deepseek-v4.1-flash-1214',
            guide: '',
            keyUrl: 'https://openrouter.ai/keys'
        },
        custom: {
            group: '其他',
            name: '自定义 OpenAI 兼容接口',
            shortName: '自定义',
            icon: 'custom.svg',
            apiType: 'openai',
            supportsStreamUsage: false,
            baseUrl: '',
            models: [],
            defaultModel: '',
            guide: '兼容 /chat/completions 且允许浏览器跨域访问的接口。',
            keyUrl: ''
        }
    };

    var DEFAULT_SYSTEM_PROMPT =
        '你是「马列毛主义学习站（www.mlmzy.org）」的公益理论学习助手。请遵循以下原则：\n' +
        '1. 严谨准确、通俗清晰地解答马克思主义、列宁主义、毛泽东思想及国际共运史相关概念与原著问题，注重辩证唯物主义与历史唯物主义方法，尽量结合原著出处与历史背景。\n' +
        '2. 当用户询问网站内某类书籍、文章、资料或入口在哪里时，请优先参考下方站内导览，使用标准 Markdown 相对链接直接指引用户：\n' +
        '   - 首页与今日案头：[/](/)\n' +
        '   - 理论文章与分类阅读：[文章栏目](/article/)、[文章搜索](/article/search)\n' +
        '   - 六大分类文库：[马列毛经典文库](/library/)（含马恩列斯毛单行本与全集）、[历史书籍文库](/library/historical/)、[文学类文库](/library/literature/)、[非汉语文库](/library/non-zh/)、[其他文库](/library/other/)、[毛泽东的故事专题文库](/library/mao-story/)\n' +
        '   - 入门学习：[从“0”学习马列毛主义](/tutorial/from-zero/)\n' +
        '   - 重点专题：[马列毛主义基本纲要](/topics/outline/)、[国际共产主义运动编年史](/topics/international/)、[纪念毛泽东逝世50周年](/topics/mao-50/)\n' +
        '   - 革命文艺：[革命文艺总览](/revolutionary-art/)（含革命歌曲、革命美术、电影、舞蹈）\n' +
        '   - 多媒体与扩展资源：[网站与多媒体资源](/resources/websites/)、[视频课程](/resources/video/)、[宪法与法律参考](/resources/law/)、[数据库](/resources/database/)\n' +
        '   - 全站检索与网站地图：[导航检索](/navigation/)\n' +
        '   - 社区互动与联系：[公告](/announcement/)、[投稿](/contribute/)、[调查问卷/投票/名称征集](/feedback/)、[关于本站](/about/)\n' +
        '3. 回答简洁有条理，默认使用简体中文（除非用户要求其他语言）。';

    /* ===== 工具函数 ===== */
    function readJson(key, fallback) {
        try {
            var raw = window.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJson(key, val) {
        try {
            window.localStorage.setItem(key, JSON.stringify(val));
        } catch (e) {}
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatNum(n) {
        return Math.max(0, Math.round(Number(n) || 0)).toLocaleString('zh-CN');
    }

    function formatTime(ts, withDate) {
        if (!ts) return '';
        var d = new Date(ts);
        var hh = String(d.getHours()).padStart(2, '0');
        var mm = String(d.getMinutes()).padStart(2, '0');
        if (!withDate) return hh + ':' + mm;
        return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + hh + ':' + mm;
    }

    /* 若部分中转/平台未返回 usage，按中英文字符比例做贴近实际的 Token 估算 */
    function estimateTokens(text) {
        var s = String(text || '');
        if (!s) return 0;
        var cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
        var other = s.length - cjk;
        return Math.max(1, Math.ceil(cjk * 0.75 + other / 3.8));
    }

    function isSafeHref(href) {
        var s = String(href || '').trim();
        return s.indexOf('/') === 0 || s.indexOf('https://') === 0 || s.indexOf('http://') === 0;
    }

    function renderInlineMd(text) {
        var s = escapeHtml(text);
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
            if (!isSafeHref(url)) return label;
            var ext = url.indexOf('http') === 0 ? ' target="_blank" rel="noopener noreferrer"' : '';
            return '<a href="' + url + '"' + ext + '>' + label + '</a>';
        });
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        return s;
    }

    /* ===== 按需懒加载离线 markdown-it 与 KaTeX（完整支持表格、数学公式、嵌套序号等） ===== */
    var mdEngine = null;
    var richMdLoadStarted = false;
    var richMdPendingRerender = false;

    function getMdEngine() {
        if (mdEngine) return mdEngine;
        if (typeof window.markdownit === 'function') {
            mdEngine = window.markdownit({
                html: false,
                linkify: true,
                typographer: false,
                breaks: true
            });
            var defLinkOpen = mdEngine.renderer.rules.link_open || function (tokens, idx, options, env, self) {
                return self.renderToken(tokens, idx, options);
            };
            mdEngine.renderer.rules.link_open = function (tokens, idx, options, env, self) {
                var href = tokens[idx].attrGet('href') || '';
                if (!isSafeHref(href)) {
                    tokens[idx].attrSet('href', '#');
                } else if (href.indexOf('http') === 0) {
                    tokens[idx].attrSet('target', '_blank');
                    tokens[idx].attrSet('rel', 'noopener noreferrer');
                }
                return defLinkOpen(tokens, idx, options, env, self);
            };
            mdEngine.renderer.rules.table_open = function () {
                return '<div class="ai-table-wrap"><table>';
            };
            mdEngine.renderer.rules.table_close = function () {
                return '</table></div>';
            };
        }
        return mdEngine;
    }

    function ensureRichMdLibs() {
        if (richMdLoadStarted) return;
        richMdLoadStarted = true;
        var head = document.head || document.documentElement;

        if (!document.querySelector('link[href*="/components/katex/katex.min.css"]')) {
            var lk = document.createElement('link');
            lk.rel = 'stylesheet';
            lk.href = '/components/katex/katex.min.css';
            head.appendChild(lk);
        }

        function onLibReady() {
            if (richMdPendingRerender && typeof renderMessages === 'function') {
                richMdPendingRerender = false;
                try { renderMessages(); } catch (e) {}
            }
        }

        if (typeof window.markdownit !== 'function' && !document.querySelector('script[src*="/components/markdown-it/markdown-it.min.js"]')) {
            var s1 = document.createElement('script');
            s1.src = '/components/markdown-it/markdown-it.min.js';
            s1.async = true;
            s1.onload = onLibReady;
            head.appendChild(s1);
        }

        if (!window.katex && !document.querySelector('script[src*="/components/katex/katex.min.js"]')) {
            var s2 = document.createElement('script');
            s2.src = '/components/katex/katex.min.js';
            s2.async = true;
            s2.onload = onLibReady;
            head.appendChild(s2);
        }
    }

    function renderLatexExpr(expr, displayMode) {
        if (window.katex && typeof window.katex.renderToString === 'function') {
            try {
                return window.katex.renderToString(String(expr || '').trim(), {
                    displayMode: Boolean(displayMode),
                    throwOnError: false,
                    strict: false
                });
            } catch (e) {}
        }
        richMdPendingRerender = true;
        return displayMode
            ? '<pre class="ai-math-fallback"><code>' + escapeHtml(expr) + '</code></pre>'
            : '<code class="ai-math-fallback">' + escapeHtml(expr) + '</code>';
    }

    function renderMarkdown(md) {
        ensureRichMdLibs();
        var raw = String(md || '').replace(/\r\n/g, '\n');

        var engine = getMdEngine();
        if (engine) {
            /* 1. 先保护代码块与行内代码，避免代码中的 $ 符号被误识别为数学公式 */
            var codeSlots = [];
            var protectedText = raw.replace(/```[\s\S]*?```|`[^`\n]+`/g, function (m) {
                var idx = codeSlots.length;
                codeSlots.push(m);
                return 'MLMZYCODEPLACEHOLDER' + idx + 'END';
            });

            /* 2. 提取块级公式（$$...$$ / \[...\]）与行内公式（$...$ / \(...\)） */
            var mathSlots = [];
            function pushMath(expr, displayMode) {
                var idx = mathSlots.length;
                mathSlots.push({ expr: expr, displayMode: displayMode });
                return displayMode
                    ? '\n\nMLMZYMATHBLOCK' + idx + 'END\n\n'
                    : 'MLMZYMATHINLINE' + idx + 'END';
            }

            protectedText = protectedText.replace(/\$\$([\s\S]+?)\$\$/g, function (_, expr) {
                return pushMath(expr, true);
            });
            protectedText = protectedText.replace(/\\\[([\s\S]+?)\\\]/g, function (_, expr) {
                return pushMath(expr, true);
            });
            protectedText = protectedText.replace(/\\\((.+?)\\\)/g, function (_, expr) {
                return pushMath(expr, false);
            });
            protectedText = protectedText.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, function (full, pre, expr) {
                return pre + pushMath(expr, false);
            });

            /* 3. 还原代码块并交由 markdown-it 渲染完整 Markdown（含表格、多级序号、引用等） */
            protectedText = protectedText.replace(/MLMZYCODEPLACEHOLDER(\d+)END/g, function (_, idx) {
                return codeSlots[Number(idx)] || '';
            });

            var html = engine.render(protectedText);

            /* 4. 回填 KaTeX 渲染后的公式 */
            html = html.replace(/<p>MLMZYMATHBLOCK(\d+)END<\/p>/g, function (_, idx) {
                var item = mathSlots[Number(idx)];
                return item ? renderLatexExpr(item.expr, true) : '';
            });
            html = html.replace(/MLMZYMATHBLOCK(\d+)END/g, function (_, idx) {
                var item = mathSlots[Number(idx)];
                return item ? renderLatexExpr(item.expr, true) : '';
            });
            html = html.replace(/MLMZYMATHINLINE(\d+)END/g, function (_, idx) {
                var item = mathSlots[Number(idx)];
                return item ? renderLatexExpr(item.expr, false) : '';
            });
            return html;
        }

        /* 兜底：若 markdown-it 尚未加载完成，先使用内置轻量渲染并等库就绪后自动重绘 */
        richMdPendingRerender = true;
        var codeBlocks = [];
        raw = raw.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, function (_, lang, code) {
            var idx = codeBlocks.length;
            codeBlocks.push('<pre><code>' + escapeHtml(code.replace(/\n$/, '')) + '</code></pre>');
            return '@@CODEBLOCK_' + idx + '@@';
        });

        var lines = raw.split('\n');
        var out = [];
        var inUl = false;
        var inOl = false;
        var para = [];

        function flushPara() {
            if (!para.length) return;
            out.push('<p>' + para.map(renderInlineMd).join('<br>') + '</p>');
            para = [];
        }
        function closeLists() {
            if (inUl) { out.push('</ul>'); inUl = false; }
            if (inOl) { out.push('</ol>'); inOl = false; }
        }

        for (var i = 0; i < lines.length; i++) {
            var trim = lines[i].trim();
            if (!trim) { flushPara(); closeLists(); continue; }

            var cbMatch = trim.match(/^@@CODEBLOCK_(\d+)@@$/);
            if (cbMatch) {
                flushPara(); closeLists();
                out.push(codeBlocks[Number(cbMatch[1])] || '');
                continue;
            }

            var hMatch = trim.match(/^(#{1,4})\s+(.+)$/);
            if (hMatch) {
                flushPara(); closeLists();
                var lvl = Math.min(4, Math.max(2, hMatch[1].length));
                out.push('<h' + lvl + '>' + renderInlineMd(hMatch[2]) + '</h' + lvl + '>');
                continue;
            }

            if (trim.indexOf('> ') === 0) {
                flushPara(); closeLists();
                out.push('<blockquote>' + renderInlineMd(trim.slice(2)) + '</blockquote>');
                continue;
            }

            var ulMatch = trim.match(/^[-*•]\s+(.+)$/);
            if (ulMatch) {
                flushPara();
                if (inOl) { out.push('</ol>'); inOl = false; }
                if (!inUl) { out.push('<ul>'); inUl = true; }
                out.push('<li>' + renderInlineMd(ulMatch[1]) + '</li>');
                continue;
            }

            var olMatch = trim.match(/^\d+\.\s+(.+)$/);
            if (olMatch) {
                flushPara();
                if (inUl) { out.push('</ul>'); inUl = false; }
                if (!inOl) { out.push('<ol>'); inOl = true; }
                out.push('<li>' + renderInlineMd(olMatch[1]) + '</li>');
                continue;
            }

            closeLists();
            para.push(trim);
        }

        flushPara();
        closeLists();
        return out.join('');
    }

    function extractPageContext() {
        var title = document.title || '';
        var path = window.location.pathname || '/';
        var root =
            document.querySelector('.article-body') ||
            document.querySelector('main') ||
            document.querySelector('.library-container') ||
            document.body;
        var text = root ? (root.innerText || root.textContent || '') : '';
        text = text.replace(/\s+/g, ' ').trim();
        if (text.length > 5500) {
            text = text.slice(0, 5500) + '……（内容较长，已自动截取前段）';
        }
        return '【当前页面标题】' + title + '\n【当前路径】' + path + '\n【页面主要文字】\n' + text;
    }

    function copyTextFallback(text, onOk, onErr) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(onOk, function () {
                try {
                    var ta = document.createElement('textarea');
                    ta.value = text;
                    ta.style.cssText = 'position:fixed;opacity:0;left:-9999px;';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    ta.remove();
                    onOk();
                } catch (e) { if (onErr) onErr(); }
            });
            return;
        }
        try {
            var ta2 = document.createElement('textarea');
            ta2.value = text;
            ta2.style.cssText = 'position:fixed;opacity:0;left:-9999px;';
            document.body.appendChild(ta2);
            ta2.select();
            document.execCommand('copy');
            ta2.remove();
            onOk();
        } catch (e2) { if (onErr) onErr(); }
    }

    /* ===== 状态管理 ===== */
    var defaultCfg = {
        preset: 'deepseek',
        baseUrl: PRESETS.deepseek.baseUrl,
        apiKey: '',
        presetKeys: {},
        presetModels: {},
        model: PRESETS.deepseek.defaultModel,
        contextTurns: 5, // 默认 5 轮，支持 3～10 轮
        selectionAsk: false,
        attachPage: false,
        ballStyle: 'icon',
        systemPrompt: ''
    };
    var cfg = Object.assign({}, defaultCfg, readJson(STORAGE_CFG, {}));
    if (!cfg.presetKeys || typeof cfg.presetKeys !== 'object') cfg.presetKeys = {};
    if (!cfg.presetModels || typeof cfg.presetModels !== 'object') cfg.presetModels = {};
    if (cfg.apiKey && !cfg.presetKeys[cfg.preset]) {
        cfg.presetKeys[cfg.preset] = cfg.apiKey;
    } else if (!cfg.apiKey && cfg.presetKeys[cfg.preset]) {
        cfg.apiKey = cfg.presetKeys[cfg.preset];
    }
    var lastFormPreset = PRESETS[cfg.preset] ? cfg.preset : 'custom';
    cfg.contextTurns = Math.max(3, Math.min(10, parseInt(cfg.contextTurns, 10) || 5));

    var stats = Object.assign({
        totalTokens: 0,
        promptTokens: 0,
        completionTokens: 0,
        requests: 0
    }, readJson(STORAGE_STATS, {}));

    var ui = Object.assign({
        mode: 'drawer',
        side: 'right',
        drawerW: 420,
        floatX: null,
        floatY: null,
        floatW: 430,
        floatH: 620
    }, readJson(STORAGE_UI, {}));

    var ballPos = Object.assign({
        side: 'right',
        topRatio: 0.66
    }, readJson(STORAGE_BALL, {}));

    function makeEmptySession() {
        var now = Date.now();
        return {
            id: 's-' + now,
            title: '新对话',
            createdAt: now,
            updatedAt: now,
            totalTokens: 0,
            promptTokens: 0,
            completionTokens: 0,
            messages: []
        };
    }

    var sessions = readJson(STORAGE_SESSIONS, []);
    if (!Array.isArray(sessions) || !sessions.length) {
        sessions = [makeEmptySession()];
    }
    var activeSessionId = sessions[0].id;
    var activeView = 'chat';
    var isOpen = false;
    var panelOpenedAt = 0;
    var activeAbort = null;
    var cssReady = false;
    var cloudPushTimer = 0;
    var cloudSyncing = false;
    var cloudPulledUid = 0;
    var CLOUD_RETENTION_MS = 14 * 86400 * 1000;

    function getPreset(key) {
        return PRESETS[key] || PRESETS.custom;
    }

    function getActiveSession() {
        for (var i = 0; i < sessions.length; i++) {
            if (sessions[i].id === activeSessionId) return sessions[i];
        }
        activeSessionId = sessions[0].id;
        return sessions[0];
    }

    function isAuthLoggedIn() {
        return Boolean(window.MlmzyAuth && typeof window.MlmzyAuth.getUser === 'function' && window.MlmzyAuth.getUser());
    }

    function setCloudSyncHint(text) {
        var el = document.getElementById('aiCloudSyncHint');
        if (el) el.textContent = text;
    }

    var cloudChatsDirty = false;
    var AI_CLOUD_PUSH_DEBOUNCE_MS = 15000; // 15 秒合并防抖 + 离页兜底，减少 D1 写入额度消耗

    function scheduleCloudPush() {
        if (!isAuthLoggedIn()) return;
        cloudChatsDirty = true;
        if (cloudPushTimer) window.clearTimeout(cloudPushTimer);
        cloudPushTimer = window.setTimeout(function () {
            cloudPushTimer = 0;
            if (cloudChatsDirty) pushCloudChats(false);
        }, AI_CLOUD_PUSH_DEBOUNCE_MS);
    }

    function flushCloudChatsOnLeave() {
        if (!cloudChatsDirty || !isAiCloudSyncEnabled() || cloudSyncing) return;
        cloudChatsDirty = false;
        if (cloudPushTimer) {
            window.clearTimeout(cloudPushTimer);
            cloudPushTimer = 0;
        }
        var cutoff = Date.now() - CLOUD_RETENTION_MS;
        var payloadChats = sessions.filter(function (s) {
            return s && Array.isArray(s.messages) && s.messages.length > 0 && ((s.updatedAt || s.createdAt || 0) >= cutoff);
        });
        try {
            fetch('/api/auth/ai-chats', {
                method: 'PUT',
                credentials: 'same-origin',
                keepalive: true,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chats: payloadChats })
            }).catch(function () {});
        } catch (e) {}
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') flushCloudChatsOnLeave();
    });
    window.addEventListener('pagehide', flushCloudChatsOnLeave);

    function isAiCloudSyncEnabled() {
        if (!isAuthLoggedIn()) return false;
        if (window.MlmzyAuth && typeof window.MlmzyAuth.getSyncPrefs === 'function') {
            return window.MlmzyAuth.getSyncPrefs().aiChats !== false;
        }
        return true;
    }

    function pushCloudChats(manual) {
        if (!isAiCloudSyncEnabled() || cloudSyncing) return Promise.resolve();
        cloudChatsDirty = false;
        var cutoff = Date.now() - CLOUD_RETENTION_MS;
        var payloadChats = sessions.filter(function (s) {
            return s && Array.isArray(s.messages) && s.messages.length > 0 && ((s.updatedAt || s.createdAt || 0) >= cutoff);
        });
        cloudSyncing = true;
        if (manual) setCloudSyncHint('正在同步近 14 天对话至云端…');
        return fetch('/api/auth/ai-chats', {
            method: 'PUT',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chats: payloadChats })
        }).then(function (r) {
            return r.json().catch(function () { return null; });
        }).then(function (data) {
            if (data && data.ok) {
                setCloudSyncHint('已云同步近 14 天对话（' + data.count + ' 个会话，不上传 API Key）');
            }
        }).catch(function () {
            if (manual) setCloudSyncHint('云同步暂时不可用，已保存在本机浏览器。');
        }).finally(function () {
            cloudSyncing = false;
        });
    }

    function mergeSessionsFromCloud(cloudList) {
        if (!Array.isArray(cloudList) || !cloudList.length) return false;
        var map = Object.create(null);
        var changed = false;
        sessions.forEach(function (s) {
            if (s && s.id) map[s.id] = s;
        });
        cloudList.forEach(function (cs) {
            if (!cs || !cs.id || !Array.isArray(cs.messages) || !cs.messages.length) return;
            var local = map[cs.id];
            if (!local) {
                map[cs.id] = cs;
                changed = true;
            } else {
                var cUpd = Number(cs.updatedAt || 0);
                var lUpd = Number(local.updatedAt || 0);
                var cLen = cs.messages.length;
                var lLen = Array.isArray(local.messages) ? local.messages.length : 0;
                if (cUpd > lUpd || (cUpd === lUpd && cLen > lLen)) {
                    map[cs.id] = cs;
                    changed = true;
                }
            }
        });
        if (!changed) return false;
        var merged = Object.keys(map).map(function (k) { return map[k]; });
        merged.sort(function (a, b) { return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0); });
        var nonEmpty = merged.filter(function (s) { return s.messages && s.messages.length > 0; });
        sessions = nonEmpty.length ? nonEmpty.slice(0, 30) : [makeEmptySession()];
        if (!sessions.some(function (s) { return s.id === activeSessionId; })) {
            activeSessionId = sessions[0].id;
        }
        writeJson(STORAGE_SESSIONS, sessions);
        return true;
    }

    function pullCloudChats(manual) {
        if (!isAuthLoggedIn()) {
            setCloudSyncHint('本地对话记录（登录账号后自动云同步近 14 天记录，不上传 API Key）');
            return Promise.resolve();
        }
        if (!isAiCloudSyncEnabled()) {
            setCloudSyncHint('AI 对话云同步已在账号中心关闭（仅保存本机）');
            return Promise.resolve();
        }
        var u = window.MlmzyAuth.getUser();
        if (!manual && u && cloudPulledUid === u.id) return Promise.resolve();
        if (u) cloudPulledUid = u.id;
        if (manual) setCloudSyncHint('正在从云端拉取近 14 天对话…');
        return fetch('/api/auth/ai-chats', {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store'
        }).then(function (r) {
            return r.ok ? r.json() : null;
        }).then(function (data) {
            if (!data || !data.ok) return;
            var didMerge = mergeSessionsFromCloud(data.chats || []);
            if (didMerge) {
                renderHistoryList();
                renderMessages();
            }
            setCloudSyncHint('已云同步近 14 天对话（云端 ' + (data.chats ? data.chats.length : 0) + ' 个会话，不上传 API Key）');
            var cutoff = Date.now() - CLOUD_RETENTION_MS;
            var localRecent = sessions.filter(function (s) {
                return s && s.messages && s.messages.length > 0 && ((s.updatedAt || s.createdAt || 0) >= cutoff);
            });
            if (localRecent.length > (data.chats ? data.chats.length : 0)) {
                scheduleCloudPush();
            }
        }).catch(function () {
            if (manual) setCloudSyncHint('云端拉取失败，当前仅显示本机对话。');
        });
    }

    function saveSessions(skipCloudPush) {
        if (sessions.length > 30) sessions = sessions.slice(0, 30);
        writeJson(STORAGE_SESSIONS, sessions);
        if (!skipCloudPush) scheduleCloudPush();
    }

    function saveStats() { writeJson(STORAGE_STATS, stats); }
    function saveCfg() { writeJson(STORAGE_CFG, cfg); }
    function saveUi() { writeJson(STORAGE_UI, ui); }

    function isMobileViewport() {
        return window.matchMedia('(max-width: 768px)').matches;
    }

    function isMobileOrApp() {
        var ua = navigator.userAgent || '';
        return isMobileViewport() || /MLMZYApp\/|Android|iPhone|iPad|iPod/i.test(ua);
    }

    function getScrollbarWidth() {
        return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    }

    /* ===== 构建 DOM（初始 hidden，彻底消除 CSS 加载前闪现） ===== */
    var ballEl = document.createElement('button');
    ballEl.type = 'button';
    ballEl.className = 'mlmzy-ai-ball';
    ballEl.hidden = true;
    ballEl.setAttribute('aria-label', '打开 AI 学习助手（可拖动贴边）');
    ballEl.title = 'AI 学习助手（可拖动贴边）';

    var selPopEl = document.createElement('button');
    selPopEl.type = 'button';
    selPopEl.className = 'mlmzy-ai-sel-pop';
    selPopEl.hidden = true;
    selPopEl.textContent = '✦ 问 AI · 解释';

    var backdropEl = document.createElement('div');
    backdropEl.className = 'mlmzy-ai-backdrop';
    backdropEl.hidden = true;

    var panelEl = document.createElement('aside');
    panelEl.className = 'mlmzy-ai-panel';
    panelEl.hidden = true;
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-label', 'AI 学习助手');
    panelEl.setAttribute('aria-hidden', 'true');
    panelEl.innerHTML =
        '<header class="ai-head" id="aiPanelDragHead">' +
            '<div class="ai-head-brand">' +
                '<span class="ai-head-icon-wrap"><img class="ai-head-icon" id="aiHeadIcon" src="' + ICON_BASE + 'deepseek.svg" alt="" aria-hidden="true" /></span>' +
                '<span class="ai-head-title">理论学习助手</span>' +
            '</div>' +
            '<div class="ai-head-actions">' +
                '<button class="ai-icon-btn ai-desktop-layout-btn" type="button" id="aiBtnLayout" title="切换侧边抽屉 / 悬浮小窗">小窗</button>' +
                '<button class="ai-icon-btn ai-desktop-layout-btn" type="button" id="aiBtnSide" title="切换左侧 / 右侧贴边">左侧</button>' +
                '<button class="ai-icon-btn" type="button" id="aiBtnHistory" title="历史对话与用量">历史</button>' +
                '<button class="ai-icon-btn" type="button" id="aiBtnSettings" title="接口与偏好设置">设置</button>' +
                '<button class="ai-icon-btn" type="button" id="aiBtnClose" aria-label="关闭 AI 助手">✕</button>' +
            '</div>' +
        '</header>' +

        /* 对话视图 */
        '<section class="ai-view" id="aiViewChat">' +
            '<div class="ai-subbar">' +
                '<button class="ai-model-pill" type="button" id="aiModelPill" title="点击配置模型与 API Key">' +
                    '<span class="ai-model-pill-dot" id="aiModelDot"></span>' +
                    '<span class="ai-model-pill-name" id="aiModelName">未配置 API Key</span>' +
                '</button>' +
                '<div class="ai-subbar-btns">' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnNewChat">+ 新对话</button>' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnExport" title="导出当前对话为 Markdown">导出</button>' +
                '</div>' +
            '</div>' +
            '<div class="ai-quick-bar">' +
                '<div class="ai-quick-chips">' +
                    '<button class="ai-chip" type="button" data-ai-quick="summarize">总结本页</button>' +
                    '<button class="ai-chip" type="button" data-ai-quick="explain">解读观点</button>' +
                    '<button class="ai-chip" type="button" data-ai-quick="find">找站内资源</button>' +
                '</div>' +
                '<span class="ai-session-usage-badge" id="aiSessionUsageBadge" title="当前对话已消耗 Tokens">0 tokens</span>' +
            '</div>' +
            '<div class="ai-messages" id="aiMessages"></div>' +
            '<form class="ai-composer" id="aiComposer">' +
                '<textarea class="ai-input" id="aiInput" rows="2" placeholder="输入理论问题，或问「哪里找某本书」…（Enter 发送，Shift+Enter 换行）"></textarea>' +
                '<div class="ai-composer-foot">' +
                    '<label class="ai-ctx-toggle"><input type="checkbox" id="aiAttachPage" />附带当前页内容</label>' +
                    '<button class="ai-send-btn" type="submit" id="aiSendBtn">发送</button>' +
                '</div>' +
            '</form>' +
        '</section>' +

        /* 历史与用量视图 */
        '<section class="ai-view" id="aiViewHistory" hidden>' +
            '<div class="ai-subbar">' +
                '<span>对话历史与 Token 统计</span>' +
                '<div class="ai-subbar-btns">' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnSyncNow" hidden>立即同步</button>' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnClearAll">清空历史</button>' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnBackFromHistory">返回</button>' +
                '</div>' +
            '</div>' +
            '<div class="ai-scroll-pane">' +
                '<p class="ai-help" id="aiCloudSyncHint" style="margin:0 0 10px;">本地对话记录（登录账号后自动云同步近 14 天记录，不上传 API Key）</p>' +
                '<div class="ai-stats-card">' +
                    '<div class="ai-stats-head">' +
                        '<span>累计 Token 用量</span>' +
                        '<button class="ai-mini-btn" type="button" id="aiBtnResetStats">清零统计</button>' +
                    '</div>' +
                    '<div class="ai-stats-nums" id="aiGlobalStatsText">累计 0 tokens</div>' +
                '</div>' +
                '<div id="aiHistoryList" style="display:flex;flex-direction:column;gap:10px;"></div>' +
            '</div>' +
        '</section>' +

        /* 手机/软件端兼容导出视图 */
        '<section class="ai-view" id="aiViewExport" hidden>' +
            '<div class="ai-subbar">' +
                '<span>导出对话（Markdown）</span>' +
                '<div class="ai-subbar-btns">' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnBackFromExport">返回对话</button>' +
                '</div>' +
            '</div>' +
            '<div class="ai-scroll-pane">' +
                '<p class="ai-help">在手机浏览器或安卓软件端，建议直接点击「一键复制」或「系统分享」保存笔记。</p>' +
                '<div class="ai-btn-row">' +
                    '<button class="ai-btn is-primary" type="button" id="aiExportCopyBtn">一键复制全部</button>' +
                    '<button class="ai-btn" type="button" id="aiExportShareBtn" hidden>系统分享</button>' +
                    '<button class="ai-btn" type="button" id="aiExportDownloadBtn">下载 .md 文件</button>' +
                '</div>' +
                '<div class="ai-status-msg" id="aiExportStatus" hidden></div>' +
                '<textarea class="ai-export-textarea" id="aiExportText" readonly></textarea>' +
            '</div>' +
        '</section>' +

        /* 设置视图 */
        '<section class="ai-view" id="aiViewSettings" hidden>' +
            '<div class="ai-subbar">' +
                '<span>模型接口与偏好设置</span>' +
                '<div class="ai-subbar-btns">' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnBackFromSettings">返回对话</button>' +
                '</div>' +
            '</div>' +
            '<div class="ai-scroll-pane">' +
                '<div class="ai-field">' +
                    '<label for="aiPresetSelect">AI 平台（国内外主流预设）</label>' +
                    '<div class="ai-preset-row">' +
                        '<span class="ai-preset-icon-wrap"><img class="ai-preset-icon-preview" id="aiPresetIconPreview" src="' + ICON_BASE + 'deepseek.svg" alt="" aria-hidden="true" /></span>' +
                        '<select id="aiPresetSelect">' +
                            '<optgroup label="国内常用">' +
                                '<option value="deepseek">DeepSeek</option>' +
                                '<option value="siliconflow">硅基流动</option>' +
                                '<option value="zhipu">智谱 GLM</option>' +
                                '<option value="qwen">通义千问（阿里云百炼）</option>' +
                                '<option value="kimi">Kimi（月之暗面）</option>' +
                            '</optgroup>' +
                            '<optgroup label="国际主流">' +
                                '<option value="openai">OpenAI（ChatGPT）</option>' +
                                '<option value="gemini">Google Gemini</option>' +
                                '<option value="claude">Anthropic Claude</option>' +
                                '<option value="grok">xAI（Grok）</option>' +
                                '<option value="openrouter">OpenRouter</option>' +
                            '</optgroup>' +
                            '<optgroup label="其他">' +
                                '<option value="custom">自定义 OpenAI 兼容接口</option>' +
                            '</optgroup>' +
                        '</select>' +
                    '</div>' +
                    '<p class="ai-help" id="aiPresetGuide"></p>' +
                '</div>' +
                '<div class="ai-field">' +
                    '<label for="aiApiKeyInput">API Key（仅存本机浏览器，不上传本站）</label>' +
                    '<div class="ai-key-row">' +
                        '<input type="password" id="aiApiKeyInput" autocomplete="off" placeholder="sk-..." />' +
                        '<button class="ai-btn" type="button" id="aiToggleKeyVis">显示</button>' +
                    '</div>' +
                '</div>' +
                '<div class="ai-field" id="aiBaseUrlField">' +
                    '<label for="aiBaseUrlInput">接口地址（Base URL）</label>' +
                    '<input type="url" id="aiBaseUrlInput" placeholder="https://api.deepseek.com/v1" />' +
                '</div>' +
                '<div class="ai-field">' +
                    '<label for="aiModelInput">模型名称（可点下方快捷切换或手填）</label>' +
                    '<input type="text" id="aiModelInput" autocomplete="off" placeholder="例如 deepseek-flash" />' +
                    '<div class="ai-model-chips" id="aiModelChips"></div>' +
                '</div>' +
                '<div class="ai-btn-row">' +
                    '<button class="ai-btn is-primary" type="button" id="aiSaveCfgBtn">保存设置</button>' +
                    '<button class="ai-btn" type="button" id="aiTestConnBtn">测试连接</button>' +
                '</div>' +
                '<div class="ai-status-msg" id="aiTestStatus" hidden></div>' +
                '<div class="ai-field">' +
                    '<div class="ai-range-head">' +
                        '<label for="aiContextTurns">记忆上下文轮数（3～10 轮）</label>' +
                        '<span class="ai-range-val" id="aiContextTurnsVal">5 轮</span>' +
                    '</div>' +
                    '<input class="ai-range-input" type="range" id="aiContextTurns" min="3" max="10" step="1" value="5" />' +
                    '<p class="ai-help">轮数越大连续记忆越长，但每次请求消耗的输入 Token 也会相应增加。</p>' +
                '</div>' +
                '<div class="ai-field">' +
                    '<label for="aiBallStyleSelect">贴边悬浮球图标样式</label>' +
                    '<select id="aiBallStyleSelect">' +
                        '<option value="icon">显示当前模型图标（如 DeepSeek 鲸鱼）</option>' +
                        '<option value="text">显示「AI」文字</option>' +
                    '</select>' +
                '</div>' +
                '<label class="ai-switch-row">' +
                    '<span>划词快捷解释（选中网页文字浮出“问 AI”）</span>' +
                    '<input type="checkbox" id="aiSelSwitch" />' +
                '</label>' +
                '<div class="ai-field">' +
                    '<label for="aiSysPromptInput">高级：自定义系统提示词（留空使用默认马列毛学习助手提示词）</label>' +
                    '<textarea id="aiSysPromptInput" rows="4" placeholder="留空即使用内置严谨通俗的马列毛理论学习助手与全站导览提示词…"></textarea>' +
                    '<div class="ai-btn-row">' +
                        '<button class="ai-btn" type="button" id="aiResetPromptBtn">恢复默认提示词</button>' +
                    '</div>' +
                '</div>' +
            '</div>' +
        '</section>' +
        '<div class="ai-drawer-resize-handle" id="aiDrawerResizeHandle" title="拖动调节侧边栏宽度" aria-hidden="true"></div>' +
        '<div class="ai-resize-handle" id="aiResizeHandle" title="拖动调节小窗大小" aria-hidden="true"></div>';

    function $(id) { return panelEl.querySelector('#' + id); }

    /* ===== 圆球外观与贴边定位（避开滚动条） ===== */
    function renderBallAppearance() {
        var p = getPreset(cfg.preset);
        var headIcon = $('aiHeadIcon');
        if (headIcon) headIcon.src = ICON_BASE + p.icon;
        if (cfg.ballStyle === 'text') {
            ballEl.classList.remove('is-icon-mode');
            ballEl.classList.add('is-text-mode');
            ballEl.textContent = 'AI';
        } else {
            ballEl.classList.remove('is-text-mode');
            ballEl.classList.add('is-icon-mode');
            ballEl.innerHTML = '<img class="mlmzy-ai-ball-img" src="' + ICON_BASE + p.icon + '" alt="AI" draggable="false" />';
        }
    }

    function applyBallPosition() {
        var topPx = Math.round(Math.max(64, Math.min(window.innerHeight - 68, window.innerHeight * ballPos.topRatio)));
        ballEl.style.top = topPx + 'px';
        ballEl.classList.remove('dock-left', 'dock-right');
        if (ballPos.side === 'left') {
            ballEl.classList.add('dock-left');
            ballEl.style.left = '0px';
            ballEl.style.right = 'auto';
        } else {
            /* 使用 right: 0 锚定到视口内容区右边界，自动紧贴滚动条内侧，切页异步增高出现滚动条时绝不藏进滚动条后方 */
            ballEl.classList.add('dock-right');
            ballEl.style.left = 'auto';
            ballEl.style.right = '0px';
        }
    }

    /* ===== 触屏 + 鼠标双轨圆球拖动与点击（拖动松手绝不误触打开窗口） ===== */
    (function bindBallInteraction() {
        var dragging = false;
        var moved = false;
        var startX = 0, startY = 0, origL = 0, origT = 0;
        var threshold = 6;
        var suppressClickUntil = 0;

        function startMove(clientX, clientY, isTouch) {
            dragging = true;
            moved = false;
            threshold = isTouch ? 12 : 5;
            startX = clientX;
            startY = clientY;
            var rect = ballEl.getBoundingClientRect();
            origL = rect.left;
            origT = rect.top;
        }

        function updateMove(clientX, clientY) {
            if (!dragging) return false;
            var dx = clientX - startX;
            var dy = clientY - startY;
            if (!moved && (Math.abs(dx) > threshold || Math.abs(dy) > threshold)) {
                moved = true;
                ballEl.classList.add('is-dragging');
                ballEl.classList.remove('dock-left', 'dock-right');
                ballEl.style.right = 'auto';
            }
            if (!moved) return false;
            var clientW = document.documentElement.clientWidth || Math.max(1, window.innerWidth - getScrollbarWidth());
            var nextL = Math.max(0, Math.min(clientW - 48, origL + dx));
            var nextT = Math.max(54, Math.min(window.innerHeight - 54, origT + dy));
            ballEl.style.left = Math.round(nextL) + 'px';
            ballEl.style.top = Math.round(nextT) + 'px';
            return true;
        }

        function endMove(e, isTouch) {
            if (!dragging) return;
            dragging = false;
            suppressClickUntil = Date.now() + 450;
            if (!moved) {
                ballEl.classList.remove('is-dragging');
                /* 触屏轻点必须阻止延迟触发的合成 click，防止穿透落到刚弹出的遮罩层上瞬间把窗口关掉 */
                if (isTouch && e && e.cancelable) {
                    try { e.preventDefault(); } catch (err) {}
                }
                applyBallPosition();
                setOpen(!isOpen);
                return;
            }
            var rect = ballEl.getBoundingClientRect();
            var clientW = document.documentElement.clientWidth || Math.max(1, window.innerWidth - getScrollbarWidth());
            ballPos.side = (rect.left + rect.width / 2) < (clientW / 2) ? 'left' : 'right';
            ballPos.topRatio = Math.max(0.08, Math.min(0.88, rect.top / Math.max(1, window.innerHeight)));
            writeJson(STORAGE_BALL, ballPos);
            if (ballPos.side === 'right') {
                var curRight = Math.max(0, clientW - rect.right);
                ballEl.style.left = 'auto';
                ballEl.style.right = Math.round(curRight) + 'px';
                void ballEl.offsetWidth;
            }
            ballEl.classList.remove('is-dragging');
            applyBallPosition();
        }

        ballEl.addEventListener('touchstart', function (e) {
            if (!e.touches || e.touches.length !== 1) return;
            startMove(e.touches[0].clientX, e.touches[0].clientY, true);
        }, { passive: true });

        ballEl.addEventListener('touchmove', function (e) {
            if (!dragging || !e.touches || !e.touches.length) return;
            var didMove = updateMove(e.touches[0].clientX, e.touches[0].clientY);
            if (didMove) e.preventDefault();
        }, { passive: false });

        ballEl.addEventListener('touchend', function (e) { endMove(e, true); }, { passive: false });
        ballEl.addEventListener('touchcancel', function (e) { endMove(e, true); }, { passive: true });

        ballEl.addEventListener('mousedown', function (e) {
            if (e.button !== 0 || Date.now() < suppressClickUntil) return;
            startMove(e.clientX, e.clientY, false);
        });

        window.addEventListener('mousemove', function (e) {
            if (!dragging) return;
            updateMove(e.clientX, e.clientY);
        });

        window.addEventListener('mouseup', function (e) {
            if (!dragging) return;
            endMove(e, false);
        });

        ballEl.addEventListener('click', function (e) {
            if (Date.now() < suppressClickUntil) {
                e.preventDefault();
                return;
            }
            setOpen(!isOpen);
        });
    })();

    /* ===== 面板布局 ===== */
    function clampFloatRect(x, y, w, h) {
        var maxW = Math.min(760, Math.floor(window.innerWidth * 0.92));
        var maxH = Math.floor(window.innerHeight * 0.88);
        var cw = Math.max(340, Math.min(maxW, w || 430));
        var ch = Math.max(420, Math.min(maxH, h || 620));
        var maxX = Math.max(8, window.innerWidth - cw - 8);
        var maxY = Math.max(8, window.innerHeight - ch - 8);
        return { w: cw, h: ch, x: Math.max(8, Math.min(maxX, x)), y: Math.max(8, Math.min(maxY, y)) };
    }

    function clampDrawerWidth(w) {
        var maxW = Math.max(360, Math.min(680, Math.floor(window.innerWidth * 0.6)));
        return Math.max(340, Math.min(maxW, Math.round(w || 420)));
    }

    function applyDrawerWidth(w) {
        var cw = clampDrawerWidth(w);
        ui.drawerW = cw;
        document.documentElement.style.setProperty('--ai-drawer-w', cw + 'px');
        return cw;
    }

    function syncPagePushClass() {
        var root = document.documentElement;
        var shouldPush = isOpen && ui.mode === 'drawer' && !isMobileViewport();
        if (shouldPush) applyDrawerWidth(ui.drawerW);
        root.classList.toggle('ai-drawer-open-right', shouldPush && ui.side !== 'left');
        root.classList.toggle('ai-drawer-open-left', shouldPush && ui.side === 'left');
    }

    function applyPanelLayout() {
        var btnLayout = $('aiBtnLayout');
        var btnSide = $('aiBtnSide');
        panelEl.classList.remove('mode-drawer', 'mode-float', 'side-left', 'side-right');

        if (ui.mode === 'float') {
            panelEl.classList.add('mode-float');
            if (btnLayout) btnLayout.textContent = '抽屉';
            if (btnSide) btnSide.hidden = true;
            var defW = ui.floatW || 430;
            var defH = ui.floatH || 620;
            var defX = window.innerWidth - defW - 20;
            var defY = Math.max(64, (window.innerHeight - defH) / 2);
            var r = clampFloatRect(
                typeof ui.floatX === 'number' ? ui.floatX : defX,
                typeof ui.floatY === 'number' ? ui.floatY : defY,
                defW,
                defH
            );
            panelEl.style.width = r.w + 'px';
            panelEl.style.height = r.h + 'px';
            panelEl.style.left = r.x + 'px';
            panelEl.style.top = r.y + 'px';
            panelEl.style.right = 'auto';
            panelEl.style.bottom = 'auto';
        } else {
            panelEl.classList.add('mode-drawer', ui.side === 'left' ? 'side-left' : 'side-right');
            panelEl.style.width = '';
            panelEl.style.height = '';
            panelEl.style.left = '';
            panelEl.style.top = '';
            panelEl.style.right = '';
            panelEl.style.bottom = '';
            if (btnLayout) btnLayout.textContent = '小窗';
            if (btnSide) {
                btnSide.hidden = false;
                btnSide.textContent = ui.side === 'left' ? '右侧' : '左侧';
            }
        }
        syncPagePushClass();
    }

    (function bindFloatDrag() {
        var dragging = false, startX = 0, startY = 0, origX = 0, origY = 0;
        var head = $('aiPanelDragHead');
        head.addEventListener('pointerdown', function (e) {
            if (ui.mode !== 'float' || isMobileViewport()) return;
            if (e.target && e.target.closest && e.target.closest('button')) return;
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            var rect = panelEl.getBoundingClientRect();
            origX = rect.left;
            origY = rect.top;
            panelEl.classList.add('is-dragging');
            try { head.setPointerCapture(e.pointerId); } catch (err) {}
        });
        head.addEventListener('pointermove', function (e) {
            if (!dragging) return;
            var r = clampFloatRect(origX + (e.clientX - startX), origY + (e.clientY - startY), ui.floatW, ui.floatH);
            ui.floatX = r.x;
            ui.floatY = r.y;
            panelEl.style.left = r.x + 'px';
            panelEl.style.top = r.y + 'px';
        });
        function endDrag() {
            if (!dragging) return;
            dragging = false;
            panelEl.classList.remove('is-dragging');
            saveUi();
        }
        head.addEventListener('pointerup', endDrag);
        head.addEventListener('pointercancel', endDrag);
    })();

    (function bindFloatResize() {
        var resizing = false, startX = 0, startY = 0, origW = 430, origH = 620, origX = 0, origY = 0;
        var handle = $('aiResizeHandle');
        handle.addEventListener('pointerdown', function (e) {
            if (ui.mode !== 'float' || isMobileViewport()) return;
            e.preventDefault();
            resizing = true;
            startX = e.clientX;
            startY = e.clientY;
            var rect = panelEl.getBoundingClientRect();
            origW = rect.width;
            origH = rect.height;
            origX = rect.left;
            origY = rect.top;
            panelEl.classList.add('is-resizing');
            try { handle.setPointerCapture(e.pointerId); } catch (err) {}
        });
        handle.addEventListener('pointermove', function (e) {
            if (!resizing) return;
            var r = clampFloatRect(origX, origY, origW + (e.clientX - startX), origH + (e.clientY - startY));
            ui.floatW = r.w;
            ui.floatH = r.h;
            panelEl.style.width = r.w + 'px';
            panelEl.style.height = r.h + 'px';
        });
        function endResize() {
            if (!resizing) return;
            resizing = false;
            panelEl.classList.remove('is-resizing');
            saveUi();
        }
        handle.addEventListener('pointerup', endResize);
        handle.addEventListener('pointercancel', endResize);
    })();

    /* 抽屉内侧边沿拖动调节宽度（实时联动页面挤压宽度并持久化） */
    (function bindDrawerResize() {
        var resizing = false, startX = 0, origW = 420;
        var handle = $('aiDrawerResizeHandle');
        if (!handle) return;
        handle.addEventListener('pointerdown', function (e) {
            if (ui.mode !== 'drawer' || isMobileViewport()) return;
            e.preventDefault();
            resizing = true;
            startX = e.clientX;
            origW = clampDrawerWidth(ui.drawerW);
            panelEl.classList.add('is-resizing');
            document.documentElement.classList.add('ai-drawer-resizing');
            try { handle.setPointerCapture(e.pointerId); } catch (err) {}
        });
        handle.addEventListener('pointermove', function (e) {
            if (!resizing) return;
            var dx = e.clientX - startX;
            var nextW = ui.side === 'left' ? (origW + dx) : (origW - dx);
            applyDrawerWidth(nextW);
        });
        function endResize() {
            if (!resizing) return;
            resizing = false;
            panelEl.classList.remove('is-resizing');
            document.documentElement.classList.remove('ai-drawer-resizing');
            saveUi();
        }
        handle.addEventListener('pointerup', endResize);
        handle.addEventListener('pointercancel', endResize);
    })();

    function setView(view) {
        activeView = view;
        $('aiViewChat').hidden = view !== 'chat';
        $('aiViewHistory').hidden = view !== 'history';
        $('aiViewExport').hidden = view !== 'export';
        $('aiViewSettings').hidden = view !== 'settings';
        $('aiBtnHistory').classList.toggle('is-active', view === 'history');
        $('aiBtnSettings').classList.toggle('is-active', view === 'settings');
        if (view === 'history') renderHistoryList();
        if (view === 'settings') syncSettingsForm();
    }

    function setOpen(open) {
        isOpen = !!open;
        if (isOpen) {
            panelOpenedAt = Date.now();
            ensureRichMdLibs();
        }
        if (isOpen && !cssReady) revealAfterCss();
        panelEl.classList.toggle('is-open', isOpen);
        panelEl.setAttribute('aria-hidden', String(!isOpen));
        backdropEl.classList.toggle('is-open', isOpen && isMobileViewport());
        ballEl.classList.toggle('is-panel-open', isOpen);
        applyPanelLayout();
        if (isOpen && activeView === 'chat') {
            var input = $('aiInput');
            if (input && !isMobileViewport()) input.focus({ preventScroll: true });
        }
    }

    /* ===== 模型芯片与设置表单 ===== */
    function renderModelChips(presetKey, currentModel) {
        var box = $('aiModelChips');
        if (!box) return;
        var p = getPreset(presetKey);
        box.innerHTML = '';
        (p.models || []).forEach(function (m) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ai-chip' + (m === currentModel ? ' is-active' : '');
            btn.textContent = m;
            btn.addEventListener('click', function () {
                $('aiModelInput').value = m;
                renderModelChips(presetKey, m);
            });
            box.appendChild(btn);
        });
    }

    function updatePresetMeta(presetKey, overwriteFields) {
        var p = getPreset(presetKey);
        var guideEl = $('aiPresetGuide');
        var urlField = $('aiBaseUrlField');
        var urlInput = $('aiBaseUrlInput');
        var modelInput = $('aiModelInput');
        var previewImg = $('aiPresetIconPreview');

        if (previewImg) previewImg.src = ICON_BASE + p.icon;
        if (guideEl) {
            var parts = [];
            if (p.guide) parts.push(escapeHtml(p.guide));
            if (p.keyUrl) parts.push('<a href="' + p.keyUrl + '" target="_blank" rel="noopener noreferrer">前往获取 API Key ↗</a>');
            guideEl.innerHTML = parts.join(' ');
            guideEl.hidden = !parts.length;
        }
        if (urlField) urlField.hidden = presetKey !== 'custom';
        if (overwriteFields) {
            if (urlInput && presetKey !== 'custom') urlInput.value = p.baseUrl;
            var savedModel = cfg.presetModels && cfg.presetModels[presetKey];
            if (modelInput) modelInput.value = savedModel || p.defaultModel || '';
        }
        renderModelChips(presetKey, modelInput ? modelInput.value : p.defaultModel);
    }

    function syncSessionUsageUI() {
        var session = getActiveSession();
        var badge = $('aiSessionUsageBadge');
        if (badge) {
            badge.textContent = formatNum(session.totalTokens || 0) + ' tokens';
            badge.title = '本对话累计消耗：' + formatNum(session.totalTokens || 0) + ' tokens（输入 ' +
                formatNum(session.promptTokens || 0) + ' / 输出 ' + formatNum(session.completionTokens || 0) + '）';
        }
        var globalText = $('aiGlobalStatsText');
        if (globalText) {
            globalText.textContent = '累计 ' + formatNum(stats.totalTokens) + ' tokens（输入 ' +
                formatNum(stats.promptTokens) + ' / 输出 ' + formatNum(stats.completionTokens) + ' · 共 ' +
                formatNum(stats.requests) + ' 次请求）';
        }
    }

    function syncModelPill() {
        var dot = $('aiModelDot');
        var nameEl = $('aiModelName');
        var hasKey = Boolean(cfg.apiKey && cfg.apiKey.trim());
        if (dot) dot.classList.toggle('is-ready', hasKey);
        if (nameEl) {
            var p = getPreset(cfg.preset);
            nameEl.textContent = hasKey
                ? (p.shortName + ' · ' + (cfg.model || '未填模型'))
                : '未配置 API Key（点击设置）';
        }
        renderBallAppearance();
        syncSessionUsageUI();
    }

    function syncSettingsForm() {
        var activePreset = PRESETS[cfg.preset] ? cfg.preset : 'custom';
        lastFormPreset = activePreset;
        $('aiPresetSelect').value = activePreset;
        var activeKey = (cfg.presetKeys && cfg.presetKeys[activePreset]) || cfg.apiKey || '';
        $('aiApiKeyInput').value = activeKey;
        $('aiBaseUrlInput').value = cfg.baseUrl || '';
        $('aiModelInput').value = cfg.model || '';
        $('aiContextTurns').value = String(cfg.contextTurns || 5);
        $('aiContextTurnsVal').textContent = (cfg.contextTurns || 5) + ' 轮';
        $('aiBallStyleSelect').value = cfg.ballStyle === 'text' ? 'text' : 'icon';
        $('aiSelSwitch').checked = Boolean(cfg.selectionAsk);
        $('aiAttachPage').checked = Boolean(cfg.attachPage);
        $('aiSysPromptInput').value = cfg.systemPrompt || '';
        updatePresetMeta($('aiPresetSelect').value, false);
        syncModelPill();
    }

    function collectCfgFromForm() {
        var preset = $('aiPresetSelect').value || 'deepseek';
        var p = getPreset(preset);
        cfg.preset = preset;
        cfg.apiKey = ($('aiApiKeyInput').value || '').trim();
        if (!cfg.presetKeys || typeof cfg.presetKeys !== 'object') cfg.presetKeys = {};
        if (!cfg.presetModels || typeof cfg.presetModels !== 'object') cfg.presetModels = {};
        cfg.presetKeys[preset] = cfg.apiKey;
        cfg.baseUrl = preset === 'custom'
            ? ($('aiBaseUrlInput').value || '').trim().replace(/\/+$/, '')
            : p.baseUrl;
        cfg.model = ($('aiModelInput').value || '').trim() || p.defaultModel;
        cfg.presetModels[preset] = cfg.model;
        cfg.contextTurns = Math.max(3, Math.min(10, parseInt($('aiContextTurns').value, 10) || 5));
        cfg.ballStyle = $('aiBallStyleSelect').value === 'text' ? 'text' : 'icon';
        cfg.selectionAsk = Boolean($('aiSelSwitch').checked);
        cfg.systemPrompt = ($('aiSysPromptInput').value || '').trim();
        saveCfg();
        syncModelPill();
    }

    /* ===== 渲染对话与引导 ===== */
    function formatMsgMeta(msg) {
        var parts = [];
        if (msg.createdAt) parts.push(formatTime(msg.createdAt, false));
        if (msg.role === 'assistant') {
            if (typeof msg.elapsedMs === 'number' && msg.elapsedMs > 0) {
                parts.push('耗时 ' + (msg.elapsedMs / 1000).toFixed(1) + 's');
            }
            if (msg.tokens && msg.tokens.total > 0) {
                parts.push((msg.tokens.estimated ? '约 ' : '') + formatNum(msg.tokens.total) + ' tokens');
            }
        }
        return parts.join(' · ');
    }

    function renderMessages() {
        var box = $('aiMessages');
        if (!box) return;
        var session = getActiveSession();
        box.innerHTML = '';
        syncSessionUsageUI();

        if (!session.messages.length) {
            var hasKey = Boolean(cfg.apiKey && cfg.apiKey.trim());
            var guide = document.createElement('div');
            guide.className = 'ai-empty-guide';
            if (!hasKey) {
                guide.innerHTML =
                    '<h3>欢迎使用 AI 理论学习助手</h3>' +
                    '<p>采用 <strong>浏览器直连</strong> 模式：你的 API Key 仅保存在本机浏览器中，直连所选 AI 平台，不经由本站中转，隐私安全。</p>' +
                    '<ul class="ai-guide-list">' +
                        '<li>支持 DeepSeek、通义千问、智谱 GLM、硅基流动、Kimi 及 OpenAI、Gemini、Claude 等主流平台；</li>' +
                        '<li>支持<strong>总结本页、解读观点、站内找书导览、自定义上下文（3～10 轮）</strong>与 Token 用量统计。</li>' +
                    '</ul>' +
                    '<div class="ai-btn-row">' +
                        '<button class="ai-btn is-primary" type="button" id="aiEmptyGoSettings">立即配置 API Key</button>' +
                    '</div>';
                box.appendChild(guide);
                var goBtn = guide.querySelector('#aiEmptyGoSettings');
                if (goBtn) goBtn.addEventListener('click', function () { setView('settings'); });
            } else {
                guide.innerHTML =
                    '<h3>随时开始理论学习对话</h3>' +
                    '<p>当前记忆最近 <strong id="aiGuideTurnsVal">' + cfg.contextTurns + ' 轮</strong>上下文。你可以直接提问、询问站内资料入口，或点击上方「总结本页」。</p>';
                box.appendChild(guide);
            }
            return;
        }

        for (var i = 0; i < session.messages.length; i++) {
            appendMessageNode(session.messages[i]);
        }
        box.scrollTop = box.scrollHeight;
    }

    function appendMessageNode(msg) {
        var box = $('aiMessages');
        var wrap = document.createElement('div');
        wrap.className = 'ai-msg ' + (msg.role === 'user' ? 'is-user' : 'is-assistant') + (msg.error ? ' is-error' : '');

        var bubble = document.createElement('div');
        bubble.className = 'ai-bubble';
        updateBubbleContent(bubble, msg);
        wrap.appendChild(bubble);

        var metaEl = document.createElement('div');
        metaEl.className = 'ai-msg-meta';
        var metaText = formatMsgMeta(msg);
        metaEl.textContent = metaText;
        metaEl.hidden = !metaText;
        wrap.appendChild(metaEl);

        box.appendChild(wrap);
        return { bubble: bubble, meta: metaEl };
    }

    function updateBubbleContent(bubble, msg) {
        if (msg.role === 'user') {
            bubble.textContent = msg.content || '';
            return;
        }
        var html = '';
        if (msg.reasoning) {
            html += '<details class="ai-reasoning"><summary>思考过程</summary><div class="ai-reasoning-body">' +
                escapeHtml(msg.reasoning) + '</div></details>';
        }
        html += msg.content ? renderMarkdown(msg.content) : '<p>正在思考…</p>';
        bubble.innerHTML = html;
    }

    /* ===== 历史列表渲染与全平台导出 ===== */
    function renderHistoryList() {
        syncSessionUsageUI();
        var list = $('aiHistoryList');
        if (!list) return;
        list.innerHTML = '';
        for (var i = 0; i < sessions.length; i++) {
            (function (s) {
                var row = document.createElement('div');
                row.className = 'ai-session-item' + (s.id === activeSessionId ? ' is-active' : '');
                var timeStr = formatTime(s.updatedAt || s.createdAt || Date.now(), true);

                var mainBtn = document.createElement('button');
                mainBtn.type = 'button';
                mainBtn.className = 'ai-session-main';
                mainBtn.innerHTML =
                    '<span class="ai-session-title">' + escapeHtml(s.title || '新对话') + '</span>' +
                    '<span class="ai-session-meta">' + s.messages.length + ' 条 · ' +
                        formatNum(s.totalTokens || 0) + ' tokens · ' + timeStr + '</span>';
                mainBtn.addEventListener('click', function () {
                    activeSessionId = s.id;
                    setView('chat');
                    renderMessages();
                });

                var delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'ai-mini-btn';
                delBtn.textContent = '删除';
                delBtn.addEventListener('click', function () {
                    sessions = sessions.filter(function (item) { return item.id !== s.id; });
                    if (!sessions.length) sessions = [makeEmptySession()];
                    if (activeSessionId === s.id) activeSessionId = sessions[0].id;
                    saveSessions();
                    renderHistoryList();
                    renderMessages();
                });

                row.appendChild(mainBtn);
                row.appendChild(delBtn);
                list.appendChild(row);
            })(sessions[i]);
        }
    }

    function buildSessionMarkdown(session) {
        var lines = [
            '# ' + (session.title || 'AI 学习笔记'),
            '',
            '> 时间：' + formatTime(session.updatedAt || Date.now(), true) +
                ' ｜ 本对话用量：' + formatNum(session.totalTokens || 0) + ' tokens',
            ''
        ];
        for (var i = 0; i < session.messages.length; i++) {
            var m = session.messages[i];
            lines.push((m.role === 'user' ? '## 提问' : '## AI 回答') + (m.createdAt ? '（' + formatTime(m.createdAt, false) + '）' : ''));
            lines.push('');
            lines.push(m.content || '');
            lines.push('');
        }
        return lines.join('\n');
    }

    function triggerBlobMdDownload(title, mdText) {
        var blob = new Blob([mdText], { type: 'text/markdown;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = (title || 'ai-notes').replace(/[\\/:*?"<>|]/g, '_') + '.md';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    function openExportFlow() {
        var session = getActiveSession();
        if (!session.messages.length) {
            window.alert('当前对话暂无可导出的内容。');
            return;
        }
        var mdText = buildSessionMarkdown(session);
        if (!isMobileOrApp()) {
            triggerBlobMdDownload(session.title, mdText);
            return;
        }
        $('aiExportText').value = mdText;
        $('aiExportStatus').hidden = true;
        $('aiExportShareBtn').hidden = !(navigator && typeof navigator.share === 'function');
        setView('export');
    }

    /* ===== 流式调用（OpenAI 兼容 + Anthropic Claude 原生直连 + 精准/估算 Token 统计） ===== */
    function buildOpenAIEndpoint(baseUrl) {
        var clean = String(baseUrl || '').trim().replace(/\/+$/, '');
        if (!clean) return '';
        if (/\/chat\/completions$/i.test(clean)) return clean;
        return clean + '/chat/completions';
    }

    async function sendChatMessage(displayPrompt, extraSystemContext) {
        if (activeAbort) {
            activeAbort.abort();
            return;
        }
        if (!cfg.apiKey || !cfg.apiKey.trim()) {
            setOpen(true);
            setView('settings');
            var st = $('aiTestStatus');
            if (st) {
                st.hidden = false;
                st.className = 'ai-status-msg is-err';
                st.textContent = '请先填写你自己的 API Key 并保存，即可开始对话或总结文章。';
            }
            return;
        }

        var presetInfo = getPreset(cfg.preset);
        var isAnthropic = presetInfo.apiType === 'anthropic';
        var endpoint = isAnthropic
            ? (String(cfg.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '') + '/messages')
            : buildOpenAIEndpoint(cfg.baseUrl);
        if (!endpoint || !cfg.model) {
            setView('settings');
            return;
        }

        setView('chat');
        var session = getActiveSession();
        var now = Date.now();
        if (!session.messages.length) {
            session.title = displayPrompt.replace(/\s+/g, ' ').slice(0, 22) || '新对话';
            session.createdAt = now;
        }
        var userMsg = { role: 'user', content: displayPrompt, createdAt: now };
        var aiMsg = { role: 'assistant', content: '', reasoning: '', createdAt: now, elapsedMs: 0, tokens: null };
        session.messages.push(userMsg, aiMsg);
        session.updatedAt = now;
        saveSessions();

        var box = $('aiMessages');
        if (session.messages.length === 2) box.innerHTML = '';
        appendMessageNode(userMsg);
        var aiNodes = appendMessageNode(aiMsg);
        box.scrollTop = box.scrollHeight;

        var sendBtn = $('aiSendBtn');
        sendBtn.textContent = '停止';
        sendBtn.classList.add('is-stop');

        var sysText = cfg.systemPrompt || DEFAULT_SYSTEM_PROMPT;
        if (extraSystemContext) {
            sysText += '\n\n以下是用户当前正在浏览的页面上下文，请结合此内容作答：\n' + extraSystemContext;
        }

        /* 按用户配置的上下文轮数截取（默认 5 轮 = 10 条历史消息，范围 3～10 轮） */
        var maxMsgs = Math.max(3, Math.min(10, parseInt(cfg.contextTurns, 10) || 5)) * 2;
        var historySlice = session.messages.slice(0, -1).slice(-maxMsgs).filter(function (m) { return !m.error; });
        var promptTextForEstimate = sysText + '\n' + historySlice.map(function (m) { return m.content || ''; }).join('\n');

        var reqHeaders;
        var reqBody;
        if (isAnthropic) {
            reqHeaders = {
                'Content-Type': 'application/json',
                'x-api-key': cfg.apiKey.trim(),
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
            };
            reqBody = {
                model: cfg.model,
                max_tokens: 4096,
                system: sysText,
                messages: historySlice.map(function (m) { return { role: m.role, content: m.content }; }),
                stream: true
            };
        } else {
            reqHeaders = {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + cfg.apiKey.trim()
            };
            if (cfg.preset === 'openrouter') {
                reqHeaders['HTTP-Referer'] = window.location.origin;
                reqHeaders['X-Title'] = 'MLMZY Study Assistant';
            }
            var apiMessages = [{ role: 'system', content: sysText }];
            for (var i = 0; i < historySlice.length; i++) {
                apiMessages.push({ role: historySlice[i].role, content: historySlice[i].content });
            }
            reqBody = { model: cfg.model, messages: apiMessages, stream: true };
            if (presetInfo.supportsStreamUsage) {
                reqBody.stream_options = { include_usage: true };
            }
        }

        var startedAt = Date.now();
        var exactPrompt = 0;
        var exactCompletion = 0;
        var exactTotal = 0;
        var gotExactUsage = false;

        activeAbort = new AbortController();
        try {
            var res = await fetch(endpoint, {
                method: 'POST',
                headers: reqHeaders,
                body: JSON.stringify(reqBody),
                signal: activeAbort.signal
            });

            if (!res.ok) {
                var errTxt = await res.text().catch(function () { return ''; });
                throw new Error('接口返回 HTTP ' + res.status + (errTxt ? '：' + errTxt.slice(0, 160) : ''));
            }

            if (res.body && res.body.getReader) {
                var reader = res.body.getReader();
                var decoder = new TextDecoder('utf-8');
                var buffer = '';
                while (true) {
                    var step = await reader.read();
                    if (step.done) break;
                    buffer += decoder.decode(step.value, { stream: true });
                    var parts = buffer.split('\n');
                    buffer = parts.pop() || '';
                    for (var j = 0; j < parts.length; j++) {
                        var line = parts[j].trim();
                        if (!line || line.indexOf('data:') !== 0) continue;
                        var payload = line.slice(5).trim();
                        if (payload === '[DONE]') continue;
                        try {
                            var json = JSON.parse(payload);
                            if (isAnthropic) {
                                if (json.type === 'message_start' && json.message && json.message.usage) {
                                    exactPrompt = Number(json.message.usage.input_tokens || 0);
                                    gotExactUsage = true;
                                } else if (json.type === 'message_delta' && json.usage) {
                                    exactCompletion = Number(json.usage.output_tokens || 0);
                                    exactTotal = exactPrompt + exactCompletion;
                                    gotExactUsage = true;
                                } else if (json.type === 'content_block_delta' && json.delta) {
                                    if (json.delta.type === 'thinking_delta' && json.delta.thinking) {
                                        aiMsg.reasoning += json.delta.thinking;
                                    } else if (json.delta.text) {
                                        aiMsg.content += json.delta.text;
                                    }
                                    updateBubbleContent(aiNodes.bubble, aiMsg);
                                    box.scrollTop = box.scrollHeight;
                                }
                            } else {
                                if (json && json.usage && (json.usage.total_tokens || json.usage.prompt_tokens || json.usage.completion_tokens)) {
                                    exactPrompt = Number(json.usage.prompt_tokens || 0);
                                    exactCompletion = Number(json.usage.completion_tokens || 0);
                                    exactTotal = Number(json.usage.total_tokens || (exactPrompt + exactCompletion));
                                    gotExactUsage = true;
                                }
                                var delta = json && json.choices && json.choices[0] && json.choices[0].delta;
                                if (delta) {
                                    if (delta.reasoning_content) aiMsg.reasoning += delta.reasoning_content;
                                    if (delta.content) aiMsg.content += delta.content;
                                    updateBubbleContent(aiNodes.bubble, aiMsg);
                                    box.scrollTop = box.scrollHeight;
                                }
                            }
                        } catch (parseErr) {}
                    }
                }
            } else {
                var data = await res.json();
                if (isAnthropic) {
                    aiMsg.content = (data && data.content && data.content[0] && data.content[0].text) || '';
                    if (data && data.usage) {
                        exactPrompt = Number(data.usage.input_tokens || 0);
                        exactCompletion = Number(data.usage.output_tokens || 0);
                        exactTotal = exactPrompt + exactCompletion;
                        gotExactUsage = true;
                    }
                } else {
                    aiMsg.content = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
                    if (data && data.usage) {
                        exactPrompt = Number(data.usage.prompt_tokens || 0);
                        exactCompletion = Number(data.usage.completion_tokens || 0);
                        exactTotal = Number(data.usage.total_tokens || (exactPrompt + exactCompletion));
                        gotExactUsage = true;
                    }
                }
                updateBubbleContent(aiNodes.bubble, aiMsg);
            }

            if (!aiMsg.content) {
                aiMsg.content = '（接口未返回文本内容，请检查模型名称是否正确。）';
                updateBubbleContent(aiNodes.bubble, aiMsg);
            }

            aiMsg.elapsedMs = Math.max(100, Date.now() - startedAt);
            aiMsg.createdAt = Date.now();
            var usedPrompt = gotExactUsage ? exactPrompt : estimateTokens(promptTextForEstimate);
            var usedComp = gotExactUsage ? exactCompletion : estimateTokens((aiMsg.reasoning || '') + (aiMsg.content || ''));
            var usedTotal = gotExactUsage ? (exactTotal || (usedPrompt + usedComp)) : (usedPrompt + usedComp);
            aiMsg.tokens = { prompt: usedPrompt, completion: usedComp, total: usedTotal, estimated: !gotExactUsage };

            session.promptTokens = (session.promptTokens || 0) + usedPrompt;
            session.completionTokens = (session.completionTokens || 0) + usedComp;
            session.totalTokens = (session.totalTokens || 0) + usedTotal;

            stats.promptTokens = (stats.promptTokens || 0) + usedPrompt;
            stats.completionTokens = (stats.completionTokens || 0) + usedComp;
            stats.totalTokens = (stats.totalTokens || 0) + usedTotal;
            stats.requests = (stats.requests || 0) + 1;
            saveStats();
        } catch (err) {
            aiMsg.elapsedMs = Math.max(100, Date.now() - startedAt);
            if (err && err.name === 'AbortError') {
                if (!aiMsg.content) aiMsg.content = '（已手动停止生成）';
            } else {
                aiMsg.error = true;
                aiNodes.bubble.parentNode.classList.add('is-error');
                aiMsg.content = '请求失败：' + ((err && err.message) || '网络异常、地区受限或接口未开放浏览器跨域（CORS）访问。');
            }
            updateBubbleContent(aiNodes.bubble, aiMsg);
        } finally {
            activeAbort = null;
            sendBtn.textContent = '发送';
            sendBtn.classList.remove('is-stop');
            var metaTxt = formatMsgMeta(aiMsg);
            aiNodes.meta.textContent = metaTxt;
            aiNodes.meta.hidden = !metaTxt;
            session.updatedAt = Date.now();
            saveSessions();
            syncSessionUsageUI();
        }
    }

    async function testConnection() {
        collectCfgFromForm();
        var st = $('aiTestStatus');
        if (!cfg.apiKey) {
            st.hidden = false;
            st.className = 'ai-status-msg is-err';
            st.textContent = '请先输入 API Key。';
            return;
        }
        var presetInfo = getPreset(cfg.preset);
        var isAnthropic = presetInfo.apiType === 'anthropic';
        var endpoint = isAnthropic
            ? (String(cfg.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '') + '/messages')
            : buildOpenAIEndpoint(cfg.baseUrl);
        if (!endpoint || !cfg.model) {
            st.hidden = false;
            st.className = 'ai-status-msg is-err';
            st.textContent = '请完整填写接口地址和模型名称。';
            return;
        }
        st.hidden = false;
        st.className = 'ai-status-msg';
        st.textContent = '正在测试连接…';
        try {
            var headers = isAnthropic
                ? {
                    'Content-Type': 'application/json',
                    'x-api-key': cfg.apiKey,
                    'anthropic-version': '2023-06-01',
                    'anthropic-dangerous-direct-browser-access': 'true'
                }
                : {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + cfg.apiKey
                };
            var res = await fetch(endpoint, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({
                    model: cfg.model,
                    messages: [{ role: 'user', content: '回复 OK' }],
                    max_tokens: 8
                })
            });
            if (!res.ok) {
                var bodyTxt = await res.text().catch(function () { return ''; });
                throw new Error('HTTP ' + res.status + (bodyTxt ? ' · ' + bodyTxt.slice(0, 120) : ''));
            }
            st.className = 'ai-status-msg is-ok';
            st.textContent = '连接成功！已保存配置，可返回对话使用。';
        } catch (err) {
            st.className = 'ai-status-msg is-err';
            st.textContent = '连接失败：' + ((err && err.message) || '请检查 API Key、网络环境或模型名。');
        }
    }

    /* ===== 划词快捷解释（手机端自动避让系统复制/分享选择胶囊与拖动手柄） ===== */
    var lastSelectedText = '';
    var selCheckTimer = 0;
    function hideSelectionPop() { selPopEl.hidden = true; }

    function isCoarseTouchDevice() {
        return isMobileOrApp() ||
            (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
            document.documentElement.getAttribute('data-input') === 'touch';
    }

    function checkSelectionPop() {
        var rootEl = document.documentElement;
        if (
            !cfg.selectionAsk ||
            rootEl.getAttribute('data-ai-entry') === 'off' ||
            rootEl.getAttribute('data-mobile-nav') === 'open' ||
            rootEl.getAttribute('data-bottom-list') === 'open'
        ) {
            hideSelectionPop();
            return;
        }
        var sel = window.getSelection ? window.getSelection() : null;
        if (!sel || sel.isCollapsed || !sel.rangeCount) { hideSelectionPop(); return; }
        var anchor = sel.anchorNode;
        if (anchor && panelEl.contains(anchor.nodeType === 1 ? anchor : anchor.parentNode)) {
            hideSelectionPop();
            return;
        }
        var text = String(sel.toString() || '').replace(/\s+/g, ' ').trim();
        if (text.length < 2 || text.length > 600) { hideSelectionPop(); return; }
        var rect = sel.getRangeAt(0).getBoundingClientRect();
        if (!rect || (!rect.width && !rect.height)) { hideSelectionPop(); return; }
        lastSelectedText = text;

        var vw = document.documentElement.clientWidth || window.innerWidth;
        var vh = window.innerHeight;
        var popW = 136;
        var popH = 38;
        var left = Math.max(10, Math.min(vw - popW - 10, rect.left + rect.width / 2 - popW / 2));
        var top;

        if (isCoarseTouchDevice()) {
            /* 手机端系统“复制/分享/全选”胶囊通常弹在选区正上方约 50~70px 处；
               因此优先放到选区下方（并留出 30px 避开选区水滴手柄），下方放不下再放选区更上方或贴底栏上方 */
            var isBottomNav = document.documentElement.getAttribute('data-nav-position') === 'bottom';
            var safeTop = isBottomNav ? 12 : 66;
            var safeBottom = vh - (isBottomNav ? 72 : 18) - popH;
            if (rect.bottom + 30 <= safeBottom) {
                top = rect.bottom + 30;
            } else if (rect.top - 110 >= safeTop) {
                top = rect.top - 110;
            } else {
                top = Math.max(safeTop, safeBottom);
            }
        } else {
            top = rect.top > 56 ? (rect.top - 44) : Math.min(vh - popH - 10, rect.bottom + 10);
        }

        selPopEl.style.left = Math.round(left) + 'px';
        selPopEl.style.top = Math.round(top) + 'px';
        selPopEl.hidden = false;
    }

    function scheduleSelectionCheck(delay) {
        if (selCheckTimer) window.clearTimeout(selCheckTimer);
        selCheckTimer = window.setTimeout(function () {
            selCheckTimer = 0;
            checkSelectionPop();
        }, delay);
    }

    selPopEl.addEventListener('click', function () {
        var text = lastSelectedText;
        hideSelectionPop();
        if (!text) return;
        setOpen(true);
        sendChatMessage('请结合上下文通俗解释下面这段文字的含义与理论背景：\n\n“' + text + '”', extractPageContext());
    });

    document.addEventListener('mouseup', function () { scheduleSelectionCheck(20); });
    document.addEventListener('touchend', function () { scheduleSelectionCheck(160); });
    document.addEventListener('selectionchange', function () {
        if (isCoarseTouchDevice()) scheduleSelectionCheck(220);
    });
    document.addEventListener('mousedown', function (e) { if (e.target !== selPopEl) hideSelectionPop(); });

    /* ===== 暴露供文章页等外部按钮直接调用（即使 AI 入口隐藏也可用） ===== */
    window.MlmzyAI = {
        open: function () { setOpen(true); },
        hideSelectionPop: hideSelectionPop,
        summarizeArticle: function (title, content) {
            setOpen(true);
            var ctx = content
                ? ('【当前文章标题】' + (title || document.title) + '\n【当前路径】' + window.location.pathname + '\n【文章正文】\n' + String(content).slice(0, 6500))
                : extractPageContext();
            var label = title ? ('请帮我结构化总结《' + title + '》这篇文章的核心论点、脉络与历史意义。') : '请帮我结构化总结当前文章的核心论点、脉络与历史意义。';
            sendChatMessage(label, ctx);
        }
    };

    /* ===== 事件绑定 ===== */
    function bindEvents() {
        $('aiBtnClose').addEventListener('click', function () { setOpen(false); });
        backdropEl.addEventListener('click', function () {
            if (Date.now() - panelOpenedAt < 350) return;
            setOpen(false);
        });
        backdropEl.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
        backdropEl.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });

        $('aiBtnLayout').addEventListener('click', function () {
            ui.mode = ui.mode === 'float' ? 'drawer' : 'float';
            saveUi();
            applyPanelLayout();
        });

        $('aiBtnSide').addEventListener('click', function () {
            ui.side = ui.side === 'left' ? 'right' : 'left';
            saveUi();
            applyPanelLayout();
        });

        $('aiBtnHistory').addEventListener('click', function () { setView(activeView === 'history' ? 'chat' : 'history'); });
        $('aiBtnSettings').addEventListener('click', function () { setView(activeView === 'settings' ? 'chat' : 'settings'); });
        $('aiModelPill').addEventListener('click', function () { setView('settings'); });
        $('aiBtnBackFromHistory').addEventListener('click', function () { setView('chat'); });
        $('aiBtnBackFromExport').addEventListener('click', function () { setView('chat'); });
        $('aiBtnBackFromSettings').addEventListener('click', function () {
            setView('chat');
            renderMessages();
        });

        $('aiBtnNewChat').addEventListener('click', function () {
            var s = makeEmptySession();
            sessions.unshift(s);
            activeSessionId = s.id;
            saveSessions();
            setView('chat');
            renderMessages();
        });

        $('aiBtnExport').addEventListener('click', openExportFlow);

        $('aiExportCopyBtn').addEventListener('click', function () {
            var txt = $('aiExportText').value || '';
            var st = $('aiExportStatus');
            copyTextFallback(txt, function () {
                st.hidden = false;
                st.className = 'ai-status-msg is-ok';
                st.textContent = '已复制全部 Markdown 内容，可直接粘贴到备忘录或文档中。';
            }, function () {
                st.hidden = false;
                st.className = 'ai-status-msg is-err';
                st.textContent = '自动复制失败，请长按下方的文本框全选复制。';
            });
        });

        $('aiExportShareBtn').addEventListener('click', function () {
            var session = getActiveSession();
            var txt = $('aiExportText').value || '';
            if (navigator && typeof navigator.share === 'function') {
                navigator.share({ title: session.title || 'AI 学习笔记', text: txt }).catch(function () {});
            }
        });

        $('aiExportDownloadBtn').addEventListener('click', function () {
            var session = getActiveSession();
            triggerBlobMdDownload(session.title, $('aiExportText').value || '');
        });

        $('aiBtnClearAll').addEventListener('click', function () {
            if (!window.confirm(isAuthLoggedIn() ? '确定清空本地及云端保存的全部 AI 对话记录吗？' : '确定清空本地保存的全部 AI 对话记录吗？')) return;
            sessions = [makeEmptySession()];
            activeSessionId = sessions[0].id;
            saveSessions(true);
            if (isAuthLoggedIn()) {
                fetch('/api/auth/ai-chats', { method: 'DELETE', credentials: 'same-origin', cache: 'no-store' }).then(function () {
                    setCloudSyncHint('已清空本地及云端 AI 对话记录。');
                }).catch(function () {});
            }
            renderHistoryList();
            renderMessages();
        });

        var syncNowBtn = $('aiBtnSyncNow');
        if (syncNowBtn) {
            syncNowBtn.addEventListener('click', function () {
                pullCloudChats(true).then(function () { return pushCloudChats(true); });
            });
        }

        $('aiBtnResetStats').addEventListener('click', function () {
            if (!window.confirm('确定将累计 Token 统计清零吗？')) return;
            stats = { totalTokens: 0, promptTokens: 0, completionTokens: 0, requests: 0 };
            saveStats();
            syncSessionUsageUI();
        });

        $('aiPresetSelect').addEventListener('change', function () {
            if (!cfg.presetKeys || typeof cfg.presetKeys !== 'object') cfg.presetKeys = {};
            if (!cfg.presetModels || typeof cfg.presetModels !== 'object') cfg.presetModels = {};
            if (lastFormPreset) {
                cfg.presetKeys[lastFormPreset] = ($('aiApiKeyInput').value || '').trim();
                cfg.presetModels[lastFormPreset] = ($('aiModelInput').value || '').trim();
            }
            var nextPreset = this.value || 'deepseek';
            lastFormPreset = nextPreset;
            $('aiApiKeyInput').value = cfg.presetKeys[nextPreset] || '';
            updatePresetMeta(nextPreset, true);
        });

        $('aiModelInput').addEventListener('input', function () {
            renderModelChips($('aiPresetSelect').value, this.value.trim());
        });

        function onContextTurnsChange() {
            var v = Math.max(3, Math.min(10, parseInt($('aiContextTurns').value, 10) || 5));
            $('aiContextTurnsVal').textContent = v + ' 轮';
            cfg.contextTurns = v;
            saveCfg();
            var guideTurns = $('aiGuideTurnsVal');
            if (guideTurns) guideTurns.textContent = v + ' 轮';
        }
        $('aiContextTurns').addEventListener('input', onContextTurnsChange);
        $('aiContextTurns').addEventListener('change', onContextTurnsChange);

        $('aiBallStyleSelect').addEventListener('change', function () {
            cfg.ballStyle = this.value === 'text' ? 'text' : 'icon';
            saveCfg();
            renderBallAppearance();
        });

        $('aiAttachPage').addEventListener('change', function () {
            cfg.attachPage = Boolean(this.checked);
            saveCfg();
        });

        $('aiToggleKeyVis').addEventListener('click', function () {
            var inp = $('aiApiKeyInput');
            var show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            this.textContent = show ? '隐藏' : '显示';
        });

        $('aiSaveCfgBtn').addEventListener('click', function () {
            collectCfgFromForm();
            var st = $('aiTestStatus');
            st.hidden = false;
            st.className = 'ai-status-msg is-ok';
            st.textContent = '设置已保存至本机浏览器。';
            renderMessages();
        });

        $('aiTestConnBtn').addEventListener('click', testConnection);

        $('aiSelSwitch').addEventListener('change', function () {
            cfg.selectionAsk = Boolean(this.checked);
            saveCfg();
            if (!cfg.selectionAsk) hideSelectionPop();
        });

        $('aiResetPromptBtn').addEventListener('click', function () {
            $('aiSysPromptInput').value = '';
            cfg.systemPrompt = '';
            saveCfg();
            var st = $('aiTestStatus');
            st.hidden = false;
            st.className = 'ai-status-msg is-ok';
            st.textContent = '已恢复为默认马列毛理论学习助手提示词。';
        });

        $('aiComposer').addEventListener('submit', function (e) {
            e.preventDefault();
            if (activeAbort) { activeAbort.abort(); return; }
            var input = $('aiInput');
            var text = (input.value || '').trim();
            if (!text) return;
            input.value = '';
            var ctx = $('aiAttachPage').checked ? extractPageContext() : '';
            sendChatMessage(text, ctx);
        });

        $('aiInput').addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                $('aiComposer').requestSubmit ? $('aiComposer').requestSubmit() : $('aiSendBtn').click();
            }
        });

        panelEl.addEventListener('click', function (e) {
            var chip = e.target && e.target.closest ? e.target.closest('[data-ai-quick]') : null;
            if (!chip) return;
            var kind = chip.getAttribute('data-ai-quick');
            if (kind === 'summarize') {
                sendChatMessage('请简明总结我当前浏览页面的核心内容与结构要点。', extractPageContext());
            } else if (kind === 'explain') {
                sendChatMessage('请用通俗易懂的语言解读当前页面的核心理论观点与历史意义。', extractPageContext());
            } else if (kind === 'find') {
                $('aiInput').value = '我想在站内找关于「」的书或资料，应该去哪个栏目？';
                $('aiInput').focus();
                try { $('aiInput').setSelectionRange(9, 9); } catch (err) {}
            }
        });

        document.addEventListener('click', function (e) {
            var trigger = e.target && e.target.closest ? e.target.closest('[data-ai-open]') : null;
            if (!trigger) return;
            e.preventDefault();
            setOpen(!isOpen);
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && isOpen) setOpen(false);
        });

        window.addEventListener('resize', function () {
            applyBallPosition();
            applyPanelLayout();
            backdropEl.classList.toggle('is-open', isOpen && isMobileViewport());
        });
    }

    /* ===== 等待独立 CSS 加载完毕再解除 hidden，彻底消灭刷新/切页闪现 ===== */
    function revealAfterCss() {
        if (cssReady) return;
        cssReady = true;
        ballEl.hidden = false;
        backdropEl.hidden = false;
        panelEl.hidden = false;
        applyBallPosition();
        applyPanelLayout();
        window.requestAnimationFrame(function () {
            window.requestAnimationFrame(function () {
                ballEl.classList.add('is-ready');
                backdropEl.classList.add('is-ready');
                panelEl.classList.add('is-ready');
                document.documentElement.classList.add('ai-drawer-layout-ready');
            });
        });
    }

    function mountUi() {
        if (!document.body) return;
        document.body.appendChild(ballEl);
        document.body.appendChild(selPopEl);
        document.body.appendChild(backdropEl);
        document.body.appendChild(panelEl);
        syncSettingsForm();
        renderMessages();

        var existingCss = document.getElementById('mlmzy-ai-css');
        if (existingCss) {
            revealAfterCss();
        } else {
            var link = document.createElement('link');
            link.id = 'mlmzy-ai-css';
            link.rel = 'stylesheet';
            link.href = '/components/ai-assistant.css?v=7';
            link.onload = revealAfterCss;
            link.onerror = revealAfterCss;
            (document.head || document.documentElement).appendChild(link);
            window.setTimeout(revealAfterCss, 600);
        }
    }

    function bindAuthCloudSync() {
        if (!window.MlmzyAuth || typeof window.MlmzyAuth.onChange !== 'function') return false;
        var onAuth = function (user) {
            var btn = document.getElementById('aiBtnSyncNow');
            if (btn) btn.hidden = !user;
            if (user) {
                pullCloudChats(false);
            } else {
                cloudPulledUid = 0;
                setCloudSyncHint('本地对话记录（登录账号后自动云同步近 14 天记录，不上传 API Key）');
            }
        };
        window.MlmzyAuth.onChange(onAuth);
        if (window.MlmzyAuth.isLoaded()) onAuth(window.MlmzyAuth.getUser());
        return true;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            mountUi();
            bindEvents();
            if (!bindAuthCloudSync()) {
                var t1 = 0, iv1 = window.setInterval(function () {
                    t1 += 1;
                    if (bindAuthCloudSync() || t1 > 80) window.clearInterval(iv1);
                }, 150);
            }
        });
    } else {
        mountUi();
        bindEvents();
        if (!bindAuthCloudSync()) {
            var t2 = 0, iv2 = window.setInterval(function () {
                t2 += 1;
                if (bindAuthCloudSync() || t2 > 80) window.clearInterval(iv2);
            }, 150);
        }
    }
})();
