/* =====================================================================
   马列毛主义学习站 · BYOK AI 学习助手（Beta 独立模块）
   纯浏览器直连用户配置的国内主流 / 自定义 OpenAI 兼容接口，0 消耗站长额度。
   ===================================================================== */
(function () {
    'use strict';

    if (window.__MLMZY_AI_INIT__) return;
    window.__MLMZY_AI_INIT__ = true;

    var STORAGE_CFG = 'mlmzy-ai-config-v1';
    var STORAGE_SESSIONS = 'mlmzy-ai-sessions-v1';
    var STORAGE_UI = 'mlmzy-ai-ui-v1';
    var STORAGE_BALL = 'mlmzy-ai-ball-v1';

    var PRESETS = {
        deepseek: {
            name: 'DeepSeek',
            baseUrl: 'https://api.deepseek.com/v1',
            models: ['deepseek-chat', 'deepseek-reasoner'],
            defaultModel: 'deepseek-chat',
            guide: '性价比极高，充值几元即可长期学习使用。',
            keyUrl: 'https://platform.deepseek.com/api_keys'
        },
        siliconflow: {
            name: '硅基流动（送免费额度）',
            baseUrl: 'https://api.siliconflow.cn/v1',
            models: ['Qwen/Qwen2.5-7B-Instruct', 'deepseek-ai/DeepSeek-V3', 'THUDM/glm-4-9b-chat'],
            defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
            guide: '新注册即送免费体验额度，部分 7B/9B 模型长期免费。',
            keyUrl: 'https://cloud.siliconflow.cn/account/ak'
        },
        zhipu: {
            name: '智谱 GLM（Flash 免费）',
            baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
            models: ['glm-4-flash', 'glm-4-plus', 'glm-4-air'],
            defaultModel: 'glm-4-flash',
            guide: 'glm-4-flash 提供免费调用额度，适合入门体验。',
            keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys'
        },
        qwen: {
            name: '通义千问（阿里云百炼）',
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
            defaultModel: 'qwen-plus',
            guide: '阿里云百炼提供新用户免费百万 Token 额度。',
            keyUrl: 'https://bailian.console.aliyun.com/'
        },
        kimi: {
            name: 'Kimi（月之暗面）',
            baseUrl: 'https://api.moonshot.cn/v1',
            models: ['moonshot-v1-8k', 'moonshot-v1-32k'],
            defaultModel: 'moonshot-v1-8k',
            guide: '擅长长文章梳理与总结，支持长上下文。',
            keyUrl: 'https://platform.moonshot.cn/console/api-keys'
        },
        custom: {
            name: '自定义 OpenAI 兼容接口',
            baseUrl: '',
            models: [],
            defaultModel: '',
            guide: '支持任意兼容 /chat/completions 且允许浏览器跨域（CORS）的接口。',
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
        '   - 多媒体与扩展资源：[左翼网站与多媒体资源](/resources/websites/)、[视频课程](/resources/video/)、[宪法与法律参考](/resources/law/)、[数据库](/resources/database/)\n' +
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

    function isSafeHref(href) {
        var s = String(href || '').trim();
        return s.indexOf('/') === 0 || s.indexOf('https://') === 0 || s.indexOf('http://') === 0;
    }

    function renderInlineMd(text) {
        var s = escapeHtml(text);
        /* 行内代码 */
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        /* 链接 [label](url) */
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
            if (!isSafeHref(url)) return label;
            var ext = url.indexOf('http') === 0 ? ' target="_blank" rel="noopener noreferrer"' : '';
            return '<a href="' + url + '"' + ext + '>' + label + '</a>';
        });
        /* 加粗与斜体 */
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        return s;
    }

    function renderMarkdown(md) {
        var raw = String(md || '').replace(/\r\n/g, '\n');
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
            var line = lines[i];
            var trim = line.trim();

            if (!trim) {
                flushPara();
                closeLists();
                continue;
            }

            var cbMatch = trim.match(/^@@CODEBLOCK_(\d+)@@$/);
            if (cbMatch) {
                flushPara();
                closeLists();
                out.push(codeBlocks[Number(cbMatch[1])] || '');
                continue;
            }

            var hMatch = trim.match(/^(#{1,4})\s+(.+)$/);
            if (hMatch) {
                flushPara();
                closeLists();
                var lvl = Math.min(4, Math.max(2, hMatch[1].length));
                out.push('<h' + lvl + '>' + renderInlineMd(hMatch[2]) + '</h' + lvl + '>');
                continue;
            }

            if (trim.indexOf('> ') === 0) {
                flushPara();
                closeLists();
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

    /* ===== 状态管理 ===== */
    var defaultCfg = {
        preset: 'deepseek',
        baseUrl: PRESETS.deepseek.baseUrl,
        apiKey: '',
        model: PRESETS.deepseek.defaultModel,
        selectionAsk: false,
        systemPrompt: ''
    };
    var cfg = Object.assign({}, defaultCfg, readJson(STORAGE_CFG, {}));

    var ui = Object.assign({
        mode: 'drawer', // 'drawer' | 'float'
        side: 'right',  // 'right' | 'left'
        floatX: null,
        floatY: null
    }, readJson(STORAGE_UI, {}));

    var ballPos = Object.assign({
        side: 'right',
        topRatio: 0.68
    }, readJson(STORAGE_BALL, {}));

    var sessions = readJson(STORAGE_SESSIONS, []);
    if (!Array.isArray(sessions) || !sessions.length) {
        sessions = [{ id: 's-' + Date.now(), title: '新对话', updatedAt: Date.now(), messages: [] }];
    }
    var activeSessionId = sessions[0].id;
    var activeView = 'chat'; // 'chat' | 'history' | 'settings'
    var isOpen = false;
    var activeAbort = null;

    function getActiveSession() {
        for (var i = 0; i < sessions.length; i++) {
            if (sessions[i].id === activeSessionId) return sessions[i];
        }
        activeSessionId = sessions[0].id;
        return sessions[0];
    }

    function saveSessions() {
        if (sessions.length > 30) sessions = sessions.slice(0, 30);
        writeJson(STORAGE_SESSIONS, sessions);
    }

    function saveCfg() {
        writeJson(STORAGE_CFG, cfg);
    }

    function saveUi() {
        writeJson(STORAGE_UI, ui);
    }

    function isMobileViewport() {
        return window.matchMedia('(max-width: 768px)').matches;
    }

    /* ===== 注入独立 CSS ===== */
    if (!document.getElementById('mlmzy-ai-css')) {
        var link = document.createElement('link');
        link.id = 'mlmzy-ai-css';
        link.rel = 'stylesheet';
        link.href = '/components/ai-assistant.css?v=1';
        (document.head || document.documentElement).appendChild(link);
    }

    /* ===== 构建 DOM ===== */
    var ballEl = document.createElement('button');
    ballEl.type = 'button';
    ballEl.className = 'mlmzy-ai-ball';
    ballEl.setAttribute('aria-label', '打开 AI 学习助手（可拖动贴边）');
    ballEl.title = 'AI 学习助手（可拖动贴边）';
    ballEl.textContent = 'AI';

    var selPopEl = document.createElement('button');
    selPopEl.type = 'button';
    selPopEl.className = 'mlmzy-ai-sel-pop';
    selPopEl.hidden = true;
    selPopEl.textContent = '✦ 问 AI · 解释';

    var backdropEl = document.createElement('div');
    backdropEl.className = 'mlmzy-ai-backdrop';

    var panelEl = document.createElement('aside');
    panelEl.className = 'mlmzy-ai-panel';
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-label', 'AI 学习助手');
    panelEl.setAttribute('aria-hidden', 'true');
    panelEl.innerHTML =
        '<header class="ai-head" id="aiPanelDragHead">' +
            '<div class="ai-head-brand">' +
                '<span class="ai-head-badge">AI</span>' +
                '<span class="ai-head-title">理论学习助手</span>' +
            '</div>' +
            '<div class="ai-head-actions">' +
                '<button class="ai-icon-btn ai-desktop-layout-btn" type="button" id="aiBtnLayout" title="切换侧边抽屉 / 悬浮小窗">小窗</button>' +
                '<button class="ai-icon-btn ai-desktop-layout-btn" type="button" id="aiBtnSide" title="切换左侧 / 右侧贴边">左侧</button>' +
                '<button class="ai-icon-btn" type="button" id="aiBtnHistory" title="历史对话">历史</button>' +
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
                '<button class="ai-chip" type="button" data-ai-quick="summarize">总结本页</button>' +
                '<button class="ai-chip" type="button" data-ai-quick="explain">解读核心观点</button>' +
                '<button class="ai-chip" type="button" data-ai-quick="find">找站内资源</button>' +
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

        /* 历史视图 */
        '<section class="ai-view" id="aiViewHistory" hidden>' +
            '<div class="ai-subbar">' +
                '<span>本地对话记录（仅存于本机浏览器）</span>' +
                '<div class="ai-subbar-btns">' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnClearAll">清空全部</button>' +
                    '<button class="ai-mini-btn" type="button" id="aiBtnBackFromHistory">返回</button>' +
                '</div>' +
            '</div>' +
            '<div class="ai-scroll-pane" id="aiHistoryList"></div>' +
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
                    '<label for="aiPresetSelect">AI 平台（国内常用预设）</label>' +
                    '<select id="aiPresetSelect">' +
                        '<option value="deepseek">DeepSeek（深度求索）</option>' +
                        '<option value="siliconflow">硅基流动（注册送免费额度）</option>' +
                        '<option value="zhipu">智谱 GLM（glm-4-flash 免费）</option>' +
                        '<option value="qwen">通义千问（阿里云百炼）</option>' +
                        '<option value="kimi">Kimi（月之暗面）</option>' +
                        '<option value="custom">自定义 OpenAI 兼容接口</option>' +
                    '</select>' +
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
                    '<label for="aiModelInput">模型名称</label>' +
                    '<input type="text" id="aiModelInput" list="aiModelSuggestions" placeholder="例如 deepseek-chat" />' +
                    '<datalist id="aiModelSuggestions"></datalist>' +
                '</div>' +
                '<div class="ai-btn-row">' +
                    '<button class="ai-btn is-primary" type="button" id="aiSaveCfgBtn">保存设置</button>' +
                    '<button class="ai-btn" type="button" id="aiTestConnBtn">测试连接</button>' +
                '</div>' +
                '<div class="ai-status-msg" id="aiTestStatus" hidden></div>' +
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
        '</section>';

    function mountUi() {
        if (!document.body) return;
        document.body.appendChild(ballEl);
        document.body.appendChild(selPopEl);
        document.body.appendChild(backdropEl);
        document.body.appendChild(panelEl);
        applyBallPosition();
        applyPanelLayout();
        syncSettingsForm();
        renderMessages();
    }

    /* ===== DOM 引用获取 ===== */
    function $(id) { return panelEl.querySelector('#' + id); }

    /* ===== 面板布局（抽屉左/右 & 悬浮小窗拖动） ===== */
    function clampFloatPos(x, y) {
        var w = Math.min(430, window.innerWidth * 0.92);
        var h = Math.min(640, window.innerHeight * 0.84);
        var maxX = Math.max(8, window.innerWidth - w - 8);
        var maxY = Math.max(8, window.innerHeight - h - 8);
        return {
            x: Math.max(8, Math.min(maxX, x)),
            y: Math.max(8, Math.min(maxY, y))
        };
    }

    function applyPanelLayout() {
        var btnLayout = $('aiBtnLayout');
        var btnSide = $('aiBtnSide');
        panelEl.classList.remove('mode-drawer', 'mode-float', 'side-left', 'side-right');

        if (ui.mode === 'float') {
            panelEl.classList.add('mode-float');
            if (btnLayout) btnLayout.textContent = '抽屉';
            if (btnSide) btnSide.hidden = true;
            var defX = window.innerWidth - Math.min(430, window.innerWidth * 0.92) - 20;
            var defY = Math.max(68, (window.innerHeight - Math.min(640, window.innerHeight * 0.84)) / 2);
            var pos = clampFloatPos(
                typeof ui.floatX === 'number' ? ui.floatX : defX,
                typeof ui.floatY === 'number' ? ui.floatY : defY
            );
            panelEl.style.left = pos.x + 'px';
            panelEl.style.top = pos.y + 'px';
            panelEl.style.right = 'auto';
            panelEl.style.bottom = 'auto';
        } else {
            panelEl.classList.add('mode-drawer', ui.side === 'left' ? 'side-left' : 'side-right');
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
    }

    function setView(view) {
        activeView = view;
        $('aiViewChat').hidden = view !== 'chat';
        $('aiViewHistory').hidden = view !== 'history';
        $('aiViewSettings').hidden = view !== 'settings';
        $('aiBtnHistory').classList.toggle('is-active', view === 'history');
        $('aiBtnSettings').classList.toggle('is-active', view === 'settings');
        if (view === 'history') renderHistoryList();
        if (view === 'settings') syncSettingsForm();
    }

    function setOpen(open) {
        isOpen = !!open;
        panelEl.classList.toggle('is-open', isOpen);
        panelEl.setAttribute('aria-hidden', String(!isOpen));
        backdropEl.classList.toggle('is-open', isOpen && isMobileViewport());
        if (isOpen) {
            applyPanelLayout();
            if (activeView === 'chat') {
                var input = $('aiInput');
                if (input && !isMobileViewport()) input.focus({ preventScroll: true });
            }
        }
    }

    /* ===== 可拖动贴边圆球 ===== */
    function applyBallPosition() {
        var topPx = Math.round(Math.max(64, Math.min(window.innerHeight - 68, window.innerHeight * ballPos.topRatio)));
        ballEl.style.top = topPx + 'px';
        if (ballPos.side === 'left') {
            ballEl.style.left = '12px';
            ballEl.style.right = 'auto';
        } else {
            ballEl.style.left = (window.innerWidth - 60) + 'px';
            ballEl.style.right = 'auto';
        }
    }

    (function bindBallDrag() {
        var startX = 0, startY = 0, origL = 0, origT = 0, moved = false, dragging = false;
        ballEl.addEventListener('pointerdown', function (e) {
            dragging = true;
            moved = false;
            startX = e.clientX;
            startY = e.clientY;
            var rect = ballEl.getBoundingClientRect();
            origL = rect.left;
            origT = rect.top;
            ballEl.classList.add('is-dragging');
            try { ballEl.setPointerCapture(e.pointerId); } catch (err) {}
        });
        ballEl.addEventListener('pointermove', function (e) {
            if (!dragging) return;
            var dx = e.clientX - startX;
            var dy = e.clientY - startY;
            if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
            if (!moved) return;
            var nextL = Math.max(6, Math.min(window.innerWidth - 54, origL + dx));
            var nextT = Math.max(58, Math.min(window.innerHeight - 58, origT + dy));
            ballEl.style.left = nextL + 'px';
            ballEl.style.top = nextT + 'px';
        });
        function finishDrag() {
            if (!dragging) return;
            dragging = false;
            ballEl.classList.remove('is-dragging');
            if (!moved) {
                setOpen(!isOpen);
                return;
            }
            var rect = ballEl.getBoundingClientRect();
            ballPos.side = (rect.left + rect.width / 2) < (window.innerWidth / 2) ? 'left' : 'right';
            ballPos.topRatio = Math.max(0.1, Math.min(0.88, rect.top / Math.max(1, window.innerHeight)));
            writeJson(STORAGE_BALL, ballPos);
            applyBallPosition();
        }
        ballEl.addEventListener('pointerup', finishDrag);
        ballEl.addEventListener('pointercancel', finishDrag);
    })();

    /* ===== 悬浮小窗标题栏拖动 ===== */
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
            var pos = clampFloatPos(origX + (e.clientX - startX), origY + (e.clientY - startY));
            ui.floatX = pos.x;
            ui.floatY = pos.y;
            panelEl.style.left = pos.x + 'px';
            panelEl.style.top = pos.y + 'px';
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

    /* ===== 设置表单联动 ===== */
    function updatePresetMeta(presetKey, overwriteFields) {
        var p = PRESETS[presetKey] || PRESETS.custom;
        var guideEl = $('aiPresetGuide');
        var urlField = $('aiBaseUrlField');
        var urlInput = $('aiBaseUrlInput');
        var modelInput = $('aiModelInput');
        var dataList = $('aiModelSuggestions');

        if (guideEl) {
            guideEl.innerHTML = escapeHtml(p.guide) +
                (p.keyUrl ? ' <a href="' + p.keyUrl + '" target="_blank" rel="noopener noreferrer">前往获取 API Key ↗</a>' : '');
        }
        if (urlField) urlField.hidden = presetKey !== 'custom';
        if (dataList) {
            dataList.innerHTML = (p.models || []).map(function (m) {
                return '<option value="' + escapeHtml(m) + '"></option>';
            }).join('');
        }
        if (overwriteFields) {
            if (urlInput && presetKey !== 'custom') urlInput.value = p.baseUrl;
            if (modelInput && p.defaultModel) modelInput.value = p.defaultModel;
        }
    }

    function syncModelPill() {
        var dot = $('aiModelDot');
        var nameEl = $('aiModelName');
        var hasKey = Boolean(cfg.apiKey && cfg.apiKey.trim());
        if (dot) dot.classList.toggle('is-ready', hasKey);
        if (nameEl) {
            var p = PRESETS[cfg.preset] || PRESETS.custom;
            nameEl.textContent = hasKey
                ? ((p.name.split('（')[0] || 'AI') + ' · ' + (cfg.model || '未填模型'))
                : '未配置 API Key（点击设置）';
        }
    }

    function syncSettingsForm() {
        $('aiPresetSelect').value = PRESETS[cfg.preset] ? cfg.preset : 'custom';
        $('aiApiKeyInput').value = cfg.apiKey || '';
        $('aiBaseUrlInput').value = cfg.baseUrl || '';
        $('aiModelInput').value = cfg.model || '';
        $('aiSelSwitch').checked = Boolean(cfg.selectionAsk);
        $('aiSysPromptInput').value = cfg.systemPrompt || '';
        updatePresetMeta($('aiPresetSelect').value, false);
        syncModelPill();
    }

    function collectCfgFromForm() {
        var preset = $('aiPresetSelect').value || 'deepseek';
        var p = PRESETS[preset] || PRESETS.custom;
        cfg.preset = preset;
        cfg.apiKey = ($('aiApiKeyInput').value || '').trim();
        cfg.baseUrl = preset === 'custom'
            ? ($('aiBaseUrlInput').value || '').trim().replace(/\/+$/, '')
            : p.baseUrl;
        cfg.model = ($('aiModelInput').value || '').trim() || p.defaultModel;
        cfg.selectionAsk = Boolean($('aiSelSwitch').checked);
        cfg.systemPrompt = ($('aiSysPromptInput').value || '').trim();
        saveCfg();
        syncModelPill();
    }

    /* ===== 渲染对话与引导 ===== */
    function renderMessages() {
        var box = $('aiMessages');
        if (!box) return;
        var session = getActiveSession();
        box.innerHTML = '';

        if (!session.messages.length) {
            var hasKey = Boolean(cfg.apiKey && cfg.apiKey.trim());
            var guide = document.createElement('div');
            guide.className = 'ai-empty-guide';
            if (!hasKey) {
                guide.innerHTML =
                    '<h3>欢迎使用 AI 理论学习助手（测试版）</h3>' +
                    '<p>本功能采用 <strong>浏览器直连</strong> 模式：你的 API Key 仅保存在本机浏览器，绝不上传至本站服务器，也不消耗站长额度。</p>' +
                    '<ul class="ai-guide-list">' +
                        '<li><strong>免费体验推荐</strong>：智谱 GLM（<code>glm-4-flash</code> 免费）或硅基流动（注册送免费额度）；</li>' +
                        '<li><strong>深度理论对话推荐</strong>：DeepSeek、通义千问、Kimi；</li>' +
                        '<li>配置完成后，支持<strong>总结本页、解读观点、站内找书导览、划词解释（需在设置内开启）</strong>与本地历史导出。</li>' +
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
                    '<p>你可以直接提问马克思主义概念、询问站内资料入口，或点击上方「总结本页 / 解读核心观点」。</p>';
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
        box.appendChild(wrap);
        return bubble;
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

    /* ===== 历史列表渲染与导出 ===== */
    function renderHistoryList() {
        var list = $('aiHistoryList');
        if (!list) return;
        list.innerHTML = '';
        for (var i = 0; i < sessions.length; i++) {
            (function (s) {
                var row = document.createElement('div');
                row.className = 'ai-session-item' + (s.id === activeSessionId ? ' is-active' : '');
                var d = new Date(s.updatedAt || Date.now());
                var timeStr = (d.getMonth() + 1) + '-' + d.getDate() + ' ' +
                    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

                var mainBtn = document.createElement('button');
                mainBtn.type = 'button';
                mainBtn.className = 'ai-session-main';
                mainBtn.innerHTML =
                    '<span class="ai-session-title">' + escapeHtml(s.title || '新对话') + '</span>' +
                    '<span class="ai-session-meta">' + s.messages.length + ' 条消息 · ' + timeStr + '</span>';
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
                    if (!sessions.length) {
                        sessions = [{ id: 's-' + Date.now(), title: '新对话', updatedAt: Date.now(), messages: [] }];
                    }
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

    function exportCurrentSessionMarkdown() {
        var session = getActiveSession();
        if (!session.messages.length) {
            window.alert('当前对话暂无可导出的内容。');
            return;
        }
        var lines = ['# ' + (session.title || 'AI 学习笔记'), ''];
        for (var i = 0; i < session.messages.length; i++) {
            var m = session.messages[i];
            lines.push(m.role === 'user' ? '## 提问' : '## AI 回答');
            lines.push('');
            lines.push(m.content || '');
            lines.push('');
        }
        var blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = (session.title || 'ai-notes').replace(/[\\/:*?"<>|]/g, '_') + '.md';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    /* ===== 流式调用 OpenAI 兼容接口 ===== */
    function buildEndpointUrl(baseUrl) {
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
                st.textContent = '请先填写 API Key 并保存，即可开始对话。';
            }
            return;
        }

        var endpoint = buildEndpointUrl(cfg.baseUrl);
        if (!endpoint || !cfg.model) {
            setView('settings');
            return;
        }

        setView('chat');
        var session = getActiveSession();
        if (!session.messages.length) {
            session.title = displayPrompt.replace(/\s+/g, ' ').slice(0, 22) || '新对话';
        }
        var userMsg = { role: 'user', content: displayPrompt };
        var aiMsg = { role: 'assistant', content: '', reasoning: '' };
        session.messages.push(userMsg, aiMsg);
        session.updatedAt = Date.now();
        saveSessions();

        var box = $('aiMessages');
        if (session.messages.length === 2) box.innerHTML = '';
        appendMessageNode(userMsg);
        var aiBubble = appendMessageNode(aiMsg);
        box.scrollTop = box.scrollHeight;

        var sendBtn = $('aiSendBtn');
        sendBtn.textContent = '停止';
        sendBtn.classList.add('is-stop');

        var sysText = cfg.systemPrompt || DEFAULT_SYSTEM_PROMPT;
        if (extraSystemContext) {
            sysText += '\n\n以下是用户当前正在浏览的页面上下文，请结合此内容作答：\n' + extraSystemContext;
        }

        /* 保留最近 12 条对话历史避免超长 */
        var apiMessages = [{ role: 'system', content: sysText }];
        var historySlice = session.messages.slice(0, -1).slice(-12);
        for (var i = 0; i < historySlice.length; i++) {
            if (!historySlice[i].error) {
                apiMessages.push({ role: historySlice[i].role, content: historySlice[i].content });
            }
        }

        activeAbort = new AbortController();
        try {
            var res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + cfg.apiKey.trim()
                },
                body: JSON.stringify({
                    model: cfg.model,
                    messages: apiMessages,
                    stream: true
                }),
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
                            var delta = json && json.choices && json.choices[0] && json.choices[0].delta;
                            if (delta) {
                                if (delta.reasoning_content) aiMsg.reasoning += delta.reasoning_content;
                                if (delta.content) aiMsg.content += delta.content;
                                updateBubbleContent(aiBubble, aiMsg);
                                box.scrollTop = box.scrollHeight;
                            }
                        } catch (parseErr) {}
                    }
                }
            } else {
                var data = await res.json();
                aiMsg.content = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
                updateBubbleContent(aiBubble, aiMsg);
            }

            if (!aiMsg.content) {
                aiMsg.content = '（接口未返回文本内容，请检查模型名称是否正确。）';
                updateBubbleContent(aiBubble, aiMsg);
            }
        } catch (err) {
            if (err && err.name === 'AbortError') {
                if (!aiMsg.content) aiMsg.content = '（已手动停止生成）';
            } else {
                aiMsg.error = true;
                aiBubble.parentNode.classList.add('is-error');
                aiMsg.content = '请求失败：' + ((err && err.message) || '网络异常或该接口未开放浏览器跨域（CORS）访问。');
            }
            updateBubbleContent(aiBubble, aiMsg);
        } finally {
            activeAbort = null;
            sendBtn.textContent = '发送';
            sendBtn.classList.remove('is-stop');
            session.updatedAt = Date.now();
            saveSessions();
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
        var endpoint = buildEndpointUrl(cfg.baseUrl);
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
            var res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + cfg.apiKey
                },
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
            st.textContent = '连接失败：' + ((err && err.message) || '请检查 API Key、模型名或接口 CORS 支持。');
        }
    }

    /* ===== 划词快捷解释（默认关闭，需用户在设置中手动开启） ===== */
    var lastSelectedText = '';
    function hideSelectionPop() {
        selPopEl.hidden = true;
    }

    function checkSelectionPop() {
        if (!cfg.selectionAsk) {
            hideSelectionPop();
            return;
        }
        if (document.documentElement.getAttribute('data-ai-entry') === 'off') {
            hideSelectionPop();
            return;
        }
        var sel = window.getSelection ? window.getSelection() : null;
        if (!sel || sel.isCollapsed || !sel.rangeCount) {
            hideSelectionPop();
            return;
        }
        var anchor = sel.anchorNode;
        if (anchor && panelEl.contains(anchor.nodeType === 1 ? anchor : anchor.parentNode)) {
            hideSelectionPop();
            return;
        }
        var text = String(sel.toString() || '').replace(/\s+/g, ' ').trim();
        if (text.length < 2 || text.length > 600) {
            hideSelectionPop();
            return;
        }
        var rect = sel.getRangeAt(0).getBoundingClientRect();
        if (!rect || (!rect.width && !rect.height)) {
            hideSelectionPop();
            return;
        }
        lastSelectedText = text;
        var left = Math.max(10, Math.min(window.innerWidth - 150, rect.left + rect.width / 2 - 64));
        var top = rect.top > 48 ? (rect.top - 44) : Math.min(window.innerHeight - 46, rect.bottom + 8);
        selPopEl.style.left = Math.round(left) + 'px';
        selPopEl.style.top = Math.round(top) + 'px';
        selPopEl.hidden = false;
    }

    selPopEl.addEventListener('click', function () {
        var text = lastSelectedText;
        hideSelectionPop();
        if (!text) return;
        setOpen(true);
        sendChatMessage('请结合上下文通俗解释下面这段文字的含义与理论背景：\n\n“' + text + '”', extractPageContext());
    });

    document.addEventListener('mouseup', function () { window.setTimeout(checkSelectionPop, 20); });
    document.addEventListener('touchend', function () { window.setTimeout(checkSelectionPop, 80); });
    document.addEventListener('mousedown', function (e) {
        if (e.target !== selPopEl) hideSelectionPop();
    });

    /* ===== 事件绑定 ===== */
    function bindEvents() {
        $('aiBtnClose').addEventListener('click', function () { setOpen(false); });
        backdropEl.addEventListener('click', function () { setOpen(false); });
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

        $('aiBtnHistory').addEventListener('click', function () {
            setView(activeView === 'history' ? 'chat' : 'history');
        });
        $('aiBtnSettings').addEventListener('click', function () {
            setView(activeView === 'settings' ? 'chat' : 'settings');
        });
        $('aiModelPill').addEventListener('click', function () { setView('settings'); });
        $('aiBtnBackFromHistory').addEventListener('click', function () { setView('chat'); });
        $('aiBtnBackFromSettings').addEventListener('click', function () { setView('chat'); });

        $('aiBtnNewChat').addEventListener('click', function () {
            var s = { id: 's-' + Date.now(), title: '新对话', updatedAt: Date.now(), messages: [] };
            sessions.unshift(s);
            activeSessionId = s.id;
            saveSessions();
            setView('chat');
            renderMessages();
        });

        $('aiBtnExport').addEventListener('click', exportCurrentSessionMarkdown);

        $('aiBtnClearAll').addEventListener('click', function () {
            if (!window.confirm('确定清空本地保存的全部 AI 对话记录吗？')) return;
            sessions = [{ id: 's-' + Date.now(), title: '新对话', updatedAt: Date.now(), messages: [] }];
            activeSessionId = sessions[0].id;
            saveSessions();
            renderHistoryList();
            renderMessages();
        });

        $('aiPresetSelect').addEventListener('change', function () {
            updatePresetMeta(this.value, true);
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
            if (activeAbort) {
                activeAbort.abort();
                return;
            }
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

        /* 顶栏 AI 按钮触发 */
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

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            mountUi();
            bindEvents();
        });
    } else {
        mountUi();
        bindEvents();
    }
})();
