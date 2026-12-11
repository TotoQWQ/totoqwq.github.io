/*!
 * 主页最下方: 千万别点 (致敬 PCL 的彩蛋)
 * 玩法: 点按钮 -> 弹窗里三个一样的"确定" -> 每选择一个触发不同的无害恶搞动画
 * 限制: 同一年只触发一次(和 PCL 一样), 记录在 localStorage
 */
(function () {
  if (window.__totoDontClick) return;
  window.__totoDontClick = true;

  const YEAR_KEY = 'totoDontClickYear';
  const GIVEUP_LINES = [
    '不行，你都点开了。',
    '真的不点了？按钮就在那儿哦。',
    '想得美，彩蛋不看白不看。',
    '再点一次"放弃"我就当你同意了。'
  ];

  let giveupCount = 0;
  let busy = false;

  function isHome() {
    return window.location.pathname.replace(/\/+$/, '') === '' || window.location.pathname === '/';
  }

  function ensure() {
    if (!isHome()) return null;
    const host = document.getElementById('recent-posts') || document.getElementById('content-inner');
    if (!host) return null;
    let wrap = document.getElementById('dont-click-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'dont-click-wrap';
      wrap.className = 'dont-click-wrap';
      wrap.innerHTML =
        '<button type="button" class="dont-click-btn" id="dont-click-btn">千万别点</button>' +
        '<div class="dont-click-hint" id="dont-click-hint"></div>';
      host.appendChild(wrap);
    }
    return wrap;
  }

  function setHint(text, warn) {
    const hint = document.getElementById('dont-click-hint');
    if (!hint) return;
    hint.textContent = text || '';
    hint.classList.toggle('dc-warn', !!warn);
  }

  function completedThisYear() {
    return String(new Date().getFullYear()) === localStorage.getItem(YEAR_KEY);
  }

  function markCompleted() {
    localStorage.setItem(YEAR_KEY, String(new Date().getFullYear()));
  }

  /* ---------- 弹窗 ---------- */
  function openDialog() {
    if (document.getElementById('dc-mask')) return;
    const mask = document.createElement('div');
    mask.className = 'dc-mask';
    mask.id = 'dc-mask';
    mask.innerHTML =
      '<div class="dc-dialog" role="dialog" aria-modal="true" aria-label="警告">' +
      '<div class="dc-title">⚠ 警告</div>' +
      '<div class="dc-body">这个按钮真的不能点。\n点了会发生什么，作者也不保证。</div>' +
      '<div class="dc-actions">' +
      '<button type="button" class="dc-ok" data-variant="shake">确定</button>' +
      '<button type="button" class="dc-ok" data-variant="flip">确定</button>' +
      '<button type="button" class="dc-ok" data-variant="rain">确定</button>' +
      '</div>' +
      '<div class="dc-giveup" id="dc-giveup">我要放弃</div>' +
      '</div>';
    document.body.appendChild(mask);

    mask.addEventListener('click', function (e) {
      const ok = e.target.closest('.dc-ok');
      if (ok) {
        const variant = ok.getAttribute('data-variant');
        closeDialog();
        runEffect(variant);
        return;
      }
      if (e.target.id === 'dc-giveup') {
        giveupCount += 1;
        const line = GIVEUP_LINES[Math.min(giveupCount - 1, GIVEUP_LINES.length - 1)];
        const giveup = document.getElementById('dc-giveup');
        giveup.textContent = line;
        giveup.classList.add('dc-giveup-red');
        return;
      }
      if (e.target === mask) closeDialog();
    });

    document.addEventListener('keydown', escClose);
  }

  function escClose(e) {
    if (e.key === 'Escape') closeDialog();
  }

  function closeDialog() {
    const mask = document.getElementById('dc-mask');
    if (mask) mask.remove();
    document.removeEventListener('keydown', escClose);
  }

  /* ---------- 三种恶搞 ---------- */
  function runEffect(variant) {
    if (busy) return;
    busy = true;
    const wrap = document.getElementById('body-wrap') || document.body;

    if (variant === 'shake') {
      setHint('轰隆隆——大地在颤抖！', true);
      wrap.classList.add('dc-shaking');
      setTimeout(function () {
        wrap.classList.remove('dc-shaking');
        finish('震感结束。你居然还没跑。');
      }, 1400);
      return;
    }

    if (variant === 'flip') {
      setHint('整个世界都颠倒了！', true);
      wrap.classList.add('dc-flipped');
      setTimeout(function () {
        wrap.classList.remove('dc-flipped');
        setTimeout(function () {
          finish('欢迎回来，头还晕吗？');
        }, 800);
      }, 1600);
      return;
    }

    // rain
    setHint('下起了一言难尽的雨……', true);
    const layer = document.createElement('div');
    layer.className = 'dc-rain';
    const texts = ['千万别点', '别点了', '你上当了', '( ͡° ͜ʖ ͡°)', '停不下来', '再点一次'];
    for (let i = 0; i < 42; i++) {
      const span = document.createElement('span');
      span.textContent = texts[Math.floor(Math.random() * texts.length)];
      span.style.left = Math.random() * 96 + 'vw';
      span.style.fontSize = 0.8 + Math.random() * 0.9 + 'rem';
      span.style.animationDuration = 2 + Math.random() * 2.2 + 's';
      span.style.animationDelay = Math.random() * 0.8 + 's';
      span.style.opacity = 0.5 + Math.random() * 0.45;
      layer.appendChild(span);
    }
    document.body.appendChild(layer);
    setTimeout(function () {
      layer.remove();
      finish('雨停了。你上当了。');
    }, 3200);
  }

  function finish(message) {
    busy = false;
    markCompleted();
    setHint(message + ' 🎉 今年不会再触发了，明年再来。', false);
    const btn = document.getElementById('dont-click-btn');
    if (btn) {
      btn.textContent = '已上当';
      btn.classList.remove('dc-running');
    }
  }

  /* ---------- 绑定 ---------- */
  function bind() {
    const wrap = ensure();
    if (!wrap) return;
    const btn = document.getElementById('dont-click-btn');
    if (!btn || btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    if (completedThisYear()) btn.textContent = '已上当';
    btn.addEventListener('click', function () {
      if (completedThisYear()) {
        setHint('今年已经玩过一次啦，明年再来～', true);
        return;
      }
      openDialog();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  window.addEventListener('pjax:complete', bind);
})();
