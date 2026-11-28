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
  const VER = '20261129'; // 改资源时同步改版本号, 避免浏览器用旧缓存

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

    window.initWidget({
      waifuPath: live2d_path + 'waifu-tips.json',
      cdnPath: live2d_path,
      cubism2Path: live2d_path + 'live2d.min.js',
      modelId: 0,
      tools: ['hitokoto', 'photo', 'info', 'quit'],
      logLevel: 'warn',
      drag: true
    });
  })();
})();
