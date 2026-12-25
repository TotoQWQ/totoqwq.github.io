本目录为 Live2D 看板娘资源, 均为第三方素材, 请勿直接商用。

1) 运行时与看板娘逻辑
   live2d-widget — https://github.com/stevenjoezhang/live2d-widget
   License: GPL-3.0
   文件: waifu.css / waifu-tips.js / waifu-tips.json / chunk/*.js
   修改: autoload.js 为本博客改造版(相对路径、移动端缩小显示、pjax 守卫、精简工具栏、模型切换开关);
         custom.css 为本博客位置与缩放覆盖样式。

2) Live2D Cubism 2 运行时(备用模型用)
   live2d.min.js
   文件头注明: "5.1 Right of Use and Redistribution — The Customer may copy and
   distribute the Redistributable Code."
   来源: https://github.com/dylanNew/live2d

3) Live2D Cubism 5 Core(加载 Project SEKAI 模型用)
   core/live2dcubismcore.min.js
   来源: https://cubism.live2d.com/sdk-web/cubismcore/
   文件头注明: "This file corresponds to the 'Redistributable Code' in the agreement."
   License: https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html

4) 当前使用的模型: Project SEKAI 版初音未来 校服款 (Cubism 3)
   模型名: 21miku_normal_3.0_f_t03 (含 412 个游戏动作组)
   **模型文件不存储在本仓库**, 运行时通过 jsDelivr 加载第三方仓库:
       https://fastly.jsdelivr.net/gh/wasd09090030/live2Dpet_Miku@main/Model/...
   上游仓库: https://github.com/wasd09090030/live2Dpet_Miku
   配置位置: waifu-tips.json 的 models[0].paths
   运行时改造(在 autoload.js 里):
     - 注入 Idle / TapBody 两个 SDK 认识的动作组(源动作 w-special15-yurayura / w-cool06-nod)
     - 精简掉其余 400+ 动作组, 避免 SDK 全量预加载
     - 对动作文件做内存缓存(SDK 不缓存, 待机循环会反复请求); 关闭 Meta.Loop, 调整淡入淡出
     - 关闭 SDK 的动作一致性校验: PJSK 动作文件的 Meta 计数与实际曲线对不上,
       默认校验会把动作全部判为无效导致一个动作都不加载
     - 接管待机动作调度: 洗牌不连播同一个、左右看不相邻、动作间留 0.45~1.6 秒呼吸, 动作达到完整幅度
     - 补上 EyeBlink 参数(动作间隙自动眨眼); 至少 2 倍分辨率渲染; 点击触发反馈动作
   素材版权: © SEGA / © Colorful Palette Inc. / © Crypton Future Media, INC.
   说明: 该模型为游戏内资源, 本站不参与分发, 仅作个人非商业展示;
         如版权方要求, 可改回第 5 节的本地开源模型或直接关闭看板娘
         (autoload.js 里 USE_PJSK_MODEL = false 即可切回)。

5) 备用模型: 2018 版初音未来 (Cubism 2, 存储于本仓库 model/miku/)
   来源包: live2d-widget-model-miku@1.0.5 (npm)
   模型集合: https://github.com/xiazeyu/live2d-widget-models (GPL-2.0)
   修改: model/miku/index.json 为本博客改写版(补充点击区域、动作分组、布局与物理)。
   角色版权: © Crypton Future Media, INC. www.piapro.net
             角色使用须遵守「ピアプロ・キャラクター・ライセンス」(PCL)
             https://piapro.jp/license/pcl/summary
             本站为个人非商业用途。
