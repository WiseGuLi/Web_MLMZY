/* 在 mao-50 专题页提供“毛泽东的故事”文库入口（不读取该页配置）。 */
(function () {
    'use strict';

    function mount() {
        if (!document.body || document.getElementById('maoStoryEntry')) return;

        var style = document.createElement('style');
        style.textContent =
            '#maoStoryEntry{position:fixed;right:24px;bottom:84px;z-index:900;display:inline-flex;' +
            'align-items:center;gap:7px;padding:9px 16px;border-radius:999px;background:#9e1414;' +
            'color:#fffaf2;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans SC",' +
            '"Microsoft YaHei",sans-serif;font-size:14px;font-weight:600;line-height:1.5;' +
            'text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.22);transition:background .15s ease,transform .15s ease}' +
            '#maoStoryEntry:hover,#maoStoryEntry:focus-visible{background:#7c0d0d;color:#fff;' +
            'transform:translateY(-1px);outline:2px solid rgba(255,216,107,.8);outline-offset:2px}' +
            '#maoStoryEntry svg{width:16px;height:16px;flex-shrink:0}' +
            '@media(max-width:600px){#maoStoryEntry{right:16px;bottom:76px;padding:8px 13px;font-size:13px}}';
        document.head.appendChild(style);

        var link = document.createElement('a');
        link.id = 'maoStoryEntry';
        link.href = '/library/mao-story/';
        link.setAttribute('aria-label', '进入专题：毛泽东的故事文库');
        link.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z"></path>' +
            '<path d="M4 5.5v16M8 7h8M8 11h8"></path></svg>' +
            '<span>毛泽东的故事文库</span>';
        document.body.appendChild(link);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }
})();
