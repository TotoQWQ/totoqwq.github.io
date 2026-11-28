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
  const VER = '20261129f'; // 改资源时同步改版本号, 避免浏览器用旧缓存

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

    // PJSK 模型的动作组命名是 w-xxx 之类, SDK 只认 Idle / TapBody;
    // 拉模型配置时注入: Idle -> 摇摆动作, TapBody -> 点头动作, 让她会动、点她会回应
    // 注: 该 SDK 不缓存动作文件, 待机循环会反复请求, 这里顺带做内存缓存
    const MODEL_JSON_HINT = 'live2Dpet_Miku';
    const originalFetch = window.fetch.bind(window);
    const motionCache = new Map();

    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';

      // 动作文件: 每个 URL 只真正下载一次
      if (url.indexOf('jsdelivr') !== -1 && url.indexOf('.motion3.json') !== -1) {
        if (!motionCache.has(url)) {
          motionCache.set(
            url,
            originalFetch(input, init).then(res =>
              res.ok ? res.text() : Promise.reject(new Error('motion ' + res.status))
            )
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
          const groups = Object.keys(all);
          const idleKey = ['w-special15-yurayura', 'w-cool06-nod'].find(k => all[k]) || groups[0];
          const tapKey = ['w-cool06-nod', 'w-cool01-nod', 'w-adult01-nod'].find(k => all[k]);
          // 原本有 400+ 个动作组, SDK 会把它们全部预加载;
          // 这里只保留待机 + 点击两种, 大幅减少请求
          const trimmed = {};
          if (idleKey) trimmed.Idle = all[idleKey];
          if (tapKey) trimmed.TapBody = all[tapKey];
          f.Motions = trimmed;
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
