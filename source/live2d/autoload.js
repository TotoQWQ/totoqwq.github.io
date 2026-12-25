/*!
 * Live2D 看板娘 - TotoBlog 本地部署版
 * 上游库: https://github.com/stevenjoezhang/live2d-widget (GPL-3.0)
 * 上游模型: https://github.com/xiazeyu/live2d-widget-models (Cubism 2)
 *
 * 与上游 autoload.js 的差异:
 *  1. 所有资源改为本站相对路径, 不再依赖 jsDelivr / 第三方模型 API
 *  2. 手机端(<768px)不加载, 避免遮挡正文
 *  3. 加 pjax 防重复初始化守卫, 换页后看板娘状态不丢
 *  4. 精简工具栏: 一言 / 截图 / 关于 / 关闭(关闭后左下角出现唤起按钮)
 *  5. 只加载筛选过的 PJSK 动作, 关闭动作循环, 平滑淡入淡出
 *  6. 自管待机动作节奏(洗牌不连播同一个、左右看不挨着、动作间留呼吸), 预取动作文件, 点击触发反馈动作
 *  7. 至少 2 倍分辨率渲染, 补上自动眨眼
 */
(function () {
  if (window.__totoLive2D) return;
  window.__totoLive2D = true;

  // 手机端也显示, 但通过 CSS 缩到更小尺寸(见 custom.css 的移动端规则)
  // 只对极窄屏(如折叠屏内屏分栏)兜底跳过
  if (window.innerWidth < 320) return;

  const live2d_path = '/live2d/';
  const VER = '20261225a'; // 改资源时同步改版本号, 避免浏览器用旧缓存

  // 模型选择:
  //   true  = Project SEKAI 版初音(Cubism 3, 运行时从第三方资源站加载, 本仓库不存素材)
  //           模型地址在 waifu-tips.json 的 models 字段里配置
  //   false = 仓库内自托管的 2018 版初音(Cubism 2, 离线可用)
  const USE_PJSK_MODEL = true;

  // 渲染分辨率: Cubism 5 运行时按 devicePixelRatio 设置画布大小.
  // 桌面 DPR=1 时画布只有 240x240, 再被 CSS scale(1.18) 放大就会发虚、边缘抖动;
  // 这里把倍率至少提到 2 倍(高 DPR 手机本来就大于 2, 不受影响).
  const RENDER_DPR = Math.max(window.devicePixelRatio || 1, 2);
  try {
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      get: function () {
        return RENDER_DPR;
      }
    });
  } catch (e) {
    /* 不支持就算了, 只影响清晰度 */
  }

  // 动作淡入/淡出时长(秒). PJSK 动作时长 1.77~3.97 秒:
  // 0.9 + 1.0 既能柔和过渡, 又保证最短的动作也能完整展开(之前 1.2 + 1.2 会把短动作压扁)
  const FADE_IN = 0.9;
  const FADE_OUT = 1.0;

  function loadExternalResource(url, type) {
    return new Promise((resolve, reject) => {
      let tag;
      if (type === 'css') {
        tag = document.createElement('link');
        tag.rel = 'stylesheet';
        tag.href = url;
      } else if (type === 'js') {
        tag = document.createElement('script');
        tag.type = 'module';
        tag.src = url;
      }
      if (!tag) return reject(url);
      tag.onload = () => resolve(url);
      tag.onerror = () => reject(url);
      document.head.appendChild(tag);
    });
  }

  (async () => {
    // 避免截图工具 photo 的 canvas 跨域污染
    const OriginalImage = window.Image;
    window.Image = function (...args) {
      const img = new OriginalImage(...args);
      img.crossOrigin = 'anonymous';
      return img;
    };
    window.Image.prototype = OriginalImage.prototype;

    try {
      await Promise.all([
        loadExternalResource(live2d_path + 'waifu.css?v=' + VER, 'css'),
        loadExternalResource(live2d_path + 'custom.css?v=' + VER, 'css'),
        loadExternalResource(live2d_path + 'waifu-tips.js?v=' + VER, 'js')
      ]);
    } catch (e) {
      console.warn('[live2d] 资源加载失败:', e);
      return;
    }

    if (typeof window.initWidget !== 'function') {
      console.warn('[live2d] initWidget 未就绪');
      return;
    }

    // PJSK 模型的动作组命名是 w-xxx, SDK 只认 Idle / TapBody。
    // 待机只选"对话手势"类(点头/歪头/看左右/害羞等): 这类播完会回到自然站姿;
    // 不用 *-pose / *-guts 等摆姿势动作——它们结尾停在特定造型, 手臂会像被冻住。
    // 其余 400+ 组不加载, 避免 SDK 全量预取; 动作文件做内存缓存(SDK 自己不复用)。
    const IDLE_MOTIONS = [
      'w-special15-yurayura',
      'w-normal03-nod',
      'w-normal15-nod',
      'w-normal08-nod',
      'w-normal16-tilthead',
      'w-cute01-tilthead',
      'w-cute02-wink',
      'w-normal03-lookleft',
      'w-normal03-lookright',
      'w-pure12-shy',
      'w-pure12-fidget',
      'w-cute01-glad'
    ];
    const TAP_MOTIONS = [
      // 同样避免摆姿势类, 只保留会回位的反馈动作
      'w-cool06-nod',
      'w-normal03-nod',
      'w-cute01-wink04',
      'w-normal16-shakehead',
      'w-cute02-nod'
    ];
    // 相邻播放会显得突兀的组合(向左看/向右看不要挨在一起)
    const MOTION_CONFLICTS = {
      'w-normal03-lookleft': ['w-normal03-lookright'],
      'w-normal03-lookright': ['w-normal03-lookleft']
    };
    const MODEL_JSON_HINT = 'live2Dpet_Miku';
    const originalFetch = window.fetch.bind(window);
    const motionCache = new Map();
    const motionDurations = new Map(); // 动作名 -> 时长(ms), 待机调度据此留出呼吸间隔

    function collectMotions(all, names) {
      const out = [];
      names.forEach(function (name) {
        if (all[name]) out.push.apply(out, all[name]);
      });
      return out;
    }

    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';

      // 动作文件: 每个 URL 只真正下载一次; 并关掉 Meta.Loop
      // (PJSK 动作默认 Loop=true, 会永远循环同一个动作, 看起来僵住)
      if (url.indexOf('jsdelivr') !== -1 && url.indexOf('.motion3.json') !== -1) {
        if (!motionCache.has(url)) {
          motionCache.set(
            url,
            originalFetch(input, init)
              .then(res => (res.ok ? res.text() : Promise.reject(new Error('motion ' + res.status))))
              .then(txt => {
                try {
                  const json = JSON.parse(txt);
                  const meta = json.Meta;
                  const m = url.match(/\/motions\/([^/?]+)\.motion3\.json/);
                  if (m && meta && meta.Duration) {
                    motionDurations.set(decodeURIComponent(m[1]), meta.Duration * 1000);
                  }
                  if (meta && meta.Loop) {
                    meta.Loop = false;
                    return JSON.stringify(json);
                  }
                } catch (e) {
                  /* 解析失败就用原文 */
                }
                return txt;
              })
          );
        }
        return motionCache.get(url).then(
          txt => new Response(txt, { status: 200, headers: { 'Content-Type': 'application/json' } })
        );
      }

      if (url.indexOf(MODEL_JSON_HINT) === -1 || url.indexOf('.model3.json') === -1) {
        return originalFetch(input, init);
      }
      return originalFetch(input, init)
        .then(res => (res.ok ? res.json() : Promise.reject(new Error('model json ' + res.status))))
        .then(json => {
          const f = (json && json.FileReferences) || {};
          const all = f.Motions || {};
          const idle = collectMotions(all, IDLE_MOTIONS);
          const tap = collectMotions(all, TAP_MOTIONS);
          if (!idle.length) {
            const firstKey = Object.keys(all)[0];
            if (firstKey) idle.push.apply(idle, all[firstKey]);
          }
          // 柔和但不过头的淡入淡出(默认 0.5 秒偏生硬, 1.2 秒又会压扁短动作)
          idle.concat(tap).forEach(function (entry) {
            entry.FadeInTime = FADE_IN;
            entry.FadeOutTime = FADE_OUT;
          });
          f.Motions = { Idle: idle };
          if (tap.length) f.Motions.TapBody = tap;

          // 自动眨眼: 模型自带的 EyeBlink 组是空的, 补上眼睑参数.
          // SDK 只在没有动作播放(动作间隙)时才用它, 动作里的眨眼曲线照常生效.
          const groups = Array.isArray(json.Groups) ? json.Groups : [];
          let blink = null;
          for (let i = 0; i < groups.length; i++) {
            if (groups[i] && groups[i].Name === 'EyeBlink') blink = groups[i];
          }
          if (!blink) {
            blink = { Name: 'EyeBlink', Target: 'Parameter', Ids: [] };
            groups.push(blink);
          }
          blink.Target = blink.Target || 'Parameter';
          blink.Ids = ['ParamEyeLOpen', 'ParamEyeROpen'];
          json.Groups = groups;

          return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
        });
    };

    // ---- 待机动作调度 ----
    // 洗牌袋: 一轮内每个动作各出现一次, 避免随机播放时同一个动作连着出现或长期冷落某个动作
    function shuffledBag(size) {
      const bag = { items: [], last: -1 };
      bag.refill = function () {
        const arr = [];
        for (let i = 0; i < size; i++) arr.push(i);
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const t = arr[i];
          arr[i] = arr[j];
          arr[j] = t;
        }
        if (arr.length > 1 && arr[0] === bag.last) {
          const t = arr[0];
          arr[0] = arr[1];
          arr[1] = t;
        }
        bag.items = arr;
      };
      bag.ensure = function () {
        if (!bag.items.length) bag.refill();
      };
      bag.peek = function () {
        bag.ensure();
        return bag.items[0];
      };
      bag.take = function () {
        const value = bag.peek();
        bag.items.shift();
        bag.last = value;
        return value;
      };
      return bag;
    }

    function pickIdleCandidate(bag, lastIdx) {
      bag.ensure();
      const blocked = lastIdx >= 0 ? MOTION_CONFLICTS[IDLE_MOTIONS[lastIdx]] || [] : [];
      if (blocked.length && blocked.indexOf(IDLE_MOTIONS[bag.items[0]]) !== -1) {
        for (let i = 1; i < bag.items.length; i++) {
          if (blocked.indexOf(IDLE_MOTIONS[bag.items[i]]) === -1) {
            const t = bag.items[0];
            bag.items[0] = bag.items[i];
            bag.items[i] = t;
            break;
          }
        }
      }
      return bag.items[0];
    }

    // 两个动作之间留一点只呼吸/眨眼的安静时间, 不要一个接一个抢着做
    function idleRestMs() {
      return 450 + Math.random() * 1150; // 0.45 ~ 1.6 秒
    }

    function patchModel(model) {
      if (!model || model.__totoDirector) return;
      model.__totoDirector = true;

      // PJSK 动作文件的 Meta 计数(TotalSegmentCount 等)与实际曲线对不上,
      // SDK 默认开启的一致性校验会把这些动作全部判为无效(loadMotion 返回 null),
      // 结果一个动作都加载不了. 关掉校验后动作可正常解析.
      model._motionConsistency = false;

      const idleBag = shuffledBag(IDLE_MOTIONS.length);
      const tapBag = shuffledBag(TAP_MOTIONS.length);
      const originalStartRandomMotion = model.startRandomMotion.bind(model);
      let lastIdle = -1;
      let nextIdleAt = performance.now() + 800; // 开场先站定一下再开始做动作

      model.startRandomMotion = function (group, priority, onFinished, onBegan) {
        if (group === 'Idle') {
          const now = performance.now();
          if (now < nextIdleAt) return -1;
          const idx = pickIdleCandidate(idleBag, lastIdle);
          const handle = this.startMotion('Idle', idx, priority, onFinished, onBegan);
          if (handle !== -1) {
            const name = IDLE_MOTIONS[idx];
            idleBag.take();
            lastIdle = idx;
            nextIdleAt = now + (motionDurations.get(name) || 2600) + idleRestMs();
            model.__totoLast = { group: 'Idle', index: idx, name: name, at: Date.now() };
          } else {
            // 动作文件还在加载: 稍后用同一个候选再试
            nextIdleAt = now + 120;
          }
          return handle;
        }
        if (group === 'TapBody') {
          const idx = tapBag.take();
          const name = TAP_MOTIONS[idx];
          const handle = this.startMotion('TapBody', idx, priority, onFinished, onBegan);
          if (handle !== -1) {
            nextIdleAt = Math.max(nextIdleAt, performance.now() + (motionDurations.get(name) || 2600) + idleRestMs());
            model.__totoLast = { group: 'TapBody', index: idx, name: name, at: Date.now() };
          }
          return handle;
        }
        return originalStartRandomMotion(group, priority, onFinished, onBegan);
      };

      // 点击初音触发反馈动作(PJSK 模型没有 HitAreas, SDK 自己判定不到点击)
      const canvas = document.getElementById('live2d');
      if (canvas && !canvas.__totoTapBound) {
        canvas.__totoTapBound = true;
        let down = null;
        canvas.addEventListener('pointerdown', function (e) {
          if (e.button) return;
          down = { x: e.clientX, y: e.clientY, t: Date.now() };
        });
        window.addEventListener('pointerup', function (e) {
          if (!down) return;
          const moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);
          const held = Date.now() - down.t;
          down = null;
          // 拖动看板娘(位移大或按住久)不算点击
          if (moved > 6 || held > 500) return;
          const tryTap = function (attempt) {
            if (model.startRandomMotion('TapBody', 2) === -1 && attempt < 8) {
              setTimeout(function () {
                tryTap(attempt + 1);
              }, 120);
            }
          };
          tryTap(0);
          window.dispatchEvent(new Event('live2d:tapbody'));
        });
        canvas.addEventListener('pointercancel', function () {
          down = null;
        });
      }
    }

    // 运行时的 AppDelegate 不对外暴露, 预先 import 同一个模块(浏览器按 URL 复用),
    // 包一层 changeModel: 模型对象一创建就接管它的动作调度(必须赶在动作预加载开始之前)
    const runtimeHooked = import(live2d_path + 'chunk/index2.js')
      .then(function (mod) {
        const App = mod.AppDelegate;
        if (!App || !App.prototype || App.prototype.__totoHooked) return;
        App.prototype.__totoHooked = true;
        const origChangeModel = App.prototype.changeModel;
        App.prototype.changeModel = function () {
          window.__totoL2DApp = this;
          const result = origChangeModel.apply(this, arguments);
          try {
            const sub = this.subdelegates && this.subdelegates.at(0);
            const mgr = sub && sub.getLive2DManager && sub.getLive2DManager();
            const model = mgr && mgr._models && mgr._models.at(0);
            if (model) patchModel(model);
          } catch (e) {
            console.warn('[live2d] 接管模型失败:', e);
          }
          return result;
        };
      })
      .catch(function (e) {
        console.warn('[live2d] 运行时钩子失败:', e);
      });

    // 等运行时钩子装好再初始化, 避免模型抢先创建导致没接管到
    runtimeHooked.then(function () {
      window.initWidget({
        // 模型清单在 waifu-tips.json 的 models 字段里(库的设计如此, initWidget 的 models 会被忽略)
        waifuPath: live2d_path + 'waifu-tips.json?v=' + VER,
        cubism2Path: live2d_path + 'live2d.min.js',
        cubism5Path: live2d_path + 'core/live2dcubismcore.min.js',
        tools: ['photo', 'info', 'quit'],
        logLevel: 'warn',
        drag: true,
        // 旧版自托管模型用目录模式; PJSK 模型由 waifu-tips.json 指定, 这里不再传 cdnPath
        ...(USE_PJSK_MODEL ? {} : { cdnPath: live2d_path, modelId: 0 })
      });
    });
  })();
})();
