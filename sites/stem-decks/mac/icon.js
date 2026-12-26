// Draws icon.svg at each size and packs the PNGs into an .icns file.
const {chromium} = require('playwright'), fs = require('fs'), [, , svg, out] = process.argv;
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), parts = [];
  for (const [type, n] of [['icp4', 16], ['icp5', 32], ['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024]]) {
    await p.setViewportSize({width: n, height: n});
    await p.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>` + fs.readFileSync(svg, 'utf8'));
    const d = await p.screenshot({omitBackground: true}), h = Buffer.alloc(8);
    h.write(type, 'latin1'); h.writeUInt32BE(d.length + 8, 4); parts.push(h, d);
  }
  await b.close();
  const body = Buffer.concat(parts), h = Buffer.alloc(8); h.write('icns'); h.writeUInt32BE(body.length + 8, 4);
  fs.writeFileSync(out, Buffer.concat([h, body]));
})();
