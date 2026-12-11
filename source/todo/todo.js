/*!
 * 代办 / 需求 页面
 * 数据源: 本仓库 GitHub Issues
 *   待评估 = open 且无「代办」标签
 *   代办   = open 且带「代办」标签
 *   已完成 = closed 或带「已完成」标签
 * 缓存: sessionStorage 5 分钟, 规避匿名 API 限流(60 次/时)
 */
(function () {
  if (window.__totoTodo) return;
  window.__totoTodo = true;

  const REPO = 'TotoQWQ/TotoQWQ.github.io';
  const API = 'https://api.github.com/repos/' + REPO + '/issues?state=all&per_page=100&sort=created&direction=desc';
  const CACHE_KEY = 'totoTodoIssuesCache';
  const TTL = 5 * 60 * 1000;
  const LABEL_TODO = '代办';
  const LABEL_DONE = '已完成';

  let loading = false;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isTodoPage() {
    return window.location.pathname.replace(/\/+$/, '') === '/todo';
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function hasLabel(issue, name) {
    return (issue.labels || []).some(function (l) {
      return (typeof l === 'string' ? l : l.name) === name;
    });
  }

  function priorityOf(issue) {
    const body = issue.body || '';
    const match = body.match(/### 你希望的优先级\s*([\s\S]{0,40})/);
    if (!match) return '';
    if (match[1].indexOf('高') !== -1) return '高优先级';
    if (match[1].indexOf('中') !== -1) return '中优先级';
    if (match[1].indexOf('低') !== -1) return '低优先级';
    return '';
  }

  function classify(issues) {
    const groups = { todo: [], pending: [], done: [] };
    issues.forEach(function (issue) {
      if (issue.pull_request) return;
      if (hasLabel(issue, LABEL_DONE) || issue.state === 'closed') {
        groups.done.push(issue);
      } else if (hasLabel(issue, LABEL_TODO)) {
        groups.todo.push(issue);
      } else {
        groups.pending.push(issue);
      }
    });
    return groups;
  }

  function itemHtml(issue, kind) {
    const tags = [];
    if (hasLabel(issue, '需求')) tags.push('<span class="todo-tag todo-tag-req">需求</span>');
    if (kind === 'todo') tags.push('<span class="todo-tag todo-tag-todo">代办</span>');
    if (kind === 'done') tags.push('<span class="todo-tag todo-tag-done">已完成</span>');
    const pri = priorityOf(issue);
    if (pri) tags.push('<span class="todo-tag todo-tag-pri">' + esc(pri) + '</span>');

    const meta = ['by @' + esc(issue.user ? issue.user.login : 'unknown'), '提交 ' + fmtDate(issue.created_at)];
    if (kind === 'done' && issue.closed_at) meta.push('完成 ' + fmtDate(issue.closed_at));

    return (
      '<li class="todo-item">' +
      '<div class="todo-item-top">' +
      '<span class="todo-num">#' + issue.number + '</span>' +
      '<a class="todo-title" href="' + esc(issue.html_url) + '" target="_blank" rel="noopener">' + esc(issue.title) + '</a>' +
      '</div>' +
      '<div class="todo-meta">' + meta.map(esc).join('<span>·</span>') + '</div>' +
      (tags.length ? '<div class="todo-tags">' + tags.join('') + '</div>' : '') +
      '</li>'
    );
  }

  function sectionHtml(key, title, issues, emptyText) {
    return (
      '<section class="todo-section" data-kind="' + key + '">' +
      '<div class="todo-section-head">' +
      '<span class="todo-section-title">' + title + '</span>' +
      '<span class="todo-count">' + issues.length + '</span>' +
      '</div>' +
      (issues.length
        ? '<ul class="todo-list">' + issues.map(function (i) { return itemHtml(i, key); }).join('') + '</ul>'
        : '<div class="todo-empty">' + emptyText + '</div>') +
      '</section>'
    );
  }

  function render(issues) {
    const app = document.getElementById('todo-app');
    if (!app) return;
    const groups = classify(issues || []);
    app.innerHTML =
      sectionHtml('todo', '🔧 代办', groups.todo, '暂时没有正在进行的代办。') +
      sectionHtml('pending', '📥 待评估', groups.pending, '还没有新的需求，欢迎点击上方「提交需求」。') +
      sectionHtml('done', '✅ 已完成', groups.done, '还没有已完成的项目。') +
      '<details class="todo-hint"><summary>站长操作说明</summary>' +
      '<p>给 Issue 加上 <b>代办</b> 标签 → 进入「代办」区；关闭 Issue → 进入「已完成」区。' +
      '新提交的 Issue 默认停留在「待评估」。</p></details>';
  }

  async function load() {
    const app = document.getElementById('todo-app');
    if (!app || loading) return;
    loading = true;
    try {
      let issues = null;
      try {
        const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
        if (cached && Date.now() - cached.t < TTL) issues = cached.d;
      } catch (e) {
        /* ignore */
      }
      if (!issues) {
        const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        issues = await res.json();
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), d: issues }));
        } catch (e) {
          /* ignore */
        }
      }
      render(issues);
    } catch (e) {
      app.innerHTML =
        '<div class="todo-loading">需求列表读取失败（可能是 GitHub API 限流或网络问题）。' +
        '<a href="https://github.com/' + REPO + '/issues" target="_blank" rel="noopener">直接在 GitHub 查看 →</a></div>';
    } finally {
      loading = false;
    }
  }

  function boot() {
    if (!isTodoPage()) return;
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.addEventListener('pjax:complete', boot);
})();
