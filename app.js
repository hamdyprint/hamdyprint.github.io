/* ================= app ================= */
const APP_VERSION = 92;
const $ = (id) => document.getElementById(id);

const state = {
  items: [],
  folders: [],
  folderId: null,
  kind: 'photo',
  tab: 'lib',
  locked: true,
  theme: 'light'
};

/* ---------- update notice only ----------
   This used to clear the caches and reload the page by itself. On a phone whose
   browser still served the old file from its own cache, that became an endless
   reload loop, which is what a "this page keeps crashing" error actually is.
   It now changes nothing by itself: it only says that a newer copy exists, and
   a normal close and reopen picks it up. */
let lastUpdateCheck = 0, updateNote = '';
async function checkForUpdate(){
  if (window.__importing) return;
  if (Date.now() - lastUpdateCheck < 600000) return;
  lastUpdateCheck = Date.now();
  try {
    const r = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const live = Number(j && j.v);
    if (!live || live <= APP_VERSION) return;
    updateNote = 'فيه نسخة أحدث (' + live + '). اقفل التطبيق من تحت وافتحه تاني وهيظهر لوحده.';
    try { await renderAbout(); } catch (e) {}
  } catch (e) {}
}

/* anything that breaks shows up on screen, in Arabic, instead of dying silently */
function showProblem(what){
  try {
    const el = $('importLine');
    if (!el) return;
    const t = new Date();
    const hh = ('0' + t.getHours()).slice(-2), mm = ('0' + t.getMinutes()).slice(-2);
    el.textContent = 'حصلت مشكلة (' + hh + ':' + mm + '): ' + what + ' — لو اتكررت قوللي.';
  } catch (e) {}
}
window.addEventListener('error', (e) => {
  try { showProblem((e && e.message) ? e.message : 'خطأ غير معروف'); } catch (err) {}
});
window.addEventListener('unhandledrejection', (e) => {
  try {
    const r = e && e.reason;
    showProblem(r && (r.message || r) ? String(r.message || r) : 'عملية اتقطعت');
  } catch (err) {}
});

/* ---------- password helpers ---------- */
async function sha(text){
  const buf = new TextEncoder().encode('albumna::' + text);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- theme ---------- */
function applyTheme(t){
  state.theme = (t === 'dark') ? 'dark' : 'light';
  document.body.classList.toggle('theme-dark', state.theme === 'dark');
  document.body.classList.toggle('theme-light', state.theme === 'light');
  const b = document.getElementById('themeBtn');
  if (b) b.textContent = 'الشكل: ' + (state.theme === 'dark' ? 'غامق' : 'فاتح');
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', state.theme === 'dark' ? '#14100f' : '#faf5ee');
}

/* ---------- toast-ish error ---------- */
function setErr(id, msg){ const el = $(id); if (el) el.textContent = msg || ''; }

/* ---------- lock screen ---------- */
async function initLock(){
  applyTheme(await metaGet('theme', 'light'));
  const passHash = await metaGet('passHash', null);
  const wordHash = await metaGet('wordHash', null);
  $('lockScreen').classList.remove('hidden');
  $('appScreen').classList.add('hidden');
  if (!passHash) {
    $('setupBox').classList.remove('hidden');
    $('loginBox').classList.add('hidden');
    $('resetBox').classList.add('hidden');
  } else {
    $('loginBox').classList.remove('hidden');
    $('setupBox').classList.add('hidden');
    $('resetBox').classList.add('hidden');
    setTimeout(() => $('passInput').focus(), 200);
  }
  window.__hasWord = !!wordHash;
}

async function doSetup(){
  const p1 = $('newPass1').value.trim();
  const p2 = $('newPass2').value.trim();
  const w = $('recoveryWord').value.trim();
  setErr('setupErr', '');
  if (p1.length < 4) return setErr('setupErr', 'الباسورد لازم ٤ حروف على الأقل.');
  if (p1 !== p2) return setErr('setupErr', 'الباسوردين مش زي بعض.');
  if (w.length < 3) return setErr('setupErr', 'اكتب كلمة استعادة (٣ حروف على الأقل).');
  await metaSet('passHash', await sha(p1));
  await metaSet('wordHash', await sha('w:' + w));
  await metaSet('createdAt', Date.now());
  await unlockApp();
}

async function doUnlock(){
  const p = $('passInput').value;
  const hash = await metaGet('passHash', null);
  if (await sha(p) === hash) {
    $('passInput').value = '';
    setErr('loginErr', '');
    await unlockApp();
  } else {
    setErr('loginErr', 'الباسورد غلط.');
    $('passInput').value = '';
  }
}

async function doReset(){
  setErr('resetErr', '');
  const w = $('resetWord').value.trim();
  const p = $('resetPass1').value.trim();
  const wordHash = await metaGet('wordHash', null);
  if (!wordHash) return setErr('resetErr', 'مفيش كلمة استعادة محفوظة.');
  if (await sha('w:' + w) !== wordHash) return setErr('resetErr', 'كلمة الاستعادة غلط.');
  if (p.length < 4) return setErr('resetErr', 'الباسورد الجديد لازم ٤ حروف على الأقل.');
  await metaSet('passHash', await sha(p));
  $('resetWord').value = ''; $('resetPass1').value = '';
  await unlockApp();
}

async function unlockApp(){
  state.locked = false;
  $('lockScreen').classList.add('hidden');
  $('appScreen').classList.remove('hidden');
  if (navigator.storage && navigator.storage.persist) {
    try { await navigator.storage.persist(); } catch (e) {}
  }
  try { applyTheme(await metaGet('theme', 'light')); } catch (e) {}
  try { await applyBackground(); } catch (e) {}
  try { await loadData(); } catch (e) { showProblem('البيانات مش اتقرت'); }
  try { renderAll(); } catch (e) { showProblem('الشاشة مش اترسمت'); }
  setTimeout(reportInterruptedImport, 1200);
  setTimeout(reportLostPicker, 1600);
  setTimeout(() => { try { checkForUpdate(); } catch (e) {} }, 3000);
  setTimeout(() => { try { kickQueue(); } catch (e) {} }, 2500);
  setTimeout(() => { try { buildDisplaysInBackground(); } catch (e) {} }, 6000);
  window.addEventListener('scroll', scheduleGridPaint, { passive: true });
  window.addEventListener('resize', () => { if (vgrid) { layoutGrid(); paintGrid(); } });
  try { await renderAbout(); } catch (e) {}
  setTimeout(maybeAutoBackup, 900);
}

function lockApp(){
  state.locked = true;
  $('reelsView').classList.add('hidden');
  const dv = $('dupView'); if (dv) dv.classList.add('hidden');
  closeSheet(); closeModal();
  $('passInput').value = '';
  initLock();
}

/* auto-lock after 5 minutes in the background */
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); }
  else if (!state.locked && hiddenAt && Date.now() - hiddenAt > 5 * 60 * 1000) { lockApp(); }
  else if (!document.hidden) { checkForUpdate(); }
});

/* ---------- data ---------- */
async function loadData(){
  const rows = await dbAll('items');
  const items = (rows || []).filter(it => it && it.id && it.kind);
  for (const it of items) {
    it.broken = !it.blob || (it.blob.size || 0) === 0;
  }
  items.sort((a, b) => (b.takenAt || 0) - (a.takenAt || 0));
  state.items = items;
  try { state.folders = (await dbAll('albums')).filter(f => f && f.createdAt).sort((a, b) => a.createdAt - b.createdAt); }
  catch (e) { state.folders = []; }
  if (state.folderId && !state.folders.some(f => f.id === state.folderId)) state.folderId = null;
  try { kickQueue(); } catch (e) {}
}

/* the gallery shows everything unless he has opened one of his own folders */
function listForView(){
  const list = itemsOfKind(state.kind);
  return state.folderId ? list.filter(i => i.folderId === state.folderId) : list;
}

function itemsOfKind(kind){
  return state.items.filter(i => i.kind === kind);
}

/* ---------- render ---------- */
function renderAll(){
  renderTimeline();
  renderDupChip();
  renderStorage();
  renderBackupLine();
  renderBackupChip();
  renderTabs();
}

function renderTabs(){
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  $('libView').classList.toggle('hidden', state.tab !== 'lib');
  $('backupView').classList.toggle('hidden', state.tab !== 'backup');
  $('settingsView').classList.toggle('hidden', state.tab !== 'settings');
  $('kindSeg').classList.toggle('hidden', state.tab !== 'lib');
  $('kindSeg').dataset.i = state.kind === 'video' ? '1' : '0';
}

function countLabel(n, kind){
  const one = kind === 'photo' ? 'صورة واحدة' : 'فيديو واحد';
  const two = kind === 'photo' ? 'صورتين' : 'فيديوهين';
  const few = kind === 'photo' ? 'صور' : 'فيديوهات';
  const many = kind === 'photo' ? 'صورة' : 'فيديو';
  if (n === 0) return '';
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return n + ' ' + few;
  return n + ' ' + many;
}

function itemLabel(n){
  if (n === 0) return 'فاضي';
  if (n === 1) return 'عنصر واحد';
  if (n === 2) return 'عنصرين';
  if (n <= 10) return n + ' عناصر';
  return n + ' عنصر';
}

/* ---------- the grid: only the cells on screen exist ----------
   A thousand photos must open as fast as sixty, so the page never builds a
   thousand cells. It keeps a small pool and fills the ones in view. */
let vgrid = null, vgridRaf = 0;

function renderTimeline(){
  const wrap = $('timeline');
  const list = listForView();
  renderFolders();
  wrap.innerHTML = '';
  $('emptyState').classList.toggle('hidden', list.length > 0);
  $('importPhotoBtn').classList.toggle('hidden', state.kind !== 'photo');
  $('importVideoBtn').classList.toggle('hidden', state.kind !== 'video');
  const photos = itemsOfKind('photo').length, videos = itemsOfKind('video').length;
  const line = $('countLine');
  line.textContent = state.folderId
    ? itemLabel(list.length)
    : [countLabel(photos, 'photo'), countLabel(videos, 'video')].filter(Boolean).join(' · ');
  line.classList.toggle('hidden', list.length === 0);
  if (!list.length) { vgrid = null; return; }
  const host = document.createElement('div');
  host.className = 'vgrid-host';
  wrap.appendChild(host);
  vgrid = { list, host, cells: new Map(), cols: 3, cellW: 0, cellH: 0, gap: 3 };
  layoutGrid();
  paintGrid();
}

function layoutGrid(){
  if (!vgrid) return;
  /* the host must take its final width before anything is measured: the photos
     are exactly the size they were before, edge to edge */
  vgrid.host.style.position = 'relative';
  vgrid.host.style.margin = '0 -20px';
  const w = vgrid.host.getBoundingClientRect().width || window.innerWidth;
  vgrid.cellW = Math.max(60, (w - vgrid.gap * (vgrid.cols - 1)) / vgrid.cols);
  vgrid.cellH = vgrid.cellW;
  const rows = Math.ceil(vgrid.list.length / vgrid.cols);
  vgrid.host.style.height = Math.max(0, rows * vgrid.cellH + (rows - 1) * vgrid.gap) + 'px';
  for (const [i, cell] of vgrid.cells) placeCell(cell, i);
}

function placeCell(cell, i){
  const col = i % vgrid.cols, row = Math.floor(i / vgrid.cols);
  cell.style.position = 'absolute';
  cell.style.top = (row * (vgrid.cellH + vgrid.gap)) + 'px';
  cell.style.right = (col * (vgrid.cellW + vgrid.gap)) + 'px';
  cell.style.width = vgrid.cellW + 'px';
  cell.style.height = vgrid.cellH + 'px';
}

function paintGrid(){
  if (!vgrid) return;
  const top = vgrid.host.getBoundingClientRect().top + window.scrollY;
  const vh = window.innerHeight;
  const y0 = Math.max(0, window.scrollY - top);
  const y1 = window.scrollY + vh - top;
  const rowH = vgrid.cellH + vgrid.gap;
  const firstRow = Math.max(0, Math.floor(y0 / rowH) - 2);
  const lastRow = Math.ceil(y1 / rowH) + 2;
  const from = firstRow * vgrid.cols;
  const to = Math.min(vgrid.list.length - 1, lastRow * vgrid.cols + vgrid.cols - 1);

  for (const [i, cell] of vgrid.cells) {
    if (i < from || i > to) { releaseCell(cell); vgrid.cells.delete(i); cell.remove(); }
  }
  for (let i = from; i <= to; i++) {
    let cell = vgrid.cells.get(i);
    if (!cell) {
      cell = makeCell(vgrid.list[i], vgrid.list);
      placeCell(cell, i);
      vgrid.host.appendChild(cell);
      vgrid.cells.set(i, cell);
    }
  }
}

function releaseCell(cell){
  const img = cell.querySelector('img');
  if (img) {
    const src = img.getAttribute('src');
    if (src && src.indexOf('blob:') === 0) URL.revokeObjectURL(src);
    img.removeAttribute('src');
  }
}

function scheduleGridPaint(){
  if (!vgrid || vgridRaf) return;
  vgridRaf = requestAnimationFrame(() => { vgridRaf = 0; paintGrid(); });
}

function makeCell(it, list){
  try {
    return buildCell(it, list);
  } catch (e) {
    const empty = document.createElement('div');
    empty.className = 'cell';
    return empty;
  }
}

function buildCell(it, list){
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.dataset.id = it.id;
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  if (it.thumb) {
    img.src = URL.createObjectURL(it.thumb);
  } else if (it.kind === 'video' && it.poster) {
    img.src = URL.createObjectURL(it.poster);
  } else if (it.kind === 'photo' && it.blob) {
    img.src = URL.createObjectURL(it.blob);
    img.onerror = () => { img.removeAttribute('src'); img.style.background = 'linear-gradient(135deg,#4a2b3a,#2a1620)'; };
  } else {
    img.style.background = 'linear-gradient(135deg,#4a2b3a,#2a1620)';
  }
  cell.appendChild(img);
  if (it.kind === 'video') {
    const vb = document.createElement('div');
    vb.className = 'vbadge';
    vb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8.4 5.6l10 6.4-10 6.4z"/></svg>';
    cell.appendChild(vb);
  }
  let pressTimer = null, pressed = false;
  const stopPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
  cell.addEventListener('pointerdown', () => {
    pressed = false;
    pressTimer = setTimeout(() => {
      pressTimer = null; pressed = true;
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
      openDeleteModal(it);
    }, 600);
  });
  ['pointerup', 'pointercancel', 'pointermove', 'pointerleave'].forEach(ev => cell.addEventListener(ev, stopPress));
  cell.onclick = () => {
    if (pressed) { pressed = false; return; }
    openReels(list || state.items.filter(x => x.kind === it.kind), it.id);
  };
  return cell;
}

/* ---------- about: which build he is on, and how the last import went ---------- */
async function renderAbout(){
  const v = $('appVersionLine');
  if (v) v.textContent = 'الإصدار ' + APP_VERSION;
  let last = null;
  try { last = await metaGet('lastImport', null); } catch (e) {}
  let text;
  if (!last || !last.total) {
    text = 'لسه محصلش إضافة من آخر مرة فتحت التطبيق.';
  } else {
    const word = last.kind === 'video' ? 'فيديو' : 'صورة';
    const failed = (last.quota || 0) + (last.image || 0) + (last.other || 0);
    const when = new Date(last.at || Date.now());
    const hh = when.getHours(), mm = ('0' + when.getMinutes()).slice(-2);
    text = 'آخر محاولة (' + hh + ':' + mm + '): ' + last.total + ' ' + word + '، اتضاف ' + (last.ok || 0) +
      (failed ? '، وفشل ' + failed + ' (مساحة ' + (last.quota || 0) + ' · قراءة ' + (last.image || 0) + ' · غيرها ' + (last.other || 0) + ')' : ' كله تمام') + '.';
  }
  const a = $('lastImportLine');
  if (a) a.textContent = text + (updateNote ? ' ' + updateNote : '');
  const b = $('importLine');
  if (b) b.textContent = (last && last.total) ? text : '';
}

/* ---------- storage ---------- */
async function renderStorage(){
  let line = '—', pct = 0, hint = '';
  try {
    const est = await navigator.storage.estimate();
    const used = est.usage || 0, quota = est.quota || 0;
    pct = quota ? Math.min(100, Math.round(used / quota * 100)) : 0;
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    line = 'مستخدم ' + bytesLabel(used) + ' من حوالي ' + bytesLabel(quota) + ' (' + pct + '٪).';
    hint = persisted
      ? 'المتصفح وعد إنه مايمسحش البيانات لوحده. بس مسح التطبيق أو مسح بيانات الموقع بيمسح كل حاجة.'
      : 'المتصفح لسه ماوعدش بحفظ دائم للبيانات. خلي النسخة الاحتياطية محدثة.';
    if (pct >= 85) {
      hint = 'المساحة قربت تخلص (' + pct + '٪). اعمل نسخة احتياطية دلوقتي، وامسح شوية فيديوهات كبيرة لو محتاج مساحة.';
    }
  } catch (e) {
    line = 'مش قادر أقرا المساحة على المتصفح ده.';
  }
  if ($('storageLine')) $('storageLine').textContent = line;
  await renderAbout();
  if ($('storageHint')) $('storageHint').textContent = hint;
  if ($('storageMeter')) $('storageMeter').style.width = pct + '%';
  const banner = $('storageBanner');
  if (pct >= 70) {
    banner.textContent = pct >= 85
      ? 'المساحة قربت تخلص (' + pct + '٪). اعمل نسخة احتياطية وامسح فيديوهات كبيرة.'
      : 'المساحة بتتقل (' + pct + '٪). خلي النسخة الاحتياطية محدثة.';
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

/* ---------- import ---------- */
function showProgress(label){
  $('progressLabel').textContent = label;
  $('progressBar').style.width = '0%';
  $('progressSub').textContent = '';
  $('progress').classList.remove('hidden');
}
function updateProgress(done, total, sub){
  $('progressBar').style.width = Math.round(done / Math.max(1, total) * 100) + '%';
  $('progressSub').textContent = sub || (done + ' من ' + total);
}
function hideProgress(){ $('progress').classList.add('hidden'); }

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

/* how much room the phone has left for us, in bytes (null when the browser won't say) */
async function storageRoom(){
  try {
    const est = await navigator.storage.estimate();
    const quota = est.quota || 0, usage = est.usage || 0;
    return { quota, usage, left: quota ? Math.max(0, quota - usage) : null };
  } catch (e) { return null; }
}

function importNotes(word, reasons, room){
  const notes = [];
  if (reasons.quota) {
    const nums = (room && room.quota)
      ? ' المستعمل ' + bytesLabel(room.usage) + ' من ' + bytesLabel(room.quota) + '، والفاضي ' + bytesLabel(room.left) + '.'
      : '';
    notes.push(reasons.quota + ' ' + word + ' مش اتخزنوا لأن مساحة التطبيق على التليفون خلصت.' + nums +
      ' اعمل نسخة احتياطية من تبويب النسخة الاحتياطية، وبعدين امسح شوية صور أو فيديوهات كبيرة من الألبوم وجرب تاني.');
  }
  if (reasons.image) notes.push(reasons.image + ' ' + word + ' التليفون مش عارف يقراهم (صيغة غريبة أو الملف تالف). جرب تفتحهم في تطبيق الصور وتصدّرهم JPEG، أو ضيفهم واحد واحد.');
  if (reasons.other) notes.push(reasons.other + ' ' + word + ' حصل فيهم خطأ ومتحفظوش. جرب تاني، ولو كرر قولي.');
  return notes;
}

/* one loop for photos and videos: one file at a time, a breath between them,
   a note of where we got to in case the phone closes the app mid-way */
async function runImport(kind, list, doOne, extraNotes){
  const word = kind === 'video' ? 'فيديو' : 'صورة';
  window.__importing = true;
  showProgress(kind === 'video' ? 'بضيف الفيديوهات...' : 'بضيف الصور...');
  /* the little bookmark is never allowed to break an import */
  const mark = async (v) => { try { await metaSet('importState', v); } catch (e) {} };
  await mark({ kind: kind, total: list.length, done: 0, ok: 0, at: Date.now() });
  let ok = 0;
  const reasons = { quota: 0, image: 0, other: 0 };
  for (let i = 0; i < list.length; i++) {
    try { await doOne(list[i]); ok++; }
    catch (e) { reasons[importErrorKind(e)] = (reasons[importErrorKind(e)] || 0) + 1; }
    await mark({ kind: kind, total: list.length, done: i + 1, ok: ok, at: Date.now() });
    const bad = reasons.quota + reasons.image + reasons.other;
    updateProgress(i + 1, list.length, (i + 1) + ' من ' + list.length + ' · اتضاف ' + ok + (bad ? ' · فشل ' + bad : ''));
    /* a real pause every few files, so sixty in one go cannot starve the phone */
    const pause = ((i + 1) % 20 === 0) ? 500 : (((i + 1) % 5 === 0) ? 150 : 0);
    await new Promise(r => setTimeout(r, pause));
  }
  await mark(null);
  window.__importing = false;
  hideProgress();
  try { await loadData(); renderAll(); } catch (e) {}
  if (ok) toast('تم ضيف ' + ok + ' ' + word + '.');
  try { await renderAbout(); } catch (e) {}
  try {
    await metaSet('lastImport', { at: Date.now(), kind: kind, total: list.length, ok: ok, quota: reasons.quota, image: reasons.image, other: reasons.other });
  } catch (e) {}
  const notes = importNotes(word, reasons, await storageRoom());
  if (extraNotes && extraNotes.length) notes.unshift(extraNotes.join(' '));
  return { ok: ok, reasons: reasons, notes: notes };
}

/* if the app was closed in the middle of an import, say so instead of nothing */
async function reportInterruptedImport(){
  try {
    const st = await metaGet('importState', null);
    if (!st || !st.total) return;
    await metaSet('importState', null);
    if ((st.done || 0) >= st.total) return;
    const word = st.kind === 'video' ? 'فيديو' : 'صورة';
    const left = Math.max(0, st.total - (st.done || 0));
    modalInfo('آخر مرة كنت بتضيف ' + st.total + ' ' + word + ' ووقف عند ' + (st.done || 0) + '، واتضاف منهم ' + (st.ok || 0) + '، وفاضل ' + left + '. التطبيق قفل في النص، غالبًا لأن التليفون كان مشغول. اختار نفس الصور تاني وضيفها: اللي اتضاف مش هيتكرر.', 'الإضافة اللي فاتت');
  } catch (e) {}
}

/* he went to pick photos, the phone closed the app, and the selection never arrived */
async function reportLostPicker(){
  try {
    const at = Number(localStorage.getItem('pickerAt') || 0);
    if (!at) return;
    localStorage.removeItem('pickerAt');
    if (Date.now() - at > 30 * 60 * 1000) return;
    modalInfo('يبدو إن التطبيق اتقفل وانت بتختار الصور، فالاختيار راح قبل ما يوصل. جرب تختار دفعة أصغر (١٠ إلى ٢٠) وارجع للتطبيق على طول.', 'الصور ماتضافتش');
  } catch (e) {}
}

/* a fingerprint of the photo's bytes, so the same photo is never added twice */
async function fileHash(file){
  try {
    if (!(self.crypto && crypto.subtle && file && file.size && file.size <= 64 * 1024 * 1024)) return null;
    const buf = await file.arrayBuffer();
    const d = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) { return null; }
}

/* what is already in the album, by fingerprint, and by name+size for older photos */
function knownKeys(){
  const set = new Set();
  for (const it of state.items) {
    if (it.broken) continue;          /* a photo with no bytes must not block its own re-import */
    if (it.hash) set.add(it.hash);
    else if (it.origSize && it.name) set.add('n:' + it.origSize + ':' + it.name);
  }
  return set;
}

/* when a good copy arrives for a row whose bytes were lost, the dead row goes.
   The match is by fingerprint, or by name + size for rows imported before the
   fingerprint was taken. */
async function dropDeadTwin(hash, file){
  const name = file ? (file.name || '') : '';
  const size = file ? (file.size || 0) : 0;
  if (!hash && !(name && size)) return;
  const dead = state.items.filter(it => it.broken && (
    (hash && it.hash === hash) ||
    (name && size && it.name === name && it.origSize === size)
  ));
  for (const it of dead) {
    /* the words he wrote stay with the picture when it comes back */
    try {
      const v = await metaGet('cap:' + it.id, undefined);
      const t = (v === undefined) ? (it.caption || null) : (v || null);
      if (t) (window.__carryCaps = window.__carryCaps || []).push({ hash: hash || null, name: name, size: size, text: t });
    } catch (e) {}
    try { await dbDel('items', it.id); } catch (e) {}
  }
}

async function videoPoster(file){
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = url;
    await new Promise((res, rej) => {
      v.onloadeddata = res; v.onerror = () => rej(new Error('video'));
      setTimeout(() => rej(new Error('video-timeout')), 8000);
    });
    try { v.currentTime = Math.min(1, (v.duration || 2) / 3); } catch (e) {}
    await new Promise(res => { v.onseeked = res; setTimeout(res, 2500); });
    const w = v.videoWidth || 720, h = v.videoHeight || 720;
    const k = Math.min(1, 720 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k));
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
    c.width = c.height = 1;
    return blob || null;
  } catch (e) {
    return null;
  } finally { URL.revokeObjectURL(url); }
}

/* the viewer shows a screen-sized copy, not the master: decoding a 12MP original
   on every swipe is what makes a gallery feel heavy */
const displayBusy = new Set();
async function decodeForDisplay(blob){
  if (typeof createImageBitmap === 'function') {
    try { return await withTimeout(createImageBitmap(blob), 8000, 'bitmap-timeout'); } catch (e) {}
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('decode')); setTimeout(() => rej(new Error('decode-timeout')), 12000); });
    return img;
  } catch (e) { URL.revokeObjectURL(url); throw e; }
}

async function makeDisplay(blob){
  try {
    const bmp = await decodeForDisplay(blob);
    const long = Math.max(bmp.width, bmp.height);
    const k = Math.min(1, 2048 / long);
    if (k > 0.94) { if (bmp.close) bmp.close(); if (bmp.src && bmp.src.indexOf('blob:') === 0) URL.revokeObjectURL(bmp.src); return null; }
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    c.width = c.height = 1;
    return out;
  } catch (e) { return null; }
}

/* missing display copies are built here, one photo at a time, when the app is
   sitting idle: never while he is swiping, never while an import is running */
let displayRunner = false;
async function buildDisplaysInBackground(){
  if (displayRunner || state.locked) return;
  displayRunner = true;
  try {
    for (;;) {
      if (document.hidden || window.__importing || !$('reelsView').classList.contains('hidden')) {
        await new Promise(r => setTimeout(r, 1500));
        continue;
      }
      const next = state.items.find(it => it && it.kind === 'photo' && it.display === undefined && it.blob && !it.noThumb);
      if (!next) break;
      try { await ensureDisplay(next); } catch (e) {}
      await new Promise(r => setTimeout(r, 0));
    }
  } finally { displayRunner = false; }
}

async function ensureDisplay(it){
  if (!it || it.kind !== 'photo' || it.display !== undefined || displayBusy.has(it.id)) return;
  if (!it.blob || it.noThumb) return;
  displayBusy.add(it.id);
  try {
    const d = await makeDisplay(it.blob);
    it.display = d || null;
    try { await dbPut('items', it); } catch (e) {}
  } catch (e) {
    it.display = null;
  } finally { displayBusy.delete(it.id); }
}

/* ---------- a row whose bytes never landed ---------- */
function brokenItems(){
  return state.items.filter(it => it.broken || !it.blob || (it.blob.size || 0) === 0);
}

async function checkBroken(){
  const line = $('brokenLine');
  if (!line) return;
  const bad = brokenItems();
  if (!bad.length) {
    line.textContent = 'كل الصور سليمة، مفيش حاجة ناقصة.';
    return;
  }
  const names = bad.slice(0, 3).map(it => it.caption || it.name || 'صورة').join('، ');
  line.textContent = 'فيه ' + bad.length + ' صورة ناقصة: ' + names + (bad.length > 3 ? ' وغيرها' : '') + '.';
  modalOpen({
    title: 'صور ناقصة',
    bodyHtml: '<p class="note">' + esc(bad.length + ' صورة في الألبوم الصورة نفسها مش متخزنة عندها (بايتاتها ضاعت وقت إضافة قديمة)، فبتفتح سودة. صورك الأصلية في تطبيق «صور» سليمة زي ما هي.') + '</p><p class="note">' + esc('الإصلاح: امسح السطور الناقصة من هنا، وبعدين اختار نفس الصور من تطبيق «صور» وضيفها تاني — مش هتتكرر، لأن السطر الناقص مش هيمنعها.') + '</p>',
    actions: [
      { label: 'امسح الناقص (' + bad.length + ')', style: 'danger', onClick: async () => {
          for (const it of bad) { try { await dbDel('items', it.id); } catch (e) {} }
          await loadData(); renderAll();
          line.textContent = 'اتمسح ' + bad.length + ' سطر ناقص. ضيف الصور تاني من تطبيق صور.';
          toast('اتمسحوا.');
      } },
      { label: 'سيبهم', style: 'ghost' }
    ]
  });
}

/* ---------- duplicates, side by side ---------- */
function dupGroups(){
  const map = new Map();
  for (const it of state.items) {
    if (it.kind !== 'photo' || !it.hash) continue;
    if (!map.has(it.hash)) map.set(it.hash, []);
    map.get(it.hash).push(it);
  }
  return [...map.values()].filter(g => g.length > 1);
}

function renderDupChip(){
  const chip = $('dupChip');
  if (!chip) return;
  const extra = dupGroups().reduce((a, g) => a + g.length - 1, 0);
  chip.classList.toggle('hidden', extra === 0);
  chip.textContent = 'صور مكررة (' + extra + ')';
}

async function removeBrokenItem(it){
  try { await dbDel('items', it.id); } catch (e) {}
  await loadData(); renderAll();
  $('reelsView').classList.add('hidden');
  toast('اتمسحت. ضيفها تاني من تطبيق صور.');
}

async function openDupView(){
  const groups = dupGroups();
  const body = $('dupBody');
  body.innerHTML = '';
  if (!groups.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.style.padding = '18px';
    p.textContent = 'مفيش صور مكررة في الألبوم.';
    body.appendChild(p);
  }
  for (const g of groups) {
    const wrap = document.createElement('div');
    wrap.className = 'dup-group';
    const head = document.createElement('p');
    head.className = 'note';
    head.textContent = g.length + ' نسخة من نفس الصورة — دوس «امسح» على اللي مش عايزه';
    wrap.appendChild(head);
    const row = document.createElement('div');
    row.className = 'dup-row';
    for (const it of g) {
      const tile = document.createElement('div');
      tile.className = 'dup-tile';
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = '';
      if (it.thumb || it.blob) img.src = URL.createObjectURL(it.thumb || it.blob);
      const b = document.createElement('button');
      b.className = 'btn danger dup-del';
      b.textContent = 'امسح';
      b.onclick = () => {
        modalOpen({
          title: 'تمسح الصورة دي؟',
          bodyHtml: '<p class="note">هتتشال من الألبوم خالص، والنسخة التانية هتفضل.</p>',
          actions: [
            { label: 'امسح', style: 'danger', onClick: async () => {
                await dbDel('items', it.id);
                await loadData(); renderAll();
                tile.remove();
                toast('اتمسحت.');
            } },
            { label: 'لا', style: 'ghost' }
          ]
        });
      };
      tile.appendChild(img);
      tile.appendChild(b);
      row.appendChild(tile);
    }
    wrap.appendChild(row);
    body.appendChild(wrap);
  }
  $('dupView').classList.remove('hidden');
}

async function addOnePhoto(f, hash){
  if (!f || !f.size) throw new Error('empty-file');
  const head = await f.slice(0, 128 * 1024).arrayBuffer();
  const exifTs = exifDateFromJpeg(head);
  const gps = exifGpsFromJpeg(head);
  const takenAt = exifTs || f.lastModified || Date.now();
  const c = await compressImage(f);
  /* compressImage now hands back the viewer's copy too: no second decode */
  let display = c.noDecode ? null : (c.display || null);
  if (!c.noDecode && display === undefined) display = null;
  const newId = uid();
  const rec = {
    id: newId, kind: 'photo', takenAt,
    dateSource: exifTs ? 'exif' : 'file',
    lat: gps ? gps.lat : null, lon: gps ? gps.lon : null,
    blob: c.blob, thumb: c.thumb, display: display, w: c.w, h: c.h,
    origW: c.origW, origH: c.origH,
    origSize: f.size, size: c.blob.size, mime: f.type || '',
    hash: hash || null, noThumb: !!c.noDecode,
    createdAt: Date.now(), name: f.name || '', folderId: state.folderId || null
  };
  await dbPut('items', rec);
  const carry = (window.__carryCaps || []).find(x =>
    (hash && x.hash === hash) ||
    (x.name && x.size && x.name === (f.name || '') && x.size === f.size)
  );
  if (carry) {
    try { await metaSet('cap:' + newId, carry.text); } catch (e) {}
    window.__carryCaps = (window.__carryCaps || []).filter(x => x !== carry);
  }
  return rec;
}

/* a finished photo goes straight into the list he is looking at: no full re-read
   of the album after every single photo */
function insertItem(rec){
  if (!rec || !rec.id) return;
  rec.broken = !rec.blob || (rec.blob.size || 0) === 0;
  const at = state.items.findIndex(x => x.id === rec.id);
  if (at >= 0) state.items[at] = rec;
  else state.items.push(rec);
  state.items.sort((a, b) => (b.takenAt || 0) - (a.takenAt || 0));
}

/* ---------- adding files: store the bytes now, do the work afterwards ----------
   Picking sixty photos used to be sixty decodes in a row, which is what killed the
   phone. Now the pick only writes the raw bytes into a queue, and the album fills
   up afterwards, one file at a time, resuming from where it stopped. */

async function queueFiles(files, kind){
  const word = kind === 'video' ? 'فيديو' : 'صورة';
  const all = Array.from(files || []);
  if (!all.length) return;
  const wanted = kind === 'video' ? looksLikeVideo : looksLikePhoto;
  const list = all.filter(wanted);
  if (!list.length) {
    modalInfo('الملفات اللي اخترتها مش ' + (kind === 'video' ? 'فيديوهات' : 'صور') + '. لو بتختار من الآيفون، اختار من تطبيق «صور» نفسه مش من «الملفات».', 'مش عارف أضيفها');
    return;
  }
  const room = await storageRoom();
  const incoming = list.reduce((a, f) => a + (f.size || 0), 0);
  if (room && room.left != null && incoming > room.left) {
    modalInfo('المساحة الفاضية على التليفون ' + bytesLabel(room.left) + '، والملفات اللي اخترتها ' + bytesLabel(incoming) + '، فمش هتكفي كلها. اعمل نسخة احتياطية، وبعدين امسح شوية من الألبوم، أو ضيفهم على دفعات.', 'المساحة مش كفاية');
    return;
  }

  showProgress('بجهز ' + list.length + ' ' + word + '...');
  let stored = 0, failed = 0, full = 0, lastErr = '';
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    try {
      if (kind === 'video' && f.size > MAX_VIDEO_BYTES) throw new Error('too-big');
      await dbPut('queue', {
        id: uid(), kind: kind, name: f.name || '', type: f.type || '',
        lastModified: f.lastModified || Date.now(), size: f.size,
        blob: f, addedAt: Date.now() + i, tries: 0, folderId: state.folderId || null
      });
      stored++;
    } catch (e) {
      const name = (e && (e.name || e.message)) ? String(e.name || e.message) : 'unknown';
      lastErr = name;
      if (/quota|Quota|space/i.test(name)) full++; else failed++;
    }
    updateProgress(i + 1, list.length, (i + 1) + ' من ' + list.length + ((failed || full) ? ' · ' + (failed + full) + ' مش اتخزن' : ''));
    await new Promise(r => setTimeout(r, 0));
  }
  hideProgress();
  renderAll();
  if (full || failed) {
    const bits = [];
    if (full) bits.push(full + ' ' + word + ' المساحة مش كفّت لهم');
    if (failed) bits.push(failed + ' ' + word + ' التليفون رفض يخزنهم (' + lastErr + ')');
    modalInfo('اتخزن ' + stored + ' من ' + list.length + '. ' + bits.join('، ') + '. اعمل نسخة احتياطية أو امسح حاجة فاضية، وبعدين ضيف الباقي.', 'الإضافة');
  }
  if (stored) { toast('اتحفظ ' + stored + ' ' + word + '، جاري الإضافة...'); processQueue(); }
}

let queueBusy = false;
async function kickQueue(){
  if (queueBusy || state.locked) return;
  let n = 0;
  try { n = await queueCount(); } catch (e) { return; }
  if (n > 0) { updateQueueLine(n); processQueue(); }
}
async function queueCount(){
  try { return await dbCount('queue'); } catch (e) { return 0; }
}

function updateQueueLine(left){
  const el = $('importLine');
  if (!el) return;
  if (left > 0) el.textContent = 'فاضل ' + left + ' لسه بيتضافوا... سيب التطبيق مفتوح شوية.';
}

async function processQueue(){
  if (queueBusy) return;
  queueBusy = true;
  window.__importing = true;
  let added = 0, failed = 0;
  const dupes = [];
  try {
    /* the waiting files are read ONCE. Reading the whole queue again before
       every photo meant moving every waiting photo through memory again and
       again — that is what made a batch crawl and sometimes stop. */
    for (let pass = 0; pass < 20; pass++) {
      let rows = [];
      try { rows = await dbAll('queue'); } catch (e) { break; }
      if (!rows.length) break;
      rows.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
      for (const row of rows) {
      const isVideo = row.kind === 'video';
      if (!row.blob || (row.blob.size || 0) === 0) {
        failed++;
        try { await dbDel('queue', row.id); } catch (e) {}
        continue;
      }
      try {
        const f = new File([row.blob], row.name || (isVideo ? 'video' : 'photo'), { type: row.type || '', lastModified: row.lastModified || Date.now() });
        if (isVideo) {
          const poster = await videoPoster(f);
          const shotAt = await videoCreatedAt(f);
          await dbPut('items', {
            id: uid(), kind: 'video', takenAt: shotAt || f.lastModified || Date.now(),
            dateSource: shotAt ? 'meta' : 'file',
            blob: f, poster, w: 0, h: 0, origSize: f.size, size: f.size, hash: null,
            createdAt: Date.now(), name: f.name || '', folderId: row.folderId || null, mime: f.type
          });
          added++;
        } else {
          const hh = await fileHash(f);
          if (hh && knownKeys().has(hh)) {
            dupes.push({ file: f, hash: hh });
          } else {
            await dropDeadTwin(hh, f);
            const curFolder = state.folderId || null;
            state.folderId = row.folderId || null;
            try { insertItem(await addOnePhoto(f, hh)); } finally { state.folderId = curFolder; }
            added++;
          }
        }
      } catch (e) { failed++; }
      try { await dbDel('queue', row.id); } catch (e) {}
      try { renderAll(); } catch (e) {}
      const left = await queueCount();
      updateQueueLine(left);
      await new Promise(r => setTimeout(r, 0));
      }
    }
  } finally {
    queueBusy = false;
    window.__importing = false;
  }
  try {
    await metaSet('lastImport', { at: Date.now(), kind: 'photo', total: added + dupes.length + failed, ok: added, quota: 0, image: failed, other: 0 });
  } catch (e) {}
  /* one full refresh at the end, not after every photo */
  try { await loadData(); renderAll(); } catch (e) {}
  try { buildDisplaysInBackground(); } catch (e) {}
  try { await renderAbout(); } catch (e) {}
  if (dupes.length) {
    modalOpen({
      title: 'خلي بالك',
      bodyHtml: '<p class="tiny">' + esc(dupes.length + ' صورة من اللي اخترتهم موجودة عندك في الألبوم بالفعل، فمش هتضاف تاني.') + '</p>',
      actions: [
        { label: 'ضيفهم برضه', style: 'soft', onClick: () => addDuplicates(dupes) },
        { label: 'تمام', style: 'primary', onClick: () => backupAfterImport(added) }
      ]
    });
  } else if (failed) {
    modalInfo(failed + ' ملف مش اتضاف. جرب تفتحهم في تطبيق الصور وتصدّرهم JPEG، أو ضيفهم واحد واحد.', null, () => backupAfterImport(added));
  } else if (added) {
    backupAfterImport(added);
  }
}

async function importPhotos(files){ return queueFiles(files, 'photo'); }

/* he said add them anyway */
async function addDuplicates(dupes){
  const files = dupes.map(d => d.file);
  const hashOf = new Map(dupes.map(d => [d.file, d.hash]));
  const res = await runImport('photo', files, (f) => addOnePhoto(f, hashOf.get(f)));
  if (res.notes.length) modalInfo(res.notes.join(' '), null, () => backupAfterImport(res.ok));
  else backupAfterImport(res.ok);
}

async function importVideos(files){ return queueFiles(files, 'video'); }
