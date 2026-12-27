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
  
  // Karaoke: a real lyrics search (reported, not required), the lyrics window, and how long a minute of music takes to split.
  await p.keyboard.press('q'); await p.waitForTimeout(500); await p.click('#mKar');
  console.log('lyrics search', await p.evaluate(async () => { try {
    const h = rank(await lookUp({track_name: 'Closer', artist_name: 'Ne-Yo'}), 234); return {hits: h.length, timed: h.filter(x => x.syncedLyrics).length, lengths: h.slice(0, 5).map(x => x.duration)};
  } catch (e) { return String(e); } }));
  const w = a.waitForEvent('window'); await p.click('#ktv'); const tv = await w; await tv.waitForTimeout(500);
  if (!(await tv.innerText('body')).includes('Karaoke')) throw Error('The lyrics window is empty');
  const N = 44100 * 60, wav = Buffer.alloc(44 + N * 4); wav.write('RIFF'); wav.writeUInt32LE(36 + N * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(44100, 24); wav.writeUInt32LE(176400, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { const v = 9000 * Math.sin(i / 60) * Math.exp(-(i % 22050) / 4000) + 3000 * Math.sin(i / 16); wav.writeInt16LE(v, 44 + i * 4); wav.writeInt16LE(v, 46 + i * 4); }
  await p.setInputFiles('#ppick', {name: 'Minute.wav', mimeType: 'audio/wav', buffer: wav});
  await p.waitForFunction(() => library.some(t => t.name === 'Minute' && t.saved));
  const t0 = Date.now(); await p.fill('#kwho', 'Sam'); await p.fill('#ksong', 'minute'); await p.click('#kadd button');
  await p.waitForFunction(() => library.some(t => t.name === 'Minute' && t.n === 4), null, {timeout: 480000});
  console.log('one minute of music split in', (Date.now() - t0) / 1000, 's on', os.cpus().length, 'cores', os.cpus()[0].model);
  await p.click('#kgo'); await p.waitForFunction(() => kar.phase === 'sing' && decks[0].d > 1); await p.screenshot({path: 'karaoke.png'});
  if (errs.length) throw Error(errs.join());
  await a.evaluate(({app}) => app.exit(0));
})().catch(e => { console.error(e); process.exit(1); });
