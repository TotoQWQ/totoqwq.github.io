/**
 * 资源清单生成器
 * 扫描 source/resources/files/ 下的所有文件, 生成 /resources/files.json
 * 页面据此渲染 AList 风格的文件列表(目录、大小、修改时间、下载)
 */
const fs = require('fs');
const path = require('path');

hexo.extend.generator.register('resources_manifest', function () {
  const root = path.join(this.source_dir, 'resources', 'files');
  const files = [];

  function walk(dir, rel) {
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch (e) {
      return;
    }
    names.forEach(function (name) {
      if (name.startsWith('.') || name === 'Thumbs.db' || name === 'desktop.ini') return;
      const full = path.join(dir, name);
      const relPath = rel ? rel + '/' + name : name;
      let st;
      try {
        st = fs.statSync(full);
      } catch (e) {
        return;
      }
      if (st.isDirectory()) {
        walk(full, relPath);
      } else if (st.isFile()) {
        files.push({
          path: relPath,
          size: st.size,
          mtime: st.mtime.toISOString()
        });
      }
    });
  }

  walk(root, '');

  return {
    path: 'resources/files.json',
    data: JSON.stringify({ generatedAt: new Date().toISOString(), files: files })
  };
});
