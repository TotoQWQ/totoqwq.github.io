/*!
 * Toto的项目 页面
 * 数据来源: GitHub 公开 API (users/TotoQWQ/repos), 浏览器端直接读取, 不需要服务器
 * 缓存: sessionStorage 10 分钟, 避免频繁请求与限流
 */
(function () {
  if (window.__totoProjects) return;
  window.__totoProjects = true;

  const USER = 'TotoQWQ';
  const API = 'https://api.github.com/users/' + USER + '/repos?per_page=100&sort=updated';
  const CACHE_KEY = 'totoReposCache';
  const TTL = 10 * 60 * 1000;

  const LANG_COLORS = {
    JavaScript: '#f1e05a',
    TypeScript: '#3178c6',
    Python: '#3572A5',
    HTML: '#e34c26',
    CSS: '#563d7c',
    Shell: '#89e051',
    Vue: '#41b883',
    Java: '#b07219',
    Go: '#00ADD8',
    C: '#555555',
    'C++': '#f34b7d',
    'C#': '#178600',
    Rust: '#dea584',
    PHP: '#4F5D95',
    Ruby: '#701516',
    Kotlin: '#A97BFF',
    'Jupyter Notebook': '#DA5B0B',
    Lua: '#000080',
    Dockerfile: '#384d54'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isProjectsPage() {
    return window.location.pathname.replace(/\/+$/, '') === '/projects';
  }

  function getContainer() {
    if (!isProjectsPage()) return null;
    let box = document.getElementById('toto-projects');
    if (!box) {
      const host =
        document.querySelector('#article-container') ||
        document.querySelector('#content-inner') ||
        document.querySelector('#body-wrap');
      if (!host) return null;
      box = document.createElement('div');
      box.id = 'toto-projects';
      box.className = 'toto-projects';
      host.appendChild(box);
    }
    return box;
  }

  function fmtDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  async function loadRepos() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.t < TTL) return cached.d;
    } catch (e) {
      /* ignore */
    }
    const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), d: data }));
    } catch (e) {
      /* ignore */
    }
    return data;
  }

  function cardHtml(repo) {
    const lang = repo.language || '';
    const color = LANG_COLORS[lang] || '#8b949e';
    const desc = repo.description ? esc(repo.description) : '暂无描述';
    const badges = [];
    if (repo.fork) badges.push('<span class="toto-project-badge">fork</span>');
    if (repo.archived) badges.push('<span class="toto-project-badge">已归档</span>');
    if (repo.topics && repo.topics.length) {
      repo.topics.slice(0, 3).forEach(t => badges.push('<span class="toto-project-badge">' + esc(t) + '</span>'));
    }
    return (
      '<a class="toto-project-card" href="' + esc(repo.html_url) + '" target="_blank" rel="noopener">' +
      '<div class="toto-project-head">' +
      '<span class="toto-project-name">' + esc(repo.name) + '</span>' +
      badges.join('') +
      '</div>' +
      '<p class="toto-project-desc">' + desc + '</p>' +
      '<div class="toto-project-meta">' +
      (lang
        ? '<span><i class="toto-lang-dot" style="background:' + color + '"></i>' + esc(lang) + '</span>'
        : '') +
      '<span>★ ' + (repo.stargazers_count || 0) + '</span>' +
      '<span>⑂ ' + (repo.forks_count || 0) + '</span>' +
      '<span>更新 ' + fmtDate(repo.pushed_at) + '</span>' +
      '</div>' +
      '</a>'
    );
  }

  async function render() {
    const box = getContainer();
    if (!box) return;
    box.innerHTML = '<div class="toto-projects-state">正在从 GitHub 读取仓库列表…</div>';
    try {
      const repos = await loadRepos();
      const list = (repos || [])
        .filter(r => !r.private && !r.disabled)
        .sort((a, b) => (b.stargazers_count - a.stargazers_count) || (new Date(b.pushed_at) - new Date(a.pushed_at)));
      const totalStars = list.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
      if (!list.length) {
        box.innerHTML =
          '<div class="toto-projects-state">还没有公开仓库。<a href="https://github.com/' +
          USER +
          '?tab=repositories" target="_blank" rel="noopener">去 GitHub 看看 →</a></div>';
        return;
      }
      box.innerHTML =
        '<div class="toto-projects-summary">' +
        '<span><strong>' + list.length + '</strong> 个公开仓库</span>' +
        '<span>共 <strong>' + totalStars + '</strong> ★</span>' +
        '<a href="https://github.com/' + USER + '?tab=repositories" target="_blank" rel="noopener">GitHub 主页 →</a>' +
        '</div>' +
        '<div class="toto-projects-grid">' + list.map(cardHtml).join('') + '</div>';
    } catch (e) {
      box.innerHTML =
        '<div class="toto-projects-state">读取失败（可能是 GitHub API 限流或网络问题）。' +
        '<a href="https://github.com/' + USER + '?tab=repositories" target="_blank" rel="noopener">直接在 GitHub 查看 →</a></div>';
    }
  }

  function boot() {
    if (isProjectsPage()) render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // 主题使用 pjax, 进入/返回项目页时重新渲染(命中缓存则秒开)
  window.addEventListener('pjax:complete', boot);
})();
