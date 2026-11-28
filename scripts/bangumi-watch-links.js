/**
 * 追番卡片下方的"观看链接"注入
 * 数据来源: source/_data/extra_bangumis.json 中每个番剧的 watch_links 字段
 *   "watch_links": [{ "name": "站点名", "url": "https://..." }]
 * 渲染时在对应番剧卡片的简介下方插入链接行
 */

const fs = require('fs');
const path = require('path');

let mapCache = null;

function loadMap(sourceDir) {
  if (mapCache) return mapCache;
  mapCache = {};
  try {
    const data = JSON.parse(fs.readFileSync(path.join(sourceDir, '_data', 'extra_bangumis.json'), 'utf8'));
    for (const key of ['watchedExtra', 'watchingExtra', 'wantWatchExtra']) {
      (data[key] || []).forEach(item => {
        if (item.title && Array.isArray(item.watch_links) && item.watch_links.length) {
          mapCache[item.title] = item.watch_links;
        }
      });
    }
  } catch (e) {
    mapCache = {};
  }
  return mapCache;
}

const LINKS_CSS = '<style>.bangumi-watch-links{margin-top:12px}.bangumi-watch-link{display:inline-block;margin:0 10px 6px 0;padding:4px 14px;font-size:13px;line-height:1.6;border-radius:999px;border:1px solid var(--bangumi-border,#e3e8ee);color:var(--bangumi-accent-strong,#425AEF);text-decoration:none}.bangumi-watch-link:hover{background:var(--bangumi-accent-soft,#eef2ff)}</style>';

const MARK = '<div class="bangumi-item';
const TITLE_RE = /<div class="bangumi-title"><a target="_blank" href="[^"]*">([^<]+)<\/a>/;

hexo.extend.filter.register('after_render:html', function (str) {
  if (!str || str.indexOf(MARK) === -1) return str;
  const map = loadMap(this.source_dir);
  if (!Object.keys(map).length) return str;

  // 按 .bangumi-item 边界切块,逐卡片检查标题并注入链接
  const segments = [];
  let pos = 0;
  while (pos < str.length) {
    const idx = str.indexOf(MARK, pos);
    if (idx === -1) {
      segments.push(str.slice(pos));
      break;
    }
    segments.push(str.slice(pos, idx));
    const next = str.indexOf(MARK, idx + MARK.length);
    const end = next === -1 ? str.length : next;
    segments.push({ item: str.slice(idx, end) });
    pos = end;
    if (next === -1) break;
  }

  let injected = false;
  const out = segments.map(seg => {
    if (typeof seg === 'string') return seg;
    let block = seg.item;
    const m = block.match(TITLE_RE);
    if (!m || !map[m[1]]) return block;
    const links = map[m[1]];
    const tPos = block.indexOf(m[0]);
    const pEnd = block.indexOf('</p>', tPos);
    if (tPos === -1 || pEnd === -1) return block;
    const linksHtml = '<div class="bangumi-watch-links">' +
      links.map(l => '<a class="bangumi-watch-link" href="' + l.url + '" target="_blank" rel="noopener nofollow">▶ ' + (l.name || '在线观看') + '</a>').join('') +
      '</div>';
    block = block.slice(0, pEnd + 4) + linksHtml + block.slice(pEnd + 4);
    injected = true;
    return block;
  }).join('');

  if (injected && out.indexOf('</head>') !== -1 && out.indexOf('bangumi-watch-link') !== -1) {
    return out.replace('</head>', LINKS_CSS + '</head>');
  }
  return out;
});
