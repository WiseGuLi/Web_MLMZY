/* 资源页面公共胶囊导航：网站 / 视频 / 新闻媒体 / 资料库 / 学习法律 */
(function () {
    'use strict';

    var TABS = [
        { label: '网站', href: '/resources/websites/' },
        { label: '视频', href: '/resources/video/' },
        { label: '新闻媒体', href: '/resources/media/' },
        { label: '资料库', href: '/resources/database/' },
        { label: '学习法律', href: '/resources/law/' }
    ];

    var main = document.querySelector('main');
    if (!main) return;

    var current = window.location.pathname.replace(/\/+$/, '');
    var nav = document.createElement('nav');
    nav.className = 'resource-tabs';
    nav.setAttribute('aria-label', '资源页面切换');

    TABS.forEach(function (tab) {
        var link = document.createElement('a');
        link.href = tab.href;
        link.textContent = tab.label;
        if (current === tab.href.replace(/\/+$/, '')) {
            link.setAttribute('aria-current', 'page');
        }
        nav.appendChild(link);
    });

    main.insertBefore(nav, main.firstChild);
})();
