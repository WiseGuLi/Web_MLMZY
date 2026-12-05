/* 文章标题搜索页 */
(function () {
    'use strict';

    var CSV_URL = '/data/文章.csv';
    var input = document.getElementById('articleSearchInput');
    var clearButton = document.getElementById('articleSearchClear');
    var status = document.getElementById('articleSearchStatus');
    var list = document.getElementById('articleSearchResults');
    var empty = document.getElementById('articleSearchEmpty');
    var articles = [];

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

    function column(headers, names) {
        for (var i = 0; i < names.length; i++) {
            var index = headers.indexOf(names[i]);
            if (index !== -1) return index;
        }
        return -1;
    }

    function getTerms() {
        return input.value.trim().toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
    }

    function articleHref(article) {
        return '/article/' + encodeURIComponent(article.category) + '/' + encodeURIComponent(article.title);
    }

    function updateSearchUrl() {
        var terms = input.value.trim();
        var url = '/article/search/';
        if (terms) url += '?=' + encodeURIComponent(terms);
        try {
            window.history.replaceState(null, '', url);
        } catch (error) {
            /* 忽略不支持 history 的环境 */
        }
    }

    function render() {
        var terms = getTerms();
        clearButton.hidden = !input.value;
        list.innerHTML = '';
        empty.hidden = true;
        status.classList.remove('is-loading');

        if (!terms.length) {
            status.hidden = false;
            status.textContent = '输入关键词搜索文章标题。';
            return;
        }

        var filtered = articles.filter(function (article) {
            var title = article.title.toLowerCase();
            return terms.every(function (term) { return title.indexOf(term) !== -1; });
        });

        status.hidden = false;

        if (!articles.length) {
            status.textContent = '正在加载文章…';
            return;
        }

        status.textContent = terms.length
            ? '找到 ' + filtered.length + ' 篇文章'
            : '共 ' + articles.length + ' 篇文章';
        empty.hidden = filtered.length > 0;

        filtered.forEach(function (article) {
            var item = document.createElement('li');
            item.className = 'article-search-result';

            var link = document.createElement('a');
            link.className = 'article-search-result-title';
            link.href = articleHref(article);
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = article.title;

            var meta = document.createElement('div');
            meta.className = 'article-search-result-meta';

            if (article.category) {
                var category = document.createElement('span');
                category.textContent = '分类：' + article.category;
                meta.appendChild(category);
            }
            if (article.author) {
                var author = document.createElement('span');
                author.textContent = '作者：' + article.author;
                meta.appendChild(author);
            }
            if (article.publishedDate) {
                var date = document.createElement('span');
                date.textContent = '刊登：' + article.publishedDate;
                meta.appendChild(date);
            }

            item.appendChild(link);
            item.appendChild(meta);
            list.appendChild(item);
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
    }

    fetch(CSV_URL + '?t=' + Date.now(), { cache: 'no-store' })
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        })
        .then(function (text) {
            var rows = parseCsv(text);
            if (rows.length < 2) {
                status.classList.remove('is-loading');
                status.textContent = '文章正在整理中，敬请期待。';
                return;
            }

            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var titleIndex = column(headers, ['文章名', '标题', 'title']);
            var categoryIndex = column(headers, ['分类', '类别']);
            var authorIndex = column(headers, ['作者']);
            var publishedIndex = column(headers, ['刊登日期', '日期']);
            if (titleIndex === -1 || categoryIndex === -1) {
                throw new Error('文章表缺少“文章名”或“分类”列');
            }

            articles = rows.slice(1).map(function (cells) {
                var title = String(cells[titleIndex] || '').trim();
                var category = String(cells[categoryIndex] || '').trim();
                if (!title || !category) return null;
                return {
                    title: title,
                    category: category,
                    author: authorIndex === -1 ? '' : String(cells[authorIndex] || '').trim(),
                    publishedDate: publishedIndex === -1 ? '' : String(cells[publishedIndex] || '').trim()
                };
            }).filter(Boolean);

            render();
        })
        .catch(function (error) {
            console.warn('文章搜索数据加载失败:', error);
            status.classList.remove('is-loading');
            status.textContent = '文章数据加载失败，请尝试刷新网页。';
            empty.hidden = true;
        });

    setInitialQuery();
    if (input.value) updateSearchUrl();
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
    clearButton.addEventListener('click', function () {
        input.value = '';
        input.focus();
        updateSearchUrl();
        render();
    });

    input.focus({ preventScroll: true });
})();
