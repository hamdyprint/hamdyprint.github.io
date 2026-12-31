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
      img.alt = '';
      img.decoding = 'async';
      img.onerror = () => {
        img.style.background = 'linear-gradient(135deg,#2a1a22,#16100f)';
        img.removeAttribute('src');
        try { markMissing(sec, reelList[reelIdx] && reelList[reelIdx].id === it.id ? it : it); } catch (e) {}
      };
      sec.appendChild(img);
    } else {
      const v = document.createElement('video');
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
  fillViewer();
  bindViewer();
}

/* keep a small window of photos loaded around the current one: the next and the
   previous are already decoded before the finger gets there */
/* what the viewer may decode: the display copy if it exists, otherwise the small
   thumbnail (soft for a moment, but instant and cheap), and the original only
   when it is genuinely small. Nothing is ever built while a finger is moving. */
function viewerSource(it){
  if (!it) return null;
  if (it.display) return it.display;
  const b = it.blob;
  const px = (it.w || 0) * (it.h || 0);
  const small = b && ((b.size || 0) < 2000000) && (px > 0 ? px <= 4000000 : true);
  if (small) return b;
  if (it.thumb) return it.thumb;
  if (b && (b.size || 0) < 4000000) return b;
  return null;
}

/* a photo whose bytes never landed says so, and can be removed on the spot */
function markMissing(sec, it){
  if (!sec || sec.querySelector('.missing-note')) return;
  const box = document.createElement('div');
  box.className = 'missing-note';
  const t = document.createElement('p');
  t.textContent = 'الصورة دي مش موجودة في التطبيق';
  const b = document.createElement('button');
  b.className = 'btn danger';
  b.textContent = 'امسحها من الألبوم';
  b.onclick = () => removeBrokenItem(it);
  box.appendChild(t);
  box.appendChild(b);
  sec.appendChild(box);
}

function fillViewer(){
  const feed = $('reelsFeed');
  const secs = feed.querySelectorAll('.reel');
  const n = secs.length;
  const lo = Math.max(0, reelIdx - 2), hi = Math.min(n - 1, reelIdx + 2);
  for (let i = 0; i < n; i++) {
    const it = reelList[i];
    const vid = secs[i].querySelector('video');
    if (vid) {
      if (i >= lo && i <= hi) { if (!vid.getAttribute('src') && it.blob) vid.src = URL.createObjectURL(it.blob); }
      else if (i < lo - 2 || i > hi + 2) {
        const cur = vid.getAttribute('src');
        if (cur) { try { vid.pause(); } catch (e) {} vid.removeAttribute('src'); vid.load(); if (cur.indexOf('blob:') === 0) URL.revokeObjectURL(cur); }
      }
      continue;
    }
    const img = secs[i].querySelector('img');
    if (!img) continue;
    if (i >= lo && i <= hi) {
      if (!img.getAttribute('src')) {
        const src = viewerSource(it);
        if (src) img.src = URL.createObjectURL(src);
        else { img.style.background = 'linear-gradient(135deg,#2a1a22,#16100f)'; markMissing(secs[i], it); }
      }
    } else if (i < lo - 4 || i > hi + 4) {
      const cur = img.getAttribute('src');
      if (cur) { img.removeAttribute('src'); if (cur.indexOf('blob:') === 0) URL.revokeObjectURL(cur); }
    }
  }
}

/* ---------- viewer: the iPhone Photos model ----------
   one finger, whole photo:  left / right changes photo, pulling down leaves
   one finger, zoomed:       drags the photo anywhere, easing to a stop at its own edges
   two fingers:              pinch to zoom in and out around the fingers, and slide to move it
   double tap:               zooms in where he tapped; double tap again gives the whole photo */

let vDrag = 0, hDrag = 0, vScale = 1, zoomed = false, zoomScale = 1, panX = 0, panY = 0, lastTapAt = 0, zoomOX = 50, zoomOY = 50;
let zoomAnimT = 0, momRun = 0;

const VIEW_MAX_Z = 5, VIEW_DBL_Z = 2.2, VIEW_EASE = 'cubic-bezier(.22,.61,.36,1)';

function paintViewer(animate){
  const feed = $('reelsFeed');
  feed.style.transition = animate ? 'transform .3s ' + VIEW_EASE : 'none';
  feed.style.transform = 'translate3d(calc(' + (-reelIdx * 100) + '% + ' + hDrag + 'px), ' + vDrag + 'px, 0) scale(' + vScale + ')';
  feed.querySelectorAll('video').forEach((v, i) => { if (i !== reelIdx) v.pause(); });
}

function currentPhoto(){
  const sec = $('reelsFeed').querySelectorAll('.reel')[reelIdx];
  return sec ? sec.querySelector('img') : null;
}

/* the photo as it sits on the screen, whole, before any zoom */
function fitBox(){
  const el = currentPhoto();
  if (!el) return null;
  const sec = el.parentElement;
  const bw = sec.clientWidth, bh = sec.clientHeight;
  const ar = (el.naturalWidth && el.naturalHeight) ? (el.naturalWidth / el.naturalHeight) : (bw / bh);
  let w0 = bw, h0 = bw / ar;
  if (h0 > bh) { h0 = bh; w0 = bh * ar; }
  return { bw, bh, w0, h0 };
}

/* how far the photo may be pushed before its own edge would leave the screen */
function panLimits(s){
  const f = fitBox();
  if (!f) return { mx: 0, my: 0 };
  if (s == null) s = zoomScale;
  return { mx: Math.max(0, (f.w0 * s - f.bw) / 2), my: Math.max(0, (f.h0 * s - f.bh) / 2) };
}

function paintZoom(){
  const el = currentPhoto();
  if (!el) return;
  el.style.transformOrigin = '50% 50%';
  el.style.transform = 'translate3d(' + panX + 'px,' + panY + 'px,0) scale(' + zoomScale + ')';
}

function setZoom(s, px, py){
  const was = zoomed;
  zoomScale = s; panX = px; panY = py; zoomed = s > 1.004;
  if (zoomed !== was) swapSharp(zoomed);
  paintZoom();
}

/* the light copy is for swiping; the master is only for looking closely */
function swapSharp(on){
  const img = currentPhoto();
  const it = reelList[reelIdx];
  if (!img || !it || it.kind !== 'photo') return;
  const want = on
    ? ((it.blob && (it.blob.size || 0) < 8000000) ? it.blob : null)
    : (it.display || it.thumb || ((it.blob && (it.blob.size || 0) < 1500000) ? it.blob : null));
  if (!want) return;
  const cur = img.getAttribute('src');
  img.src = URL.createObjectURL(want);
  if (cur && cur.indexOf('blob:') === 0) setTimeout(() => URL.revokeObjectURL(cur), 800);
}

function animateZoom(s, px, py, ms){
  const el = currentPhoto();
  if (!el) return;
  el.style.transition = 'transform ' + (ms || 300) + 'ms ' + VIEW_EASE;
  setZoom(s, px, py);
  clearTimeout(zoomAnimT);
  zoomAnimT = setTimeout(() => { const e = currentPhoto(); if (e) e.style.transition = 'none'; }, (ms || 300) + 40);
}

/* back inside the edges, or back to the whole photo, without a jump */
function settleZoom(){
  let s = Math.min(VIEW_MAX_Z, Math.max(1, zoomScale));
  /* a pinch that ends almost on the whole photo lands on the whole photo */
  if (s < 1.06) s = 1;
  const lim = panLimits(s);
  const px = Math.max(-lim.mx, Math.min(lim.mx, panX));
  const py = Math.max(-lim.my, Math.min(lim.my, panY));
  if (Math.abs(s - zoomScale) > 0.003 || Math.abs(px - panX) > 0.5 || Math.abs(py - panY) > 0.5) animateZoom(s, px, py, 300);
  else { zoomScale = s; zoomed = s > 1.004; paintZoom(); }
}

/* let go while zoomed and the photo keeps going a little, like Photos */
function stopMomentum(){ momRun++; }

function momentum(vx, vy){
  stopMomentum();
  const myRun = momRun;
  let mx = vx * 16.7, my = vy * 16.7;
  const step = () => {
    if (myRun !== momRun) return;
    mx *= 0.94; my *= 0.94;
    if (Math.abs(mx) < 0.4 && Math.abs(my) < 0.4) return;
    const lim = panLimits(zoomScale);
    panX = Math.max(-lim.mx, Math.min(lim.mx, panX + mx));
    panY = Math.max(-lim.my, Math.min(lim.my, panY + my));
    if ((panX <= -lim.mx && mx < 0) || (panX >= lim.mx && mx > 0)) mx = 0;
    if ((panY <= -lim.my && my < 0) || (panY >= lim.my && my > 0)) my = 0;
    paintZoom();
    if (mx || my) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function viewerZoom(on, tapX, tapY){
  if (!on) { animateZoom(1, 0, 0, 300); return; }
  const el = currentPhoto();
  if (!el) return;
  const box = el.parentElement.getBoundingClientRect();
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const s = VIEW_DBL_Z;
  const ox = (tapX == null ? cx : tapX) - cx, oy = (tapY == null ? cy : tapY) - cy;
  const lim = panLimits(s);
  const px = Math.max(-lim.mx, Math.min(lim.mx, ox * (1 - s)));
  const py = Math.max(-lim.my, Math.min(lim.my, oy * (1 - s)));
  animateZoom(s, px, py, 300);
}

function viewerGoTo(i){
  const n = reelList.length;
  const next = Math.min(n - 1, Math.max(0, i));
  if (next !== reelIdx) {
    const el = currentPhoto();
    if (el) el.style.transition = 'none';
  }
  reelIdx = next;
  vDrag = 0; hDrag = 0; vScale = 1;
  paintViewer(true);
  fillViewer();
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
  if (feed.dataset.v === '2') return;
  feed.dataset.v = '2';
  const view = $('reelsView');
  view.addEventListener('gesturestart', (e) => e.preventDefault());

  const FLIP_D = 30, FLIP_V = 0.3, EXIT_D = 64, TAP_MOVE = 14;
  let pts = new Map();
  let mode = null, pinch = null, pinchJustEnded = false;
  let sx = 0, sy = 0, dx = 0, dy = 0, t0 = 0;
  let startPanX = 0, startPanY = 0, lastX = 0, lastY = 0, lastT = 0, vx = 0, vy = 0;

  const centre = () => {
    const el = currentPhoto();
    const sec = el ? el.parentElement : feed.querySelector('.reel');
    const r = sec ? sec.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  };

  const two = () => {
    const a = [...pts.values()];
    const mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
    return { x: mx, y: my, d: Math.max(1, Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y)) };
  };

  function startPinch(){
    if (pts.size < 2) return;
    stopMomentum();
    const m = two(), c = centre();
    pinch = { d0: m.d, m0x: m.x, m0y: m.y, s0: zoomScale, p0x: panX, p0y: panY, cx: c.cx, cy: c.cy };
    mode = 'pinch';
    hDrag = 0; vDrag = 0; vScale = 1;
    view.style.background = '';
    const el = currentPhoto();
    if (el) el.style.transition = 'none';
    paintViewer(false);
  }

  feed.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stopMomentum();
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      mode = 'drag';
      sx = e.clientX; sy = e.clientY; dx = 0; dy = 0; t0 = Date.now();
      startPanX = panX; startPanY = panY;
      lastX = e.clientX; lastY = e.clientY; lastT = t0; vx = 0; vy = 0;
      feed.style.transition = 'none';
      const el = currentPhoto();
      if (el) el.style.transition = 'none';
    } else if (pts.size === 2) {
      pinchJustEnded = false;
      startPinch();
    }
  });

  feed.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (mode === 'pinch' && pts.size >= 2 && pinch) {
      const m = two();
      let s = pinch.s0 * (m.d / pinch.d0);
      if (s > VIEW_MAX_Z) s = VIEW_MAX_Z + (s - VIEW_MAX_Z) * 0.12;      /* gives, then stops */
      else if (s < 1) s = Math.max(0.55, 1 - (1 - s) * 0.5);              /* shrinks with a rubber band */
      /* keep the spot between his fingers under his fingers */
      const ix = (pinch.m0x - pinch.cx - pinch.p0x) / pinch.s0;
      const iy = (pinch.m0y - pinch.cy - pinch.p0y) / pinch.s0;
      const lim = panLimits(s);
      let px = m.x - pinch.cx - ix * s;
      let py = m.y - pinch.cy - iy * s;
      px = Math.max(-lim.mx, Math.min(lim.mx, px));
      py = Math.max(-lim.my, Math.min(lim.my, py));
      setZoom(s, px, py);
      return;
    }

    if (mode !== 'drag' || pts.size > 1) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    const now = Date.now(), dt = Math.max(1, now - lastT);
    vx = (e.clientX - lastX) / dt; vy = (e.clientY - lastY) / dt;
    lastX = e.clientX; lastY = e.clientY; lastT = now;

    if (zoomed) {
      /* zoomed: the finger moves the photo itself, in every direction, easing at the edges */
      const lim = panLimits(zoomScale);
      const soft = (v, m) => (v > m ? m + (v - m) * 0.22 : (v < -m ? -m + (v + m) * 0.22 : v));
      panX = soft(startPanX + dx, lim.mx);
      panY = soft(startPanY + dy, lim.my);
      paintZoom();
      return;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      /* sideways: the photos follow the finger */
      const n = reelList.length;
      hDrag = ((reelIdx === 0 && dx > 0) || (reelIdx === n - 1 && dx < 0)) ? dx * 0.32 : dx;
      vDrag = 0;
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

  function endPointer(e, cancelled){
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);

    if (mode === 'pinch') {
      if (pts.size >= 2) { startPinch(); return; }
      if (pts.size === 1) {
        /* he lifted one finger: the other keeps moving the photo, with no jump */
        const p = [...pts.values()][0];
        settleZoom();
        pinch = null; mode = 'drag'; pinchJustEnded = true;
        sx = p.x; sy = p.y; dx = 0; dy = 0; startPanX = panX; startPanY = panY;
        lastX = p.x; lastY = p.y; lastT = Date.now(); vx = 0; vy = 0; t0 = Date.now();
        return;
      }
      settleZoom();
      pinch = null; mode = null; pinchJustEnded = true;
      return;
    }

    if (mode !== 'drag') return;
    mode = null;
    view.style.background = '';
    const moved = Math.max(Math.abs(dx), Math.abs(dy));

    /* a tap, not a swipe: two taps in a row zoom */
    if (!cancelled && !pinchJustEnded && moved < TAP_MOVE && Date.now() - t0 < 400) {
      const now = Date.now();
      if (now - lastTapAt < 320) {
        viewerZoom(!zoomed, lastX, lastY); lastTapAt = 0;
        if (window.onViewerDoubleTap) window.onViewerDoubleTap();
      } else {
        lastTapAt = now;
        if (window.onViewerTap) window.onViewerTap();
      }
      vDrag = 0; hDrag = 0;
      if (!zoomed) paintViewer(true);
      return;
    }
    pinchJustEnded = false;

    /* zoomed in: dragging only ever moves the photo, it never flips or leaves */
    if (zoomed) {
      const lim = panLimits(zoomScale);
      const outside = panX < -lim.mx || panX > lim.mx || panY < -lim.my || panY > lim.my;
      if (Math.abs(vx) > 0.18 || Math.abs(vy) > 0.18) momentum(vx, vy);
      else if (outside) settleZoom();
      return;
    }

    /* sideways changes the photo, on distance or on a flick */
    const n = reelList.length;
    const dir = dx < 0 ? 1 : -1;
    const flick = Math.abs(vx) > FLIP_V && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy);
    if (!cancelled && Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) >= FLIP_D || flick)) {
      if ((reelIdx === 0 && dir < 0) || (reelIdx === n - 1 && dir > 0)) { hDrag = 0; vDrag = 0; paintViewer(true); return; }
      viewerGoTo(reelIdx + dir);
      return;
    }

    /* pulling down leaves the photos */
    if (!cancelled && dy >= EXIT_D && Math.abs(dy) > Math.abs(dx)) { viewerExitDown(); return; }

    /* nothing far enough: settle back */
    vDrag = 0; hDrag = 0;
    paintViewer(true);
  }

  feed.addEventListener('pointerup', (e) => endPointer(e, false));
  feed.addEventListener('pointercancel', (e) => endPointer(e, true));
}

function closeReels(){
  document.querySelectorAll('#reelsFeed video').forEach(v => v.pause());
  stopMomentum();
  document.querySelectorAll('#reelsFeed img').forEach(i => {
    i.style.transformOrigin = '50% 50%'; i.style.transform = 'translate3d(0,0,0) scale(1)'; i.style.transition = 'none';
  });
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

  const markPicker = () => { try { localStorage.setItem('pickerAt', String(Date.now())); } catch (e) {} };
  const clearPicker = () => { try { localStorage.removeItem('pickerAt'); } catch (e) {} };
  $('importPhotoBtn').onclick = () => { markPicker(); $('photoInput').click(); };
  $('importVideoBtn').onclick = () => { markPicker(); $('videoInput').click(); };
  $('photoInput').onchange = (e) => { clearPicker(); const f = e.target.files; if (f && f.length) importPhotos(f); e.target.value = ''; };
  $('videoInput').onchange = (e) => { clearPicker(); const f = e.target.files; if (f && f.length) importVideos(f); e.target.value = ''; };
  $('reelsBtn').onclick = () => { try { openMemories(); } catch (e) { openReels(listForView(), null); } };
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
  const _dupChip = $('dupChip'); if (_dupChip) _dupChip.onclick = openDupView;
  $('checkBrokenBtn').onclick = checkBroken;
  $('dupClose').onclick = () => $('dupView').classList.add('hidden');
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
