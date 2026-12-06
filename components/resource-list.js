/* 资源列表页：读取 data/资源/ 下的 CSV。 */
(function () {
    'use strict';

    var page = document.querySelector('[data-resource-page]');
    if (!page) return;

    var config = page.getAttribute('data-config');
    var nameHeader = page.getAttribute('data-name-header') || '名称';
    var status = document.getElementById('resourceStatus');
    var list = document.getElementById('resourceList');
    var empty = document.getElementById('resourceEmpty');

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

    function findColumn(headers, names, fallback) {
        for (var i = 0; i < names.length; i++) {
            var index = headers.indexOf(names[i]);
            if (index !== -1) return index;
        }
        return typeof fallback === 'number' ? fallback : -1;
    }

    function accessInfo(value) {
        var text = String(value == null ? '' : value).trim();
        if (!text) return { className: 'is-unknown', label: '未标注' };
        if (/^(true|1|yes|是|可访问|能)$/i.test(text)) {
            return { className: 'is-ok', label: '中国大陆可访问' };
        }
        if (/^(false|0|no|否|不可访问|不能)$/i.test(text)) {
            return { className: 'is-blocked', label: '中国大陆可能无法访问' };
        }
        return { className: 'is-unknown', label: '未标注' };
    }

    function isHttpUrl(value) {
        return /^https?:\/\//i.test(String(value || '').trim());
    }

    function render(rows) {
        status.classList.remove('is-loading');
        status.hidden = false;
        list.innerHTML = '';

        if (!rows.length) {
            status.textContent = '暂无条目。';
            empty.hidden = false;
            return;
        }

        status.textContent = '共 ' + rows.length + ' 条资源。';
        empty.hidden = true;

        rows.forEach(function (item) {
            var li = document.createElement('li');
            li.className = 'resource-item';

            var main = document.createElement('div');
            main.className = 'resource-main';

            var name = document.createElement(isHttpUrl(item.url) ? 'a' : 'span');
            name.className = 'resource-name';
            name.textContent = item.name;
            if (isHttpUrl(item.url)) {
                name.href = item.url;
                name.target = '_blank';
                name.rel = 'noopener noreferrer';
            }
            main.appendChild(name);

            if (item.description) {
                var desc = document.createElement('p');
                desc.className = 'resource-description';
                desc.textContent = item.description;
                main.appendChild(desc);
            }

            if (item.url) {
                var url = document.createElement('span');
                url.className = 'resource-url';
                url.textContent = item.url;
                main.appendChild(url);
            }

            var access = accessInfo(item.access);
            var badge = document.createElement('span');
            badge.className = 'resource-access ' + access.className;
            badge.textContent = access.label;

            li.appendChild(main);
            li.appendChild(badge);
            list.appendChild(li);
        });
    }

    fetch(config + '?t=' + Date.now(), { cache: 'no-store' })
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        })
        .then(function (text) {
            var rows = parseCsv(text);
            if (rows.length < 2) {
                render([]);
                return;
            }

            var headers = rows[0].map(function (cell) { return cell.trim(); });
            var nameIndex = findColumn(headers, [nameHeader, '名称', '网站名称', '媒体名称', '资料库名称'], 0);
            var descriptionIndex = findColumn(headers, ['简介', '描述'], -1);
            var urlIndex = findColumn(headers, ['网址', '链接', '地址'], -1);
            var accessIndex = findColumn(headers, ['可访问性'], -1);

            if (nameIndex === -1 || urlIndex === -1) {
                throw new Error('资源 CSV 缺少名称或网址列');
            }

            var items = rows.slice(1).map(function (cells) {
                var name = String(cells[nameIndex] || '').trim();
                if (!name) return null;
                return {
                    name: name,
                    description: descriptionIndex === -1 ? '' : String(cells[descriptionIndex] || '').trim(),
                    url: String(cells[urlIndex] || '').trim(),
                    access: accessIndex === -1 ? '' : String(cells[accessIndex] || '').trim()
                };
            }).filter(Boolean);

            render(items);
        })
        .catch(function (error) {
            console.warn('资源数据加载失败:', error);
            status.classList.remove('is-loading');
            status.hidden = false;
            status.textContent = '资源数据加载失败，请尝试刷新网页。';
            empty.hidden = true;
        });
})();
