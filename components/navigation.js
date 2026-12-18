/* 本站导航与检索：全站文库 + 文章搜索 */
(function () {
    'use strict';

    var LIBRARIES = [
        {
            key: 'classic',
            title: '马列毛经典文库',
            config: '/data/文库/马列毛经典文库.csv',
            fixed: ['马克思 & 恩格斯', '列宁', '斯大林', '毛泽东', '其他']
        },
        { key: 'literature', title: '文学类文库', config: '/data/文库/文学类文库.csv' },
        { key: 'non-zh', title: '非汉语文库', config: '/data/文库/非汉语文库.csv' },
        { key: 'historical', title: '历史书籍文库', config: '/data/文库/历史书籍文库.csv' },
        { key: 'other', title: '其他文库', config: '/data/文库/其他文库.csv' },
        { key: 'mao-story', title: '[专题]毛泽东的故事', config: '/data/文库/[专题]毛泽东的故事.csv' }
    ];
    var ARTICLE_CONFIG = '/data/文章.csv';
    var QUOTE_CONFIG = '/data/箴言.csv';
    var MERGED = '马克思 & 恩格斯';

    var input = document.getElementById('siteSearchInput');
    var clearButton = document.getElementById('siteSearchClear');
    var status = document.getElementById('siteSearchStatus');
    var results = document.getElementById('siteSearchResults');
    var empty = document.getElementById('siteSearchEmpty');
    var typeButtons = Array.prototype.slice.call(document.querySelectorAll('.navigation-type'));
    var libraryCount = document.getElementById('libraryTypeCount');
    var articleCount = document.getElementById('articleTypeCount');
    var quoteCount = document.getElementById('quoteTypeCount');
    var dataNote = document.getElementById('navigationDataNote');

    var books = [];
    var articles = [];
    var quotes = [];
    var activeType = 'library';
    var activePanel = 'nav';
    var panelButtons = Array.prototype.slice.call(document.querySelectorAll('[data-navigation-panel]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('[data-navigation-panel-content]'));

    function parseCsv(text) {
        var source = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
        var rows = [];
        var row = [];
        var field = '';
        var quoted = false;

        for (var i = 0; i < source.length; i++) {
            var ch = source.charAt(i);
            if (quoted) {
                if (ch === '"') {
                    if (source.charAt(i + 1) === '"') {
                        field += '"';
                        i++;
                    } else {
                        quoted = false;
                    }
                } else {
                    field += ch;
                }
            } else if (ch === '"') {
                quoted = true;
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
            return cells.some(function (cell) { return String(cell).trim() !== ''; });
        });
    }

    function findColumn(headers, names) {
        for (var i = 0; i < names.length; i++) {
            var index = headers.indexOf(names[i]);
            if (index !== -1) return index;
        }
        return -1;
    }

    function normalizeCategory(raw, library) {
        var text = String(raw == null ? '' : raw).trim();
        if (!text) return library.key === 'classic' ? '其他' : '';
        if (library.key === 'classic') {
            if (text === '马克思' || text === '恩格斯' ||
                /马克思\s*[，,、&＆和与]?\s*恩格斯/.test(text) ||
                /马克思恩格斯/.test(text)) {
                return MERGED;
            }
            if (library.fixed.indexOf(text) === -1) return '其他';
        }
        return text;
    }

    function fetchText(url) {
        return fetch(url + '?t=' + Date.now(), { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) return '';
                return response.text();
            })
            .catch(function () {
                return '';
            });
    }

    function loadBooks() {
        return Promise.all(LIBRARIES.map(function (library) {
            return fetchText(library.config).then(function (text) {
                if (!text) return [];
                var rows = parseCsv(text);
                if (rows.length < 2) return [];
                var headers = rows[0].map(function (cell) { return cell.trim(); });
                var titleIndex = findColumn(headers, ['书名', '标题']);
                var authorIndex = findColumn(headers, ['作者']);
                var categoryIndex = findColumn(headers, ['分类']);
                var descriptionIndex = findColumn(headers, ['简介']);
                var quoteIndex = findColumn(headers, ['引用']);
                if (titleIndex === -1) return [];

                return rows.slice(1).map(function (cells) {
                    var title = String(cells[titleIndex] || '').trim();
                    if (!title) return null;
                    return {
                        title: title,
                        author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                        category: categoryIndex === -1 ? '' : normalizeCategory(cells[categoryIndex], library),
                        description: descriptionIndex === -1 ? '' : String(cells[descriptionIndex] || '').trim(),
                        quote: quoteIndex === -1 ? '' : String(cells[quoteIndex] || '').trim(),
                        library: library
                    };
                }).filter(Boolean);
            });
        })).then(function (groups) {
            books = groups.reduce(function (all, group) { return all.concat(group); }, []);
        });
    }

    function loadArticles() {
        return fetchText(ARTICLE_CONFIG).then(function (text) {
            if (!text) return;
            var rows = parseCsv(text);
            if (rows.length < 2) return;
            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var titleIndex = findColumn(headers, ['文章名', '标题']);
            var categoryIndex = findColumn(headers, ['分类']);
            var authorIndex = findColumn(headers, ['作者']);
            var publishedIndex = findColumn(headers, ['刊登日期', '日期']);
            if (titleIndex === -1 || categoryIndex === -1) return;

            articles = rows.slice(1).map(function (cells) {
                var title = String(cells[titleIndex] || '').trim();
                var category = String(cells[categoryIndex] || '').trim();
                if (!title || !category) return null;
                return {
                    title: title,
                    category: category,
                    author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                    published: publishedIndex === -1 ? '' : String(cells[publishedIndex] || '').trim()
                };
            }).filter(Boolean);
        });
    }

    function loadQuotes() {
        return fetchText(QUOTE_CONFIG).then(function (text) {
            if (!text) return;
            var rows = parseCsv(text);
            if (rows.length < 2) return;
            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var textIndex = findColumn(headers, ['箴言', '内容']);
            var sourceIndex = findColumn(headers, ['来源', '出处', '作者']);
            if (textIndex === -1) return;

            quotes = rows.slice(1).map(function (cells) {
                var content = String(cells[textIndex] || '').trim();
                if (!content) return null;
                return {
                    text: content,
                    source: sourceIndex === -1 ? '' : String(cells[sourceIndex] || '').trim()
                };
            }).filter(Boolean);
        });
    }

    function getTerms() {
        return input.value.trim().toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
    }

    function updateSearchUrl() {
        if (activePanel !== 'search') {
            try {
                window.history.replaceState(null, '', window.location.pathname);
            } catch (error) {
                /* 忽略不支持 history 的环境 */
            }
            return;
        }

        var parts = ['=' + encodeURIComponent(input.value.trim())];
        if (activeType !== 'library') parts.push('type=' + activeType);
        try {
            window.history.replaceState(null, '', window.location.pathname + '?' + parts.join('&'));
        } catch (error) {
            /* 忽略不支持 history 的环境 */
        }
    }

    function setPanel(panel, updateUrl) {
        activePanel = panel === 'search' ? 'search' : 'nav';
        panelButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-navigation-panel') === activePanel));
        });
        panels.forEach(function (section) {
            section.hidden = section.getAttribute('data-navigation-panel-content') !== activePanel;
        });
        if (updateUrl) updateSearchUrl();
    }

    function bookHref(book) {
        var path = '/library/';
        if (book.library.key !== 'classic') path += book.library.key + '/';
        if (book.category) path += encodeURIComponent(book.category) + '/';
        return path + '?=' + encodeURIComponent(book.title);
    }

    function articleHref(article) {
        return '/article/' + encodeURIComponent(article.category) + '/' + encodeURIComponent(article.title);
    }

    function titleScore(title, terms, rawQuery) {
        var lower = String(title || '').toLowerCase();
        if (!lower) return 0;
        if (rawQuery && lower === rawQuery) return 5;
        if (rawQuery && lower.indexOf(rawQuery) === 0) return 4;
        if (rawQuery && lower.indexOf(rawQuery) !== -1) return 3;
        if (terms.every(function (term) { return lower.indexOf(term) !== -1; })) return 2;
        if (terms.some(function (term) { return lower.indexOf(term) !== -1; })) return 1;
        return 0;
    }

    function bookScore(book, terms, rawQuery) {
        var haystack = [
            book.title,
            book.author,
            book.category,
            book.description,
            book.quote,
            book.library.title
        ].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(book.title, terms, rawQuery);
    }

    function articleScore(article, terms, rawQuery) {
        var haystack = [article.title, article.author, article.category].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(article.title, terms, rawQuery);
    }

    function quoteScore(quote, terms, rawQuery) {
        var haystack = [quote.text, quote.source].join(' ').toLowerCase();
        if (!terms.every(function (term) { return haystack.indexOf(term) !== -1; })) return -1;
        return titleScore(quote.text, terms, rawQuery);
    }

    function filterAndRank(list, scorer, terms, rawQuery) {
        return list.map(function (item, index) {
            return { item: item, score: scorer(item, terms, rawQuery), index: index };
        }).filter(function (entry) {
            return entry.score >= 0;
        }).sort(function (a, b) {
            if (b.score !== a.score) return b.score - a.score;
            return a.index - b.index;
        }).map(function (entry) {
            return entry.item;
        });
    }

    function setType(type) {
        activeType = type;
        typeButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === type));
        });
        updateSearchUrl();
        render();
    }

    function makeMeta(texts) {
        var meta = document.createElement('div');
        meta.className = 'navigation-result-meta';
        texts.filter(Boolean).forEach(function (text) {
            var span = document.createElement('span');
            span.textContent = text;
            meta.appendChild(span);
        });
        return meta;
    }

    function renderBook(book) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var link = document.createElement('a');
        link.className = 'navigation-result-title';
        link.href = bookHref(book);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = book.title;

        main.appendChild(link);
        main.appendChild(makeMeta([
            '文库：' + book.library.title,
            book.category ? '分类：' + book.category : '',
            book.author ? '作者：' + book.author : ''
        ]));

        if (book.description) {
            var desc = document.createElement('p');
            desc.className = 'navigation-result-desc';
            desc.textContent = book.description;
            main.appendChild(desc);
        }

        var go = document.createElement('span');
        go.className = 'navigation-result-go';
        go.setAttribute('aria-hidden', 'true');
        go.textContent = '↗';

        item.appendChild(main);
        item.appendChild(go);
        return item;
    }

    function renderArticle(article) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var link = document.createElement('a');
        link.className = 'navigation-result-title';
        link.href = articleHref(article);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = article.title;

        main.appendChild(link);
        main.appendChild(makeMeta([
            '分类：' + article.category,
            article.author ? '作者：' + article.author : '',
            article.published ? '刊登：' + article.published : ''
        ]));

        var go = document.createElement('span');
        go.className = 'navigation-result-go';
        go.setAttribute('aria-hidden', 'true');
        go.textContent = '↗';

        item.appendChild(main);
        item.appendChild(go);
        return item;
    }

    function renderQuote(quote) {
        var item = document.createElement('li');
        item.className = 'navigation-result';

        var main = document.createElement('div');
        main.className = 'navigation-result-main';

        var title = document.createElement('div');
        title.className = 'navigation-result-title';
        title.textContent = '“' + quote.text + '”';

        main.appendChild(title);
        if (quote.source) {
            main.appendChild(makeMeta(['来源：' + quote.source]));
        }

        item.appendChild(main);
        return item;
    }

    function render() {
        var terms = getTerms();
        var rawQuery = input.value.trim().toLowerCase();
        clearButton.hidden = !input.value;
        results.innerHTML = '';
        empty.hidden = true;
        status.classList.remove('is-loading');

        var matchedBooks = terms.length ? filterAndRank(books, bookScore, terms, rawQuery) : [];
        var matchedArticles = terms.length ? filterAndRank(articles, articleScore, terms, rawQuery) : [];
        var matchedQuotes = terms.length ? filterAndRank(quotes, quoteScore, terms, rawQuery) : [];

        libraryCount.textContent = String(matchedBooks.length);
        articleCount.textContent = String(matchedArticles.length);
        if (quoteCount) quoteCount.textContent = String(matchedQuotes.length);

        typeButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === activeType));
        });

        if (!terms.length) {
            status.hidden = false;
            status.textContent = '输入关键词，检索全站文库、文章与箴言。';
            return;
        }

        var active = activeType === 'library' ? matchedBooks : (activeType === 'article' ? matchedArticles : matchedQuotes);
        status.hidden = false;
        status.textContent = '找到 ' + matchedBooks.length + ' 本文库书籍，' + matchedArticles.length + ' 篇文章，' + matchedQuotes.length + ' 条箴言。';

        if (!active.length) {
            empty.hidden = false;
            return;
        }

        active.forEach(function (item) {
            if (activeType === 'library') results.appendChild(renderBook(item));
            else if (activeType === 'article') results.appendChild(renderArticle(item));
            else results.appendChild(renderQuote(item));
        });
    }

    function setInitialQuery() {
        var params = new URLSearchParams(window.location.search);
        var query = params.get('') || params.get('q') || params.get('search') || '';
        if (!query) {
            var raw = window.location.search.replace(/^\?/, '');
            if (raw.charAt(0) === '=') {
                query = decodeURIComponent(raw.slice(1).split('&')[0].replace(/\+/g, ' '));
            }
        }
        if (query) {
            input.value = query;
            clearButton.hidden = false;
        }
        var type = params.get('type');
        if (type === 'article' || type === 'library' || type === 'quote') activeType = type;
        typeButtons.forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === activeType));
        });
    }

    typeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            setType(button.getAttribute('data-type'));
        });
    });

    panelButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            setPanel(button.getAttribute('data-navigation-panel'), true);
        });
    });

    clearButton.addEventListener('click', function () {
        input.value = '';
        input.focus();
        updateSearchUrl();
        render();
    });

    input.addEventListener('input', function () {
        updateSearchUrl();
        render();
    });
    input.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && input.value) {
            input.value = '';
            updateSearchUrl();
            render();
        }
    });

    setInitialQuery();
    var initialParams = new URLSearchParams(window.location.search);
    var hasSearchLink = initialParams.has('') || initialParams.has('q') ||
        initialParams.has('search') || initialParams.has('type');
    setPanel(hasSearchLink ? 'search' : 'nav', false);
    if (hasSearchLink) updateSearchUrl();
    status.hidden = false;
    status.textContent = '正在加载全站文库、文章与箴言…';

    Promise.all([loadBooks(), loadArticles(), loadQuotes()]).then(function () {
        status.classList.remove('is-loading');
        if (dataNote) {
            dataNote.textContent = '已载入 ' + books.length + ' 本文库书籍、' + articles.length + ' 篇文章、' + quotes.length + ' 条箴言';
        }
        if (input.value) render();
        else {
            libraryCount.textContent = '0';
            articleCount.textContent = '0';
            if (quoteCount) quoteCount.textContent = '0';
            status.textContent = '输入关键词，检索全站文库、文章与箴言。';
        }
    }).catch(function (error) {
        console.warn('全站检索数据加载失败:', error);
        status.classList.remove('is-loading');
        status.textContent = '全站检索数据加载失败，请尝试刷新网页。';
    });

    function checkNavigationLinks() {
        var note = document.getElementById('navigationCheckNote');
        var links = Array.prototype.slice.call(document.querySelectorAll('.site-map-links a[href]'));
        var targets = links.filter(function (link) {
            var url;
            try {
                url = new URL(link.getAttribute('href'), window.location.origin);
            } catch (error) {
                return false;
            }
            if (url.origin !== window.location.origin) return false;
            if (url.pathname.indexOf('/topics/mao-50') === 0) return false;
            return true;
        });

        if (!note) return;
        if (!targets.length) {
            note.textContent = '暂无内部链接可检查';
            return;
        }

        note.textContent = '正在检查 ' + targets.length + ' 个链接…';

        var cursor = 0;
        var broken = 0;
        var concurrency = 3;

        function checkOne(link) {
            return fetch(link.href, { method: 'HEAD', cache: 'no-store', redirect: 'follow' })
                .then(function (response) {
                    if (response.status === 405) {
                        return fetch(link.href, { method: 'GET', cache: 'no-store', redirect: 'follow' });
                    }
                    return response;
                })
                .then(function (response) {
                    if (!response.ok) throw new Error('HTTP ' + response.status);
                    link.classList.remove('is-broken');
                    link.removeAttribute('title');
                    return true;
                })
                .catch(function () {
                    broken++;
                    link.classList.add('is-broken');
                    link.title = '链接检查失败';
                    return false;
                });
        }

        function worker() {
            if (cursor >= targets.length) return Promise.resolve();
            var link = targets[cursor++];
            return checkOne(link).then(worker);
        }

        var workers = [];
        for (var i = 0; i < Math.min(concurrency, targets.length); i++) {
            workers.push(worker());
        }

        Promise.all(workers).then(function () {
            note.textContent = broken
                ? '导航检查：' + broken + ' 个链接异常'
                : '导航链接正常（' + targets.length + ' 个）';
            note.title = broken ? '异常链接已标灰并加删除线' : '';
        });
    }

    function scheduleLinkCheck() {
        window.setTimeout(checkNavigationLinks, 300);
    }

    if (document.readyState === 'complete') {
        scheduleLinkCheck();
    } else {
        window.addEventListener('load', scheduleLinkCheck, { once: true });
    }
})();
