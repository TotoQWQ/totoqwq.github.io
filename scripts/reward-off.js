/**
 * 主题配置兜底: 清空"打赏"收款码列表
 *
 * 主题自带的列表是主题作者的微信/支付宝收款码, 而中控台模板会无条件渲染这张列表。
 * 站点配置(_config.anzhiyu.yml)里的列表是按位置和主题默认列表合并的:
 * 写成空列表 [] 时主题默认的两张码照样保留, 写成空值(null)则模板遍历时报错、所有页面生成成 0 字节。
 * 所以在渲染前(before_generate, 优先级晚于主题自己的合并)强制清空。
 */
hexo.extend.filter.register('before_generate', function () {
  const reward = (hexo.theme.config.reward = hexo.theme.config.reward || {});
  reward.enable = false;
  reward.QR_code = [];
}, 20);
