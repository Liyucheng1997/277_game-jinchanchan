// 打包海克斯大乱斗：npm install --prefix tmp/3d three@0.180.0 esbuild@0.25.9 后运行 node scripts/build-aram.cjs
require('../tmp/3d/node_modules/esbuild').buildSync({
  entryPoints: ['js/aram/main.mjs'], bundle: true, minify: true, format: 'iife',
  outfile: 'js/vendor/aram.bundle.js', legalComments: 'eof', target: 'es2020',
});
