'use strict';

const E = ClockEngine;
const app = document.querySelector('#app');
const startup = document.querySelector('#startup');
const toast = document.querySelector('#toast');
const dialog = document.querySelector('#dialog');
const bridge = globalThis.NativeClock;
const faces = {
  split: '经典翻页', split_seconds: '经典翻页(读秒版)',
  terminal: '航站风格(暗色)', terminal_light: '航站风格(亮色)',
  minimal: '极简数字(读秒版)', dots: '点阵读秒', remaining: '今日剩余分钟',
  wheel: '滚轮读秒', super: '超级读秒', remaining_seconds: '今日剩余秒钟',
  desk: '小书桌', analog: '极简指针', lcd: '墨水屏', digital: '霓虹焕彩'
};
const sounds = {
  rain: ['窗外小雨', 'ref_rain_loop'],
  forest: ['秋日森林', 'ref_forest_loop'],
  ocean: ['海边漫步', 'ref_ocean_loop'],
  mojito: ['莫吉托', 'ref_mojito_loop'],
  stream: ['山林瀑布', 'stream_brook'],
  white: ['白噪音', 'noise_white'],
  pink: ['粉红噪音', 'noise_pink'],
  brown: ['棕色噪音', 'noise_brown']
};
const widgetStyles = { classic: '经典时钟', calendar: '日历', minimal: '极简时钟', rabbit: '兔子时钟', lcd: '液晶屏' };
const wallpaperPhotos = {
  leaves: '绿叶', bouquet: '花团', agate: '流纹', sunset: '暖日', daisies: '雏菊', bloom: '繁花',
  tiles: '方砖', ink_swirl: '流彩', roses: '白玫瑰', blocks: '积木', puzzle: '拼图', petals: '紫藤', nightgarden: '夜花', satin: '缎面',
  violet: '紫雾', botanical: '叶语'
};
const backgrounds = { ink: '墨黑', ...wallpaperPhotos, dusk: '暖暮', lake: '深湖', tide: '潮纹', night: '星点', custom: '自选照片' };
const secondsFaces = new Set(['split_seconds', 'terminal', 'terminal_light', 'minimal', 'dots', 'wheel', 'super', 'remaining_seconds']);
const appVersion = '0.7.0';
const defaults = {
  face: 'split', faceLandscape: 'split', use24: true, seconds: false, stayAwake: true,
  ticks: false, chime: 'off', orientation: 'auto', background: 'ink', backgroundLandscape: 'ink', photo: '', wallpapers: {}, clockNote: '',
  saver: false, idleMinutes: 15, saverSeconds: 5, egg: false, eggTime: '22:00', eggDateTime: '', eggPhoto: '', eggLastShown: '',
  eggText: '这一刻，留给自己。', audioVolume: 48, cueVolume: 55,
  finishSound: 'two-tone'
};
const defaultConfig = {
  mode: 'normal', label: '', duration: 25, rest: 5, rounds: 4, unlimited: false,
  segments: [{ name: '第一部分', minutes: 25 }, { name: '第二部分', minutes: 35 }]
};
const navigation = [
  ['faces', '表盘', '◷'], ['focus', '专注', '◴'], ['records', '统计', '▥'],
  ['widgets', '组件', '▰'], ['egg', '彩蛋', '✶'],
  ['study', '自习', '◆'], ['sounds', '轻音', '❧']
];
const landscapeTabs = ['faces', 'focus', 'records', 'widgets', 'egg', 'study', 'sounds', 'settings'];
const key = 'shike.clock.v1';
const saved = load();
let preferences = { ...defaults, ...saved.preferences };
if (!Object.prototype.hasOwnProperty.call(saved.preferences ?? {}, 'backgroundLandscape')) preferences.backgroundLandscape = preferences.background;
if (Object.prototype.hasOwnProperty.call(preferences, 'headphonesOnly')) {
  delete preferences.headphonesOnly;
  if (preferences.audioVolume === 23) preferences.audioVolume = defaults.audioVolume;
  if (preferences.cueVolume === 32) preferences.cueVolume = defaults.cueVolume;
}
let config = { ...defaultConfig, ...saved.config };
let records = Array.isArray(saved.records) ? saved.records : [];
let session = saved.session || null;
let pendingRecord = saved.pendingRecord || null;
let labels = Array.isArray(saved.labels) ? saved.labels : ['学习', '自习', '数学学习', '写作业'];
if (config.label && !labels.includes(config.label)) labels.push(config.label);
let page = 'clock';
let section = 'faces';
let previewFace;
let saverParent = 'faces';
let soundScene = 'rain';
let widgetStyle = 'classic';
let eggSettingsOpen = false;
let backgroundPreview = '';
let pendingWallpaper = '';
let wallpaperTarget;
let editingMaterials = false;
let pictureInPicture;
let feedbackTimeout;
let timerDirection = 'up';
let lastPanel = 'faces';
let range = 'week';
let recordMode = 'all';
let rangeAnchor = new Date();
let playing = '';
let audio;
let webTick;
let ambient;
let ambientRequest = 0;
let toastTimeout;
let lastActivity = Date.now();
let saverUntil = 0;
let saverPreviousPage;
let lastChime = '';
let lastClockMinute = '';
let lastClockSecond = '';
const wide = matchMedia('(orientation: landscape)');

function load() {
  try { return JSON.parse(localStorage.getItem(key)) || {}; }
  catch { return {}; }
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify({ preferences, config, session, records, pendingRecord, labels }));
    return true;
  } catch {
    inform('本地存储空间不足，最新更改未能保存');
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function inform(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 2300);
}

function native(method, ...args) {
  try { return bridge?.[method]?.(...args); }
  catch { return undefined; }
}

function pad(value) { return String(value).padStart(2, '0'); }

function duration(milliseconds, full = false) {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const hrs = pad(Math.floor(total / 3600));
  const mins = pad(Math.floor(total / 60) % 60);
  const secs = pad(total % 60);
  return full ? `${hrs}:${mins}:${secs}` : `${String(Math.floor(total / 60)).padStart(2, '0')}:${secs}`;
}

function readable(milliseconds) {
  const mins = Math.floor(milliseconds / 60_000);
  return mins >= 60 ? `${Math.floor(mins / 60)} 小时 ${mins % 60} 分` : `${mins} 分 ${Math.floor(milliseconds / 1000) % 60} 秒`;
}

function activeFace() {
  return pictureInPicture?.face ?? (wide.matches ? preferences.faceLandscape : preferences.face);
}

function wallpaperProfile(face = activeFace(), landscape = pictureInPicture?.landscape ?? wide.matches) {
  const slot = `${landscape ? 'landscape' : 'portrait'}:${face}`;
  return preferences.wallpapers[slot] ?? { id: preferences[landscape ? 'backgroundLandscape' : 'background'], photo: preferences.photo };
}

function wallpaperTargetProfile() {
  return wallpaperTarget ? wallpaperProfile(wallpaperTarget.face, wallpaperTarget.landscape) : wallpaperProfile();
}

function saveWallpaper(id, photo = '', target = wallpaperTarget ?? {face: activeFace(), landscape: wide.matches}) {
  const slot = `${target.landscape ? 'landscape' : 'portrait'}:${target.face}`;
  const prior = preferences.wallpapers[slot];
  preferences.wallpapers[slot] = photo ? {id, photo} : {id};
  if (save()) return true;
  if (prior) preferences.wallpapers[slot] = prior;
  else delete preferences.wallpapers[slot];
  return false;
}

function wallpaperImage(id, photo = preferences.photo) {
  if (Object.prototype.hasOwnProperty.call(wallpaperPhotos, id)) {
    return `url("media/ref_wall_${id === 'ink_swirl' ? 'ink' : id}.jpg")`;
  }
  if (id === 'custom' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)) return `url("${photo}")`;
  if (id === 'tide' || id === 'night') return `url("media/${id}.png")`;
  if (id === 'dusk') return 'linear-gradient(142deg,#683e39,#27202b 56%,#110f12)';
  if (id === 'lake') return 'linear-gradient(147deg,#304b4d,#142c38 55%,#101417)';
  return 'none';
}

function profileImage(profile) { return wallpaperImage(profile.id, profile.photo || ''); }

function hasSeconds(face) { return secondsFaces.has(face) || (face === 'split' && preferences.seconds); }

function digit(label = '', meridiem = false) {
  return `<span class="time-cell"><span class="cell-text"></span><span class="flap"></span>${label ? `<small>${label}</small>` : ''}
    ${meridiem ? '<small class="cell-meridiem" data-cell-meridiem></small>' : ''}</span>`;
}

function clockMarkup(face, context = '') {
  if (face === 'analog') {
    const marks = Array.from({ length: 12 }, (_, i) => `<i style="--step:${i}"></i>`).join('');
    return `<div class="analog-face" data-face="analog"><div class="analog">${marks}<b class="hand hour"></b><b class="hand minute"></b><b class="hand second"></b><em></em></div><strong data-digital-time></strong><small data-face-date></small></div>`;
  }
  if (['remaining', 'remaining_seconds'].includes(face)) {
    return `<div class="remaining ${face}" data-face="${face}"><small>今日剩余</small><strong data-time-text></strong><small>${face === 'remaining' ? '分钟' : '秒'}</small><div class="minute-dots" aria-hidden="true"></div><span data-digital-time></span></div>`;
  }
  if (face === 'super') return '<div class="super-face" data-face="super"><strong data-seconds></strong><div class="minute-dots" aria-hidden="true"></div><span data-digital-time></span></div>';
  const terminal = face.startsWith('terminal');
  const labels = terminal ? ['HOURS', 'MINS', 'SECS'] : ['', '', ''];
  const landscapeSeconds = face === 'split_seconds' && wide.matches;
  const count = landscapeSeconds || ['terminal', 'terminal_light', 'wheel'].includes(face) || context === 'egg-digits' || (face === 'split' && preferences.seconds && !context) ? 3 : 2;
  const withSeconds = (face === 'split_seconds' && !landscapeSeconds) || face === 'dots' || face === 'minimal';
  const showsMeridiem = !preferences.use24 && ['split', 'split_seconds'].includes(face) && !['egg-digits', 'background-clock'].includes(context);
  return `<div class="clock-digits ${face} ${context}" data-face="${face}" data-count="${count}">${labels.slice(0, count).map((label, index) => digit(label, index === 0 && showsMeridiem)).join('')}
    ${withSeconds ? '<small class="compact-seconds" data-seconds></small>' : ''}
    ${face === 'dots' ? '<div class="minute-dots" aria-hidden="true"></div>' : ''}
    ${face === 'digital' ? '<div class="neon-mark" aria-hidden="true">✦</div>' : ''}
  </div>`;
}

function dashboard() {
  const currentSection = { log: 'records', background: 'faces', chime: 'faces', saver: saverParent, tools: 'settings' }[section] ?? section;
  const button = ([id, label, symbol]) => `<button data-section="${id}" aria-label="${label}" aria-current="${currentSection === id ? 'page' : 'false'}"><span aria-hidden="true">${symbol}</span><span class="tab-label">${label}</span></button>`;
  const mainTabs = [...navigation, ['settings', '设置', '⇄']];
  return `<div class="menu-backdrop" aria-hidden="true">${clockMarkup('split', 'background-clock')}</div>
    <div class="app-body" data-tab="${currentSection}">
      <nav class="top-navigation" aria-label="功能分类">
        <button data-tab-step="-1" aria-label="上一项">‹</button>
        <div class="tab-strip">${navigation.map(button).join('')}</div>
        <button data-tab-step="1" aria-label="下一项">›</button>
      </nav>
      <nav class="landscape-navigation" aria-label="功能">${landscapeTabs.map(id => button(mainTabs.find(tab => tab[0] === id))).join('')}</nav>
      <main id="content" class="content">${sectionMarkup()}</main>
      <nav class="bottom-navigation" aria-label="主导航">
        <button class="clock-home" data-action="clock" aria-label="返回全屏时钟">⌂</button>
        <button data-action="open-functions" aria-label="功能区" aria-current="${currentSection === 'settings' ? 'false' : 'page'}">▦</button>
        <button data-section="settings" aria-label="设置" aria-current="${currentSection === 'settings' ? 'page' : 'false'}">⇄</button>
      </nav>
    </div>`;
}

function sectionMarkup() {
  if (section === 'faces') return facesMarkup();
  if (section === 'focus') return focusMarkup();
  if (section === 'records') return recordsMarkup();
  if (section === 'log') return logMarkup();
  if (section === 'sounds') return soundsMarkup();
  if (section === 'study') return studyMarkup();
  if (section === 'tools') return toolsMarkup();
  if (section === 'background') return backgroundMarkup();
  if (section === 'saver') return saverMarkup();
  if (section === 'egg') return eggMarkup();
  if (section === 'widgets') return widgetMarkup();
  return settingsMarkup();
}

function backHeading(title, parent, parentLabel) {
  return `<div class="row"><h1>${title}</h1><button data-section="${parent}">‹ ${parentLabel}</button></div>`;
}

function facesMarkup() {
  const current = previewFace ?? activeFace();
  const background = profileImage(wallpaperProfile(current));
  return `<section class="reference-gallery face-gallery" data-gallery="faces">
    <h1>${faces[current]}</h1>
    <button class="face-preview" data-action="apply-face" aria-label="应用并全屏打开${faces[current]}"${background === 'none' ? '' : ` style="--face-wallpaper:${escapeHtml(background)}"`}>${clockMarkup(current)}</button>
    ${galleryDots(Object.entries(faces), current, 'face')}
    <div class="face-preview-footer">
      ${current === activeFace() ? '' : '<button class="outline" data-action="apply-face">使用表盘</button>'}
      <div class="face-shortcuts" aria-label="表盘快捷设置">
        ${native('platform') === 'android' ? '<button data-action="toggle-float" aria-label="悬浮时钟" title="悬浮时钟">⊞</button>' : ''}
        <button data-action="toggle-ticks" aria-label="翻页声" title="翻页声" aria-pressed="${preferences.ticks}">◖))</button>
        <button data-action="toggle-hour-format" aria-label="12 或 24 小时制" title="12 或 24 小时制">${preferences.use24 ? '㉔' : '⑫'}</button>
        <button data-action="open-chime" aria-label="整点报时" title="整点报时">♧</button>
        <button data-section="background" aria-label="背景" title="背景">▧</button>
        <button data-section="saver" aria-label="屏保" title="屏保">▣</button>
        ${native('platform') === 'android' && current === activeFace() ? '<button data-action="minimize-clock" aria-label="最小化时钟" title="最小化到小窗">▱</button>' : ''}
      </div>
    </div>
  </section>`;
}

function galleryDots(items, current, type) {
  return `<div class="gallery-dots" aria-label="选择${{ face: '表盘', sound: '场景', widget: '组件' }[type]}">${items.map(([id, name]) =>
    `<button data-${type}-select="${id}" title="${escapeHtml(name)}" aria-label="${escapeHtml(name)}" aria-pressed="${id === current}"></button>`).join('')}</div>`;
}

function focusMarkup() {
  if (session) {
    return `<section class="focus-running reference-focus">
      <button class="focus-orb" data-action="show-timer" aria-label="返回计时">
        <span>${session.runningSince === null ? '已暂停' : '专注中'}</span>
        <strong data-focus-time></strong><small>${escapeHtml(session.label || '无')}</small>
      </button>
      <div class="focus-active-meta"><span>${config.unlimited ? '不限时' : `${config.duration} min`}</span><span>${E.modes[session.mode]}</span></div>
    </section>`;
  }
  if (pendingRecord) return '<section class="reference-focus centered"><button class="primary" data-action="show-result">查看上次专注结果</button></section>';
  const exams = config.mode === 'exam';
  const pomodoro = config.mode === 'pomodoro';
  return `<form id="focus-form" class="reference-focus">
      <div class="focus-options">
        <details class="focus-modes"><summary>${config.mode === 'normal' ? '普通模式' : E.modes[config.mode]} ↕</summary>
          <div class="segments modes" role="group" aria-label="专注模式"><span>选择专注模式</span>${Object.entries(E.modes).map(([id, name]) =>
            `<button type="button" data-mode="${id}" aria-pressed="${id === config.mode}">${name}${id === config.mode ? ' <b>✓</b>' : ''}</button>`).join('')}</div>
        </details>
        <button type="button" data-action="choose-label">${escapeHtml(config.label || '专注标签')} ↕</button>
      </div>
      ${exams ? `<div class="exam-list">${config.segments.map((item, index) =>
        `<div class="exam-row"><input aria-label="分段名称" data-segment="${index}" data-field="name" maxlength="40" value="${escapeHtml(item.name)}"><input aria-label="分段分钟" type="number" min="1" max="1440" data-segment="${index}" data-field="minutes" value="${item.minutes}"><span>分</span><button type="button" data-remove-segment="${index}" aria-label="移除此分段" ${config.segments.length === 1 ? 'disabled' : ''}>×</button></div>`).join('')}
        <button type="button" data-action="add-segment" ${config.segments.length >= 12 ? 'disabled' : ''}>＋ 添加分段</button></div>` :
      `<div class="focus-duration"><output id="duration-value">${config.unlimited && !pomodoro ? '∞' : config.duration}</output><span> min</span>
        <input type="range" name="duration" aria-label="专注时长" min="1" max="120" value="${config.duration}">
        <div class="segments presets" aria-label="时长预设">${[25, 60, 120, ...(!pomodoro ? [0] : [])].map(mins =>
          `<button type="button" data-duration="${mins}" aria-pressed="${mins === 0 ? config.unlimited : !config.unlimited && mins === config.duration}">${mins ? `${mins} min` : '不限时'}</button>`).join('')}</div></div>`}
      ${pomodoro ? `<div class="two fields"><label class="field">休息分钟 <input name="rest" type="number" min="1" max="60" value="${config.rest}"></label><label class="field">轮数 <input name="rounds" type="number" min="1" max="24" value="${config.rounds}"></label></div>` : ''}
      ${config.mode === 'strict' ? '<p class="quiet-text">离开应用将暂停计时。可随时手动继续。</p>' : ''}
      <button class="primary start round-play" type="submit" aria-label="开始专注">▶</button>
    </form>`;
}

function timerMarkup() {
  const phase = session.plan[session.index];
  const paused = session.runningSince === null;
  return `<main class="timer-screen">
    <header class="timer-bar">
      <span data-wall-time></span>
      <div class="timer-direction segments" aria-label="计时方向"><button data-timer-direction="up" aria-pressed="${timerDirection === 'up'}">正计时</button><button data-timer-direction="down" aria-pressed="${timerDirection === 'down'}" ${phase.duration === null ? 'disabled' : ''}>倒计时</button></div>
      <button data-action="timer-menu" aria-label="功能区">▦</button>
    </header>
    <div class="timer-main">
      <div class="focus-display clock-digits split" data-focus-time data-count="3" aria-label="专注时间">${Array.from({length: 3}, () => digit()).join('')}</div>
    </div>
    <footer class="timer-controls">
      <div class="timer-meta"><span class="phase-label">${escapeHtml(phase.name)}</span><button class="quiet" data-action="choose-label">${escapeHtml(session.label || '无')} ↕</button></div>
      <progress data-focus-progress max="1" value="0" ${phase.duration === null ? 'hidden' : ''}></progress>
      <div class="timer-actions">
        <span data-progress-text></span><span data-elapsed></span>
        <div>${phase.kind === 'rest' || session.mode === 'exam' ? `<button data-action="skip">${phase.kind === 'rest' ? '跳过休息' : '完成本段'}</button>` : ''}
        <button data-action="pause" aria-label="暂停">Ⅱ</button></div>
      </div>
    </footer>
    ${paused ? `<div class="timer-pause">
      <button class="primary" data-action="resume-session">继续专注</button>
      <button class="outline" data-action="stop">结束</button>
    </div>` : ''}
  </main>`;
}

function chooseLabel() {
  const current = session?.label ?? config.label;
  dialog.returnValue = '';
  dialog.className = 'label-dialog';
  dialog.innerHTML = `<h2>编辑标签</h2>
    <details><summary>新建或修改标签 ＋</summary>
      <form id="label-form">
        <label class="field">标签 <select name="target"><option value="">新建标签</option>${labels.map((name, index) => `<option value="${index}">${escapeHtml(name)}</option>`).join('')}</select></label>
        <label class="field">名称 <input name="label" maxlength="40" required></label>
        <button type="submit">保存标签</button>
      </form>
    </details>
    <div class="label-choices">
      <button data-label-index="-1" aria-pressed="${!current}">无（默认）${!current ? ' <b>✓</b>' : ''}</button>
      ${labels.map((name, index) => `<button data-label-index="${index}" aria-pressed="${name === current}">${escapeHtml(name)}${name === current ? ' <b>✓</b>' : ''}</button>`).join('')}
    </div>
    <form method="dialog"><button class="quiet">关闭</button></form>`;
  if (!dialog.open) dialog.showModal();
}

dialog.addEventListener('close', () => { dialog.className = ''; });

function setLabel(label) {
  config.label = label;
  if (session && session.label !== label) {
    session = { ...session, label, events: [...session.events, { at: Date.now(), name: `标签改为 ${label || '无'}` }] };
  }
  save();
  render();
}

dialog.addEventListener('click', event => {
  const option = event.target.closest('[data-label-index]');
  if (!option) return;
  const index = Number(option.dataset.labelIndex);
  setLabel(labels[index] ?? '');
  dialog.close();
});

dialog.addEventListener('change', event => {
  if (event.target.name === 'target') event.target.form.elements.label.value = labels[event.target.value] ?? '';
});

dialog.addEventListener('submit', event => {
  if (event.target.id !== 'label-form') return;
  event.preventDefault();
  const { target, label } = event.target.elements;
  const name = label.value.trim();
  const index = target.value === '' ? -1 : Number(target.value);
  if (!name) { label.focus(); return; }
  if (labels.some((existing, i) => existing === name && i !== index)) {
    inform('已有这个标签。');
    return;
  }
  if (index === -1) labels.push(name);
  else labels[index] = name;
  setLabel(name);
  dialog.close();
});

function atDayOffset(date, offset) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + offset);
  return copy;
}

function rangeDays() {
  if (range === 'day') return [rangeAnchor];
  if (range === 'week') {
    const monday = atDayOffset(rangeAnchor, -((rangeAnchor.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => atDayOffset(monday, i));
  }
  const start = new Date(rangeAnchor.getFullYear(), rangeAnchor.getMonth(), 1);
  const count = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => atDayOffset(start, i));
}

function recordsMarkup() {
  const days = rangeDays();
  const keys = days.map(day => E.dayKey(day));
  const inRange = records.filter(item => keys.includes(item.day));
  const selected = inRange.filter(item => recordMode === 'all' || item.mode === recordMode);
  const amounts = days.map((day, i) => selected.filter(item => item.day === keys[i]).reduce((sum, item) => sum + E.total(item), 0));
  const max = Math.max(1, ...amounts);
  const total = amounts.reduce((sum, n) => sum + n, 0);
  const byLabel = new Map();
  selected.forEach(item => {
    const label = item.label || '无标签';
    byLabel.set(label, (byLabel.get(label) || 0) + E.total(item));
  });
  const groups = [...byLabel.entries()].sort((a, b) => b[1] - a[1]);
  const chartColors = ['#3fca87', '#85b4f7', '#edc46f', '#d47aaa', '#aed478'];
  let chartPosition = 0;
  const parts = total ? groups.map((entry, index) => {
    const end = chartPosition + entry[1] / total * 100;
    const part = `${chartColors[index % chartColors.length]} ${chartPosition.toFixed(3)}% ${end.toFixed(3)}%`;
    chartPosition = end;
    return part;
  }) : [];
  const data = range === 'month'
    ? `<div class="calendar">${['一','二','三','四','五','六','日'].map(label => `<small>${label}</small>`).join('')}${'<span></span>'.repeat((days[0].getDay() + 6) % 7)}${days.map((day, i) =>
        `<span class="calendar-day ${amounts[i] ? 'used' : ''}">${day.getDate()}<small>${Math.floor(amounts[i] / 60000)} 分</small></span>`).join('')}</div>`
    : `<div class="bars">${days.map((day, i) =>
        `<div><span class="bar-value">${Math.floor(amounts[i] / 60_000)} 分</span><i style="--size:${Math.max(2, amounts[i] / max * 100)}%"></i><span>${range === 'day' ? '当日' : '日一二三四五六'[day.getDay()]}</span></div>`).join('')}</div>`;
  return `<h1 class="sr-only">专注记录</h1>
    <div class="record-controls">
      <div class="period"><button data-shift="-1" aria-label="上一段日期">‹</button><span>${keys[0].slice(5).replace('-', '.')}${keys.length > 1 ? `–${keys.at(-1).slice(5).replace('-', '.')}` : ''}</span><button data-shift="1" aria-label="下一段日期">›</button></div>
      <div class="segments" aria-label="统计范围">${[['day','日'],['week','周'],['month','月']].map(([id, label]) =>
        `<button data-range="${id}" aria-pressed="${id === range}">${label}</button>`).join('')}</div>
    </div>
    <section class="panel">
      <div class="row"><h2>趋势</h2><span>${readable(total)} · ${selected.length} 次</span></div>${data}
    </section>
    ${selected.length ? `<section class="panel"><h2>分类</h2><div class="groups">
      <div class="donut" ${parts.length ? `style="--chart:conic-gradient(${parts.join(',')})"` : ''}><span>${readable(total)}<small>总时长</small></span></div>
      <ul>${groups.map(([name, value], i) => {
        const percent = total ? value / total * 100 : 0;
        return `<li style="--dot:${chartColors[i % chartColors.length]}; --amount:${percent}%">${escapeHtml(name)} <small>${readable(value)}</small><span>${percent.toFixed(2)}%</span></li>`;
      }).join('')}</ul>
    </div></section>` : ''}
    <section class="panel"><div class="row"><h2>明细</h2><label>专注模式 <select id="record-mode">${options({ all: '全部', ...E.modes }, recordMode)}</select></label></div>
    <ul class="detail-list mode-summary">${Object.entries(E.modes).map(([id, label]) => {
      const matched = selected.filter(item => item.mode === id);
      const time = matched.reduce((sum, item) => sum + E.total(item), 0);
      return `<li>${label}<span>${matched.length} 次 · ${readable(time)}</span></li>`;
    }).join('')}</ul></section>
    ${selected.length ? `<section class="panel log">${selected.map(recordButton).join('')}</section>`
      : '<p class="empty">这段时间没有专注记录。</p>'}
    <button class="open-log quiet" data-section="log">打开日志</button>`;
}

function recordButton(item) {
  return `<button data-record="${escapeHtml(item.id)}"><span>${escapeHtml(item.label || '无标签')}
    <small>${eventTime(item.startedAt)} – ${eventTime(item.endedAt)} · ${E.modes[item.mode]}</small></span>
    <span>${readable(E.total(item))} ›</span></button>`;
}

function logMarkup() {
  const days = new Map();
  for (const item of records) {
    if (!days.has(item.day)) days.set(item.day, []);
    days.get(item.day).push(item);
  }
  return `<div class="row"><h1>专注日志</h1><button data-section="records">返回统计</button></div>
    ${days.size ? Array.from(days, ([day, items]) => `<section class="panel log"><div class="row"><h2>${escapeHtml(day)}</h2>
      <span>${readable(items.reduce((total, item) => total + E.total(item), 0))}</span></div>
      ${items.map(recordButton).join('')}</section>`).join('') : '<p class="empty">保存专注结果后，记录会出现在这里。</p>'}`;
}

function soundsMarkup() {
  const [name] = sounds[soundScene];
  const active = playing === soundScene;
  return `<section class="reference-gallery audio-gallery" data-gallery="sounds">
      <h1>${name}</h1>
      ${sounds[soundScene][1].startsWith('noise_') ? `<span class="scene-cover noise-cover noise-${soundScene}" aria-hidden="true"></span>` :
        `<img class="scene-cover" src="media/ref_${soundScene}.jpg" alt="">`}
      ${galleryDots(Object.entries(sounds).map(([id, [title]]) => [id, title]), soundScene, 'sound')}
      <div class="audio-play"><button class="primary round-play" data-sound="${soundScene}" aria-label="${active ? '暂停' : '播放'}" aria-pressed="${active}">${active ? 'Ⅱ' : '▶'}</button></div>
      ${playing && !active ? `<button class="quiet stop-scene" data-action="stop-sound">停止 ${sounds[playing][0]}</button>` : ''}
    </section>
    <details class="sound-settings"><summary>声音设置</summary>${soundControls()}</details>`;
}

function soundControls() {
  return `
    <label class="field">场景音量 <input type="range" min="0" max="100" data-pref="audioVolume" value="${preferences.audioVolume}"></label>
    <section class="panel settings">
      <h2>提示音</h2>
      <label class="setting">专注结束音 <select data-pref="finishSound">${options({ 'two-tone': '柔和双音', tone: '单音', off: '静音' }, preferences.finishSound)}</select></label>
      <label class="field">提示音量 <input type="range" min="0" max="100" data-pref="cueVolume" value="${preferences.cueVolume}"></label>
      <div class="actions"><button data-action="preview-flip">试听翻页声</button><button data-action="preview-finish" ${preferences.finishSound === 'off' ? 'disabled' : ''}>试听结束音</button></div>
    </section>`;
}

function toggle(name, label) {
  return `<label class="setting"><span>${label}</span><input type="checkbox" role="switch" data-pref="${name}" ${preferences[name] ? 'checked' : ''}></label>`;
}

function options(options, value) {
  return Object.entries(options).map(([key, label]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${label}</option>`).join('');
}

function settingsMarkup() {
  return `<section class="reference-settings"><h1>设置</h1>
    <button class="primary login-row" data-section="log"><span aria-hidden="true">⇥</span> 本地专注记录 <b>›</b></button>
    <div class="reference-settings-list">
      <label class="setting orientation-row"><span>▣　显示方式</span><select data-pref="orientation" aria-label="显示方式">${options({ auto: '自动', portrait: '竖屏', landscape: '横屏' }, preferences.orientation)}</select></label>
      ${[['privacy','♙','隐私政策'],['collection','▤','个人信息收集清单'],['sharing','▧','第三方信息数据共享'],['updates','▣','更新说明']].map(([id, icon, name]) =>
        `<button data-info="${id}"><span aria-hidden="true">${icon}</span> ${name}<b>›</b></button>`).join('')}
      <button data-section="tools"><span aria-hidden="true">⬡</span> 更多设置<b>›</b></button>
    </div>
    <p class="reference-footer">翻页时钟.Xi <span data-app-version>${appVersion}</span><br>授权自用版</p>
  </section>`;
}

function extraSettingsMarkup() {
  return `${backHeading('更多设置', 'settings', '设置')}
    <section class="panel settings">
    ${toggle('use24', '24 小时制')}${toggle('seconds', '表盘显示秒数')}${toggle('stayAwake', '全屏时保持亮屏')}${toggle('ticks', '翻页声')}
      <label class="setting">显示方式 <select data-pref="orientation">${options({ auto: '跟随设备', portrait: '竖屏', landscape: '横屏' }, preferences.orientation)}</select></label>
      ${chimeMarkup()}
    </section>
    <section class="panel settings">
      <label class="setting">当前表盘背景 <select data-pref="background">${options(Object.fromEntries(Object.entries(backgrounds).filter(([id]) => id !== 'custom' || wallpaperProfile().photo)), wallpaperProfile().id)}</select></label>
      <label class="field">选择照片 <input type="file" id="photo" accept="image/jpeg,image/png,image/webp"></label>
    </section><section class="panel settings">${soundControls()}</section>`;
}

const settingsInfo = {
  privacy: ['隐私政策', '本地保存时钟设置、专注记录和你为背景或彩蛋添加的图片。'],
  collection: ['个人信息收集清单', '应用没有在线账户。计时、设置及背景图片保存在设备上。'],
  sharing: ['第三方信息数据共享', '本版本的计时、统计和音频播放在设备本地完成。'],
  updates: ['更新说明', `${appVersion} 更新了原版翻页音、预览读秒、表盘独立背景和最小化时钟。`]
};

function showInfo(id) {
  const info = settingsInfo[id];
  if (!info) return;
  dialog.innerHTML = `<h2>${info[0]}</h2><p>${info[1]}</p><form method="dialog"><button>关闭</button></form>`;
  dialog.showModal();
}

function studyMarkup() {
  return `<section class="reference-study">
    <img src="media/ref_study.jpg" alt="">
    <p>娃娃自习室<br>选择一段专注时间，开始本地自习。<br>专注记录保存在本机。</p>
    <button class="outline" data-action="enter-study">进入自习室</button>
  </section>`;
}

function chimeMarkup() {
  return `<label class="setting">整点报时 <select data-pref="chime">${options({ off: '关闭', tone: '提示音', voice: '语音' }, preferences.chime)}</select></label>
      <button data-action="preview-chime" ${preferences.chime === 'off' ? 'disabled' : ''}>试听报时</button>`;
}

function openChime() {
  const options = [['off', '无音效'], ['tone', '提示音'], ['voice', '语音报时']];
  dialog.className = 'chime-dialog';
  dialog.innerHTML = `<header>整点报时设置 <form method="dialog"><button aria-label="关闭">⌄</button></form></header>
    ${options.map(([id, title]) => `<div class="chime-row"><button data-chime-select="${id}">${title}<span>${preferences.chime === id ? '✓' : ''}</span></button>
      ${id === 'off' ? '' : `<button data-chime-preview="${id}" aria-label="试听${title}">试听</button>`}</div>`).join('')}`;
  dialog.showModal();
}

dialog.addEventListener('click', event => {
  const action = event.target.closest('[data-chime-select], [data-chime-preview]');
  if (!action) return;
  if (action.dataset.chimePreview) chime(new Date(), action.dataset.chimePreview);
  else {
    preferences.chime = action.dataset.chimeSelect;
    save();
    dialog.close();
  }
});

function backgroundMarkup() {
  const profile = wallpaperTargetProfile();
  if (backgroundPreview) {
    return `<section class="material-preview"><header><button data-action="back-material" aria-label="返回素材">↶</button>
      <button data-action="apply-background">选择</button></header><div role="img" aria-label="${backgrounds[backgroundPreview]}"
      style="--tile-wallpaper:${escapeHtml(wallpaperImage(backgroundPreview, pendingWallpaper || profile.photo))}"></div></section>`;
  }
  return `<section class="material-picker"><header><button data-section="faces" aria-label="返回表盘">↶</button><h1>素材</h1>
    ${profile.photo ? `<button class="material-edit" data-action="edit-material">${editingMaterials ? '完成' : '编辑'}</button>` : ''}</header>
    <div class="material-grid"><label class="material-add" aria-label="从相册选择照片">＋ <input type="file" id="photo" accept="image/*" aria-label="从相册选择照片"></label>
    ${Object.entries(backgrounds).filter(([id]) => id !== 'custom' || profile.photo).map(([id, name]) => {
      const remove = id === 'custom' && editingMaterials;
      return `<button ${remove ? 'data-action="remove-wallpaper"' : `data-background-select="${id}"`} aria-label="${remove ? '移除自选照片' : name}" title="${name}" aria-pressed="${id === profile.id}" style="--tile-wallpaper:${escapeHtml(wallpaperImage(id, profile.photo))}">
        ${remove ? '<span aria-hidden="true">−</span>' : id === profile.id ? '<span aria-hidden="true">✓</span>' : ''}</button>`;
    }).join('')}</div>
  </section>`;
}

function saverMarkup() {
  return `<section class="reference-saver"><h1>屏保程序</h1>
      <small>亮屏运行时，屏保将按设置的条件显示</small>
      <button class="face-preview" data-action="preview-saver" aria-label="预览屏保">${clockMarkup('split', 'saver-digits')}</button>
      <div class="saver-settings">${toggle('saver', '屏保开关')}
      <label class="setting">无操作多久启动 <span><input aria-label="无操作多久启动，分钟" type="number" min="1" max="240" data-pref="idleMinutes" value="${preferences.idleMinutes}"> 分钟</span></label>
      <label class="setting">每次运行时长 <span><input aria-label="每次运行时长，秒" type="number" min="1" max="120" data-pref="saverSeconds" value="${preferences.saverSeconds}"> 秒</span></label></div>
      <button class="primary round-play" data-section="${saverParent}" aria-label="关闭屏保设置">×</button>
    </section>`;
}

function eggMarkup() {
  return `<section class="reference-egg">
    <div class="egg-instructions">在特定时间制造仪式感<small>翻页时钟必须是全屏运行时，才能触发小彩蛋</small></div>
    <div class="tool-clock">${clockMarkup('split', 'egg-digits')}</div>
    <details class="egg-settings" ${eggSettingsOpen ? 'open' : ''}><summary>${preferences.egg && preferences.eggDateTime ? escapeHtml(preferences.eggDateTime.replace('T', ' ')) : '触发时间'} ↕</summary>
      <div class="panel settings">${toggle('egg', '到点显示')}
      <label class="setting">指定日期和时间 <input data-pref="eggDateTime" type="datetime-local" value="${escapeHtml(preferences.eggDateTime)}"></label>
      <label class="setting">每日时间 <input data-pref="eggTime" type="time" value="${escapeHtml(preferences.eggTime)}" ${preferences.eggDateTime ? 'disabled' : ''}></label>
      <label class="field">显示文字 <input data-pref="eggText" maxlength="80" value="${escapeHtml(preferences.eggText)}"></label>
      <label class="field">选择彩蛋图片 <input type="file" id="egg-photo" accept="image/jpeg,image/png,image/webp"></label>
      ${preferences.eggPhoto ? '<button data-action="clear-egg-photo">移除图片</button>' : ''}
      <button class="primary" data-action="confirm-egg">确定</button>
      <button data-action="preview-egg">预览彩蛋</button>
      ${preferences.egg ? '<button data-action="cancel-egg">取消触发</button>' : ''}
      </div></details>
    </section>`;
}

function widgetCard(id) {
  return `<div class="widget-card widget-${id}">${id === 'calendar' ? '<span>日历</span>' : id === 'rabbit' ? '<span>🐇</span>' : ''}
    ${clockMarkup(id === 'lcd' ? 'lcd' : id === 'classic' ? 'split' : 'minimal', 'widget-clock')}
    <span data-face-date></span></div>`;
}

function widgetMarkup() {
  const catalog = widgetCatalog();
  return `<section class="reference-gallery widget-gallery" data-gallery="widgets">
    <h1>${widgetStyles[widgetStyle]}</h1>${widgetCard(widgetStyle)}
    ${galleryDots(Object.entries(catalog), widgetStyle, 'widget')}
    <div><button class="primary round-play" data-action="widget-preview" aria-label="添加组件">＋</button></div>
  </section>`;
}

function widgetCatalog() {
  return native('platform') === 'harmony' ? { classic: widgetStyles.classic } : widgetStyles;
}

function openWidget() {
  const platform = native('platform');
  dialog.className = 'widget-sheet';
  dialog.innerHTML = `<div class="widget-sheet-head"><span>翻页时钟.Xi</span><form method="dialog"><button aria-label="关闭">×</button></form></div>
    <h2>${widgetStyles[widgetStyle]}</h2>${widgetCard(widgetStyle)}
    ${platform === 'harmony' ? '<p>长按桌面应用图标，从服务卡片添加经典时钟。</p>' :
      '<button data-widget-step="-1" aria-label="上一款">‹</button><button data-widget-step="1" aria-label="下一款">›</button>'}
    ${platform === 'android' ? '<div class="widget-add"><button data-widget-target="home">添加至桌面</button></div>' : ''}`;
  if (!dialog.open) dialog.showModal();
  displayClock(new Date());
}

dialog.addEventListener('click', event => {
  const button = event.target.closest('[data-widget-step], [data-widget-target]');
  if (!button) return;
  if (button.dataset.widgetStep) {
    widgetStyle = stepItem(widgetCatalog(), widgetStyle, Number(button.dataset.widgetStep));
    render();
    openWidget();
  } else {
    native('pinWidget', widgetStyle);
    dialog.close();
  }
});

function toolsMarkup() {
  return `<h1>工具</h1><div class="tool-menu">
    <button data-section="saver">亮屏屏保 <span>›</span></button>
    <button data-section="egg">全屏彩蛋 <span>›</span></button>
    <button data-section="widgets">桌面小组件 <span>›</span></button>
    </div>${extraSettingsMarkup()}
    ${native('platform') === 'android' ? '<section class="panel settings"><h2>悬浮时钟</h2><div class="actions"><button data-action="show-float">打开悬浮时钟</button><button data-action="hide-float">关闭</button></div></section>' : ''}`;
}

function dismissStartup() {
  startup.hidden = true;
  app.inert = false;
}

startup.addEventListener('click', dismissStartup);
setTimeout(dismissStartup, 1700);

function clockFeedback(symbol, message) {
  const panel = document.querySelector('#clock-feedback');
  panel.firstElementChild.textContent = symbol;
  panel.lastElementChild.textContent = message;
  panel.hidden = false;
  clearTimeout(feedbackTimeout);
  feedbackTimeout = setTimeout(() => { panel.hidden = true; }, 850);
}

function fullClockMarkup() {
  const face = activeFace();
  const caption = wide.matches && ['split', 'split_seconds'].includes(face);
  return `<main class="fullscreen-shell">
    <button class="full-clock" data-action="menu" aria-label="打开功能面板">${clockMarkup(face)}
      <span class="clock-footer">${['split', 'split_seconds'].includes(face) ? '' : '<span data-meridiem></span>'}${face === 'split_seconds' && !wide.matches ? '<span class="clock-date" data-date="portrait"></span>' : ''}</span></button>
    ${wide.matches && /^(split_seconds|terminal)/.test(face) ? `<span class="clock-date landscape-date" data-date="${face.startsWith('terminal') ? 'terminal' : 'landscape'}"></span>` : ''}
    ${caption ? `<button class="clock-note" data-action="edit-clock-note">${escapeHtml(preferences.clockNote || '点击文字写句话吧')}</button>` : ''}
  </main>`;
}

function editClockNote() {
  dialog.className = 'clock-note-dialog';
  dialog.returnValue = '';
  dialog.innerHTML = `<form method="dialog">
    <label class="sr-only" for="clock-note-input">时钟文字</label><input id="clock-note-input" maxlength="80" value="${escapeHtml(preferences.clockNote)}" placeholder="点击文字写句话吧">
    <button class="primary" value="save">完成</button><button value="cancel">取消</button></form>`;
  const input = dialog.querySelector('input');
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'save') {
      preferences.clockNote = input.value.trim();
      save();
      render();
    }
  }, { once: true });
  dialog.showModal();
  input.focus();
}

function render() {
  app.dataset.page = page;
  app.dataset.section = section;
  const profile = wallpaperProfile();
  app.dataset.background = profile.id;
  app.dataset.pip = pictureInPicture ? 'true' : 'false';
  const wallpaper = profileImage(profile);
  app.style.backgroundImage = page === 'clock' ? wallpaper : '';
  const galleryProfile = page === 'menu' && section === 'faces' ? wallpaperProfile(previewFace ?? activeFace()) : profile;
  app.style.setProperty('--surface-wallpaper', profileImage(galleryProfile));
  app.innerHTML = page === 'clock'
    ? fullClockMarkup()
    : page === 'timer' ? timerMarkup() : page === 'result' ? resultMarkup() : dashboard();
  const tabs = app.querySelector('.tab-strip');
  if (tabs && tabs.clientWidth) {
    const tab = app.querySelector('.app-body').dataset.tab;
    const offset = Math.max(0, navigation.findIndex(([id]) => id === tab) - 1);
    tabs.scrollLeft = offset * (tabs.clientWidth / 5);
  }
  const full = page === 'clock' || page === 'timer';
  native('setImmersive', true);
  native('setBackHandled', page !== 'clock');
  native('setAwake', full && !pictureInPicture && preferences.stayAwake);
  native('styleFloatingClock', profile.id, hasSeconds(activeFace()), preferences.use24);
  tick();
}

function displayClock(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  const dateDisplay = app.querySelector('[data-date]');
  if (dateDisplay) {
    const week = date.toLocaleDateString('en-US', { weekday: 'long' });
    const month = date.toLocaleDateString('en-US', { month: 'long' });
    dateDisplay.textContent = dateDisplay.dataset.date === 'portrait' ? `${month}, ${week} ${date.getDate()}`
      : dateDisplay.dataset.date === 'terminal' ? `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${week}`
      : `${date.getFullYear()}年${date.getMonth() + 1}月${pad(date.getDate())}日　星期${'日一二三四五六'[date.getDay()]}`;
  }
  const meridiem = app.querySelector('[data-meridiem]');
  if (meridiem) meridiem.textContent = preferences.use24 ? '' : h < 12 ? 'AM' : 'PM';
  const values = [pad(preferences.use24 ? h : h % 12 || 12), pad(m), pad(s)];
  const dateLabel = `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  for (const root of [app, ...(dialog.open ? [dialog] : [])]) {
    root.querySelectorAll('[data-face-date]').forEach(node => { node.textContent = dateLabel; });
    root.querySelectorAll('[data-face]').forEach(face => updateClockFace(face, date, values));
  }
}

function updateClockFace(face, date, values) {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  const meridiem = face.querySelector('[data-cell-meridiem]');
  if (meridiem) {
    meridiem.textContent = h < 12 ? 'AM' : 'PM';
    values = [String(h % 12 || 12), values[1], values[2]];
  }
  const seconds = face.querySelector('[data-seconds]');
  if (seconds) seconds.textContent = face.dataset.face === 'super' ? `${s}.${Math.floor(date.getMilliseconds() / 100)}` : values[2];
  const digital = face.querySelector('[data-digital-time]');
  if (digital) digital.textContent = values.slice(0, face.dataset.face === 'analog' ? 2 : 3).join(':');
  if (face.dataset.face === 'analog') {
    face.style.setProperty('--hour', `${(h % 12) * 30 + m / 2}deg`);
    face.style.setProperty('--minute', `${m * 6 + s / 10}deg`);
    face.style.setProperty('--second', `${s * 6}deg`);
    return;
  }
  if (face.classList.contains('remaining')) {
    const end = new Date(date);
    end.setHours(24, 0, 0, 0);
    face.querySelector('[data-time-text]').textContent = Math.ceil((end - date) / (face.dataset.face === 'remaining' ? 60_000 : 1000));
    return;
  }
  setClockDigits(face, values, !face.classList.contains('background-clock') && /^(split|terminal)/.test(face.dataset.face));
}

function setClockDigits(clock, values, rotate) {
  clock.querySelectorAll('.time-cell').forEach((cell, i) => {
    const display = cell.querySelector('.cell-text');
    if (cell.dataset.value === values[i]) return;
    const flap = cell.querySelector('.flap');
    flap.innerHTML = display.innerHTML;
    if (cell.dataset.value && rotate) {
      flap.getAnimations?.().forEach(animation => animation.cancel());
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        flap.animate([{ transform: 'rotateX(0deg)', opacity: 1 }, { transform: 'rotateX(-105deg)', opacity: 0 }], { duration: 310, easing: 'ease-in' });
      }
    }
    cell.dataset.value = values[i];
    display.innerHTML = Array.from(values[i], number => `<b>${number}</b>`).join('');
  });
}

function audioReady() {
  if (typeof bridge?.playCue === 'function') return Promise.resolve(false);
  return webAudioReady();
}

function webAudioReady() {
  if (!audio) {
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContext) return Promise.resolve(false);
    audio = new AudioContext();
  }
  return audio.state === 'running' ? Promise.resolve(true) : audio.resume().then(() => true, () => false);
}

function beep(frequency = 660, volume = 0.17, length = 0.18, delay = 0) {
  const level = Math.max(0.001, volume * preferences.cueVolume / 100);
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime + delay;
  oscillator.frequency.value = frequency;
  gain.gain.value = 0;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(level, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + length);
}

async function webCue(id) {
  if (id === 'flip') { playWebTick(); return; }
  if (!preferences.cueVolume || !(await webAudioReady()) || !preferences.cueVolume) return;
  switch (id) {
    case 'chime': beep(784, 0.35, 0.32); break;
    case 'finish_double':
      beep(659, 0.32, 0.3, 0.18);
      // Both finish sounds start on the same note.
    case 'finish_single': beep(523, 0.43, 0.29); break;
  }
}

function playCue(id) {
  if (!preferences.cueVolume) return;
  if (typeof bridge?.playCue === 'function') native('playCue', id, preferences.cueVolume / 100);
  else void webCue(id);
}

function finishCue() {
  if (preferences.finishSound !== 'off') playCue(preferences.finishSound === 'two-tone' ? 'finish_double' : 'finish_single');
}

function playWebTick() {
  if (!preferences.cueVolume) return;
  webTick ??= new Audio('media/flip_recorded.wav');
  webTick.currentTime = 0;
  webTick.volume = preferences.cueVolume / 100;
  webTick.play().catch(() => {});
}

function chime(date, voice = preferences.chime) {
  if (!preferences.cueVolume || voice === 'off') return;
  if (voice === 'voice' && 'speechSynthesis' in globalThis) {
    const speech = new SpeechSynthesisUtterance(`现在是 ${date.getHours()} 点整`);
    speech.lang = 'zh-CN';
    speech.volume = preferences.cueVolume / 100;
    speech.onerror = event => {
      if (event.error !== 'canceled' && event.error !== 'interrupted') playCue('chime');
    };
    speechSynthesis.speak(speech);
  } else playCue('chime');
}

function stopSound() {
  if (playing) native('stopAmbient');
  ambientRequest += 1;
  if (ambient) {
    ambient.pause();
    ambient.removeAttribute('src');
    ambient.load();
  }
  ambient = null;
  playing = '';
}

function playWebSound(id) {
  const player = new Audio(`media/${sounds[id][1]}.ogg`);
  player.loop = true;
  player.volume = preferences.audioVolume / 100;
  ambient = player;
  player.play().catch(() => {
    if (ambient !== player) return;
    stopSound();
    render();
    inform('此设备暂时无法播放这段环境音');
  });
}

function playSound(id) {
  const same = playing === id;
  stopSound();
  if (!same) {
    playing = id;
    if (typeof bridge?.playAmbient === 'function') {
      native('playAmbient', sounds[id][1], preferences.audioVolume / 100, ambientRequest);
    } else playWebSound(id);
  }
  render();
}

globalThis.nativeAudioResult = (request, started) => {
  if (!started && request === ambientRequest && playing && !ambient) playWebSound(playing);
};
globalThis.nativeCueFailed = id => { void webCue(id); };

function schedule() {
  const phase = session?.plan[session.index];
  const due = session?.runningSince != null && phase?.duration != null
    ? session.runningSince + phase.duration - session.elapsed : 0;
  if (due > Date.now()) native('scheduleReminder', due, phase.kind === 'rest' ? '休息时间结束' : '专注阶段完成');
  else native('cancelReminder');
}

function setSession(value, alert = false) {
  if (!value) return;
  const ended = value.endedAt !== null;
  if (ended) {
    pendingRecord = value;
    if (page === 'timer' || (page === 'menu' && section === 'focus')) {
      if (dialog.open) dialog.close();
      page = 'result';
    }
    session = null;
  } else session = value;
  if (alert) { finishCue(); native('pulse'); }
  save();
  schedule();
  render();
}

function applySession(action) {
  setSession(E.command(session, action, Date.now()));
}

function showEgg() {
  if (dialog.open) return;
  const photo = preferences.eggPhoto;
  const visual = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)
    ? `<img class="egg-photo" alt="彩蛋图片" src="${photo}">`
    : '<div class="egg-mark" aria-hidden="true">✦</div>';
  dialog.innerHTML = `${visual}<h2>${escapeHtml(preferences.eggText.trim() || defaults.eggText)}</h2><form method="dialog"><button>关闭</button></form>`;
  dialog.showModal();
}

function startSaver(seconds) {
  saverPreviousPage = page;
  saverUntil = Date.now() + seconds * 1000;
  page = 'clock';
  app.classList.add('screensaver');
  render();
}

function stopSaver() {
  if (!saverUntil) return;
  saverUntil = 0;
  page = saverPreviousPage;
  app.classList.remove('screensaver');
  render();
}

function tick() {
  const now = Date.now();
  const active = E.settle(session, now);
  if (active !== session) { setSession(active, true); return; }
  const date = new Date(now);
  displayClock(date);
  const wall = app.querySelector('[data-wall-time]');
  if (wall) wall.textContent = date.toLocaleTimeString('zh-CN', { hour12: false });
  const focus = app.querySelector('[data-focus-time]');
  if (session && focus) {
    const phase = session.plan[session.index];
    const elapsed = E.elapsedAt(session, now);
    const remaining = phase.duration === null ? elapsed : Math.ceil(Math.max(0, phase.duration - elapsed) / 1000) * 1000;
    const shown = page === 'timer' && timerDirection === 'up' ? elapsed : remaining;
    const time = duration(shown, true);
    if (focus.dataset.time !== time) {
      focus.dataset.time = time;
      if (page === 'timer') setClockDigits(focus, time.split(':'), true);
      else focus.textContent = time;
    }
    const progress = app.querySelector('[data-focus-progress]');
    const percentage = phase.duration === null ? 0 : Math.min(1, elapsed / phase.duration);
    if (progress) progress.value = percentage;
    const progressText = app.querySelector('[data-progress-text]');
    if (progressText) progressText.textContent = phase.duration === null ? '' : `${(percentage * 100).toFixed(1)}%`;
    const elapsedDisplay = app.querySelector('[data-elapsed]');
    if (elapsedDisplay) elapsedDisplay.textContent = duration(elapsed, true);
  }
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const day = E.dayKey(date);
  const minuteKey = `${day} ${time}`;
  const secondKey = `${minuteKey}:${date.getSeconds()}`;
  const clockPreview = page === 'menu' && section === 'faces';
  const face = clockPreview ? previewFace ?? activeFace() : activeFace();
  if (!document.hidden && (page === 'clock' || clockPreview) && preferences.ticks) {
    const bySecond = hasSeconds(face);
    if (bySecond ? lastClockSecond && lastClockSecond !== secondKey : lastClockMinute && lastClockMinute !== minuteKey) playCue('flip');
  }
  lastClockMinute = minuteKey;
  lastClockSecond = secondKey;
  if (page === 'clock' && date.getMinutes() === 0 && date.getSeconds() < 2 && lastChime !== minuteKey) {
    lastChime = minuteKey;
    chime(date);
  }
  if (page === 'clock' && preferences.egg && !dialog.open) {
    const current = `${day}T${time}`;
    const due = preferences.eggDateTime || `${day}T${preferences.eggTime}`;
    if (due === current && preferences.eggLastShown !== current) {
      preferences.eggLastShown = current;
      save();
      showEgg();
    }
  }
  if (saverUntil && now >= saverUntil) { lastActivity = now; stopSaver(); }
  if (!saverUntil && preferences.saver && page === 'clock' && now - lastActivity >= preferences.idleMinutes * E.MINUTE) {
    lastActivity = now;
    startSaver(preferences.saverSeconds);
  }
}

function eventTime(value) { return new Date(value).toLocaleTimeString('zh-CN', { hour12: false }); }

function recordTimeline(item) {
  return `<div class="timeline-header"><span>时间轴</span><span>事件</span></div><ul class="detail-list timeline-events">${item.events.map(event => `<li><time>${eventTime(event.at)}</time><span>${escapeHtml(event.name)}</span></li>`).join('')}</ul>`;
}

function resultMarkup() {
  const item = pendingRecord;
  return `<div class="menu-backdrop" aria-hidden="true">${clockMarkup('split', 'background-clock')}</div><main class="result-screen">
    <header class="timer-bar"><span>• ${E.modes[item.mode]}</span><span>专注结束</span></header>
    <div class="result-columns">
      <section class="panel result-summary">
        <div class="session-total">${duration(E.total(item), E.total(item) >= 3_600_000)}</div>
        <p>${escapeHtml(item.label || '无')}</p>
        <p class="quiet-text">${eventTime(item.startedAt)} – ${eventTime(item.endedAt)}</p>
        <div class="result-actions"><button class="primary" data-action="save-result">保存记录</button>
          <button class="quiet" data-action="discard-result">关闭</button></div>
      </section>
      <section class="panel">${recordTimeline(item)}</section>
    </div>
  </main>`;
}

function openRecord(id) {
  const item = records.find(record => record.id === id);
  if (!item) return;
  dialog.innerHTML = `<h2>${escapeHtml(item.label || '无标签')}</h2>
    <p class="quiet-text">${item.day} · ${E.modes[item.mode]}</p>
    <label class="field">修改标签 <input name="new-label" value="${escapeHtml(item.label)}" maxlength="40"></label>
    <p class="quiet-text">开始 ${eventTime(item.startedAt)} · 结束 ${eventTime(item.endedAt)}</p>
    <p>专注 ${readable(E.total(item))} · 休息 ${readable(E.total(item, 'rest'))}</p>
    <h3>分段</h3><ul class="detail-list">${item.results.map(phase =>
      `<li>${escapeHtml(phase.name)}<span>${duration(phase.actual, true)} / ${phase.duration === null ? '不限时' : duration(phase.duration, true)}</span></li>`).join('')}</ul>
    ${recordTimeline(item)}
    <form method="dialog" class="actions"><button>关闭</button><button class="primary" value="rename">保存标签</button><button value="delete">删除记录</button></form>`;
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'delete') records = records.filter(record => record.id !== id);
    else if (dialog.returnValue === 'rename') {
      const name = dialog.querySelector('[name="new-label"]').value.trim();
      if (!name) return;
      records = records.map(record => record.id === id ? { ...record, label: name } : record);
    } else return;
    save();
    render();
  }, { once: true });
  dialog.returnValue = '';
  dialog.showModal();
}

function changePage(destination, nextSection) {
  page = destination;
  if (nextSection && nextSection !== section) {
    if (nextSection === 'faces' && section !== 'background') previewFace = undefined;
    if (nextSection === 'background') {
      wallpaperTarget = {face: previewFace ?? activeFace(), landscape: wide.matches};
      backgroundPreview = ''; pendingWallpaper = ''; editingMaterials = false;
    } else wallpaperTarget = undefined;
    if (nextSection === 'saver') saverParent = section === 'tools' ? 'tools' : 'faces';
    section = nextSection;
    if (navigation.some(([id]) => id === section)) lastPanel = section;
    window.scrollTo(0, 0);
  }
  render();
}

function stepItem(catalog, current, amount) {
  const items = Object.keys(catalog);
  return items[Math.min(items.length - 1, Math.max(0, items.indexOf(current) + amount))];
}

let gesture;
let skipGalleryClickUntil = 0;
app.addEventListener('pointerdown', event => {
  lastActivity = Date.now();
  if (saverUntil) { event.preventDefault(); stopSaver(); }
  const gallery = event.target.closest('[data-gallery]');
  if (gallery && !event.target.closest('.gallery-dots, .face-preview-footer, .audio-play')) {
    gesture = { owner: gallery.dataset.gallery, id: event.pointerId, x: event.clientX, y: event.clientY };
  }
});

app.addEventListener('pointercancel', () => { gesture = undefined; });
app.addEventListener('pointerup', event => {
  if (gesture?.id !== event.pointerId) return;
  const { owner, x, y } = gesture;
  gesture = undefined;
  const delta = event.clientY - y;
  if (Math.abs(delta) < 36 || Math.abs(delta) < Math.abs(event.clientX - x)) return;
  skipGalleryClickUntil = performance.now() + 180;
  const step = delta < 0 ? 1 : -1;
  if (owner === 'faces') previewFace = stepItem(faces, previewFace ?? activeFace(), step);
  if (owner === 'widgets') widgetStyle = stepItem(widgetCatalog(), widgetStyle, step);
  if (owner === 'sounds') soundScene = stepItem(sounds, soundScene, step);
  render();
});

app.addEventListener('click', event => {
  if (event.target.closest('[data-gallery]') && performance.now() < skipGalleryClickUntil) return;
  const button = event.target.closest('button');
  if (!button) return;
  lastActivity = Date.now();
  const item = button.dataset;
  if (item.section) { changePage('menu', item.section); return; }
  if (item.tabStep) {
    const current = navigation.findIndex(([id]) => id === lastPanel);
    const next = Math.min(navigation.length - 1, Math.max(0, current + Number(item.tabStep)));
    changePage('menu', navigation[next][0]); return;
  }
  if (item.info) { showInfo(item.info); return; }
  if (item.timerDirection) { timerDirection = item.timerDirection; render(); return; }
  if (item.widgetSelect) { widgetStyle = item.widgetSelect; render(); return; }
  if (item.backgroundSelect) {
    backgroundPreview = item.backgroundSelect;
    pendingWallpaper = '';
    render(); return;
  }
  if (item.faceSelect || item.faceStep) {
    const ids = Object.keys(faces);
    const index = (ids.indexOf(previewFace ?? activeFace()) + Number(item.faceStep) + ids.length) % ids.length;
    previewFace = item.faceSelect || ids[index];
    render(); return;
  }
  if (item.mode) {
    config.mode = item.mode;
    if (config.mode === 'pomodoro') config.unlimited = false;
    save(); render(); return;
  }
  if (item.duration !== undefined) {
    config.unlimited = item.duration === '0';
    if (!config.unlimited) config.duration = Number(item.duration);
    save(); render(); return;
  }
  if (item.range) { range = item.range; render(); return; }
  if (item.shift) {
    const offset = Number(item.shift);
    rangeAnchor = range === 'month' ? new Date(rangeAnchor.getFullYear(), rangeAnchor.getMonth() + offset, 1)
      : atDayOffset(rangeAnchor, offset * (range === 'week' ? 7 : 1));
    render(); return;
  }
  if (item.record) { openRecord(item.record); return; }
  if (item.soundSelect) { soundScene = item.soundSelect; render(); return; }
  if (item.sound) { playSound(item.sound); return; }
  if (item.removeSegment !== undefined) {
    config.segments.splice(Number(item.removeSegment), 1);
    save(); render(); return;
  }
  switch (item.action) {
    case 'clock': audioReady(); changePage('clock'); break;
    case 'menu': changePage('menu'); break;
    case 'open-functions': changePage('menu', lastPanel); break;
    case 'enter-study':
      if (!session && !pendingRecord) {
        if (!labels.includes('自习')) labels.push('自习');
        config.label = '自习';
        save();
      }
      changePage('menu', 'focus'); break;
    case 'apply-face':
      preferences[wide.matches ? 'faceLandscape' : 'face'] = previewFace ?? activeFace();
      save(); audioReady(); changePage('clock'); break;
    case 'toggle-hour-format':
      preferences.use24 = !preferences.use24;
      save(); render(); clockFeedback(preferences.use24 ? '㉔' : '⑫', preferences.use24 ? '设置为24小时制' : '设置为12小时制'); break;
    case 'open-chime': openChime(); break;
    case 'edit-clock-note': editClockNote(); break;
    case 'back-material':
      backgroundPreview = ''; pendingWallpaper = ''; render(); break;
    case 'edit-material': editingMaterials = !editingMaterials; render(); break;
    case 'remove-wallpaper':
      if (saveWallpaper(wallpaperTargetProfile().id === 'custom' ? 'ink' : wallpaperTargetProfile().id)) {
        editingMaterials = false; render();
      }
      break;
    case 'apply-background':
      if (backgroundPreview) {
        if (saveWallpaper(backgroundPreview, pendingWallpaper || wallpaperTargetProfile().photo)) {
          backgroundPreview = ''; pendingWallpaper = ''; render();
        }
      }
      break;
    case 'timer-menu': changePage('menu', 'focus'); break;
    case 'show-timer': if (session) changePage('timer'); break;
    case 'show-result': if (pendingRecord) changePage('result'); break;
    case 'choose-label': chooseLabel(); break;
    case 'save-result':
    case 'discard-result':
      if (item.action === 'save-result' && pendingRecord && !records.some(record => record.id === pendingRecord.id)) {
        records = [pendingRecord, ...records];
        inform('专注记录已保存');
      }
      pendingRecord = null;
      save(); changePage('menu', 'focus'); break;
    case 'toggle-seconds': preferences.seconds = !preferences.seconds; save(); render(); break;
    case 'toggle-ticks':
      preferences.ticks = !preferences.ticks;
      if (preferences.ticks) playCue('flip');
      save(); render(); clockFeedback(preferences.ticks ? '◖))' : '◖×', `翻页音效：${preferences.ticks ? '开' : '关'}`); break;
    case 'pause':
    case 'skip': applySession(item.action); break;
    case 'resume-session': applySession('pause'); break;
    case 'stop': applySession('stop'); break;
    case 'add-segment': config.segments.push({ name: '', minutes: 25 }); save(); render(); break;
    case 'preview-egg': showEgg(); break;
    case 'confirm-egg': preferences.egg = true; eggSettingsOpen = false; save(); render(); break;
    case 'cancel-egg': preferences.egg = false; preferences.eggDateTime = ''; eggSettingsOpen = false; save(); render(); break;
    case 'clear-egg-photo': preferences.eggPhoto = ''; save(); render(); break;
    case 'preview-chime': chime(new Date()); break;
    case 'preview-flip': playCue('flip'); break;
    case 'preview-finish': finishCue(); break;
    case 'stop-sound': stopSound(); render(); break;
    case 'preview-saver': startSaver(preferences.saverSeconds); break;
    case 'widget-preview': openWidget(); break;
    case 'toggle-float':
      if (native('floatingClockVisible')) native('hideFloatingClock');
      else native('showFloatingClock');
      break;
    case 'minimize-clock': native('minimizeClock'); break;
    case 'show-float': native('showFloatingClock'); break;
    case 'hide-float': native('hideFloatingClock'); break;
  }
});

app.addEventListener('toggle', event => {
  if (event.target.matches('.egg-settings') && event.target.isConnected) eggSettingsOpen = event.target.open;
}, true);

app.addEventListener('input', event => {
  const input = event.target;
  if (input.name === 'duration') {
    config.duration = Number(input.value);
    config.unlimited = false;
    document.querySelector('#duration-value').textContent = config.duration;
    app.querySelectorAll('[data-duration]').forEach(button => button.setAttribute('aria-pressed', button.dataset.duration === input.value));
  } else if (input.name === 'rest' || input.name === 'rounds') config[input.name] = Number(input.value);
  else if (input.dataset.segment !== undefined) {
    const segment = config.segments[Number(input.dataset.segment)];
    segment[input.dataset.field] = input.type === 'number' ? Number(input.value) : input.value;
  } else if (input.dataset.pref === 'audioVolume') {
    preferences.audioVolume = Number(input.value);
    if (ambient) ambient.volume = preferences.audioVolume / 100;
    native('setAmbientVolume', preferences.audioVolume / 100);
  } else if (input.dataset.pref === 'cueVolume') {
    preferences.cueVolume = Number(input.value);
  }
});

app.addEventListener('change', async event => {
  const input = event.target;
  const name = input.dataset.pref;
  if (input.id === 'record-mode') { recordMode = input.value; render(); return; }
  if (input.id === 'photo' || input.id === 'egg-photo') {
    const file = input.files?.[0];
    if (!file) return;
    const materialTarget = wallpaperTarget;
    const photoTarget = {face: activeFace(), landscape: wide.matches};
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const encoded = canvas.toDataURL('image/jpeg', 0.82);
      if (input.id === 'egg-photo') {
        preferences.eggPhoto = encoded;
        inform('已加入彩蛋图片');
      } else {
        if (materialTarget) {
          if (wallpaperTarget !== materialTarget) return;
          pendingWallpaper = encoded;
          backgroundPreview = 'custom';
          render();
          return;
        }
        if (saveWallpaper('custom', encoded, photoTarget)) { inform('已设为全屏背景'); render(); }
        return;
      }
      save(); render();
    } catch { inform('无法读取这张照片'); }
    return;
  }
  if (name) {
    if (name === 'background') {
      saveWallpaper(input.value, wallpaperProfile().photo);
      render();
      return;
    }
    if (input.type === 'checkbox') preferences[name] = input.checked;
    else if (input.type === 'number') {
      preferences[name] = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value)));
    } else preferences[name] = input.type === 'range' ? Number(input.value) : input.value;
    if (name === 'ticks' && input.checked) audioReady();
    if (name === 'orientation' && native('setOrientation', input.value) === undefined && !bridge) {
      inform('网页预览可通过旋转设备切换方向');
    }
    save();
    render();
  } else save();
});

app.addEventListener('submit', event => {
  if (event.target.id !== 'focus-form') return;
  event.preventDefault();
  audioReady();
  native('requestNotifications');
  const now = Date.now();
  const id = globalThis.crypto?.randomUUID?.() || `${now}-${Math.random().toString(36).slice(2)}`;
  page = 'timer';
  setSession(E.start(config, now, id));
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && session?.mode === 'strict' && session.runningSince !== null) applySession('pause');
  else if (!document.hidden) tick();
});
wide.addEventListener('change', () => { if (!pictureInPicture) previewFace = undefined; render(); });
globalThis.clockPictureInPicture = enabled => {
  if (enabled && !pictureInPicture) {
    pictureInPicture = {page, section, face: activeFace(), landscape: wide.matches};
    if (dialog.open) dialog.close();
    page = 'clock';
  } else if (!enabled && pictureInPicture) {
    ({page, section} = pictureInPicture);
    pictureInPicture = undefined;
  } else return;
  render();
};
globalThis.clockReturn = () => {
  if (!startup.hidden) { dismissStartup(); return true; }
  if (dialog.open) { dialog.close(); return true; }
  if (page === 'clock') return false;
  if (page === 'timer' || page === 'result') changePage('menu', 'focus');
  else if (section === 'log') changePage('menu', 'records');
  else if (section === 'saver') changePage('menu', saverParent);
  else if (section === 'background') {
    if (backgroundPreview) { backgroundPreview = ''; pendingWallpaper = ''; render(); }
    else changePage('menu', 'faces');
  }
  else if (section === 'tools') changePage('menu', 'settings');
  else changePage('clock');
  return true;
};
globalThis.openFocusFromReminder = () => {
  dismissStartup();
  tick();
  if (pendingRecord) changePage('result', 'focus');
  else changePage('menu', session ? 'focus' : 'records');
};
globalThis.audioRouteLost = () => {
  stopSound();
  if ('speechSynthesis' in globalThis) speechSynthesis.cancel();
  if (page === 'menu' && section === 'sounds') render();
};
native('setOrientation', preferences.orientation);
render();
schedule();
setInterval(tick, 200);
