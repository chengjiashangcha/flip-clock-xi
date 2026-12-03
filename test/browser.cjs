const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');

const web = path.resolve(__dirname, '../web');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kejian-browser-'));
const server = http.createServer((req, res) => {
  const name = req.url === '/' ? 'index.html' : req.url.slice(1);
  const types = { 'index.html': 'text/html', 'app.js': 'application/javascript', 'engine.js': 'application/javascript', 'styles.css': 'text/css', 'reference.css': 'text/css' };
  const media = /^media\/[a-z_]+\.(ogg|png|jpg|ttf|wav)$/.exec(name);
  const type = types[name] ? types[name] + '; charset=utf-8' : media && {ogg: 'audio/ogg', png: 'image/png', jpg: 'image/jpeg', ttf: 'font/ttf', wav: 'audio/wav'}[media[1]];
  const source = path.join(web, name);
  if (!type || !fs.existsSync(source)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': fs.statSync(source).size });
  fs.createReadStream(source).pipe(res);
});
const chrome = process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function main() {
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const browser = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-background-networking',
    `--user-data-dir=${profile}`, 'about:blank'
  ], { windowsHide: true, stdio: 'ignore' });
  let socket;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let attempt = 0; attempt < 100 && !fs.existsSync(portFile); attempt++) await wait(80);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
    const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then(result => result.json());
    socket = new WebSocket(tabs[0].webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    const pending = new Map();
    const exceptions = [];
    let nextId = 0;
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails);
      if (pending.has(message.id)) {
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, userGesture: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || expression);
      return result.result.value;
    };
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const exists = selector => evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
    const screenshot = async filename => {
      const result = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(os.tmpdir(), filename), Buffer.from(result.data, 'base64'));
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
    for (let attempt = 0; attempt < 40 && !(await exists('.full-clock')); attempt++) await wait(100);
    assert.ok(await exists('.full-clock'));
    assert.match(await evaluate("document.querySelector('#startup').innerText"), /加缪/);
    assert.equal(await evaluate("document.querySelector('.startup-moon').naturalWidth > 0"), true);
    assert.equal(await evaluate("document.title"), '翻页时钟.Xi');
    await screenshot('kejian-startup.png');
    await click('#startup');
    assert.equal(await evaluate("document.querySelectorAll('.full-clock .time-cell').length"), 2);
    await screenshot('kejian-vertical.png');
    await click('.full-clock');
    await screenshot('xi-v5-gallery.png');
    const start = { x: 190, y: 460, id: 1 };
    const end = { x: 190, y: 350, id: 1 };
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await evaluate("document.querySelector('.face-preview [data-face]').dataset.face"), 'split_seconds');
    await wait(210);
    await click('[data-face-select="terminal"]');
    assert.equal(await evaluate("document.querySelectorAll('.face-preview .time-cell').length"), 3);
    await screenshot('kejian-faces.png');
    await click('[data-section="focus"]');
    await screenshot('xi-v5-focus.png');
    await click('.focus-modes summary');
    await click('[data-mode="exam"]');
    assert.equal(await evaluate("document.querySelectorAll('.exam-row').length"), 2);
    await click('[data-action="choose-label"]');
    await click('.label-dialog details summary');
    await evaluate("document.querySelector('#label-form input').value='复习'");
    await click('#label-form button[type="submit"]');
    await click('[data-action="add-segment"]');
    await click('button[type="submit"]');
    assert.ok(await exists('.timer-screen'));
    assert.ok(await exists('[data-focus-time]'));
    assert.match(await evaluate("document.querySelector('[data-action=choose-label]').textContent"), /复习/);
    await click('[data-action="timer-menu"]');
    assert.ok(await exists('[data-action="show-timer"]'));
    await click('[data-action="show-timer"]');
    await click('[data-action="choose-label"]');
    await click('[data-label-index="1"]');
    assert.match(await evaluate("document.querySelector('[data-action=choose-label]').textContent"), /自习/);
    await screenshot('kejian-timer-v4.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await wait(160);
    assert.equal(await evaluate("document.querySelector('#app').dataset.page"), 'timer');
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.equal(await evaluate('document.documentElement.scrollHeight <= innerHeight'), true);
    await screenshot('kejian-timer-v4-horizontal.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: true });
    await wait(160);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await wait(160);
    await click('[data-action="pause"]');
    assert.ok(await exists('.timer-pause [data-action="resume-session"]'));
    await click('[data-action="resume-session"]');
    await click('[data-action="skip"]');
    assert.match(await evaluate("document.querySelector('.phase-label').textContent"), /第二部分/);
    await click('[data-action="pause"]');
    await click('[data-action="stop"]');
    await wait(130);
    assert.ok(await exists('.result-screen .session-total'));
    assert.equal(await evaluate('records.length'), 0);
    assert.match(await evaluate("document.querySelector('.result-screen').textContent"), /标签改为 自习/);
    await screenshot('xi-v5-result.png');
    await click('[data-action="save-result"]');
    await click('[data-section="records"]');
    assert.ok(await exists('[data-record]'));
    await click('[data-section="log"]');
    assert.ok(await exists('[data-record]'));
    await click('[data-record]');
    assert.match(await evaluate("document.querySelector('dialog').textContent"), /提前完成分段/);
    await click('dialog form button');
    await click('[data-section="records"]');
    await click('[data-range="month"]');
    assert.ok(await exists('.calendar-day'));
    await click('[data-section="sounds"]');
    for (const [id, file] of [
      ['rain', 'ref_rain_loop'], ['ocean', 'ref_ocean_loop'], ['forest', 'ref_forest_loop'], ['mojito', 'ref_mojito_loop'],
      ['stream', 'stream_brook'], ['white', 'noise_white'], ['pink', 'noise_pink'], ['brown', 'noise_brown']
    ]) {
      await click(`[data-sound-select="${id}"]`);
      const ready = "document.querySelector('.scene-cover').matches('.noise-cover') || document.querySelector('.scene-cover').naturalWidth > 0";
      for (let attempt = 0; attempt < 20 && !(await evaluate(ready)); attempt++) await wait(50);
      assert.equal(await evaluate(ready), true);
      await click(`[data-sound="${id}"]`);
      for (let attempt = 0; attempt < 40 && !(await evaluate('ambient && ambient.currentTime > 0.03')); attempt++) await wait(100);
      assert.equal(await evaluate(`Boolean(ambient && ambient.currentSrc.endsWith('/${file}.ogg') && !ambient.paused && ambient.loop && ambient.currentTime > 0.03)`), true);
      await evaluate('audioRouteLost()');
      assert.equal(await evaluate('ambient === null'), true);
    }
    await click('[data-section="settings"]');
    await screenshot('xi-v5-settings.png');
    await click('[data-info="privacy"]');
    assert.match(await evaluate("document.querySelector('dialog').textContent"), /本地/);
    await click('dialog button');
    await click('[data-section="tools"]');
    await evaluate("const bg = document.querySelector('[data-pref=background]'); bg.value='tide'; bg.dispatchEvent(new Event('change',{bubbles:true}));");
    await click('.clock-home');
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#app')).backgroundImage.includes('/media/tide.png')"), true);
    await click('.full-clock');
    await click('[data-section="faces"]');
    await click('[data-face-select="dots"]');
    assert.equal(await evaluate('activeFace()'), 'split');
    await click('[data-action="apply-face"]');
    assert.equal(await evaluate('activeFace()'), 'dots');
    await click('.full-clock');
    await click('[data-face-select="dots"]');
    await click('[data-section="background"]');
    assert.ok(await exists('[data-background-select="tide"]'));
    await screenshot('xi-v6-materials.png');
    await click('[data-background-select="daisies"]');
    assert.ok(await exists('.material-preview'));
    await screenshot('xi-v6-material-preview.png');
    await click('[data-action="back-material"]');
    assert.equal(await evaluate("wallpaperProfile('dots', false).id"), 'ink');
    assert.equal(await evaluate("wallpaperProfile('split', false).id"), 'tide');
    await click('[data-background-select="leaves"]');
    await click('[data-action="apply-background"]');
    assert.equal(await evaluate("wallpaperProfile('dots', false).id"), 'leaves');
    assert.equal(await evaluate("wallpaperProfile('dots', true).id"), 'ink');
    await click('.material-picker [data-section="faces"]');
    assert.match(await evaluate("document.querySelector('.face-preview').style.getPropertyValue('--face-wallpaper')"), /ref_wall_leaves/);
    await click('[data-face-select="terminal_light"]');
    await click('[data-section="background"]');
    await click('[data-background-select="violet"]');
    await click('[data-action="apply-background"]');
    assert.equal(await evaluate("wallpaperProfile('terminal_light', false).id"), 'violet');
    assert.equal(await evaluate("wallpaperProfile('dots', false).id"), 'leaves');
    await click('.material-picker [data-section="faces"]');
    assert.equal(await evaluate("document.querySelector('.face-preview [data-face]').dataset.face"), 'terminal_light');
    assert.match(await evaluate("document.querySelector('.face-preview').style.getPropertyValue('--face-wallpaper')"), /ref_wall_violet/);
    for (const face of ['analog', 'lcd', 'desk']) {
      await click(`[data-face-select="${face}"]`);
      await click('[data-section="background"]');
      await click('[data-background-select="botanical"]');
      await click('[data-action="apply-background"]');
      await click('.material-picker [data-section="faces"]');
      assert.match(await evaluate("getComputedStyle(document.querySelector('.face-preview')).backgroundImage"), /ref_wall_botanical/);
    }
    await click('[data-face-select="analog"]');
    await click('[data-section="background"]');
    const { root } = await send('DOM.getDocument');
    const fileInput = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#photo' });
    await send('DOM.setFileInputFiles', { nodeId: fileInput.nodeId, files: [path.join(web, 'media', 'tide.png')] });
    for (let attempt = 0; attempt < 30 && !(await exists('.material-preview')); attempt++) await wait(50);
    assert.ok(await exists('.material-preview'));
    assert.equal(await evaluate("wallpaperProfile('analog', false).id"), 'botanical');
    await click('[data-action="apply-background"]');
    assert.equal(await evaluate("wallpaperProfile('analog', false).id"), 'custom');
    assert.match(await evaluate("wallpaperProfile('analog', false).photo"), /^data:image\/jpeg;base64,/);
    await click('[data-background-select="daisies"]');
    await click('[data-action="apply-background"]');
    assert.ok(await exists('[data-background-select="custom"]'));
    await click('[data-action="edit-material"]');
    await click('[data-action="remove-wallpaper"]');
    assert.equal(await evaluate("wallpaperProfile('analog', false).id"), 'daisies');
    assert.equal(await exists('[data-background-select="custom"]'), false);
    assert.equal(await evaluate("wallpaperProfile('lcd', false).id"), 'botanical');
    await click('.material-picker [data-section="faces"]');
    await click('[data-action="open-chime"]');
    assert.ok(await exists('.chime-dialog[open]'));
    await click('[data-chime-select="tone"]');
    assert.equal(await evaluate('preferences.chime'), 'tone');
    await click('[data-section="records"]');
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await wait(120);
    await screenshot('kejian-horizontal.png');
    await click('.landscape-navigation [data-section="faces"]');
    await click('[data-face-select="split_seconds"]');
    await click('[data-action="apply-face"]');
    assert.equal(await evaluate("document.querySelectorAll('.full-clock .time-cell').length"), 3);
    await click('[data-action="edit-clock-note"]');
    await evaluate("document.querySelector('#clock-note-input').value='认真过好今天'");
    await click('.clock-note-dialog button[value="save"]');
    await wait(120);
    assert.match(await evaluate("document.querySelector('.clock-note').textContent"), /认真过好今天/);
    assert.equal(await evaluate("JSON.parse(localStorage.getItem(key)).preferences.clockNote"), '认真过好今天');
    await screenshot('xi-v6-caption.png');
    await click('.full-clock');
    await click('.landscape-navigation [data-section="egg"]');
    await click('.egg-settings summary');
    assert.ok(await exists('[data-pref="eggDateTime"]'));
    await click('[data-action="preview-egg"]');
    assert.ok(await exists('dialog[open] .egg-mark'));
    await click('dialog button');
    await click('.landscape-navigation [data-section="settings"]');
    await click('[data-section="tools"]');
    await click('[data-section="saver"]');
    await click('[data-action="preview-saver"]');
    assert.ok(await exists('.screensaver .full-clock'));
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.deepEqual(exceptions, []);
    await send('Page.navigate', { url: pathToFileURL(path.join(web, 'index.html')).href });
    for (let attempt = 0; attempt < 40 && !(await exists('.full-clock')); attempt++) await wait(100);
    assert.ok(await exists('.full-clock'));
    await click('#startup');
    await click('.full-clock');
    assert.ok(await exists('.landscape-navigation'));
    await click('[data-section="sounds"]');
    await click('[data-sound="rain"]');
    for (let attempt = 0; attempt < 40 && !(await evaluate('ambient && ambient.currentTime > 0.03')); attempt++) await wait(100);
    assert.equal(await evaluate("Boolean(ambient && ambient.currentSrc.startsWith('file:') && !ambient.paused)"), true);
    await evaluate('audioRouteLost()');
    assert.deepEqual(exceptions, []);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      localStorage.setItem('shike.clock.v1', JSON.stringify({
        preferences: { headphonesOnly: true },
        config: { duration: 1 }
      }));
      window.mediaCalls = [];
      window.NativeClock = {
        platform: () => 'android',
        hasHeadphones: () => false,
        playAmbient: (...args) => mediaCalls.push(['ambient', ...args]),
        setAmbientVolume: volume => mediaCalls.push(['volume', volume]),
        stopAmbient: () => mediaCalls.push(['stop']),
        playCue: (...args) => mediaCalls.push(['cue', ...args]),
        pinWidget: style => mediaCalls.push(['widget', style]),
        styleFloatingClock: (...args) => mediaCalls.push(['overlay-style', ...args]),
        showFloatingClock: () => mediaCalls.push(['overlay-show']),
        minimizeClock: () => mediaCalls.push(['overlay-minimize']),
        floatingClockVisible: () => mediaCalls.some(call => call[0] === 'overlay-show'),
        hideFloatingClock: () => mediaCalls.push(['overlay-hide']),
      };
    ` });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
    for (let attempt = 0; attempt < 40 && !(await exists('.full-clock')); attempt++) await wait(100);
    await click('#startup');
    await click('.full-clock');
    assert.equal(await evaluate("/PLUS|会员|待核对/.test(document.body.innerText)"), false);
    await click('[data-action="toggle-float"]');
    await click('[data-action="toggle-float"]');
    await click('[data-action="minimize-clock"]');
    assert.equal(await evaluate("mediaCalls.some(call => call[0] === 'overlay-minimize')"), true);
    await evaluate('clockPictureInPicture(true)');
    assert.equal(await evaluate("document.querySelector('#app').dataset.pip"), 'true');
    assert.ok(await exists('.full-clock'));
    await evaluate('clockPictureInPicture(false)');
    assert.ok(await exists('.face-gallery'));
    assert.equal(await evaluate("mediaCalls.some(call => call[0] === 'overlay-style') && mediaCalls.some(call => call[0] === 'overlay-hide')"), true);
    await click('[data-action="toggle-ticks"]');
    assert.match(await evaluate("document.querySelector('#clock-feedback').textContent"), /翻页音效：开/);
    await click('[data-face-select="dots"]');
    assert.equal(await evaluate('activeFace()'), 'split');
    assert.equal(await evaluate("document.querySelector('.face-preview [data-face]').dataset.face"), 'dots');
    assert.equal(await evaluate(`(() => {
      const original = Date.now;
      Date.now = () => new Date(2026, 11, 2, 6, 55, 21, 250).getTime();
      const count = () => mediaCalls.filter(call => call[0] === 'cue' && call[1] === 'flip').length;
      const before = count();
      try { lastClockSecond = 'prior'; tick(); tick(); return count() - before; }
      finally { Date.now = original; }
    })()`), 1, 'Visible preview should emit one original flip cue per second');
    await click('[data-section="widgets"]');
    await click('[data-widget-select="rabbit"]');
    await click('[data-action="widget-preview"]');
    await click('[data-widget-target="home"]');
    assert.equal(await evaluate("mediaCalls.some(call => call[0] === 'widget' && call[1] === 'rabbit')"), true);
    await click('[data-section="sounds"]');
    await click('[data-sound="rain"]');
    assert.equal(await evaluate("mediaCalls.some(call => call[0] === 'ambient' && call[1] === 'ref_rain_loop')"), true,
      'A previous installation must be able to play ambient sound with no headset detected');
    await click('[data-action="preview-finish"]');
    assert.equal(await evaluate("mediaCalls.some(call => call[0] === 'cue' && call[1] === 'finish_double')"), true);
    await click('[data-action="preview-flip"]');
    assert.equal(await evaluate("mediaCalls.some(call => call[0] === 'cue' && call[1] === 'flip')"), true);
    await evaluate("window.nativeCueFailed('flip')");
    for (let attempt = 0; attempt < 25 && !(await evaluate('webTick && webTick.duration > 0')); attempt++) await wait(50);
    assert.equal(await evaluate("Boolean(webTick && webTick.currentSrc.endsWith('/flip_recorded.wav') && webTick.duration > .15)"), true);
    const request = await evaluate("mediaCalls.find(call => call[0] === 'ambient')[3]");
    await evaluate(`window.nativeAudioResult(${request}, false)`);
    for (let attempt = 0; attempt < 40 && !(await evaluate('ambient && ambient.currentTime > 0.03')); attempt++) await wait(100);
    assert.equal(await evaluate("Boolean(ambient && !ambient.paused && ambient.currentTime > 0.03)"), true,
      'Failed native ambient playback must fall back to the browser player');
    await evaluate('audioRouteLost()');
    assert.equal(await evaluate("playing === '' && ambient === null"), true);
    await click('[data-section="study"]');
    await click('[data-action="enter-study"]');
    assert.match(await evaluate("document.querySelector('[data-action=choose-label]').textContent"), /自习/);
    await click('button[type="submit"]');
    await evaluate('session.runningSince = Date.now() - 61000; tick()');
    assert.equal(await evaluate("mediaCalls.filter(call => call[0] === 'cue' && call[1] === 'finish_double').length"), 2);
    assert.ok(await exists('.result-screen'));
    await click('[data-action="discard-result"]');
    assert.equal(await evaluate('records.length'), 0);
    assert.deepEqual(exceptions, []);
    process.stdout.write('Browser workflows passed. Screenshots in the system temporary directory.\n');
  } finally {
    socket?.close();
    if (browser.exitCode === null && browser.signalCode === null) {
      const exited = once(browser, 'exit');
      if (browser.kill()) await exited;
    }
    const folder = fs.realpathSync(profile);
    if (path.dirname(folder) === fs.realpathSync(os.tmpdir()) && path.basename(folder).startsWith('kejian-browser-')) {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
    }
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
