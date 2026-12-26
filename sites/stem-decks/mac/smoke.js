// Starts the built app, plays a demo track, loads the splitter files, and fails if anything is broken.
const {_electron} = require('playwright-core'), os = require('os'), path = require('path');
(async () => {
  const a = await _electron.launch({executablePath: process.argv[2], args: ['--user-data-dir=' + path.join(os.tmpdir(), 'sd' + Date.now())]});
  const p = await a.firstWindow(), errs = []; p.setDefaultTimeout(30000);
  p.on('dialog', () => {}); p.on('pageerror', e => errs.push(e.message));
  await p.locator('.trk', {hasText: 'Night Bus'}).getByText('Load A').click();
  await p.waitForFunction(() => decks[0].lanes.every(Boolean) && !decks[0].busy);
  await p.keyboard.press('q'); await p.waitForTimeout(3000);
  const r = await p.evaluate(async () => ({beat: decks[0].d, level: frame.p, outs: [...document.querySelector('#oMain').options].map(o => o.text),
    pack: Object.values(await pack()).map(b => b.byteLength)}));
  await p.screenshot({path: 'app.png'}); console.log(process.arch, r, errs);
  if (r.beat < 2 || !(r.level > .02) || errs.length) throw Error('The app did not play properly');
  await a.evaluate(({app}) => app.exit(0));
})().catch(e => { console.error(e); process.exit(1); });
