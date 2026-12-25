/*!
 * 资源页 (AList 风格)
 * 清单由 scripts/resources-manifest.js 在构建时生成: /resources/files.json
 * 文件实际放在仓库 source/resources/files/ 下
 */
(function () {
  if (window.__totoResources) return;
  window.__totoResources = true;

  const MANIFEST = '/resources/files.json';
  const BASE = '/resources/files/';

  const EXT_GROUP = {
    png: 'img', jpg: 'img', jpeg: 'img', gif: 'img', webp: 'img', svg: 'img', bmp: 'img', ico: 'img', avif: 'img',
    mp4: 'video', mkv: 'video', webm: 'video', mov: 'video', avi: 'video',
    mp3: 'audio', flac: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio',
    zip: 'zip', rar: 'zip', '7z': 'zip', tar: 'zip', gz: 'zip', xz: 'zip', bz2: 'zip',
    pdf: 'pdf',
    doc: 'doc', docx: 'doc',
    xls: 'xls', xlsx: 'xls', csv: 'xls',
    ppt: 'ppt', pptx: 'ppt',
    js: 'code', ts: 'code', py: 'code', html: 'code', css: 'code', json: 'code', md: 'code',
    txt: 'code', sh: 'code', yml: 'code', yaml: 'code', xml: 'code', ini: 'code', bat: 'code',
    exe: 'bin', msi: 'bin', apk: 'bin', dmg: 'bin', iso: 'bin', bin: 'bin'
  };

  const GROUP_COLOR = {
    img: '#4caf50',
    video: '#e91e63',
    audio: '#9c27b0',
    zip: '#ff9800',
    pdf: '#e53935',
    doc: '#2b579a',
    xls: '#217346',
    ppt: '#d24726',
    code: '#607d8b',
    bin: '#455a64',
    other: '#78909c'
  };

  const FOLDER_SVG =
    '<svg viewBox="0 0 24 24"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>';

  // 大文件(超过仓库 / Pages 限制)托管在同仓库的 GitHub Releases 里, 不随仓库提交
  const RELEASE_REPO = 'TotoQWQ/totoqwq.github.io';
  const RELEASE_TAG = 'res-aiagent-2026';
  const RELEASE_PAGE = 'https://github.com/' + RELEASE_REPO + '/releases/tag/' + RELEASE_TAG;
  const RELEASE_BASE = 'https://github.com/' + RELEASE_REPO + '/releases/download/' + RELEASE_TAG + '/';
  const RELEASE_GROUPS = [
    {
      title: '班会演讲 · AI Agent 框架',
      note: '五个压缩包解压到同一目录即可合并(顶层目录「班会演讲-AIAgent/」)。文件托管在 GitHub Releases，国内网络下载可能需要代理。',
      files: [
        { name: 'aiagent-01-ppt-final-docs.zip', size: 353304741, label: '演讲 PPT 与成品文档', desc: '试卷、演讲稿、思维导图、AI 原理、模型速查、Agent 工具、统计图及配图' },
        { name: 'aiagent-02-installers.zip', size: 544105453, label: '请事先安装', desc: 'ZCode、deepseek-harness 安装包及配套小工具' },
        { name: 'aiagent-03-videos.zip', size: 249724686, label: '视频素材', desc: '班会用到的 4 段视频素材' },
        { name: 'aiagent-04-3b1b-figures.zip', size: 42541758, label: '3B1B 原图与配图', desc: '3B1B 原图、AI 模型图、原理图' },
        { name: 'aiagent-05-agent-docs.zip', size: 34326122, label: 'Agent 与 AI 原理资料', desc: 'Agent 资料、AI 原理文字资料、制作脚本' }
      ]
    }
  ];

  let manifest = null;
  let cwd = [];
  let query = '';
  let loading = false;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isResourcesPage() {
    return window.location.pathname.replace(/\/+$/, '') === '/resources';
  }

  function getApp() {
    if (!isResourcesPage()) return null;
    return document.getElementById('res-app');
  }

  function fmtSize(bytes) {
    if (bytes == null) return '-';
    if (bytes < 1024) return bytes + ' B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = bytes / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i += 1;
    }
    return value.toFixed(value >= 100 ? 0 : 1) + ' ' + units[i];
  }

  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fileUrl(relPath) {
    return BASE + relPath.split('/').map(encodeURIComponent).join('/');
  }

  function iconHtml(name, isFolder) {
    if (isFolder) {
      return '<span class="res-ico res-ico-folder">' + FOLDER_SVG + '</span>';
    }
    const ext = (name.split('.').pop() || '').toLowerCase();
    const group = EXT_GROUP[ext] || 'other';
    const color = GROUP_COLOR[group] || GROUP_COLOR.other;
    const label = ext ? ext.slice(0, 4).toUpperCase() : 'FILE';
    return '<span class="res-ico" style="background:' + color + '">' + esc(label) + '</span>';
  }

  function buildTree(files) {
    const root = { dirs: new Map(), files: [] };
    files.forEach(function (item) {
      const parts = item.path.split('/');
      const fileName = parts.pop();
      let node = root;
      parts.forEach(function (dir) {
        if (!node.dirs.has(dir)) node.dirs.set(dir, { dirs: new Map(), files: [] });
        node = node.dirs.get(dir);
      });
      node.files.push({
        name: fileName, path: item.path, size: item.size, mtime: item.mtime,
        releaseUrl: item.releaseUrl, label: item.label, desc: item.desc
      });
    });
    return root;
  }

  function nodeAt(parts) {
    let node = manifest.tree;
    for (let i = 0; i < parts.length; i++) {
      if (!node.dirs.has(parts[i])) return null;
      node = node.dirs.get(parts[i]);
    }
    return node;
  }

  function crumbsHtml() {
    let html = '<button type="button" class="res-crumb is-root" data-depth="0">资源</button>';
    cwd.forEach(function (name, index) {
      html += '<span class="res-sep">/</span>';
      html += '<button type="button" class="res-crumb" data-depth="' + (index + 1) + '" title="' + esc(name) + '">' + esc(name) + '</button>';
    });
    return html;
  }

  function rowsHtml() {
    const searching = !!query;
    const rows = [];

    if (searching) {
      const matched = manifest.files.filter(function (item) {
        const haystack = item.path + ' ' + (item.label || '') + ' ' + (item.desc || '');
        return haystack.toLowerCase().indexOf(query) !== -1;
      });
      matched.sort(function (a, b) {
        return a.path.localeCompare(b.path, 'zh');
      });
      matched.forEach(function (item) {
        const parts = item.path.split('/');
        const base = parts.pop();
        rows.push(fileRow(item, item.label || base, item.releaseUrl ? item.desc || '' : parts.join('/')));
      });
      return { html: rows.join(''), count: matched.length, searching: true };
    }

    const node = nodeAt(cwd) || { dirs: new Map(), files: [] };
    const dirNames = Array.from(node.dirs.keys()).sort(function (a, b) {
      return a.localeCompare(b, 'zh');
    });
    dirNames.forEach(function (name) {
      const childCount = countEntries(node.dirs.get(name));
      rows.push(
        '<tr class="res-row" data-dir="' + esc(name) + '">' +
        '<td><div class="res-name">' + iconHtml(name, true) +
        '<a class="res-name-text" data-dir="' + esc(name) + '">' + esc(name) + '</a>' +
        '<span class="res-sub">' + childCount + ' 项</span></div></td>' +
        '<td class="res-size">-</td>' +
        '<td class="res-time">-</td>' +
        '<td class="res-act"></td>' +
        '</tr>'
      );
    });

    node.files
      .slice()
      .sort(function (a, b) {
        return a.name.localeCompare(b.name, 'zh');
      })
      .forEach(function (item) {
        rows.push(fileRow(item, item.name, ''));
      });

    const total = dirNames.length + node.files.length;
    return { html: rows.join(''), count: total, searching: false };
  }

  function fileRow(item, displayName, subPath) {
    const isRelease = !!item.releaseUrl;
    const url = isRelease ? item.releaseUrl : fileUrl(item.path);
    const fileName = item.name || (item.path ? item.path.split('/').pop() : '');
    const label = isRelease ? item.label || fileName : displayName;
    const sub = isRelease ? subPath || item.desc || '' : subPath;
    return (
      '<tr class="res-row">' +
      '<td><div class="res-name">' + iconHtml(fileName, false) +
      '<a class="res-name-text' + (isRelease ? ' res-release-label' : '') + '" href="' + esc(url) + '" target="_blank" rel="noopener" title="' + esc(isRelease ? fileName : item.path) + '">' + esc(label) + '</a>' +
      (sub ? '<span class="res-sub' + (isRelease ? ' res-sub-desc' : '') + '">' + esc(sub) + '</span>' : '') +
      '</div></td>' +
      '<td class="res-size">' + fmtSize(item.size) + '</td>' +
      '<td class="res-time">' + fmtTime(item.mtime) + '</td>' +
      '<td class="res-act"><a class="res-dl" href="' + esc(url) + '"' + (isRelease ? '' : ' download') + '>下载</a></td>' +
      '</tr>'
    );
  }

  function countEntries(node) {
    return node.dirs.size + node.files.length;
  }

  // 大文件(Releases)以虚拟文件夹的形式挂进资源树, 与本地文件共用浏览/面包屑/搜索
  function releaseFiles() {
    const list = [];
    RELEASE_GROUPS.forEach(function (group) {
      group.files.forEach(function (file) {
        list.push({
          path: group.title + '/' + file.name,
          name: file.name,
          size: file.size,
          mtime: null,
          releaseUrl: RELEASE_BASE + encodeURIComponent(file.name),
          label: file.label,
          desc: file.desc
        });
      });
    });
    return list;
  }

  function currentReleaseNote() {
    if (cwd.length !== 1) return '';
    const folder = RELEASE_GROUPS.find(function (group) { return group.title === cwd[0]; });
    return folder ? folder.note : '';
  }

  function render() {
    const app = getApp();
    if (!app) return;
    if (!manifest) {
      app.innerHTML = '<div class="res-card"><div class="res-loading">正在读取资源列表…</div></div>';
      return;
    }

    const result = rowsHtml();
    let body;

    if (result.count === 0) {
      body =
        '<div class="res-empty">' +
        (result.searching ? '没有找到匹配的文件。' : manifest.files.length ? '这个文件夹是空的。' : '还没有资源。<br>把文件放进仓库的 <code>source/resources/files/</code> 后会自动出现在这里。') +
        '</div>';
    } else {
      body =
        '<table class="res-table">' +
        '<thead><tr>' +
        '<th>名称</th>' +
        '<th class="res-col-size">大小</th>' +
        '<th class="res-col-time">修改时间</th>' +
        '<th class="res-col-act">操作</th>' +
        '</tr></thead>' +
        '<tbody>' + result.html + '</tbody>' +
        '</table>';
    }

    const releaseHint = RELEASE_GROUPS.length
      ? '大文件托管在 <a href="' + esc(RELEASE_PAGE) + '" target="_blank" rel="noopener">GitHub Releases</a>，其余文件放在 <code>source/resources/files/</code> 下，按子文件夹自动分组；提交后自动更新。'
      : '文件放在 <code>source/resources/files/</code> 下，按子文件夹自动分组；提交后自动更新。';

    const note = currentReleaseNote();

    app.innerHTML =
      '<div class="res-card">' +
      '<div class="res-toolbar">' +
      '<div class="res-crumbs">' + crumbsHtml() + '</div>' +
      '<div class="res-search"><input id="res-search-input" type="search" placeholder="搜索全部资源…" value="' + esc(query) + '">' +
      '<span class="res-count">' + (result.searching ? result.count + ' 个结果' : result.count + ' 项') + '</span></div>' +
      '</div>' +
      (note ? '<div class="res-note">' + esc(note) + '</div>' : '') +
      body +
      '<div class="res-hint">' + releaseHint + '</div>' +
      '</div>';

    const input = document.getElementById('res-search-input');
    if (input) {
      input.addEventListener('input', function () {
        query = this.value.trim().toLowerCase();
        render();
        const again = document.getElementById('res-search-input');
        if (again) {
          again.focus();
          const len = again.value.length;
          try {
            again.setSelectionRange(len, len);
          } catch (e) {
            /* ignore */
          }
        }
      });
    }

    app.querySelectorAll('.res-crumb').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const depth = Number(btn.getAttribute('data-depth')) || 0;
        cwd = cwd.slice(0, depth);
        query = '';
        render();
      });
    });

    app.querySelectorAll('.res-name-text[data-dir]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        const dir = link.getAttribute('data-dir');
        if (dir) {
          cwd = cwd.concat([dir]);
          query = '';
          render();
        }
      });
    });
  }

  async function load() {
    const app = getApp();
    if (!app || loading) return;
    if (manifest) {
      render();
      return;
    }
    loading = true;
    render();
    try {
      const res = await fetch(MANIFEST, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      manifest = { files: (data.files || []).concat(releaseFiles()), tree: null };
      manifest.tree = buildTree(manifest.files);
      render();
    } catch (e) {
      app.innerHTML = '<div class="res-card"><div class="res-empty">资源清单读取失败，请刷新重试。<br>如果刚添加了文件，等构建完成后再来看看。</div></div>';
    } finally {
      loading = false;
    }
  }

  function boot() {
    if (!isResourcesPage()) return;
    cwd = [];
    query = '';
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.addEventListener('pjax:complete', boot);
})();
