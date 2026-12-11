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
 */
(function () {
  if (window.__totoLive2D) return;
  window.__totoLive2D = true;

  // 手机端也显示, 但通过 CSS 缩到更小尺寸(见 custom.css 的移动端规则)
  // 只对极窄屏(如折叠屏内屏分栏)兜底跳过
  if (window.innerWidth < 320) return;

  const live2d_path = '/live2d/';
  const VER = '20261211s'; // 改资源时同步改版本号, 避免浏览器用旧缓存

  // 模型选择:
  //   true  = Project SEKAI 版初音(Cubism 3, 运行时从第三方资源站加载, 本仓库不存素材)
  //           模型地址在 waifu-tips.json 的 models 字段里配置
  //   false = 仓库内自托管的 2018 版初音(Cubism 2, 离线可用)
  const USE_PJSK_MODEL = true;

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
    const MODEL_JSON_HINT = 'live2Dpet_Miku';
    const originalFetch = window.fetch.bind(window);
    const motionCache = new Map();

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
                  if (json.Meta && json.Meta.Loop) {
                    json.Meta.Loop = false;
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
          // 拉长淡入淡出, 让动作之间过渡更柔和(默认 0.5 秒偏生硬)
          idle.concat(tap).forEach(function (entry) {
            entry.FadeInTime = 1.2;
            entry.FadeOutTime = 1.2;
          });
          f.Motions = { Idle: idle };
          if (tap.length) f.Motions.TapBody = tap;
          return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
        });
    };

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
  })();
})();
