/* =====================================================================
   全站「最近浏览」历史记录模块（main 与 beta 通用，纯 localStorage，上限 100 条）
   记录范围：理论文章、文库书籍/书架、首页学习箴言、专题与革命文艺页
   挂载：window.MlmzyHistory
   ===================================================================== */
(function () {
    'use strict';

    if (window.MlmzyHistory) return;

    var STORAGE_KEY = 'mlmzy-browse-history-v1';
    var MAX_ITEMS = 100;
    var STYLE_ID = 'mlmzy-history-style';

    function safeRead() {
        try {
            var raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            var parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function normalizeItem(raw) {
        if (!raw || typeof raw !== 'object') return null;
        var type = raw.type;
        if (type !== 'article' && type !== 'book' && type !== 'quote' && type !== 'page') {
            type = 'page';
        }
        var id = String(raw.id || '').trim().slice(0, 220);
        var title = String(raw.title || '').trim().slice(0, 200);
        if (!id || !title) return null;
        return {
            id: id,
            type: type,
            title: title,
            url: String(raw.url || '').trim().slice(0, 320),
            author: String(raw.author || '').trim().slice(0, 80),
            meta: String(raw.meta || '').trim().slice(0, 80),
            excerpt: String(raw.excerpt || '').trim().slice(0, 280),
            visitedAt: Number(raw.visitedAt) || Date.now()
        };
    }

    function safeWrite(items, silentCloud) {
        var clean = [];
        var seen = Object.create(null);
        for (var i = 0; i < items.length; i++) {
            var it = normalizeItem(items[i]);
            if (!it || seen[it.id]) continue;
            seen[it.id] = true;
            clean.push(it);
            if (clean.length >= MAX_ITEMS) break;
        }
        clean.sort(function (a, b) { return b.visitedAt - a.visitedAt; });
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        } catch (e) {}
        try {
            window.dispatchEvent(new CustomEvent('mlmzy:history-change', {
                detail: { count: clean.length, silentCloud: Boolean(silentCloud) }
            }));
        } catch (e) {}
        return clean;
    }

    function record(entry) {
        var it = normalizeItem(Object.assign({}, entry, { visitedAt: Date.now() }));
        if (!it) return null;
        var list = safeRead().filter(function (x) { return x && x.id !== it.id; });
        list.unshift(it);
        safeWrite(list, false);
        return it;
    }

    function list() {
        return safeRead().map(normalizeItem).filter(Boolean).sort(function (a, b) {
            return b.visitedAt - a.visitedAt;
        });
    }

    function remove(id) {
        var next = safeRead().filter(function (x) { return x && x.id !== id; });
        return safeWrite(next, false);
    }

    function clear() {
        return safeWrite([], false);
    }

    function merge(incoming, silentCloud) {
        var map = Object.create(null);
        var cur = list();
        cur.forEach(function (it) { map[it.id] = it; });
        (Array.isArray(incoming) ? incoming : []).forEach(function (raw) {
            var it = normalizeItem(raw);
            if (!it) return;
            if (!map[it.id] || it.visitedAt > map[it.id].visitedAt) {
                map[it.id] = it;
            }
        });
        var merged = Object.keys(map).map(function (k) { return map[k]; });
        merged.sort(function (a, b) { return b.visitedAt - a.visitedAt; });
        return safeWrite(merged.slice(0, MAX_ITEMS), silentCloud);
    }

    function replaceAll(incoming, silentCloud) {
        var arr = Array.isArray(incoming) ? incoming : [];
        return safeWrite(arr, silentCloud);
    }

    function formatUtc8(ts) {
        var d = new Date(Number(ts) || Date.now());
        if (isNaN(d.getTime())) return '';
        var u8 = new Date(d.getTime() + 8 * 3600 * 1000);
        return u8.toISOString().replace('T', ' ').slice(0, 16);
    }

    function ensureManagerStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent =
            '.mlmzy-his-wrap{display:flex;flex-direction:column;gap:14px;}' +
            '.mlmzy-his-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;}' +
            '.mlmzy-his-stat{font-size:14px;color:var(--muted,#68625b);}' +
            '.mlmzy-his-tabs{display:flex;flex-wrap:wrap;gap:8px;}' +
            '.mlmzy-his-tab{min-height:36px;padding:4px 14px;border:1px solid var(--line,#e2ddd2);border-radius:999px;background:var(--paper,#faf9f5);color:var(--ink-soft,#302d2a);font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;transition:background .15s,color .15s,border-color .15s;}' +
            '.mlmzy-his-tab:hover{border-color:var(--red,#9e1414);color:var(--red,#9e1414);}' +
            '.mlmzy-his-tab.is-active{background:var(--red-fill,#9e1414);border-color:var(--red-fill,#9e1414);color:var(--on-red,#fffaf2);}' +
            '.mlmzy-his-search{width:100%;height:42px;padding:0 14px;border:1px solid var(--line,#e2ddd2);border-radius:6px;background:var(--paper,#faf9f5);color:var(--ink,#1d1b19);font-family:inherit;font-size:15px;}' +
            '.mlmzy-his-search:focus{outline:none;border-color:var(--red,#9e1414);}' +
            '.mlmzy-his-list{list-style:none;display:flex;flex-direction:column;gap:10px;}' +
            '.mlmzy-his-item{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:13px 15px;border:1px solid var(--line,#e2ddd2);border-radius:8px;background:var(--paper,#faf9f5);}' +
            '.mlmzy-his-main{min-width:0;flex:1;}' +
            '.mlmzy-his-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;font-size:14px;color:var(--muted,#68625b);}' +
            '.mlmzy-his-badge{display:inline-block;padding:1px 8px;border-radius:4px;background:var(--red-soft,rgba(158,20,20,.08));color:var(--red,#9e1414);font-size:14px;font-weight:700;}' +
            '.mlmzy-his-title{margin-top:5px;font-family:var(--serif,serif);font-size:17px;font-weight:700;line-height:1.45;color:var(--ink,#1d1b19);word-break:break-word;}' +
            '.mlmzy-his-excerpt{margin-top:5px;font-size:15px;line-height:1.65;color:var(--ink-soft,#302d2a);}' +
            '.mlmzy-his-actions{display:flex;align-items:center;gap:8px;flex-shrink:0;flex-wrap:wrap;}' +
            '.mlmzy-his-btn{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:4px 12px;border:1px solid var(--line,#e2ddd2);border-radius:6px;background:var(--card,#fffefb);color:var(--ink-soft,#302d2a);font-family:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;}' +
            '.mlmzy-his-btn:hover{border-color:var(--red,#9e1414);color:var(--red,#9e1414);}' +
            '.mlmzy-his-btn.is-danger{color:var(--red,#9e1414);border-color:rgba(158,20,20,.34);}' +
            '.mlmzy-his-empty{padding:30px 12px;text-align:center;font-size:15px;color:var(--muted,#68625b);}' +
            '@media(max-width:600px){.mlmzy-his-item{flex-direction:column;}.mlmzy-his-actions{width:100%;justify-content:flex-end;}}';
        document.head.appendChild(style);
    }

    var TYPE_LABELS = {
        article: '理论文章',
        book: '文库书籍',
        quote: '学习箴言',
        page: '站内页面'
    };

    function renderManager(container) {
        if (!container) return;
        ensureManagerStyle();

        var state = { filter: 'all', query: '' };
        container.innerHTML = '';

        var wrap = document.createElement('div');
        wrap.className = 'mlmzy-his-wrap';

        var bar = document.createElement('div');
        bar.className = 'mlmzy-his-bar';
        var stat = document.createElement('span');
        stat.className = 'mlmzy-his-stat';
        var clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'mlmzy-his-btn is-danger';
        clearBtn.textContent = '清空历史';
        clearBtn.addEventListener('click', function () {
            if (!list().length) return;
            if (!window.confirm('确定要清空全部最近浏览记录吗？')) return;
            clear();
        });
        bar.appendChild(stat);
        bar.appendChild(clearBtn);

        var tabs = document.createElement('div');
        tabs.className = 'mlmzy-his-tabs';
        var tabDefs = [
            { key: 'all', label: '全部' },
            { key: 'article', label: '文章' },
            { key: 'book', label: '文库' },
            { key: 'quote', label: '箴言' },
            { key: 'page', label: '专题与页面' }
        ];
        var tabBtns = {};
        tabDefs.forEach(function (t) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'mlmzy-his-tab' + (t.key === 'all' ? ' is-active' : '');
            b.textContent = t.label;
            b.addEventListener('click', function () {
                state.filter = t.key;
                Object.keys(tabBtns).forEach(function (k) {
                    tabBtns[k].classList.toggle('is-active', k === state.filter);
                });
                paint();
            });
            tabBtns[t.key] = b;
            tabs.appendChild(b);
        });

        var search = document.createElement('input');
        search.type = 'search';
        search.className = 'mlmzy-his-search';
        search.placeholder = '搜索最近浏览的书名、文章、箴言或页面…';
        search.addEventListener('input', function () {
            state.query = search.value.trim().toLowerCase();
            paint();
        });

        var ul = document.createElement('ul');
        ul.className = 'mlmzy-his-list';

        wrap.appendChild(bar);
        wrap.appendChild(tabs);
        wrap.appendChild(search);
        wrap.appendChild(ul);
        container.appendChild(wrap);

        function paint() {
            var all = list();
            var counts = { all: all.length, article: 0, book: 0, quote: 0, page: 0 };
            all.forEach(function (it) { if (counts[it.type] !== undefined) counts[it.type]++; });
            tabDefs.forEach(function (t) {
                tabBtns[t.key].textContent = t.label + ' (' + (counts[t.key] || 0) + ')';
            });
            stat.textContent = '共记录 ' + all.length + ' / ' + MAX_ITEMS + ' 条最近浏览（按访问时间倒序）';
            clearBtn.disabled = all.length === 0;

            var filtered = all.filter(function (it) {
                if (state.filter !== 'all' && it.type !== state.filter) return false;
                if (!state.query) return true;
                var hay = (it.title + ' ' + it.author + ' ' + it.meta + ' ' + it.excerpt).toLowerCase();
                return hay.indexOf(state.query) !== -1;
            });

            ul.innerHTML = '';
            if (!filtered.length) {
                var emp = document.createElement('li');
                emp.className = 'mlmzy-his-empty';
                emp.textContent = all.length
                    ? '当前筛选条件下没有匹配的浏览记录。'
                    : '暂无最近浏览记录。阅读文章、浏览文库或翻看首页箴言后会自动记录在这里。';
                ul.appendChild(emp);
                return;
            }

            filtered.forEach(function (it) {
                var li = document.createElement('li');
                li.className = 'mlmzy-his-item';

                var main = document.createElement('div');
                main.className = 'mlmzy-his-main';

                var meta = document.createElement('div');
                meta.className = 'mlmzy-his-meta';
                var badge = document.createElement('span');
                badge.className = 'mlmzy-his-badge';
                badge.textContent = TYPE_LABELS[it.type] || '记录';
                meta.appendChild(badge);
                var metaParts = [];
                if (it.meta) metaParts.push(it.meta);
                if (it.author) metaParts.push(it.author);
                var tStr = formatUtc8(it.visitedAt);
                if (tStr) metaParts.push(tStr);
                if (metaParts.length) {
                    var infoSpan = document.createElement('span');
                    infoSpan.textContent = metaParts.join(' · ');
                    meta.appendChild(infoSpan);
                }
                main.appendChild(meta);

                var titleEl = document.createElement('div');
                titleEl.className = 'mlmzy-his-title';
                titleEl.textContent = it.type === 'book' ? ('《' + it.title + '》') : it.title;
                main.appendChild(titleEl);

                if (it.excerpt) {
                    var ex = document.createElement('div');
                    ex.className = 'mlmzy-his-excerpt';
                    ex.textContent = it.excerpt;
                    main.appendChild(ex);
                }

                var actions = document.createElement('div');
                actions.className = 'mlmzy-his-actions';

                if (it.type === 'quote') {
                    var copyBtn = document.createElement('button');
                    copyBtn.type = 'button';
                    copyBtn.className = 'mlmzy-his-btn';
                    copyBtn.textContent = '复制箴言';
                    copyBtn.addEventListener('click', function () {
                        var txt = '“' + (it.excerpt || it.title) + '”' + (it.author ? (' —— ' + it.author) : '');
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            navigator.clipboard.writeText(txt).then(function () {
                                copyBtn.textContent = '已复制';
                                window.setTimeout(function () { copyBtn.textContent = '复制箴言'; }, 1400);
                            }).catch(function () {});
                        }
                    });
                    actions.appendChild(copyBtn);
                } else if (it.url) {
                    var goLink = document.createElement('a');
                    goLink.className = 'mlmzy-his-btn';
                    goLink.href = it.url;
                    goLink.textContent = it.type === 'article' ? '继续阅读' : (it.type === 'book' ? '前往文库' : '访问页面');
                    actions.appendChild(goLink);
                }

                var delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'mlmzy-his-btn is-danger';
                delBtn.textContent = '删除';
                delBtn.addEventListener('click', function () { remove(it.id); });
                actions.appendChild(delBtn);

                li.appendChild(main);
                li.appendChild(actions);
                ul.appendChild(li);
            });
        }

        paint();
        window.addEventListener('mlmzy:history-change', paint);
    }

    /* ===== 自动记录当前页面访问（跳过首页、账号/后台/历史页本身） ===== */
    function autoRecordCurrentPage() {
        var path = String(window.location.pathname || '/');
        if (
            path === '/' ||
            path === '/index.html' ||
            path.indexOf('/account') === 0 ||
            path.indexOf('/admin') === 0 ||
            path.indexOf('/404') === 0
        ) {
            return;
        }

        var url = path + (window.location.search || '');

        if (path.indexOf('/article/') === 0 && path !== '/article/' && path !== '/article/search/') {
            var tries = 0;
            var timer = window.setInterval(function () {
                tries += 1;
                var h1 = document.querySelector('#articleView h1, .article-title, main h1');
                var t = h1 ? String(h1.textContent || '').trim() : '';
                if (t && t !== '理论文章' && t !== '正在加载文章…') {
                    window.clearInterval(timer);
                    var authorEl = document.querySelector('.article-meta-author');
                    record({
                        id: 'article::' + path,
                        type: 'article',
                        title: t,
                        url: url,
                        author: authorEl ? String(authorEl.textContent || '').replace(/^作者\s*/, '').trim() : '',
                        meta: '理论文章'
                    });
                } else if (tries >= 30) {
                    window.clearInterval(timer);
                }
            }, 250);
            return;
        }

        if (path.indexOf('/library/') === 0) {
            window.setTimeout(function () {
                var h1 = document.getElementById('libraryTitle');
                var t = h1 ? String(h1.textContent || '').trim() : document.title.split('|')[0].trim();
                if (!t) return;
                record({
                    id: 'page::' + path,
                    type: 'page',
                    title: t,
                    url: url,
                    meta: '分类文库'
                });
            }, 500);
            return;
        }

        if (
            path.indexOf('/topics/') === 0 ||
            path.indexOf('/revolutionary-art/') === 0 ||
            path.indexOf('/tutorial/') === 0 ||
            path.indexOf('/resources/') === 0
        ) {
            window.setTimeout(function () {
                var cleanTitle = String(document.title || '').split('|')[0].trim();
                if (!cleanTitle) return;
                var meta = path.indexOf('/topics/') === 0 ? '专题'
                    : (path.indexOf('/revolutionary-art/') === 0 ? '革命文艺'
                    : (path.indexOf('/tutorial/') === 0 ? '学习教程' : '学习资源'));
                record({
                    id: 'page::' + path,
                    type: 'page',
                    title: cleanTitle,
                    url: url,
                    meta: meta
                });
            }, 400);
        }
    }

    window.MlmzyHistory = {
        STORAGE_KEY: STORAGE_KEY,
        MAX_ITEMS: MAX_ITEMS,
        record: record,
        list: list,
        remove: remove,
        clear: clear,
        merge: merge,
        replaceAll: replaceAll,
        renderManager: renderManager
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoRecordCurrentPage);
    } else {
        autoRecordCurrentPage();
    }
})();
