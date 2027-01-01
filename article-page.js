/* 文章页：读取 /data/文章.csv，按分类展示文章，并从 R2 拉取 Markdown 正文。 */
(function () {
    'use strict';

    var CONFIG_URL = '/data/文章.csv';
    var API_URL = '/api/article';
    var R2_BASE = 'https://files.mlmzy.org/文章/';
    var READER_FS_KEY = 'mlmzy-article-font-size';
    var READER_LH_KEY = 'mlmzy-article-line-height';
    var DEFAULT_READER_FS = 17;
    var MIN_READER_FS = 14;
    var MAX_READER_FS = 24;
    var DEFAULT_READER_LH = '1.8';
    var VALID_READER_LHS = ['1.6', '1.8', '2.1'];

    function readReaderFontSize() {
        try {
            var n = parseInt(window.localStorage.getItem(READER_FS_KEY) || '', 10);
            if (isFinite(n) && n >= MIN_READER_FS && n <= MAX_READER_FS) return n;
        } catch (e) {}
        return DEFAULT_READER_FS;
    }

    function readReaderLineHeight() {
        try {
            var v = String(window.localStorage.getItem(READER_LH_KEY) || '');
            if (VALID_READER_LHS.indexOf(v) !== -1) return v;
        } catch (e) {}
        return DEFAULT_READER_LH;
    }

    function saveReaderPrefs(fs, lh) {
        try {
            window.localStorage.setItem(READER_FS_KEY, String(fs));
            window.localStorage.setItem(READER_LH_KEY, String(lh));
        } catch (e) {}
    }

    function applyReaderPrefs() {
        var fs = readReaderFontSize();
        var lh = readReaderLineHeight();
        var body = document.getElementById('articleBody');
        if (body) {
            body.style.setProperty('--article-fs', fs + 'px');
            body.style.setProperty('--article-lh', lh);
        }
        var valEl = document.getElementById('readerFsValue');
        if (valEl) valEl.textContent = fs + 'px';
        var decBtn = document.querySelector('[data-reader-fs="dec"]');
        var incBtn = document.querySelector('[data-reader-fs="inc"]');
        if (decBtn) decBtn.disabled = fs <= MIN_READER_FS;
        if (incBtn) incBtn.disabled = fs >= MAX_READER_FS;
        var lhBtns = document.querySelectorAll('[data-reader-lh]');
        for (var i = 0; i < lhBtns.length; i++) {
            lhBtns[i].setAttribute('aria-pressed', String(lhBtns[i].getAttribute('data-reader-lh') === lh));
        }
    }

    function renderReaderBar() {
        var fs = readReaderFontSize();
        var lh = readReaderLineHeight();
        return '<div class="article-reader-bar" role="region" aria-label="文章阅读排版调节">' +
            '<div class="reader-group">' +
                '<span class="reader-label">字号</span>' +
                '<button class="reader-btn" type="button" data-reader-fs="dec" aria-label="减小字号"' + (fs <= MIN_READER_FS ? ' disabled' : '') + '>A-</button>' +
                '<span class="reader-value" id="readerFsValue">' + fs + 'px</span>' +
                '<button class="reader-btn" type="button" data-reader-fs="inc" aria-label="增大字号"' + (fs >= MAX_READER_FS ? ' disabled' : '') + '>A+</button>' +
            '</div>' +
            '<div class="reader-group">' +
                '<span class="reader-label">行距</span>' +
                '<button class="reader-btn" type="button" data-reader-lh="1.6" aria-pressed="' + String(lh === '1.6') + '">紧凑</button>' +
                '<button class="reader-btn" type="button" data-reader-lh="1.8" aria-pressed="' + String(lh === '1.8') + '">舒适</button>' +
                '<button class="reader-btn" type="button" data-reader-lh="2.1" aria-pressed="' + String(lh === '2.1') + '">宽松</button>' +
            '</div>' +
            '<button class="reader-btn reader-reset" type="button" data-reader-reset>重置</button>' +
            '<button class="reader-btn reader-ai-summary" type="button" data-article-ai-summary disabled aria-disabled="true" title="AI 总结功能调试中，暂未开放">✦ AI 总结（即将开放）</button>' +
        '</div>';
    }

    /* ===== 文章自动目录（宽屏仿 DeepSeek 右侧悬浮线 + 窄屏悬浮抽屉） ===== */
    var tocState = {
        railEl: null,
        fabEl: null,
        drawerEl: null,
        headings: [],
        activeId: '',
        scrollRaf: 0
    };

    function setTocDrawerOpen(open) {
        if (!tocState.drawerEl) return;
        tocState.drawerEl.classList.toggle('is-open', open);
        tocState.drawerEl.setAttribute('aria-hidden', String(!open));
        document.documentElement.classList.toggle('toc-drawer-open', open);
    }

    function clearArticleToc() {
        tocState.headings = [];
        tocState.activeId = '';
        if (tocState.railEl) tocState.railEl.hidden = true;
        if (tocState.fabEl) tocState.fabEl.hidden = true;
        setTocDrawerOpen(false);
    }

    function ensureTocDom() {
        if (tocState.railEl) return;

        var rail = document.createElement('nav');
        rail.className = 'article-toc-rail';
        rail.setAttribute('aria-label', '文章目录');
        rail.hidden = true;
        rail.innerHTML = '<ul class="toc-card-list"></ul>';
        document.body.appendChild(rail);
        tocState.railEl = rail;

        var fab = document.createElement('button');
        fab.type = 'button';
        fab.className = 'article-toc-fab';
        fab.setAttribute('aria-label', '打开文章目录');
        fab.hidden = true;
        fab.innerHTML =
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
                '<line x1="4" y1="6" x2="20" y2="6"></line>' +
                '<line x1="4" y1="12" x2="16" y2="12"></line>' +
                '<line x1="4" y1="18" x2="12" y2="18"></line>' +
            '</svg><span>目录</span>';
        document.body.appendChild(fab);
        tocState.fabEl = fab;

        var drawer = document.createElement('div');
        drawer.className = 'article-toc-drawer';
        drawer.setAttribute('aria-hidden', 'true');
        drawer.innerHTML =
            '<div class="toc-drawer-backdrop" data-toc-close></div>' +
            '<div class="toc-drawer-panel" role="dialog" aria-modal="true" aria-label="文章目录">' +
                '<div class="toc-drawer-head">' +
                    '<span class="toc-drawer-title">文章目录</span>' +
                    '<button class="toc-drawer-close" type="button" aria-label="关闭目录" data-toc-close>×</button>' +
                '</div>' +
                '<div class="toc-drawer-body"><ul class="toc-card-list"></ul></div>' +
            '</div>';
        document.body.appendChild(drawer);
        tocState.drawerEl = drawer;

        fab.addEventListener('click', function () {
            setTocDrawerOpen(true);
        });

        drawer.addEventListener('click', function (event) {
            if (event.target && event.target.closest && event.target.closest('[data-toc-close]')) {
                setTocDrawerOpen(false);
            }
        });

        /* 阻止遮罩层与抽屉头部的触控/滚轮穿透到后方文章，同时避免切换 body overflow 引发整页重排卡顿 */
        var backdropEl = drawer.querySelector('.toc-drawer-backdrop');
        if (backdropEl) {
            backdropEl.addEventListener('touchmove', function (event) { event.preventDefault(); }, { passive: false });
            backdropEl.addEventListener('wheel', function (event) { event.preventDefault(); }, { passive: false });
        }
        var drawerHeadEl = drawer.querySelector('.toc-drawer-head');
        if (drawerHeadEl) {
            drawerHeadEl.addEventListener('touchmove', function (event) { event.preventDefault(); }, { passive: false });
            drawerHeadEl.addEventListener('wheel', function (event) { event.preventDefault(); }, { passive: false });
        }

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && tocState.drawerEl && tocState.drawerEl.classList.contains('is-open')) {
                setTocDrawerOpen(false);
            }
        });

        /* 宽屏目录点击跳转后立即收起，鼠标移出或触控再次点击目录条时恢复可展开 */
        rail.addEventListener('pointerleave', function () {
            rail.classList.remove('is-dismissed');
        });
        rail.addEventListener('pointerdown', function (event) {
            if (event.pointerType === 'touch' && rail.classList.contains('is-dismissed')) {
                rail.classList.remove('is-dismissed');
            }
        }, { passive: true });
        document.addEventListener('pointerdown', function (event) {
            if (rail.classList.contains('is-dismissed') && !rail.contains(event.target)) {
                rail.classList.remove('is-dismissed');
            }
        }, { passive: true });

        function handleTocJump(event) {
            var btn = event.target && event.target.closest ? event.target.closest('[data-toc-target]') : null;
            if (!btn) return;
            var targetId = btn.getAttribute('data-toc-target');
            var el = targetId ? document.getElementById(targetId) : null;
            if (!el) return;
            if (typeof btn.blur === 'function') btn.blur();
            if (rail.contains(btn)) {
                rail.classList.add('is-dismissed');
            }
            setTocDrawerOpen(false);
            setActiveTocId(targetId);
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        rail.addEventListener('click', handleTocJump);
        drawer.addEventListener('click', handleTocJump);

        window.addEventListener('scroll', function () {
            if (!tocState.headings.length || tocState.scrollRaf) return;
            tocState.scrollRaf = window.requestAnimationFrame(function () {
                tocState.scrollRaf = 0;
                syncActiveTocOnScroll();
            });
        }, { passive: true });
    }

    function setActiveTocId(id) {
        if (!id || tocState.activeId === id) return;
        tocState.activeId = id;
        var links = document.querySelectorAll('.toc-card-link[data-toc-target]');
        for (var j = 0; j < links.length; j++) {
            links[j].classList.toggle('is-active', links[j].getAttribute('data-toc-target') === id);
        }
    }

    function syncActiveTocOnScroll() {
        if (!tocState.headings.length) return;
        var current = tocState.headings[0].id;
        var threshold = 120;
        for (var i = 0; i < tocState.headings.length; i++) {
            var rect = tocState.headings[i].el.getBoundingClientRect();
            if (rect.top <= threshold) current = tocState.headings[i].id;
            else break;
        }
        setActiveTocId(current);
    }

    function buildArticleToc(bodyEl) {
        clearArticleToc();
        if (!bodyEl) return;
        var nodes = bodyEl.querySelectorAll('h1, h2, h3');
        if (nodes.length < 2) return;

        ensureTocDom();
        var minLevel = 3;
        var list = [];
        for (var i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            var text = (el.textContent || '').trim();
            if (!text) continue;
            var level = parseInt(el.tagName.charAt(1), 10) || 2;
            if (level < minLevel) minLevel = level;
            var id = 'article-sec-' + (list.length + 1);
            el.id = id;
            list.push({ id: id, text: text, level: level, el: el });
        }
        if (list.length < 2) return;

        tocState.headings = list;
        var linksHtml = list.map(function (item) {
            var levelCls = item.level <= minLevel ? ' is-top' : ' is-sub';
            return '<li><button type="button" class="toc-card-link' + levelCls + '" data-toc-target="' + item.id + '" title="' + escapeHtml(item.text) + '">' +
                '<span class="toc-card-text">' + escapeHtml(item.text) + '</span>' +
                '<span class="toc-card-dash" aria-hidden="true"></span>' +
            '</button></li>';
        }).join('');

        tocState.railEl.querySelector('.toc-card-list').innerHTML = linksHtml;
        tocState.drawerEl.querySelector('.toc-card-list').innerHTML = linksHtml;
        tocState.railEl.hidden = false;
        tocState.fabEl.hidden = false;
        setActiveTocId(list[0].id);
        syncActiveTocOnScroll();
    }

    var tabs = document.getElementById('categoryTabs');
    var view = document.getElementById('articleView');
    var backLink = document.getElementById('backLink');
    var articlePage = document.querySelector('.article-page');
    var articleSidebar = document.getElementById('articleSidebar');
    var sidebarToggle = document.getElementById('sidebarToggle');

    var CATEGORIES = [];
    var configLoaded = false;
    var markdownCache = Object.create(null);
    var articleRequestToken = 0;
    var downloadStats = null;
    var downloadStatsPromise = null;
    var downloadAllowed = false;
    var downloadSection = document.getElementById('articleDownload');

    function setSidebarHidden(hidden) {
        articlePage.classList.toggle('sidebar-hidden', hidden);
        sidebarToggle.setAttribute('aria-expanded', String(!hidden));
        sidebarToggle.setAttribute('aria-label', hidden ? '显示侧栏' : '隐藏侧栏');
        sidebarToggle.title = hidden ? '显示侧栏' : '隐藏侧栏';

        if (articleSidebar) {
            if ('inert' in articleSidebar) articleSidebar.inert = hidden;
            articleSidebar.setAttribute('aria-hidden', String(hidden));
        }
    }

    setSidebarHidden(false);

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, function (char) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[char];
        });
    }

    function parseCsv(text) {
        var input = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
        var rows = [];
        var row = [];
        var field = '';
        var inQuotes = false;

        for (var i = 0; i < input.length; i++) {
            var ch = input.charAt(i);
            if (inQuotes) {
                if (ch === '"') {
                    if (input.charAt(i + 1) === '"') {
                        field += '"';
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    field += ch;
                }
            } else if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                row.push(field);
                field = '';
            } else if (ch === '\n') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
            } else {
                field += ch;
            }
        }

        if (field.length || row.length) {
            row.push(field);
            rows.push(row);
        }

        return rows.filter(function (cells) {
            return cells.some(function (cell) { return cell.trim() !== ''; });
        });
    }

    function splitTags(value) {
        return String(value || '')
            .split(/[,，、;；]+/)
            .map(function (tag) { return tag.trim(); })
            .filter(Boolean);
    }

    function buildCategories(rows) {
        if (rows.length < 2) return [];

        var headers = rows[0].map(function (cell) { return cell.trim(); });
        var titleIndex = headers.indexOf('文章名');
        var categoryIndex = headers.indexOf('分类');
        var tagsIndex = headers.indexOf('标签');
        var authorIndex = headers.indexOf('作者');
        var writtenIndex = headers.indexOf('写作日期');
        var publishedIndex = headers.indexOf('刊登日期');
        if (titleIndex === -1 || categoryIndex === -1) return [];

        var categories = [];
        var byName = Object.create(null);

        rows.slice(1).forEach(function (cells) {
            var title = String(cells[titleIndex] || '').trim();
            var categoryName = String(cells[categoryIndex] || '').trim();
            if (!title || !categoryName) return;

            var category = byName[categoryName];
            if (!category) {
                category = {
                    slug: categoryName,
                    name: categoryName,
                    intro: '',
                    articles: []
                };
                byName[categoryName] = category;
                categories.push(category);
            }

            category.articles.push({
                slug: title,
                title: title,
                tags: tagsIndex === -1 ? [] : splitTags(cells[tagsIndex]),
                author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                writtenDate: writtenIndex === -1 ? '' : String(cells[writtenIndex] || '').trim(),
                publishedDate: publishedIndex === -1 ? '' : String(cells[publishedIndex] || '').trim()
            });
        });

        categories.forEach(function (category) {
            category.intro = '本分类共收录 ' + category.articles.length + ' 篇文章。';
        });

        return categories;
    }

    function categoryHref(category) {
        return '/article/' + encodeURIComponent(category.slug);
    }

    function articleHref(category, article) {
        return categoryHref(category) + '/' + encodeURIComponent(article.slug);
    }

    function findCategory(slug) {
        return CATEGORIES.find(function (category) {
            return category.slug === slug;
        });
    }

    function findArticle(category, slug) {
        return category.articles.find(function (article) {
            return article.slug === slug;
        });
    }

    function getRouteSegments() {
        var path = window.location.pathname.replace(/\/+$/, '');
        var parts = path.split('/').filter(Boolean);
        if (!parts.length || parts[0] !== 'article') return [];

        return parts.slice(1).map(function (part) {
            try {
                return decodeURIComponent(part);
            } catch (error) {
                return part;
            }
        }).filter(function (part) {
            return part !== 'index.html';
        });
    }

    function setPageTitle(title) {
        document.title = title + ' | 马列毛主义学习站';
    }

    function renderTabs(activeSlug) {
        tabs.innerHTML = CATEGORIES.map(function (category) {
            var href = categoryHref(category);
            var active = category.slug === activeSlug;
            return '<a href="' + href + '" data-route="' + href + '"' +
                (active ? ' class="is-active" aria-current="page"' : '') +
                '>' + escapeHtml(category.name) + '</a>';
        }).join('');
    }

    function setBackTarget(target) {
        if (!target) {
            backLink.hidden = true;
            backLink.removeAttribute('data-target');
            return;
        }

        backLink.hidden = false;
        backLink.setAttribute('data-target', target);
    }

    function renderHome() {
        renderTabs(null);
        setBackTarget(null);
        setPageTitle('文章');

        var mobileCategories = CATEGORIES.map(function (category) {
            var href = categoryHref(category);
            return '<a href="' + href + '" data-route="' + href + '">' +
                escapeHtml(category.name) + '</a>';
        }).join('');

        var total = CATEGORIES.reduce(function (count, category) {
            return count + category.articles.length;
        }, 0);

        view.innerHTML =
            '<h1 class="mobile-page-title">文章</h1>' +
            '<a class="article-search-entry mobile-article-search" href="/article/search" aria-label="搜索文章标题">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
                    '<circle cx="11" cy="11" r="7"></circle>' +
                    '<path d="m20 20-3.5-3.5"></path>' +
                '</svg>' +
                '<span>搜索文章标题…</span>' +
            '</a>' +
            '<div class="home-intro">' +
                '<p class="eyebrow">文章栏目</p>' +
                '<h2>在阅读中把理论变成方法</h2>' +
                '<p>这里按主题整理理论学习、历史与现实相关的文章，目前共收录 ' + total + ' 篇，分为 ' + CATEGORIES.length + ' 个分类。</p>' +
                '<p>可以按左侧分类浏览，或从下方分类入口进入。</p>' +
            '</div>' +
            '<nav class="mobile-category-list" aria-label="文章分类">' + mobileCategories + '</nav>';

        setDownloadStatsVisible(true);
    }

    function formatCount(value) {
        return Number(value).toLocaleString('zh-CN');
    }

    function formatPercent(value) {
        return Number(value).toFixed(2) + '%';
    }

    function setDownloadStatsVisible(visible) {
        downloadAllowed = visible;
        if (!downloadSection) return;
        if (!visible) {
            downloadSection.hidden = true;
        } else if (downloadStats) {
            renderDownloadStats();
        }
    }

    function renderDownloadStats() {
        var section = downloadSection;
        if (!section || !downloadStats || !downloadAllowed) return;

        var monthly = document.getElementById('articleDownloadMonthly');
        var limit = document.getElementById('articleDownloadLimit');
        var percent = document.getElementById('articleDownloadPercent');
        var track = document.getElementById('articleDownloadTrack');
        var fill = document.getElementById('articleDownloadFill');
        if (!monthly || !limit || !percent || !track || !fill) return;

        monthly.textContent = formatCount(downloadStats.monthly);
        limit.textContent = formatCount(downloadStats.limit);
        percent.textContent = formatPercent(downloadStats.percent);
        track.setAttribute('aria-valuemax', String(downloadStats.limit));
        track.setAttribute('aria-valuenow', String(downloadStats.monthly));
        track.setAttribute('aria-valuetext', '本月下载 ' + formatCount(downloadStats.monthly) + ' 次，总量上限 ' + formatCount(downloadStats.limit) + ' 次');

        section.hidden = false;
        fill.style.width = '0%';
        window.requestAnimationFrame(function () {
            fill.style.width = Math.max(0.5, downloadStats.percent).toFixed(2) + '%';
        });
    }

    function loadDownloadStats() {
        if (!document.getElementById('articleDownload')) return;
        if (downloadStats) {
            renderDownloadStats();
            return;
        }
        if (downloadStatsPromise) {
            downloadStatsPromise.then(renderDownloadStats);
            return;
        }

        downloadStatsPromise = fetch('/data/下载量.csv?t=' + Date.now(), { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.text();
            })
            .then(function (text) {
                var rows = parseCsv(text);
                if (rows.length < 2) return null;

                var headers = rows[0].map(function (cell) { return cell.trim(); });
                var monthlyIndex = headers.indexOf('本月下载量');
                var limitIndex = headers.indexOf('总下载量限制');
                if (limitIndex === -1) limitIndex = headers.indexOf('总下载量');
                if (monthlyIndex === -1 || limitIndex === -1) return null;

                var monthly = Number(String(rows[1][monthlyIndex] || '').replace(/[^\d.]/g, ''));
                var limit = Number(String(rows[1][limitIndex] || '').replace(/[^\d.]/g, ''));
                if (!isFinite(monthly) || !isFinite(limit) || !limit) return null;

                downloadStats = {
                    monthly: monthly,
                    limit: limit,
                    percent: Math.min(100, monthly / limit * 100)
                };
                return downloadStats;
            })
            .then(function (stats) {
                if (stats) renderDownloadStats();
            })
            .catch(function (error) {
                console.warn('下载量加载失败:', error);
            });

        return downloadStatsPromise;
    }

    function buildArticleFavBtnHtml(category, article) {
        var href = articleHref(category, article);
        var favId = 'article::' + category.slug + '::' + article.title;
        var active = Boolean(window.MlmzyCollections && window.MlmzyCollections.has(favId));
        var label = active ? ('取消收藏：' + article.title) : ('收藏：' + article.title);
        return '<button type="button" class="mlmzy-fav-btn mlmzy-fav-btn--compact' + (active ? ' is-active' : '') + '"' +
            ' data-article-fav="1"' +
            ' data-fav-id="' + escapeHtml(favId) + '"' +
            ' data-fav-label="' + escapeHtml(article.title) + '"' +
            ' data-fav-title="' + escapeHtml(article.title) + '"' +
            ' data-fav-cat="' + escapeHtml(category.name) + '"' +
            ' data-fav-author="' + escapeHtml(article.author || '') + '"' +
            ' data-fav-url="' + escapeHtml(href) + '"' +
            ' aria-pressed="' + String(active) + '"' +
            ' aria-label="' + escapeHtml(label) + '"' +
            ' title="' + escapeHtml(label) + '">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                '<polygon points="12 2.6 14.9 8.5 21.4 9.4 16.7 14 17.8 20.5 12 17.4 6.2 20.5 7.3 14 2.6 9.4 9.1 8.5 12 2.6"></polygon>' +
            '</svg>' +
        '</button>';
    }

    function renderCategory(category) {
        setDownloadStatsVisible(false);
        renderTabs(category.slug);
        setBackTarget('/article');
        setPageTitle(category.name + ' · 文章');

        var articles = category.articles.length
            ? '<ul class="article-list">' + category.articles.map(function (article) {
                var href = articleHref(category, article);
                return '<li class="article-row">' +
                    '<h2 class="article-row-title">' + escapeHtml(article.title) + '</h2>' +
                    '<div class="article-row-ops">' +
                        buildArticleFavBtnHtml(category, article) +
                        '<a class="read-btn" href="' + href + '" data-route="' + href + '">阅读</a>' +
                    '</div>' +
                '</li>';
            }).join('') + '</ul>'
            : '<p class="empty-note">这个分类暂时还没有文章。</p>';

        view.innerHTML =
            '<h1 class="category-title">' + escapeHtml(category.name) + '</h1>' +
            '<p class="category-intro">' + escapeHtml(category.intro) + '</p>' +
            articles;
        if (window.MlmzyCollections && typeof window.MlmzyCollections.syncButtons === 'function') {
            window.MlmzyCollections.syncButtons();
        }
    }

    function renderArticleHeading(category, article) {
        var tags = article.tags.length
            ? '<div class="article-tags" aria-label="文章标签">' + article.tags.map(function (tag) {
                return '<span class="article-tag">' + escapeHtml(tag) + '</span>';
            }).join('') + '</div>'
            : '';

        var metaItems = [];
        if (article.author) {
            metaItems.push('<span class="article-meta-item"><span class="article-meta-label">作者</span>' + escapeHtml(article.author) + '</span>');
        }
        if (article.writtenDate) {
            metaItems.push('<span class="article-meta-item"><span class="article-meta-label">写作日期</span>' + escapeHtml(article.writtenDate) + '</span>');
        }
        if (article.publishedDate) {
            metaItems.push('<span class="article-meta-item"><span class="article-meta-label">刊登日期</span>' + escapeHtml(article.publishedDate) + '</span>');
        }
        var articleUrl = new URL(articleHref(category, article), window.location.origin).href;
        try {
            articleUrl = decodeURI(articleUrl).replace(/ /g, '%20');
        } catch (error) {
            /* 保留原始 URL */
        }
        metaItems.push('<button class="article-copy-link" type="button" data-copy-article data-copy-url="' +
            escapeHtml(articleUrl) + '">复制文章链接</button>');
        metaItems.push(buildArticleFavBtnHtml(category, article));
        var meta = metaItems.length
            ? '<p class="article-meta">' + metaItems.join('') + '</p>'
            : '';

        return '<p class="article-kicker">' + escapeHtml(category.name) + '</p>' +
            '<h1 class="article-page-title">' + escapeHtml(article.title) + '</h1>' +
            meta +
            tags +
            '<div class="article-body markdown-body" id="articleBody"></div>';
    }

    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).catch(function () {
                return fallbackCopy(text);
            });
        }
        return fallbackCopy(text);
    }

    function fallbackCopy(text) {
        return new Promise(function (resolve, reject) {
            var area = document.createElement('textarea');
            area.value = text;
            area.setAttribute('readonly', '');
            area.style.position = 'fixed';
            area.style.top = '-1000px';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            area.setSelectionRange(0, area.value.length);
            var ok = false;
            try {
                ok = document.execCommand('copy');
            } catch (error) {
                ok = false;
            }
            document.body.removeChild(area);
            if (ok) resolve();
            else reject(new Error('Copy failed'));
        });
    }

    function copyArticleLink(button) {
        var url = button.getAttribute('data-copy-url');
        if (!url) return;
        var original = button.textContent;

        copyText(url).then(function () {
            button.textContent = '已复制';
            button.classList.add('is-copied');
            window.setTimeout(function () {
                button.textContent = original;
                button.classList.remove('is-copied');
            }, 1500);
        }).catch(function () {
            window.prompt('复制文章链接', url);
        });
    }

    function recordArticleVisit(category, article) {
        if (!article || !article.title) return;
        var payload = {
            id: 'article::' + (category ? category.slug : '') + '::' + article.title,
            type: 'article',
            title: article.title,
            url: articleHref(category, article),
            author: article.author || '',
            meta: (category && category.name) ? ('文章 · ' + category.name) : '理论文章'
        };
        if (window.MlmzyHistory && typeof window.MlmzyHistory.record === 'function') {
            window.MlmzyHistory.record(payload);
            return;
        }
        var tries = 0;
        var t = window.setInterval(function () {
            tries += 1;
            if (window.MlmzyHistory && typeof window.MlmzyHistory.record === 'function') {
                window.clearInterval(t);
                window.MlmzyHistory.record(payload);
            } else if (tries >= 30) {
                window.clearInterval(t);
            }
        }, 200);
    }

    function renderArticleLoading(category, article) {
        setDownloadStatsVisible(false);
        renderTabs(category.slug);
        setBackTarget(categoryHref(category));
        setPageTitle(article.title);
        recordArticleVisit(category, article);

        view.innerHTML = renderArticleHeading(category, article) +
            '<p class="article-state is-loading" id="articleState">正在加载正文…</p>';

        var body = document.getElementById('articleBody');
        if (body) {
            body.insertAdjacentHTML('beforebegin', renderReaderBar());
            body.hidden = true;
        }
        applyReaderPrefs();
    }

    function renderArticleError(category, article, message) {
        var body = document.getElementById('articleBody');
        var state = document.getElementById('articleState');
        if (state) {
            state.className = 'article-state article-state--error';
            state.innerHTML = escapeHtml(message) +
                ' <button class="article-retry" type="button">重试</button>';
        }
        if (body) body.hidden = true;
    }

    var markdownRenderer = null;

    function getMarkdownRenderer() {
        if (markdownRenderer) return markdownRenderer;
        if (!window.markdownit || !window.texmath || !window.katex) {
            throw new Error('Markdown renderer unavailable');
        }

        markdownRenderer = window.markdownit({
            html: true,
            linkify: true,
            breaks: true,
            typographer: false
        });
        if (window.markdownItCjkFriendly) {
            markdownRenderer.use(window.markdownItCjkFriendly);
        }
        markdownRenderer.use(window.texmath, {
            engine: window.katex,
            delimiters: ['dollars', 'brackets'],
            katexOptions: { throwOnError: false, strict: false }
        });
        markdownRenderer.core.ruler.push('preserve_leading_spaces', function (state) {
            state.tokens.forEach(function (token) {
                if (token.type !== 'inline' || !token.children || !token.children.length) return;
                var first = token.children[0];
                if (first.type === 'text') {
                    first.content = first.content.replace(/^[ \t]+/, function (spaces) {
                        return new Array(spaces.length + 1).join('\u00a0');
                    });
                }
            });
        });
        markdownRenderer.renderer.rules.table_open = function () {
            return '<div class="markdown-table-wrap"><table>\n';
        };
        markdownRenderer.renderer.rules.table_close = function () {
            return '</table></div>\n';
        };
        return markdownRenderer;
    }

    function sanitizeRenderedHtml(html) {
        var tpl = document.createElement('template');
        tpl.innerHTML = String(html || '');
        var blocked = tpl.content.querySelectorAll('script, iframe, object, embed, form, meta, base, link');
        for (var i = 0; i < blocked.length; i++) {
            blocked[i].remove();
        }
        var all = tpl.content.querySelectorAll('*');
        for (var j = 0; j < all.length; j++) {
            var el = all[j];
            var attrs = Array.prototype.slice.call(el.attributes);
            for (var k = 0; k < attrs.length; k++) {
                var name = attrs[k].name.toLowerCase();
                var val = String(attrs[k].value || '').trim();
                if (name.indexOf('on') === 0 ||
                    ((name === 'href' || name === 'src' || name === 'xlink:href') && /^\s*(?:javascript|vbscript|data:text\/html):/i.test(val))) {
                    el.removeAttribute(attrs[k].name);
                }
            }
        }
        return tpl.innerHTML;
    }

    function renderMarkdown(markdown) {
        return sanitizeRenderedHtml(getMarkdownRenderer().render(String(markdown || '')));
    }

    function buildR2Url(category, article) {
        return R2_BASE + [category.name, article.title + '.md'].map(function (part) {
            return encodeURIComponent(part);
        }).join('/');
    }

    async function fetchArticleMarkdown(category, article) {
        var key = category.slug + '\u0000' + article.slug;
        if (markdownCache[key]) return markdownCache[key];

        var params = new URLSearchParams({
            category: category.name,
            name: article.title
        });
        var response;

        try {
            response = await fetch(API_URL + '?' + params.toString(), { cache: 'no-store' });
        } catch (error) {
            response = null;
        }

        if (!response) {
            response = await fetch(buildR2Url(category, article), { cache: 'no-store' });
        }
        if (!response.ok) throw new Error('HTTP ' + response.status);

        var markdown = await response.text();
        markdownCache[key] = markdown;
        return markdown;
    }

    async function renderArticle(category, article) {
        var token = ++articleRequestToken;
        renderArticleLoading(category, article);

        try {
            var markdown = await fetchArticleMarkdown(category, article);
            if (token !== articleRequestToken) return;

            var body = document.getElementById('articleBody');
            var state = document.getElementById('articleState');
            if (!body) return;

            body.innerHTML = renderMarkdown(markdown);
            body.hidden = false;
            applyReaderPrefs();
            buildArticleToc(body);
            if (state) state.remove();
        } catch (error) {
            if (token !== articleRequestToken) return;
            console.warn('文章正文加载失败:', error);
            renderArticleError(category, article, '正文暂时无法加载，请稍后重试，或尝试刷新网页。');
        }
    }

    function render() {
        if (!configLoaded) return;
        clearArticleToc();

        var segments = getRouteSegments();
        var category = findCategory(segments[0]);

        if (!category) {
            if (segments.length) {
                window.history.replaceState({}, '', '/article');
            }
            renderHome();
            return;
        }

        var article = findArticle(category, segments[1]);

        if (segments[1] && !article) {
            window.history.replaceState({}, '', categoryHref(category));
            renderCategory(category);
            return;
        }

        if (article) {
            renderArticle(category, article);
        } else {
            renderCategory(category);
        }
    }

    function navigate(path) {
        if (window.location.pathname !== path) {
            window.history.pushState({}, '', path);
        }
        render();
        window.scrollTo({ top: 0, behavior: 'auto' });
    }

    document.addEventListener('click', function (event) {
        var fsBtn = event.target.closest('[data-reader-fs]');
        if (fsBtn) {
            var curFs = readReaderFontSize();
            var nextFs = fsBtn.getAttribute('data-reader-fs') === 'inc'
                ? Math.min(MAX_READER_FS, curFs + 1)
                : Math.max(MIN_READER_FS, curFs - 1);
            saveReaderPrefs(nextFs, readReaderLineHeight());
            applyReaderPrefs();
            return;
        }

        var lhBtn = event.target.closest('[data-reader-lh]');
        if (lhBtn) {
            var nextLh = lhBtn.getAttribute('data-reader-lh');
            if (VALID_READER_LHS.indexOf(nextLh) !== -1) {
                saveReaderPrefs(readReaderFontSize(), nextLh);
                applyReaderPrefs();
            }
            return;
        }

        if (event.target.closest('[data-reader-reset]')) {
            saveReaderPrefs(DEFAULT_READER_FS, DEFAULT_READER_LH);
            applyReaderPrefs();
            return;
        }

        var aiSumBtn = event.target.closest('[data-article-ai-summary]');
        if (aiSumBtn) {
            if (aiSumBtn.disabled || aiSumBtn.getAttribute('aria-disabled') === 'true') return;
            var headingEl = document.querySelector('.article-heading-title');
            var bodyEl = document.getElementById('articleBody');
            var artTitle = headingEl ? headingEl.textContent.trim() : document.title;
            var artText = bodyEl ? (bodyEl.innerText || bodyEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
            if (window.MlmzyAI && typeof window.MlmzyAI.summarizeArticle === 'function') {
                window.MlmzyAI.summarizeArticle(artTitle, artText);
            } else {
                window.alert('AI 学习助手正在加载，请稍候再试。');
            }
            return;
        }

        var favArtBtn = event.target.closest('[data-article-fav]');
        if (favArtBtn) {
            event.preventDefault();
            event.stopPropagation();
            if (!window.MlmzyCollections) return;
            window.MlmzyCollections.toggle({
                id: favArtBtn.getAttribute('data-fav-id') || '',
                type: 'article',
                title: favArtBtn.getAttribute('data-fav-title') || '',
                url: favArtBtn.getAttribute('data-fav-url') || '',
                author: favArtBtn.getAttribute('data-fav-author') || '',
                meta: favArtBtn.getAttribute('data-fav-cat') || ''
            });
            return;
        }

        var copyButton = event.target.closest('[data-copy-article]');
        if (copyButton) {
            event.preventDefault();
            copyArticleLink(copyButton);
            return;
        }

        var link = event.target.closest('a[data-route]');
        if (link) {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate(link.getAttribute('data-route'));
            return;
        }

        if (event.target.closest('.article-retry')) {
            var segments = getRouteSegments();
            var category = findCategory(segments[0]);
            var article = category ? findArticle(category, segments[1]) : null;
            if (category && article) {
                delete markdownCache[category.slug + '\u0000' + article.slug];
                renderArticle(category, article);
            }
        }
    });

    backLink.addEventListener('click', function () {
        var target = backLink.getAttribute('data-target');
        if (target) navigate(target);
    });

    sidebarToggle.addEventListener('click', function () {
        setSidebarHidden(!articlePage.classList.contains('sidebar-hidden'));
    });

    window.addEventListener('popstate', render);

    view.innerHTML = '<p class="article-state is-loading">正在加载文章目录…</p>';
    loadDownloadStats();

    fetch(CONFIG_URL + '?t=' + Date.now(), { cache: 'no-store' })
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        })
        .then(function (text) {
            CATEGORIES = buildCategories(parseCsv(text));
            configLoaded = true;
            render();
        })
        .catch(function (error) {
            console.warn('文章目录加载失败:', error);
            view.innerHTML = '<p class="article-state article-state--error">文章目录加载失败，请尝试刷新网页。</p>';
        });
})();
