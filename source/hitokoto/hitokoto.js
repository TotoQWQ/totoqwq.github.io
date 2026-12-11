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

  // 一言接口偶尔超时; 首屏一直拿不到句子时先用这些诗句顶着, 定时器之后仍会继续请求接口
  const FALLBACK = [
    { hitokoto: '路漫漫其修远兮，吾将上下而求索。', from: '《离骚》', from_who: '屈原' },
    { hitokoto: '长风破浪会有时，直挂云帆济沧海。', from: '《行路难》', from_who: '李白' },
    { hitokoto: '山重水复疑无路，柳暗花明又一村。', from: '《游山西村》', from_who: '陆游' },
    { hitokoto: '纸上得来终觉浅，绝知此事要躬行。', from: '《冬夜读书示子聿》', from_who: '陆游' },
    { hitokoto: '海内存知己，天涯若比邻。', from: '《送杜少府之任蜀州》', from_who: '王勃' },
    { hitokoto: '会当凌绝顶，一览众山小。', from: '《望岳》', from_who: '杜甫' },
    { hitokoto: '千磨万击还坚劲，任尔东西南北风。', from: '《竹石》', from_who: '郑燮' },
    { hitokoto: '沉舟侧畔千帆过，病树前头万木春。', from: '《酬乐天扬州初逢席上见赠》', from_who: '刘禹锡' },
    { hitokoto: '少年负壮气，奋烈自有时。', from: '《少年行》', from_who: '李白' },
    { hitokoto: '不畏浮云遮望眼，自缘身在最高层。', from: '《登飞来峰》', from_who: '王安石' }
  ];

  function showFallback() {
    const pool = FALLBACK.filter(function (item) {
      return !seen.has(item.hitokoto);
    });
    if (!pool.length) return;
    const item = pool[Math.floor(Math.random() * pool.length)];
    seen.add(item.hitokoto);
    render(item);
  }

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
    let shown = false;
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
        shown = true;
        break;
      }
      if (!shown && !lastItem) showFallback();
    } catch (e) {
      // 网络异常时保留上一句; 首屏则用内置诗句, 不停在"正在获取"
      if (!lastItem) showFallback();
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
