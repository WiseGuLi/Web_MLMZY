/* =====================================================================
   本地配置文件导入 / 导出（“物理版登录 / 登出”，main 与 beta 通用）
   - 支持按模块自由勾选导出、导入（合并 / 覆盖）与清空本机数据
   - AI API Key 默认不勾选导出，手动勾选时给出明文安全提醒
   - 挂载：window.MlmzyProfileIO
   ===================================================================== */
(function () {
    'use strict';

    if (window.MlmzyProfileIO) return;

    var STYLE_ID = 'mlmzy-profile-io-style';
    var MODAL_ID = 'mlmzyProfileIOModal';

    var SETTING_KEYS = [
        'mlmzy-appearance-theme',
        'mlmzy-appearance-font',
        'mlmzy-appearance-nav',
        'mlmzy-appearance-motion',
        'mlmzy-appearance-lang',
        'mlmzy-article-font-size',
        'mlmzy-article-line-height',
        'mlmzy-library-view-mode',
        'mlmzy-library-detail-wide',
        'mlmzy-library-detail-narrow'
    ];

    var AI_CFG_KEY = 'mlmzy-ai-config-v1';
    var AI_CHATS_KEY = 'mlmzy-ai-sessions-v1';
    var AI_UI_KEY = 'mlmzy-ai-ui-v1';
    var COLLECTIONS_KEY = 'mlmzy_collections_v1';
    var HISTORY_KEY = 'mlmzy-browse-history-v1';

    function lsGet(key) {
        try { return window.localStorage.getItem(key); } catch (e) { return null; }
    }

    function lsSet(key, val) {
        try {
            if (val === null || val === undefined) window.localStorage.removeItem(key);
            else window.localStorage.setItem(key, String(val));
        } catch (e) {}
    }

    function lsJson(key, fallback) {
        try {
            var raw = window.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function hasBetaFeatures() {
        return Boolean(window.MlmzyAuth || window.MlmzyCollections || window.MlmzyAI || lsGet(AI_CFG_KEY) || lsGet(COLLECTIONS_KEY));
    }

    function collectSettings() {
        var out = {};
        SETTING_KEYS.forEach(function (k) {
            var v = lsGet(k);
            if (v !== null && v !== '') out[k] = v;
        });
        return out;
    }

    function applySettings(settings) {
        if (!settings || typeof settings !== 'object') return;
        SETTING_KEYS.forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(settings, k) && settings[k] !== null && settings[k] !== '') {
                lsSet(k, String(settings[k]));
            }
        });
    }

    function collectAiBundle(includeApiKeys) {
        var cfg = lsJson(AI_CFG_KEY, null);
        var chats = lsJson(AI_CHATS_KEY, []);
        var ui = lsJson(AI_UI_KEY, null);
        var cleanCfg = null;
        if (cfg && typeof cfg === 'object') {
            cleanCfg = JSON.parse(JSON.stringify(cfg));
            if (!includeApiKeys) {
                if (cleanCfg.apiKey) cleanCfg.apiKey = '';
                if (cleanCfg.presetKeys && typeof cleanCfg.presetKeys === 'object') {
                    Object.keys(cleanCfg.presetKeys).forEach(function (k) { cleanCfg.presetKeys[k] = ''; });
                }
                if (cleanCfg.keys && typeof cleanCfg.keys === 'object') {
                    Object.keys(cleanCfg.keys).forEach(function (k) { cleanCfg.keys[k] = ''; });
                }
                if (cleanCfg.providers && typeof cleanCfg.providers === 'object') {
                    Object.keys(cleanCfg.providers).forEach(function (p) {
                        if (cleanCfg.providers[p] && typeof cleanCfg.providers[p] === 'object') {
                            cleanCfg.providers[p].apiKey = '';
                        }
                    });
                }
            }
        }
        return {
            cfg: cleanCfg,
            ui: ui,
            chats: Array.isArray(chats) ? chats : [],
            includesApiKeys: Boolean(includeApiKeys)
        };
    }

    function buildExportPayload(opts) {
        var payload = {
            schema: 'mlmzy-profile-v1',
            exportedAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' +08:00',
            modules: {}
        };
        if (opts.settings) {
            payload.modules.settings = collectSettings();
        }
        if (opts.history) {
            payload.modules.history = window.MlmzyHistory
                ? window.MlmzyHistory.list()
                : lsJson(HISTORY_KEY, []);
        }
        if (opts.collections) {
            if (window.MlmzyCollections && typeof window.MlmzyCollections.list === 'function') {
                payload.modules.collections = window.MlmzyCollections.list();
            } else {
                var colRaw = lsJson(COLLECTIONS_KEY, { items: [] });
                payload.modules.collections = Array.isArray(colRaw && colRaw.items) ? colRaw.items : [];
            }
        }
        if (opts.ai) {
            payload.modules.ai = collectAiBundle(Boolean(opts.includeApiKeys));
        }
        return payload;
    }

    function downloadJson(obj) {
        var text = JSON.stringify(obj, null, 2);
        var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var u8 = new Date(Date.now() + 8 * 3600 * 1000);
        var stamp = u8.toISOString().slice(0, 10).replace(/-/g, '');
        var a = document.createElement('a');
        a.href = url;
        a.download = 'mlmzy-profile-' + stamp + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    function applyImportedData(parsed, selected, mode) {
        var mods = parsed && parsed.modules ? parsed.modules : {};
        var isMerge = mode !== 'overwrite';

        if (selected.settings && mods.settings) {
            if (!isMerge) {
                SETTING_KEYS.forEach(function (k) { lsSet(k, null); });
            }
            applySettings(mods.settings);
        }

        if (selected.history && Array.isArray(mods.history)) {
            if (window.MlmzyHistory) {
                if (isMerge) window.MlmzyHistory.merge(mods.history, false);
                else window.MlmzyHistory.replaceAll(mods.history, false);
            } else {
                lsSet(HISTORY_KEY, JSON.stringify(mods.history));
            }
        }

        if (selected.collections && Array.isArray(mods.collections)) {
            if (window.MlmzyCollections && typeof window.MlmzyCollections.importItems === 'function') {
                window.MlmzyCollections.importItems(mods.collections, isMerge ? 'merge' : 'overwrite');
            } else {
                var curCol = lsJson(COLLECTIONS_KEY, { items: [] });
                var curItems = Array.isArray(curCol && curCol.items) ? curCol.items : [];
                var finalCol = [];
                if (isMerge) {
                    var seen = Object.create(null);
                    curItems.concat(mods.collections).forEach(function (it) {
                        if (!it || !it.id || seen[it.id]) return;
                        seen[it.id] = true;
                        finalCol.push(it);
                    });
                } else {
                    finalCol = mods.collections.slice(0, 300);
                }
                lsSet(COLLECTIONS_KEY, JSON.stringify({ items: finalCol, updatedAt: Date.now() }));
            }
        }

        if (selected.ai && mods.ai && typeof mods.ai === 'object') {
            if (mods.ai.ui && typeof mods.ai.ui === 'object') {
                lsSet(AI_UI_KEY, JSON.stringify(mods.ai.ui));
            }
            if (mods.ai.cfg && typeof mods.ai.cfg === 'object') {
                var curCfg = lsJson(AI_CFG_KEY, {}) || {};
                var nextCfg = Object.assign({}, isMerge ? curCfg : {}, mods.ai.cfg);
                if (!mods.ai.includesApiKeys && isMerge) {
                    if (curCfg.apiKey && !nextCfg.apiKey) nextCfg.apiKey = curCfg.apiKey;
                    if (curCfg.keys && typeof curCfg.keys === 'object') {
                        nextCfg.keys = Object.assign({}, curCfg.keys, nextCfg.keys || {});
                        Object.keys(curCfg.keys).forEach(function (k) {
                            if (curCfg.keys[k] && !nextCfg.keys[k]) nextCfg.keys[k] = curCfg.keys[k];
                        });
                    }
                }
                lsSet(AI_CFG_KEY, JSON.stringify(nextCfg));
            }
            if (Array.isArray(mods.ai.chats)) {
                var curChats = lsJson(AI_CHATS_KEY, []);
                if (!Array.isArray(curChats)) curChats = [];
                var nextChats = [];
                if (isMerge) {
                    var cmap = Object.create(null);
                    curChats.concat(mods.ai.chats).forEach(function (c) {
                        if (!c || !c.id) return;
                        if (!cmap[c.id] || (c.updatedAt || 0) > (cmap[c.id].updatedAt || 0)) {
                            cmap[c.id] = c;
                        }
                    });
                    nextChats = Object.keys(cmap).map(function (k) { return cmap[k]; })
                        .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); })
                        .slice(0, 30);
                } else {
                    nextChats = mods.ai.chats.slice(0, 30);
                }
                lsSet(AI_CHATS_KEY, JSON.stringify(nextChats));
            }
        }
    }

    function clearSelectedLocalData(selected) {
        if (selected.settings) {
            SETTING_KEYS.forEach(function (k) { lsSet(k, null); });
        }
        if (selected.history) {
            if (window.MlmzyHistory) window.MlmzyHistory.clear();
            else lsSet(HISTORY_KEY, null);
        }
        if (selected.collections) {
            lsSet(COLLECTIONS_KEY, null);
        }
        if (selected.ai) {
            lsSet(AI_CFG_KEY, null);
            lsSet(AI_CHATS_KEY, null);
            lsSet(AI_UI_KEY, null);
        }
    }

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent =
            '.mlmzy-pio-modal{position:fixed;inset:0;z-index:1650;display:flex;align-items:center;justify-content:center;padding:16px;overscroll-behavior:none;font-family:var(--sans,system-ui,-apple-system,sans-serif);}' +
            '.mlmzy-pio-modal[hidden]{display:none !important;}' +
            '.mlmzy-pio-backdrop{position:absolute;inset:0;background:rgba(14,14,16,.58);backdrop-filter:blur(3px);touch-action:none;}' +
            '.mlmzy-pio-panel{position:relative;z-index:1;width:min(540px,100%);max-height:calc(100dvh - 32px);overflow-y:auto;overscroll-behavior:contain;padding:22px;border:1px solid var(--line,#e2ddd2);border-top:3px solid var(--red,#9e1414);border-radius:10px;background:var(--card,#fffefb);color:var(--ink,#1d1b19);box-shadow:0 22px 54px rgba(0,0,0,.28);}' +
            '.mlmzy-pio-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}' +
            '.mlmzy-pio-kicker{color:var(--red,#9e1414);font-size:14px;font-weight:700;letter-spacing:.05em;}' +
            '.mlmzy-pio-title{margin-top:2px;font-family:var(--serif,serif);font-size:21px;font-weight:700;line-height:1.35;}' +
            '.mlmzy-pio-close{width:34px;height:34px;border:1px solid var(--line,#e2ddd2);border-radius:6px;background:var(--paper,#faf9f5);color:var(--muted,#68625b);font-size:22px;line-height:1;cursor:pointer;flex-shrink:0;}' +
            '.mlmzy-pio-close:hover{border-color:var(--red,#9e1414);color:var(--red,#9e1414);}' +
            '.mlmzy-pio-desc{margin-top:8px;color:var(--muted,#68625b);font-size:14px;line-height:1.65;}' +
            '.mlmzy-pio-tabs{display:flex;gap:6px;margin-top:16px;padding:4px;border:1px solid var(--line,#e2ddd2);border-radius:8px;background:var(--paper-deep,#f1efe9);}' +
            '.mlmzy-pio-tab{flex:1;min-height:36px;padding:5px 10px;border:0;border-radius:6px;background:transparent;color:var(--ink-soft,#302d2a);font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;}' +
            '.mlmzy-pio-tab[aria-selected="true"]{background:var(--red-fill,#9e1414);color:var(--on-red,#fffaf2);}' +
            '.mlmzy-pio-pane{margin-top:16px;}' +
            '.mlmzy-pio-pane[hidden]{display:none;}' +
            '.mlmzy-pio-checks{display:flex;flex-direction:column;gap:10px;}' +
            '.mlmzy-pio-check{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--line,#e2ddd2);border-radius:7px;background:var(--paper,#faf9f5);cursor:pointer;font-size:15px;line-height:1.5;}' +
            '.mlmzy-pio-check input{width:18px;height:18px;margin-top:3px;accent-color:var(--red,#9e1414);flex-shrink:0;}' +
            '.mlmzy-pio-check small{display:block;color:var(--muted,#68625b);font-size:14px;line-height:1.5;}' +
            '.mlmzy-pio-subcheck{margin-left:24px;border-style:dashed;}' +
            '.mlmzy-pio-warn{margin-top:8px;padding:9px 12px;border:1px solid rgba(158,20,20,.35);border-radius:6px;background:rgba(158,20,20,.08);color:var(--red,#9e1414);font-size:14px;line-height:1.55;}' +
            '.mlmzy-pio-warn[hidden]{display:none;}' +
            '.mlmzy-pio-radios{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;}' +
            '.mlmzy-pio-radio{flex:1;min-width:160px;display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border:1px solid var(--line,#e2ddd2);border-radius:7px;background:var(--paper,#faf9f5);cursor:pointer;font-size:14px;}' +
            '.mlmzy-pio-radio input{margin-top:3px;accent-color:var(--red,#9e1414);}' +
            '.mlmzy-pio-actions{margin-top:16px;display:flex;flex-wrap:wrap;gap:10px;}' +
            '.mlmzy-pio-btn{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:6px 18px;border:1px solid var(--line,#e2ddd2);border-radius:6px;background:var(--paper,#faf9f5);color:var(--ink,#1d1b19);font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;}' +
            '.mlmzy-pio-btn.is-primary{background:var(--red-fill,#9e1414);border-color:var(--red-fill,#9e1414);color:var(--on-red,#fffaf2);width:100%;}' +
            '.mlmzy-pio-btn.is-danger{background:var(--red-fill,#9e1414);border-color:var(--red-fill,#9e1414);color:var(--on-red,#fffaf2);width:100%;}' +
            '.mlmzy-pio-btn:disabled{opacity:.5;cursor:not-allowed;}' +
            '.mlmzy-pio-status{margin-top:12px;padding:10px 12px;border-radius:6px;font-size:14px;line-height:1.55;}' +
            '.mlmzy-pio-status[hidden]{display:none;}' +
            '.mlmzy-pio-status.is-ok{background:rgba(30,122,67,.1);border:1px solid rgba(30,122,67,.35);color:#1e7a43;}' +
            'html[data-theme="dark"] .mlmzy-pio-status.is-ok{color:#7ee2a8;}' +
            '.mlmzy-pio-status.is-err{background:rgba(158,20,20,.1);border:1px solid rgba(158,20,20,.35);color:var(--red,#9e1414);}' +
            '.mlmzy-pio-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);opacity:0;}';
        document.head.appendChild(style);
    }

    var modalEl = null;
    var parsedImport = null;

    function closeModal() {
        if (!modalEl || modalEl.hidden) return;
        modalEl.hidden = true;
        if (window.MlmzyModalLock) window.MlmzyModalLock.unlock('profile-io');
    }

    function setMsg(el, ok, text) {
        if (!el) return;
        if (!text) { el.hidden = true; el.textContent = ''; return; }
        el.textContent = text;
        el.className = 'mlmzy-pio-status ' + (ok ? 'is-ok' : 'is-err');
        el.hidden = false;
    }

    function ensureModal() {
        if (modalEl) return modalEl;
        ensureStyle();
        var isBeta = hasBetaFeatures();

        var wrap = document.createElement('div');
        wrap.id = MODAL_ID;
        wrap.className = 'mlmzy-pio-modal';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.setAttribute('aria-labelledby', 'mlmzyPioTitle');
        wrap.hidden = true;

        var betaExportChecks = isBeta
            ? '<label class="mlmzy-pio-check"><input type="checkbox" id="pioExpCollections" checked /><span><strong>我的收藏</strong><small>已收藏的理论文章、文库书目与学习箴言</small></span></label>' +
              '<label class="mlmzy-pio-check"><input type="checkbox" id="pioExpAi" checked /><span><strong>AI 助手设置与聊天记录</strong><small>默认模型、外观位置与本地对话记录（默认不含 API Key）</small></span></label>' +
              '<label class="mlmzy-pio-check mlmzy-pio-subcheck"><input type="checkbox" id="pioExpApiKey" /><span><strong>同时导出 AI API Key（默认关闭）</strong><small>密钥将以明文写入文件，请勿分享给他人</small></span></label>' +
              '<div class="mlmzy-pio-warn" id="pioApiKeyWarn" hidden>安全提示：已勾选包含 AI API Key。导出的 JSON 文件内含您的明文密钥，请仅存放在个人受信任设备中。</div>'
            : '';

        var betaClearChecks = isBeta
            ? '<label class="mlmzy-pio-check"><input type="checkbox" id="pioClrCollections" /><span><strong>清空本机收藏</strong><small>仅清除当前浏览器离线收藏</small></span></label>' +
              '<label class="mlmzy-pio-check"><input type="checkbox" id="pioClrAi" /><span><strong>清空本机 AI 配置、API Key 与对话</strong><small>移除所有本地保存的密钥与聊天记录</small></span></label>'
            : '';

        wrap.innerHTML =
            '<div class="mlmzy-pio-backdrop" data-pio-close="1"></div>' +
            '<div class="mlmzy-pio-panel">' +
                '<div class="mlmzy-pio-head">' +
                    '<div>' +
                        '<div class="mlmzy-pio-kicker">隐私优先 · 物理版登录 / 登出</div>' +
                        '<h2 class="mlmzy-pio-title" id="mlmzyPioTitle">本地配置文件导入 / 导出</h2>' +
                    '</div>' +
                    '<button type="button" class="mlmzy-pio-close" data-pio-close="1" aria-label="关闭窗口">×</button>' +
                '</div>' +
                '<p class="mlmzy-pio-desc">无需注册云端账号，可将本机偏好、浏览历史与收藏导出为本地配置文件，在任意设备导入恢复，或离开公用设备时一键清空。</p>' +
                '<div class="mlmzy-pio-tabs" role="tablist">' +
                    '<button type="button" class="mlmzy-pio-tab" role="tab" data-pio-tab="export" aria-selected="true">导出配置</button>' +
                    '<button type="button" class="mlmzy-pio-tab" role="tab" data-pio-tab="import" aria-selected="false">导入恢复</button>' +
                    '<button type="button" class="mlmzy-pio-tab" role="tab" data-pio-tab="clear" aria-selected="false">清空本机</button>' +
                '</div>' +

                '<div class="mlmzy-pio-pane" id="pioPaneExport">' +
                    '<div class="mlmzy-pio-checks">' +
                        '<label class="mlmzy-pio-check"><input type="checkbox" id="pioExpSettings" checked /><span><strong>外观与阅读偏好</strong><small>深浅色、字体、顶底栏、语言、文章字号行距与文库视图</small></span></label>' +
                        '<label class="mlmzy-pio-check"><input type="checkbox" id="pioExpHistory" checked /><span><strong>最近浏览历史</strong><small>最近看过的文章、文库书目与学习箴言</small></span></label>' +
                        betaExportChecks +
                    '</div>' +
                    '<div class="mlmzy-pio-actions">' +
                        '<button type="button" class="mlmzy-pio-btn is-primary" id="pioBtnDoExport">下载本地配置文件 (.json)</button>' +
                    '</div>' +
                    '<div class="mlmzy-pio-status" id="pioExpStatus" hidden></div>' +
                '</div>' +

                '<div class="mlmzy-pio-pane" id="pioPaneImport" hidden>' +
                    '<input type="file" id="pioFileInput" class="mlmzy-pio-sr" accept=".json,application/json" />' +
                    '<label class="mlmzy-pio-btn" for="pioFileInput" id="pioPickFileLabel" role="button" tabindex="0">选择 .json 配置文件</label>' +
                    '<div id="pioImportPreview" hidden style="margin-top:14px;">' +
                        '<div class="mlmzy-pio-checks" id="pioImpChecks"></div>' +
                        '<div class="mlmzy-pio-radios">' +
                            '<label class="mlmzy-pio-radio"><input type="radio" name="pioImpMode" value="merge" checked /><span><strong>合并（推荐）</strong><br/>保留本机原有数据并补入新项</span></label>' +
                            '<label class="mlmzy-pio-radio"><input type="radio" name="pioImpMode" value="overwrite" /><span><strong>覆盖</strong><br/>用导入文件替换所选模块</span></label>' +
                        '</div>' +
                        '<div class="mlmzy-pio-actions">' +
                            '<button type="button" class="mlmzy-pio-btn is-primary" id="pioBtnDoImport">确认导入并刷新页面</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mlmzy-pio-status" id="pioImpStatus" hidden></div>' +
                '</div>' +

                '<div class="mlmzy-pio-pane" id="pioPaneClear" hidden>' +
                    '<div class="mlmzy-pio-checks">' +
                        '<label class="mlmzy-pio-check"><input type="checkbox" id="pioClrSettings" /><span><strong>重置外观与阅读偏好</strong><small>恢复默认主题、字体、语言与文库视图</small></span></label>' +
                        '<label class="mlmzy-pio-check"><input type="checkbox" id="pioClrHistory" checked /><span><strong>清空最近浏览历史</strong><small>删除本机全部浏览记录</small></span></label>' +
                        betaClearChecks +
                    '</div>' +
                    '<div class="mlmzy-pio-actions">' +
                        '<button type="button" class="mlmzy-pio-btn is-danger" id="pioBtnDoClear">清空所选本机数据</button>' +
                    '</div>' +
                    '<div class="mlmzy-pio-status" id="pioClrStatus" hidden></div>' +
                '</div>' +
            '</div>';

        document.body.appendChild(wrap);
        modalEl = wrap;

        wrap.addEventListener('click', function (ev) {
            if (ev.target && ev.target.closest('[data-pio-close]')) closeModal();
        });
        document.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape' && modalEl && !modalEl.hidden) closeModal();
        });

        var tabs = wrap.querySelectorAll('[data-pio-tab]');
        var panes = {
            export: wrap.querySelector('#pioPaneExport'),
            import: wrap.querySelector('#pioPaneImport'),
            clear: wrap.querySelector('#pioPaneClear')
        };
        tabs.forEach(function (t) {
            t.addEventListener('click', function () {
                var key = t.getAttribute('data-pio-tab');
                tabs.forEach(function (b) { b.setAttribute('aria-selected', String(b === t)); });
                Object.keys(panes).forEach(function (k) { panes[k].hidden = k !== key; });
            });
        });

        var expAi = wrap.querySelector('#pioExpAi');
        var expKey = wrap.querySelector('#pioExpApiKey');
        var keyWarn = wrap.querySelector('#pioApiKeyWarn');
        if (expAi && expKey && keyWarn) {
            expAi.addEventListener('change', function () {
                if (!expAi.checked) {
                    expKey.checked = false;
                    expKey.disabled = true;
                    keyWarn.hidden = true;
                } else {
                    expKey.disabled = false;
                }
            });
            expKey.addEventListener('change', function () {
                keyWarn.hidden = !expKey.checked;
            });
        }

        wrap.querySelector('#pioBtnDoExport').addEventListener('click', function () {
            var opts = {
                settings: wrap.querySelector('#pioExpSettings').checked,
                history: wrap.querySelector('#pioExpHistory').checked,
                collections: Boolean(wrap.querySelector('#pioExpCollections') && wrap.querySelector('#pioExpCollections').checked),
                ai: Boolean(expAi && expAi.checked),
                includeApiKeys: Boolean(expKey && expKey.checked)
            };
            if (!opts.settings && !opts.history && !opts.collections && !opts.ai) {
                setMsg(wrap.querySelector('#pioExpStatus'), false, '请至少勾选一项要导出的内容。');
                return;
            }
            var payload = buildExportPayload(opts);
            downloadJson(payload);
            setMsg(wrap.querySelector('#pioExpStatus'), true, '配置文件已生成并开始下载！');
        });

        var fileInput = wrap.querySelector('#pioFileInput');
        var impPreview = wrap.querySelector('#pioImportPreview');
        var impChecks = wrap.querySelector('#pioImpChecks');
        var impStatus = wrap.querySelector('#pioImpStatus');

        fileInput.addEventListener('change', function () {
            var file = fileInput.files && fileInput.files[0];
            fileInput.value = '';
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () {
                try {
                    var data = JSON.parse(String(reader.result || ''));
                    if (!data || data.schema !== 'mlmzy-profile-v1' || !data.modules) {
                        throw new Error('不是有效的马列毛主义学习站配置文件。');
                    }
                    parsedImport = data;
                    impChecks.innerHTML = '';
                    var m = data.modules;
                    var rows = [];
                    if (m.settings && Object.keys(m.settings).length) {
                        rows.push({ key: 'settings', label: '外观与阅读偏好', sub: '含 ' + Object.keys(m.settings).length + ' 项偏好设置' });
                    }
                    if (Array.isArray(m.history)) {
                        rows.push({ key: 'history', label: '最近浏览历史', sub: '含 ' + m.history.length + ' 条浏览记录' });
                    }
                    if (Array.isArray(m.collections) && hasBetaFeatures()) {
                        rows.push({ key: 'collections', label: '我的收藏', sub: '含 ' + m.collections.length + ' 条收藏' });
                    }
                    if (m.ai && typeof m.ai === 'object' && hasBetaFeatures()) {
                        var chatCnt = Array.isArray(m.ai.chats) ? m.ai.chats.length : 0;
                        rows.push({
                            key: 'ai',
                            label: 'AI 助手设置与聊天记录',
                            sub: '含 ' + chatCnt + ' 个会话' + (m.ai.includesApiKeys ? '（含 API Key）' : '（不含 API Key）')
                        });
                    }
                    if (!rows.length) {
                        impPreview.hidden = true;
                        setMsg(impStatus, false, '该配置文件中没有适用于当前版本的可导入模块。');
                        return;
                    }
                    rows.forEach(function (r) {
                        var lbl = document.createElement('label');
                        lbl.className = 'mlmzy-pio-check';
                        lbl.innerHTML = '<input type="checkbox" data-imp-mod="' + r.key + '" checked /><span><strong>' + r.label + '</strong><small>' + r.sub + '</small></span>';
                        impChecks.appendChild(lbl);
                    });
                    impPreview.hidden = false;
                    setMsg(impStatus, true, '已读取配置文件（导出时间：' + (data.exportedAt || '未知') + '），请勾选需要恢复的内容。');
                } catch (err) {
                    parsedImport = null;
                    impPreview.hidden = true;
                    setMsg(impStatus, false, '读取失败：' + (err && err.message ? err.message : 'JSON 格式错误'));
                }
            };
            reader.readAsText(file, 'utf-8');
        });

        wrap.querySelector('#pioBtnDoImport').addEventListener('click', function () {
            if (!parsedImport) return;
            var sel = {};
            var any = false;
            impChecks.querySelectorAll('[data-imp-mod]').forEach(function (cb) {
                if (cb.checked) {
                    sel[cb.getAttribute('data-imp-mod')] = true;
                    any = true;
                }
            });
            if (!any) {
                setMsg(impStatus, false, '请至少勾选一项要导入的内容。');
                return;
            }
            var modeEl = wrap.querySelector('input[name="pioImpMode"]:checked');
            var mode = modeEl ? modeEl.value : 'merge';
            applyImportedData(parsedImport, sel, mode);
            setMsg(impStatus, true, '导入成功，正在刷新页面以应用全部设置…');
            window.setTimeout(function () { window.location.reload(); }, 600);
        });

        wrap.querySelector('#pioBtnDoClear').addEventListener('click', function () {
            var sel = {
                settings: wrap.querySelector('#pioClrSettings').checked,
                history: wrap.querySelector('#pioClrHistory').checked,
                collections: Boolean(wrap.querySelector('#pioClrCollections') && wrap.querySelector('#pioClrCollections').checked),
                ai: Boolean(wrap.querySelector('#pioClrAi') && wrap.querySelector('#pioClrAi').checked)
            };
            if (!sel.settings && !sel.history && !sel.collections && !sel.ai) {
                setMsg(wrap.querySelector('#pioClrStatus'), false, '请至少勾选一项要清空的数据。');
                return;
            }
            if (!window.confirm('确定要清空所选的本机浏览器数据吗？此操作无法撤销（建议先导出备份）。')) return;
            clearSelectedLocalData(sel);
            setMsg(wrap.querySelector('#pioClrStatus'), true, '已清空所选本机数据，正在刷新页面…');
            window.setTimeout(function () { window.location.reload(); }, 500);
        });

        return wrap;
    }

    function openModal() {
        var el = ensureModal();
        el.hidden = false;
        if (window.MlmzyModalLock) window.MlmzyModalLock.lock('profile-io', el);
    }

    window.MlmzyProfileIO = {
        openModal: openModal,
        closeModal: closeModal,
        collectSettings: collectSettings,
        applySettings: applySettings,
        SETTING_KEYS: SETTING_KEYS
    };
})();
