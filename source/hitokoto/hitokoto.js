/*!
 * 首页一言卡片
 * 数据来源: 一言 API https://hitokoto.cn (v1.hitokoto.cn)
 * 规则: 每 10 秒换一句; 本次会话内不重复(重复则重试);
 *       标签页后台不请求, 回到前台立即刷新
 */
(function () {
  if (window.__totoHitokoto) return;
  window.__totoHitokoto = true;

  const INTERVAL = 10000;
  const MAX_RETRY = 5;
  const API = 'https://v1.hitokoto.cn/?encode=json&charset=utf-8&min_length=10&max_length=50';

  const seen = new Set(); // 本次会话已展示过的句子
  let lastText = '';
  let lastItem = null; // 记住上一句, pjax 重建卡片时立即回填
  let timer = null;
  let busy = false;

  function fetchWithTimeout(url, ms) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), ms);
    return fetch(url, { signal: controller.signal, cache: 'no-store' }).finally(() => clearTimeout(t));
  }

  function applyText(item, animate) {
    const textEl = document.getElementById('hitokoto-text');
    const fromEl = document.getElementById('hitokoto-from');
    if (!textEl || !fromEl) return;
    let from = item.from || '';
    if (item.from_who && item.from_who !== from) {
      from = from ? from + ' · ' + item.from_who : item.from_who;
    }
    const write = () => {
      textEl.textContent = item.hitokoto;
      fromEl.textContent = from ? '—— ' + from : '';
      textEl.style.opacity = '1';
    };
    if (animate) {
      textEl.style.opacity = '0';
      setTimeout(write, 200);
    } else {
      write();
    }
  }

  function ensureCard() {
    if (window.location.pathname !== '/') return null;
    // 放在首页横幅(#home_top)上方, 避免被左下角看板娘遮挡
    const host = document.getElementById('blog-container');
    if (!host) return null;
    let card = document.getElementById('hitokoto-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'hitokoto-card';
      card.className = 'hitokoto-card';
      card.innerHTML =
        '<div class="hitokoto-label"><i class="anzhiyufont anzhiyu-icon-quote-left"></i><span>一言</span></div>' +
        '<div class="hitokoto-text" id="hitokoto-text">正在获取今日一言…</div>' +
        '<div class="hitokoto-from" id="hitokoto-from"></div>';
      host.insertBefore(card, host.firstElementChild);
      // pjax 重建时立即回填上一句, 避免闪回占位文字
      if (lastItem) applyText(lastItem, false);
    }
    return card;
  }

  function render(item) {
    lastItem = item;
    applyText(item, true);
  }

  async function tick(force) {
    if (busy) return;
    if (!ensureCard()) return;
    if (!force && document.hidden) return; // 后台不请求
    busy = true;
    try {
      for (let i = 0; i < MAX_RETRY; i++) {
        const res = await fetchWithTimeout(API, 6000);
        if (!res.ok) continue;
        const item = await res.json();
        const text = (item && item.hitokoto ? item.hitokoto : '').trim();
        if (!text) continue;
        if (text === lastText || seen.has(text)) continue; // 不重复: 重试
        seen.add(text);
        lastText = text;
        render(item);
        break;
      }
    } catch (e) {
      // 网络异常时保留上一句, 不打扰阅读
    } finally {
      busy = false;
    }
  }

  function startTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(() => tick(false), INTERVAL);
  }

  function boot() {
    if (!ensureCard()) return;
    tick(true);
    startTimer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // 主题使用 pjax, 从文章返回首页时需要重新插入卡片
  window.addEventListener('pjax:complete', function () {
    if (ensureCard()) {
      startTimer();
      if (!lastItem) tick(true);
    }
  });

  // 回到前台立即更新一次, 之后继续 10 秒节奏
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      tick(true);
      startTimer();
    }
  });
})();
