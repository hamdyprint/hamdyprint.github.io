/* ================= app part 2: viewer, sheet, backup, pdf, wiring ================= */

/* ---------- tiny toast ---------- */
let toastTimer = null;
function toast(msg){
  let el = $('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.style.cssText = 'position:fixed;bottom:calc(96px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);' +
      'background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);color:#fff;padding:10px 16px;' +
      'border-radius:14px;font-size:14px;z-index:99;backdrop-filter:blur(10px);max-width:86vw;text-align:center';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

/* ---------- folders: his own, only if he makes them ---------- */
let emptyTextOriginal = null;
function folderById(id){ return state.folders.find(f => f.id === id) || null; }
function folderCount(id){ return state.items.filter(i => i.folderId === id).length; }

function renderFolders(){
  const row = $('foldersRow'), bar = $('folderBar');
  if (!row || !bar) return;
  const open = folderById(state.folderId);
  row.innerHTML = '';
  bar.innerHTML = '';
  bar.classList.toggle('hidden', !open);
  if (open) {
    const back = document.createElement('button');
    back.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
    back.setAttribute('aria-label', 'رجوع');
    back.onclick = () => { state.folderId = null; renderAll(); };
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = open.name;
    const more = document.createElement('button');
    more.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
    more.setAttribute('aria-label', 'خيارات الفولدر');
    more.onclick = () => folderOptions(open);
    bar.appendChild(back); bar.appendChild(name); bar.appendChild(more);
    row.classList.add('hidden');
  } else {
    row.classList.remove('hidden');
    for (const f of state.folders) {
      const chip = document.createElement('button');
      chip.className = 'folder-chip';
      chip.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A2 2 0 0 1 5 5.5h4l2 2.5h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
      const t = document.createElement('span');
      t.textContent = f.name;
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = folderCount(f.id);
      chip.appendChild(t); chip.appendChild(n);
      chip.onclick = () => { state.folderId = f.id; state.kind = 'photo'; renderAll(); };
      row.appendChild(chip);
    }
  }
  const empty = $('emptyState');
  if (empty) {
    const p = empty.querySelector('p');
    if (p) {
      if (!emptyTextOriginal) emptyTextOriginal = p.textContent;
      p.textContent = open ? 'الفولدر ده فاضي. دوس «ضيف صور» تحط فيه صور.' : emptyTextOriginal;
    }
  }
}

function newFolder(){
  modalOpen({
    title: 'فولدر جديد',
    bodyHtml: '<p class="tiny">اكتب اسم الفولدر اللي تحبه.</p><input id="folderNameInput" class="folder-input" type="text" maxlength="40" placeholder="مثلاً: فرحنا">',
    actions: [
      { label: 'اعمله', style: 'primary', onClick: async () => {
          const el = $('folderNameInput');
          const name = (el && el.value || '').trim();
          if (!name) { toast('اكتب اسم الفولدر.'); return; }
          await dbPut('albums', { id: uid(), name, createdAt: Date.now() });
          await loadData();
          renderAll();
          toast('اتعمل فولدر «' + name + '».');
      } },
      { label: 'إلغاء', style: 'ghost' }
    ]
  });
  setTimeout(() => { const el = $('folderNameInput'); if (el) el.focus(); }, 120);
}

function folderOptions(f){
  modalOpen({
    title: f.name,
    bodyHtml: '<p class="tiny">' + folderCount(f.id) + ' عنصر جواه. الصور نفسها موجودة في الألبوم زي ما هي.</p>',
    actions: [
      { label: 'غيّر الاسم', style: 'soft', onClick: () => renameFolder(f) },
      { label: 'امسح الفولدر', style: 'danger', onClick: () => deleteFolder(f) },
      { label: 'رجوع', style: 'ghost' }
    ]
  });
}

function renameFolder(f){
  modalOpen({
    title: 'اسم الفولدر',
    bodyHtml: '<input id="folderNameInput" class="folder-input" type="text" maxlength="40" value="' + esc(f.name) + '">',
    actions: [
      { label: 'احفظ', style: 'primary', onClick: async () => {
          const el = $('folderNameInput');
          const name = (el && el.value || '').trim();
          if (!name) { toast('اكتب اسم الفولدر.'); return; }
          await dbPut('albums', Object.assign({}, f, { name }));
          await loadData();
          renderAll();
          toast('اتغير الاسم.');
      } },
      { label: 'إلغاء', style: 'ghost' }
    ]
  });
  setTimeout(() => { const el = $('folderNameInput'); if (el) { el.focus(); el.select(); } }, 120);
}

function deleteFolder(f){
  modalOpen({
    title: 'تمسح فولدر «' + f.name + '»؟',
    bodyHtml: '<p class="tiny">الفولدر بس هو اللي بيتشال. الصور والفيديوهات اللي جواه تفضل في الألبوم.</p>',
    actions: [
      { label: 'امسح الفولدر', style: 'danger', onClick: async () => {
          await dbDel('albums', f.id);
          const inside = state.items.filter(i => i.folderId === f.id);
          for (const it of inside) await dbPut('items', Object.assign({}, it, { folderId: null }));
          state.folderId = null;
          await loadData();
          renderAll();
          toast('اتمسح الفولدر، والصور فضلت.');
      } },
      { label: 'لا', style: 'ghost' }
    ]
  });
}

function putInFolder(it){
  const choices = state.folders.map(f => ({
    label: f.name, style: 'soft', onClick: async () => {
      await dbPut('items', Object.assign({}, it, { folderId: f.id }));
      await loadData(); renderAll(); toast('اتحط في «' + f.name + '».');
    }
  }));
  if (it.folderId) choices.unshift({ label: 'شيله من الفولدر', style: 'soft', onClick: async () => {
    await dbPut('items', Object.assign({}, it, { folderId: null }));
    await loadData(); renderAll(); toast('اتشال من الفولدر.');
  } });
  choices.push({ label: 'إلغاء', style: 'ghost' });
  modalOpen({ title: 'تحطه في فولدر', bodyHtml: '<p class="tiny">اختار الفولدر.</p>', actions: choices });
}

/* ---------- modal ---------- */
let modalLocked = false;
function modalOpen({ title, bodyHtml, actions, locked }){
  modalLocked = !!locked;
  $('modalTitle').textContent = title || '';
  $('modalBody').innerHTML = bodyHtml || '';
  const wrap = $('modalActions');
  wrap.innerHTML = '';
  (actions || []).forEach(a => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.style || 'soft') + ' wide';
    b.textContent = a.label;
    b.onclick = () => { if (a.keepOpen !== true) closeModal(); a.onClick && a.onClick(); };
    wrap.appendChild(b);
  });
  $('modal').classList.remove('hidden');
}
function closeModal(){ modalLocked = false; $('modal').classList.add('hidden'); }
function modalInfo(text, title, onDone){
  modalOpen({
    title: title || 'خلي بالك',
    bodyHtml: '<p class="tiny">' + esc(text) + '</p>',
    actions: [{ label: 'تمام', style: 'primary', onClick: onDone || null }]
  });
}
function esc(s){
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- sheet ---------- */
function openSheet(html){
  $('sheetBody').innerHTML = html;
  $('sheet').classList.remove('hidden');
}
function closeSheet(){ $('sheet').classList.add('hidden'); }

/* deleting a single item: long-press it in the grid */
function openDeleteModal(it){
  modalOpen({
    title: it.kind === 'photo' ? 'تمسح الصورة دي؟' : 'تمسح الفيديو ده؟',
    bodyHtml: '<p class="note">هتتشال من الألبوم خالص. لو عندك نسخة احتياطية قديمة، فيها نسخة منها.</p>',
    actions: [
      ...(state.folders.length ? [{ label: 'حطه في فولدر', style: 'soft', onClick: () => putInFolder(it) }] : []),
      { label: 'امسح', style: 'danger', onClick: async () => {
          await dbDel('items', it.id);
          await loadData(); renderAll(); toast('اتمسحت.');
      } },
      { label: 'لا', style: 'ghost' }
    ]
  });
}

/* ---------- viewer: the whole photo, on a screen that holds nothing else ---------- */
let reelList = [], reelIdx = 0;

function openReels(list, startId){
  if (!list || !list.length) return;
  const feed = $('reelsFeed');
  feed.innerHTML = '';
  reelList = list;
  list.forEach(it => {
    const sec = document.createElement('section');
    sec.className = 'reel';
    if (it.kind === 'photo') {
      const img = document.createElement('img');
      img.src = URL.createObjectURL(it.blob);
      img.alt = '';
      sec.appendChild(img);
    } else {
      const v = document.createElement('video');
      v.src = URL.createObjectURL(it.blob);
      v.controls = true;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.preload = 'metadata';
      if (it.poster) v.poster = URL.createObjectURL(it.poster);
      sec.appendChild(v);
    }
    feed.appendChild(sec);
  });
  reelIdx = Math.max(0, list.findIndex(x => x.id === startId));
  vDrag = 0; hDrag = 0; vScale = 1; zoomed = false; zoomScale = 1; panX = 0; panY = 0; lastTapAt = 0;
  feed.style.opacity = '1';
  $('reelsView').classList.remove('hidden');
  paintViewer(false);
  bindViewer();
}

/* ---------- viewer: one simple model, no fighting gestures ----------
   normal size: left / right change photo, pulling down leaves, double tap zooms
   zoomed:      one finger drags the photo anywhere, and nothing else happens       */

let vDrag = 0, hDrag = 0, vScale = 1, zoomed = false, zoomScale = 1, panX = 0, panY = 0, lastTapAt = 0, zoomOX = 50, zoomOY = 50;

function paintViewer(animate){
  const feed = $('reelsFeed');
  feed.style.transition = animate ? 'transform .28s cubic-bezier(.22,.61,.36,1)' : 'none';
  feed.style.transform = 'translate3d(calc(' + (-reelIdx * 100) + '% + ' + hDrag + 'px), ' + vDrag + 'px, 0) scale(' + vScale + ')';
  feed.querySelectorAll('video').forEach((v, i) => { if (i !== reelIdx) v.pause(); });
}

function currentPhoto(){
  const sec = $('reelsFeed').querySelectorAll('.reel')[reelIdx];
  return sec ? sec.querySelector('img') : null;
}

/* how far the photo may be pushed before its own edge would leave the screen */
function panLimits(){
  const el = currentPhoto();
  if (!el) return { mx: 0, my: 0 };
  const sec = el.parentElement;
  const bw = sec.clientWidth, bh = sec.clientHeight;
  const ar = (el.naturalWidth && el.naturalHeight) ? (el.naturalWidth / el.naturalHeight) : (bw / bh);
  let w0 = bw, h0 = bw / ar;
  if (h0 > bh) { h0 = bh; w0 = bh * ar; }
  return { mx: Math.max(0, (w0 * zoomScale - bw) / 2), my: Math.max(0, (h0 * zoomScale - bh) / 2) };
}

function paintZoom(){
  const el = currentPhoto();
  if (!el) return;
  el.style.transform = 'translate(' + panX + 'px, ' + panY + 'px) scale(' + zoomScale + ')';
}

function viewerZoom(on, tapX, tapY){
  zoomScale = on ? 2.2 : 1;
  panX = 0; panY = 0;
  zoomed = !!on;
  const el = currentPhoto();
  if (!el) return;
  if (on && tapX != null && tapY != null) {
    /* zoom towards the spot he tapped, the way Photos does */
    const box = el.getBoundingClientRect();
    zoomOX = Math.min(100, Math.max(0, ((tapX - box.left) / Math.max(1, box.width)) * 100));
    zoomOY = Math.min(100, Math.max(0, ((tapY - box.top) / Math.max(1, box.height)) * 100));
  } else {
    zoomOX = 50; zoomOY = 50;
  }
  el.style.transformOrigin = zoomOX + '% ' + zoomOY + '%';
  el.style.transition = 'transform .22s ease';
  paintZoom();
  setTimeout(() => { if (el) el.style.transition = 'none'; }, 240);
}

function viewerGoTo(i){
  const n = reelList.length;
  reelIdx = Math.min(n - 1, Math.max(0, i));
  vDrag = 0; hDrag = 0;
  paintViewer(true);
}

function viewerExitDown(){
  const feed = $('reelsFeed');
  const h = Math.max(window.innerHeight, 480);
  feed.style.transition = 'transform .26s cubic-bezier(.32,.72,.32,1), opacity .26s ease';
  feed.style.transform = 'translate3d(calc(' + (-reelIdx * 100) + '% + 0px), ' + h + 'px, 0) scale(.6)';
  feed.style.opacity = '0';
  setTimeout(() => {
    closeReels();
    hDrag = 0; vDrag = 0; vScale = 1;
    feed.style.transition = 'none';
    feed.style.opacity = '1';
    paintViewer(false);
  }, 270);
}

function bindViewer(){
  const feed = $('reelsFeed');
  if (feed.dataset.v) return;
  feed.dataset.v = '1';
  const view = $('reelsView');
  const FLIP = 45, EXIT = 70;
  let sx = 0, sy = 0, dx = 0, dy = 0, down = false, t0 = 0, startPanX = 0, startPanY = 0, lastX = 0, lastY = 0;

  feed.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    down = true; sx = e.clientX; sy = e.clientY; dx = 0; dy = 0; t0 = Date.now(); lastX = e.clientX; lastY = e.clientY;
    startPanX = panX; startPanY = panY;
    if (!zoomed) feed.style.transition = 'none';
  });

  feed.addEventListener('pointermove', (e) => {
    if (!down) return;
    dx = e.clientX - sx; dy = e.clientY - sy;

    if (zoomed) {
      /* zoomed: the finger moves the photo itself, in every direction */
      const lim = panLimits();
      panX = Math.max(-lim.mx, Math.min(lim.mx, startPanX + dx));
      panY = Math.max(-lim.my, Math.min(lim.my, startPanY + dy));
      paintZoom();
      return;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      /* sideways: the photos follow the finger */
      hDrag = dx; vDrag = 0;
      view.style.background = '';
      paintViewer(false);
    } else {
      /* up and down: only pulling down means leaving, and it follows the finger */
      hDrag = 0; vDrag = Math.max(0, dy);
      const k = Math.min(1, vDrag / Math.max(window.innerHeight, 480));
      vScale = 1 - 0.4 * k;
      if (vDrag > 0) view.style.background = 'rgba(0,0,0,' + Math.max(.04, 1 - vDrag / 520) + ')';
      paintViewer(false);
    }
  });

  const finish = (cancelled) => {
    if (!down) return;
    down = false;
    view.style.background = '';
    const moved = Math.max(Math.abs(dx), Math.abs(dy));

    /* a tap, not a swipe: two taps in a row zoom */
    if (!cancelled && moved < 12 && Date.now() - t0 < 400) {
      const now = Date.now();
      if (now - lastTapAt < 320) { viewerZoom(!zoomed, lastX, lastY); lastTapAt = 0; }
      else { lastTapAt = now; }
      vDrag = 0; hDrag = 0;
      if (!zoomed) paintViewer(true);
      return;
    }

    /* zoomed in: dragging only ever moves the photo, it never flips or leaves */
    if (zoomed) return;

    /* sideways changes the photo */
    if (!cancelled && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= FLIP) {
      viewerGoTo(reelIdx + (dx < 0 ? 1 : -1));
      return;
    }

    /* pulling down leaves the photos */
    if (!cancelled && dy >= EXIT && Math.abs(dy) > Math.abs(dx)) {
      viewerExitDown();
      return;
    }

    /* nothing far enough: settle back */
    vDrag = 0; hDrag = 0;
    paintViewer(true);
  };

  feed.addEventListener('pointerup', () => finish(false));
  feed.addEventListener('pointercancel', () => finish(true));
}

function closeReels(){
  document.querySelectorAll('#reelsFeed video').forEach(v => v.pause());
  document.querySelectorAll('#reelsFeed img').forEach(i => { i.style.transform = 'scale(1)'; i.style.transition = 'none'; });
  zoomed = false; zoomScale = 1; panX = 0; panY = 0; vDrag = 0; hDrag = 0; vScale = 1;
  $('reelsView').style.background = '';
  $('reelsView').classList.add('hidden');
}

/* save a built file from a real tap (iOS needs the gesture for the share sheet).
   critical = the backup: it can only be left by saying, in so many words, that nothing was saved. */
function saveModal(blob, filename, title, onDone, critical){
  const body = '<p class="note" id="saveBody">' + bytesLabel(blob.size) +
    ' — دوس «احفظ الملف» وهتفتحلك نافذة المشاركة تختار منها درايف أو الملفات.</p>';
  const actions = [
    { label: 'احفظ الملف', style: 'primary', keepOpen: true, onClick: async () => {
        let how = 'cancelled';
        try { how = await offerFile(blob, filename, title); }
        catch (e) { how = 'cancelled'; }
        if (how === 'cancelled') {
          const b = $('saveBody');
          if (b) b.textContent = 'الملف ما اتحفظش. النسخة دي لسه مش على درايف. دوس «احفظ الملف» تاني لو عايزها.';
          toast('الملف ما اتحفظش.');
          return;
        }
        closeModal();
        if (onDone) onDone(how);
    } }
  ];
  if (critical) {
    actions.push({ label: 'مش دلوقتي', style: 'ghost', onClick: () => {
      modalInfo('تمام، بس اعرف إن مفيش نسخة اتحفظت دلوقتي. آخر نسخة عندك هي اللي هتفضل، والشاشة الرئيسية بتقولك آخر نسخة كانت امتى.',
        'مفيش حاجة اتحفظت');
    } });
  } else {
    actions.push({ label: 'بعدين', style: 'ghost' });
  }
  modalOpen({ title: 'الملف جاهز', bodyHtml: body, actions, locked: !!critical });
}

/* ---------- backup ---------- */
const BACKUP_DAYS = 30;

async function renderBackupLine(){
  const last = await metaGet('lastBackupAt', 0);
  const n = state.items.length;
  const bytes = state.items.reduce((a, i) => a + (i.size || 0), 0);
  const line = last
    ? 'آخر نسخة: ' + fullDate(last) + ' · عندك ' + itemLabel(n) + ' بحجم ' + bytesLabel(bytes)
    : 'لسه محصلش نسخة. عندك ' + itemLabel(n) + ' بحجم ' + bytesLabel(bytes);
  if ($('lastBackupLine')) $('lastBackupLine').textContent = line;
  if ($('backupInfo')) $('backupInfo').textContent = 'النسخة بتطلع ملف ZIP واحد فيه الصور والفيديوهات، ومعاه ملف بيانات فيه تفاصيل كل صورة وفيديو.';
}

/* the backup is offered after every import batch, not on a monthly clock */
function backupAfterImport(added){
  if (!added) return;
  setTimeout(() => {
    if (state.locked) return;
    const bytes = state.items.reduce((a, i) => a + (i.size || 0), 0);
    modalOpen({
      title: 'خد نسخة من اللي ضفته',
      bodyHtml: '<p class="tiny">ضفت ' + added + '. عايز أجهزلك نسخة واحدة فيها كل حاجتكم (' +
        bytesLabel(bytes) + ') تحفظها في درايف أو الملفات؟</p>' +
        '<p class="tiny">دي الحاجة الوحيدة اللي بتطلع من الموبايل، وانت اللي بتختار تحفظها فين.</p>',
      actions: [
        { label: 'اعمل النسخة', style: 'primary', onClick: () => runBackup() },
        { label: 'مش دلوقتي', style: 'ghost', onClick: () => {
            toast('مفيش نسخة اتحفظت.');
          } }
      ]
    });
  }, 800);
}

/* on open: only nags when there has never been a backup at all */
function maybeAutoBackup(){
  (async () => {
    const last = await metaGet('lastBackupAt', 0);
    if (last) return;
    if (!state.items.length) return;
    const bytes = state.items.reduce((a, i) => a + (i.size || 0), 0);
    modalOpen({
      title: 'لسه مفيش نسخة احتياطية',
      bodyHtml: '<p class="tiny">عندك ' + itemLabel(state.items.length) + ' بحجم ' + bytesLabel(bytes) +
        ' ومحصلش نسخة ولا مرة. هجهزلك ملف واحد فيه كل حاجتكم وتختار تحفظه في درايف أو الملفات.</p>' +
        '<p class="tiny">مفيش حاجة بتترفع لوحدها على النت. الملف بيتعمل على الموبايل وانت اللي بتختار فين يروح.</p>',
      actions: [
        { label: 'اعمل النسخة دلوقتي', style: 'primary', onClick: () => runBackup() },
        { label: 'مش دلوقتي', style: 'ghost' }
      ]
    });
  })();
}

/* the last-backup line on the main screen: a stale one is visible at a glance */
async function renderBackupChip(){
  const chip = $('backupChip');
  if (!chip) return;
  const n = state.items.length;
  chip.classList.toggle('hidden', n === 0);
  if (!n) return;
  const last = await metaGet('lastBackupAt', 0);
  const newest = state.items.reduce((a, i) => Math.max(a, i.createdAt || 0), 0);
  if (!last) {
    chip.textContent = 'مفيش نسخة احتياطية لسه · دوس هنا';
    chip.classList.add('warn');
    return;
  }
  const stale = newest > last;
  chip.classList.toggle('warn', stale);
  chip.textContent = 'آخر نسخة: ' + fullDate(last) + (stale ? ' · في حاجات جديدة مش في النسخة' : '');
}

/* how big one backup file may get before it is split into parts */
let BACKUP_PART_BYTES = 700 * 1024 * 1024;

function backupSizeOf(it){ return it.size || (it.blob && it.blob.size) || 0; }

/* split the album into parts that each fit in one file, keeping the order */
function backupParts(){
  const all = state.items.slice().sort((a, b) => a.takenAt - b.takenAt);
  const parts = [];
  let cur = { items: [], bytes: 0 };
  all.forEach(it => {
    const size = backupSizeOf(it);
    if (cur.items.length && cur.bytes + size > BACKUP_PART_BYTES) {
      parts.push(cur);
      cur = { items: [], bytes: 0 };
    }
    cur.items.push(it);
    cur.bytes += size;
  });
  if (cur.items.length) parts.push(cur);
  return parts;
}

function partLabel(part){
  const first = new Date(part.items[0].takenAt);
  const last = new Date(part.items[part.items.length - 1].takenAt);
  const f = first.getFullYear() + '/' + (first.getMonth() + 1);
  const l = last.getFullYear() + '/' + (last.getMonth() + 1);
  return f === l ? f : (f + ' - ' + l);
}

async function buildBackupPart(part, partIndex, partCount){
  const entries = [];
  const index = [];
  for (let i = 0; i < part.items.length; i++) {
    const it = part.items[i];
    updateProgress(i, part.items.length, 'بقرا ' + (i + 1) + ' من ' + part.items.length);
    const d = new Date(it.takenAt);
    const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const ext = it.kind === 'video' ? ((it.mime || '').includes('mp4') ? 'mp4' : 'mov') : 'jpg';
    const name = (it.kind === 'video' ? 'videos/' : 'photos/') + stamp + '_' + it.id.slice(-6) + '.' + ext;
    entries.push({ name, blob: it.blob });
    index.push({
      id: it.id, kind: it.kind, takenAt: new Date(it.takenAt).toISOString(),
      file: name,
      width: it.w || null, height: it.h || null, bytes: backupSizeOf(it)
    });
    if (i % 3 === 0) await new Promise(r => setTimeout(r, 0));
  }
  const meta = {
    app: 'الألبوم', version: 1, createdAt: new Date().toISOString(),
    part: partCount > 1 ? (partIndex + 1) : null,
    parts: partCount > 1 ? partCount : null,
    photos: index.filter(x => x.kind === 'photo').length,
    videos: index.filter(x => x.kind === 'video').length,
    items: index
  };
  entries.push({ name: 'data.json', blob: new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' }) });
  updateProgress(part.items.length, part.items.length, 'بضغط الملف...');
  return await buildZipFromBlobs(entries, (done, total) => updateProgress(done, total, 'بكتب ' + done + ' من ' + total));
}

function backupFileName(part, partIndex, partCount){
  const d = new Date(part.items[part.items.length - 1].takenAt);
  const base = 'album-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  return base + (partCount > 1 ? '-part' + (partIndex + 1) : '') + '.zip';
}

async function buildAndSavePart(parts, i){
  const part = parts[i];
  showProgress('بجهز النسخة...');
  let zip;
  try {
    zip = await buildBackupPart(part, i, parts.length);
  } catch (e) {
    hideProgress();
    modalInfo('النسخة ماحصلتش: ' + (e && e.message ? e.message : 'خطأ غير متوقع') + '. جرّب تاني.');
    return;
  }
  hideProgress();
  saveModal(zip, backupFileName(part, i, parts.length), 'نسخة الألبوم', async (how) => {
    await metaSet('lastBackupAt', Date.now());
    renderBackupLine();
    renderBackupChip();
    toast(how === 'shared' ? 'تم. الملف اتحفظ.' : 'تم. الملف نزل في التنزيلات.');
    if (i + 1 < parts.length) {
      modalOpen({
        title: 'الجزء ' + (i + 1) + ' خلص',
        bodyHtml: '<p class="tiny">فاضل ' + (parts.length - i - 1) + ' ملف كمان. دوس تنزّل اللي بعده.</p>',
        actions: [
          { label: 'نزّل الجزء اللي بعده', style: 'primary', onClick: () => buildAndSavePart(parts, i + 1) },
          { label: 'كفاية دلوقتي', style: 'quiet' }
        ]
      });
    }
  }, true);
}

async function runBackup(){
  if (!state.items.length) return modalInfo('مفيش حاجة تتعملها نسخة لسه.');
  const parts = backupParts();
  const total = parts.reduce((a, p) => a + p.bytes, 0);

  if (parts.length <= 1) return buildAndSavePart(parts, 0);

  /* too big for one file: say so plainly and hand him the parts */
  const rows = parts.map((p, i) =>
    '<p class="tiny">ملف ' + (i + 1) + ': ' + esc(partLabel(p)) + ' · ' + esc(bytesLabel(p.bytes)) + '</p>'
  ).join('');
  const actions = parts.map((p, i) => ({
    label: 'نزّل ملف ' + (i + 1) + ' (' + bytesLabel(p.bytes) + ')',
    style: i === 0 ? 'primary' : 'outline',
    onClick: () => buildAndSavePart(parts, i)
  }));
  actions.push({ label: 'مش دلوقتي', style: 'quiet' });
  modalOpen({
    title: 'النسخة كبيرة على ملف واحد',
    bodyHtml: '<p class="tiny">الألبوم حجمه ' + esc(bytesLabel(total)) + '، وده أكبر من ملف واحد. هيتقسم على ' +
      parts.length + ' ملفات، كل ملف فيه فترة، وكل ملف لوحده ينفع.</p>' + rows,
    actions
  });
}

/* ---------- his own background photo ---------- */
async function applyBackground(){
  let blob = null;
  try { blob = await metaGet('bgPhoto', null); } catch (e) { blob = null; }
  const el = $('bgLayer');
  if (el) { el.classList.add('hidden'); el.style.backgroundImage = ''; }
  if (!blob) {
    document.body.style.backgroundImage = '';
    document.body.classList.remove('has-bg');
    return;
  }
  const dark = document.body.classList.contains('theme-dark');
  const scrim = dark
    ? 'linear-gradient(rgba(14,8,12,.58), rgba(24,12,22,.66))'
    : 'linear-gradient(rgba(255,247,243,.34), rgba(255,238,245,.44))';
  document.body.style.backgroundImage = scrim + ', url(' + URL.createObjectURL(blob) + ')';
  document.body.classList.add('has-bg');
}

/* a soft blurred copy so his photo reads as a background, not as noise behind text */
async function blurredBackground(file){
  const img = await loadImage(file);
  const W = 1080, H = Math.max(1, Math.round(W * img.height / img.width));
  const small = document.createElement('canvas');
  const sw = 110, sh = Math.max(1, Math.round(sw * img.height / img.width));
  small.width = sw; small.height = sh;
  small.getContext('2d').drawImage(img, 0, 0, sw, sh);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, 0, 0, W, H);
  return await new Promise(res => out.toBlob(res, 'image/jpeg', 0.82));
}

async function setBackgroundFromFile(file){
  if (!file || !file.type || !file.type.startsWith('image/')) return;
  showProgress('بحط الخلفية...');
  try {
    const blob = await blurredBackground(file);
    await metaSet('bgPhoto', blob);
    await applyBackground();
    hideProgress();
    toast('الخلفية اتغيرت.');
  } catch (e) {
    hideProgress();
    modalInfo('الخلفية ماقدرتش تتحمل. جرّب صورة تانية.');
  }
}

async function resetBackground(){
  await metaSet('bgPhoto', null);
  await applyBackground();
  toast('رجعت للخلفية الأصلية.');
}

/* ---------- PDF ---------- */
async function exportPdf(){
  const photos = itemsOfKind('photo').sort((a, b) => a.takenAt - b.takenAt);
  if (!photos.length) return modalInfo('مفيش صور تعملها PDF.');
  showProgress('بجهز الـ PDF...');
  try {
    const items = photos.map(p => ({
      blob: p.blob, w: p.w, h: p.h,
      dateText: ''
    }));
    const blob = await buildPdf(items, (done, total) => updateProgress(done, total, done + ' من ' + total));
    hideProgress();
    const d = new Date();
    const fname = 'album-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.pdf';
    saveModal(blob, fname, 'PDF الألبوم', () => {
      if ($('pdfInfo')) $('pdfInfo').textContent = 'آخر PDF: ' + photos.length + ' صورة · ' + bytesLabel(blob.size);
      toast('تم الـ PDF (' + bytesLabel(blob.size) + ').');
    });
  } catch (e) {
    hideProgress();
    modalInfo('الـ PDF ماطلعش: ' + (e && e.message ? e.message : 'خطأ') + '.');
  }
}

/* ---------- settings actions ---------- */
function changePassword(){
  modalOpen({
    title: 'تغيير الباسورد',
    bodyHtml: '<input id="curPass" class="pass-input" type="password" placeholder="الباسورد الحالي" style="margin-bottom:8px">' +
              '<input id="nwPass" class="pass-input" type="password" placeholder="الباسورد الجديد">',
    actions: [
      { label: 'غيّر', style: 'primary', onClick: async () => {
        const cur = $('curPass').value, nw = $('nwPass').value.trim();
        const hash = await metaGet('passHash', null);
        if (await sha(cur) !== hash) return modalInfo('الباسورد الحالي غلط.');
        if (nw.length < 4) return modalInfo('الباسورد الجديد لازم ٤ حروف على الأقل.');
        await metaSet('passHash', await sha(nw));
        toast('اتغير.');
      } },
      { label: 'إلغاء', style: 'ghost' }
    ]
  });
}
function changeRecovery(){
  modalOpen({
    title: 'تغيير كلمة الاستعادة',
    bodyHtml: '<input id="curPass2" class="pass-input" type="password" placeholder="الباسورد الحالي" style="margin-bottom:8px">' +
              '<input id="nwWord" class="pass-input" type="text" placeholder="كلمة الاستعادة الجديدة">',
    actions: [
      { label: 'غيّر', style: 'primary', onClick: async () => {
        const cur = $('curPass2').value, w = $('nwWord').value.trim();
        const hash = await metaGet('passHash', null);
        if (await sha(cur) !== hash) return modalInfo('الباسورد الحالي غلط.');
        if (w.length < 3) return modalInfo('كلمة الاستعادة قصيرة.');
        await metaSet('wordHash', await sha('w:' + w));
        toast('اتغيرت.');
      } },
      { label: 'إلغاء', style: 'ghost' }
    ]
  });
}
function deleteAll(){
  modalOpen({
    title: 'تمسح كل حاجة؟',
    bodyHtml: '<p class="note">كل الصور والفيديوهات هتتشال من التطبيق. مفيش رجوع إلا من نسخة احتياطية عندك.</p>',
    actions: [
      { label: 'امسح كل حاجة', style: 'danger', onClick: async () => {
        await dbClear('items'); await metaSet('lastBackupAt', 0);
        await loadData(); renderAll(); toast('اتمسح كله.');
      } },
      { label: 'لا', style: 'ghost' }
    ]
  });
}

/* ---------- wiring ---------- */
function wire(){
  $('unlockBtn').onclick = doUnlock;
  $('passInput').addEventListener('keydown', e => { if (e.key === 'Enter') doUnlock(); });
  $('setupBtn').onclick = doSetup;
  $('forgotBtn').onclick = () => {
    $('loginBox').classList.add('hidden');
    $('resetBox').classList.remove('hidden');
  };
  $('resetBack').onclick = () => { $('resetBox').classList.add('hidden'); $('loginBox').classList.remove('hidden'); };
  $('resetBtn').onclick = doReset;
  $('lockNowBtn').onclick = lockApp;

  document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    state.tab = b.dataset.tab;
    renderTabs();
    if (state.tab === 'backup') renderBackupLine();
    if (state.tab === 'settings') renderStorage();
  });
  document.querySelectorAll('.seg-btn').forEach(b => b.onclick = () => {
    state.kind = b.dataset.kind;
    document.querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('active', x === b));
    renderTimeline(); renderTabs();
  });

  $('importPhotoBtn').onclick = () => $('photoInput').click();
  $('importVideoBtn').onclick = () => $('videoInput').click();
  $('photoInput').onchange = (e) => { const f = e.target.files; if (f && f.length) importPhotos(f); e.target.value = ''; };
  $('videoInput').onchange = (e) => { const f = e.target.files; if (f && f.length) importVideos(f); e.target.value = ''; };
  $('reelsBtn').onclick = () => openReels(listForView(), null);
  $('newFolderBtn').onclick = newFolder;

  $('themeBtn').onclick = async () => {
    await metaSet('theme', state.theme === 'dark' ? 'light' : 'dark');
    applyTheme(await metaGet('theme', 'light'));
    applyBackground();
  };
  $('bgPickBtn').onclick = () => $('bgInput').click();
  $('bgInput').onchange = (e) => { const f = e.target.files && e.target.files[0]; if (f) setBackgroundFromFile(f); e.target.value = ''; };
  $('bgResetBtn').onclick = resetBackground;
  $('backupNowBtn').onclick = runBackup;
  $('pdfBtn').onclick = exportPdf;
  $('changePassBtn').onclick = changePassword;
  $('changeWordBtn').onclick = changeRecovery;
  $('deleteAllBtn').onclick = deleteAll;

  $('backupChip').onclick = () => { state.tab = 'backup'; renderTabs(); renderBackupLine(); };
  $('sheet').onclick = (e) => { if (e.target.id === 'sheet') closeSheet(); };
  $('modal').onclick = (e) => { if (e.target.id === 'modal' && !modalLocked) closeModal(); };
}


/* if the app cannot start, say so and give a way out instead of a dead screen */
function fatalCard(msg){
  try {
    if (document.getElementById('fatalCard')) return;
    const d = document.createElement('div');
    d.id = 'fatalCard';
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#1d1512;color:#fff;display:flex;' +
      'flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:26px;text-align:center;direction:rtl';
    d.innerHTML = '<div style="font-size:19px;font-weight:600">حصل خطأ في التطبيق</div>' +
      '<div style="opacity:.75;font-size:14px;line-height:1.7">صورك وفيديوهاتك محفوظة على الموبايل زي ما هي، مفيش حاجة اتمسحت.</div>' +
      '<button id="fatalReload" style="margin-top:8px;padding:13px 26px;border-radius:16px;border:0;font-size:16px;' +
      'background:#b5495b;color:#fff;font-family:inherit">حدّث الصفحة</button>' +
      '<div style="opacity:.45;font-size:11px;margin-top:4px;max-width:280px;word-break:break-word">' +
      String(msg || '').slice(0, 120) + '</div>';
    document.body.appendChild(d);
    d.querySelector('#fatalReload').onclick = () => location.reload();
  } catch (e) {}
}
window.addEventListener('error', function (e) { if (!window.__appReady) fatalCard(e && e.message); });
window.addEventListener('unhandledrejection', function (e) { if (!window.__appReady) fatalCard(e && e.reason && e.reason.message); });

/* ---------- boot ---------- */
try { wire(); } catch (e) { fatalCard('wire: ' + (e && e.message)); }
try { initLock(); renderTabs(); window.__appReady = true; } catch (e) { fatalCard('boot: ' + (e && e.message)); }

/* ---------- service worker (offline) ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
