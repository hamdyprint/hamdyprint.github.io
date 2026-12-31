/* ================= gallery, modelled on the iPhone Photos app =================
   A plain grid with a date heading over each day, three across, newest first,
   and only the cells that are on screen are ever built. The photo viewer keeps
   its own engine (swipe, pinch, double tap, pull down) and gains the bottom bar
   and the slide-up opening that Photos has. Storage is untouched: this file
   only draws what is already in the album. */

/* ---------- dates ---------- */
const GAL_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function dayKey(ts){
  const d = new Date(ts || Date.now());
  return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
}

function dayLabel(ts){
  const d = new Date(ts || Date.now());
  const now = new Date();
  const today = dayKey(now.getTime());
  const yest = dayKey(now.getTime() - 86400000);
  const k = dayKey(ts);
  if (k === today) return 'اليوم';
  if (k === yest) return 'أمس';
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.getDate() + ' ' + GAL_MONTHS[d.getMonth()] + (sameYear ? '' : ' ' + d.getFullYear());
}

/* ---------- the grid ---------- */
let vgal = null, vgalRaf = 0;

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
  if (!list.length) { vgal = null; vgrid = null; return; }

  const host = document.createElement('div');
  host.className = 'vgrid-host';
  wrap.appendChild(host);
  vgal = { list, host, cells: new Map(), heads: new Map(), cols: 3, cellW: 0, cellH: 0, gap: 3, rows: [] };
  vgrid = null;
  layoutGal();
  paintGal();
}

function buildGalRows(){
  const groups = [];
  let cur = null;
  for (const it of vgal.list) {
    const k = dayKey(it.takenAt);
    if (!cur || cur.key !== k) { cur = { key: k, label: dayLabel(it.takenAt), items: [] }; groups.push(cur); }
    cur.items.push(it);
  }
  const rows = [];
  let y = 0;
  const all = [];
  for (const g of groups) for (const it of g.items) all.push(it);
  for (let i = 0; i < all.length; i += vgal.cols) {
    rows.push({ type: 'r', items: all.slice(i, i + vgal.cols), y: y, h: vgal.cellH });
    y += vgal.cellH + vgal.gap;
  }
  vgal.rows = rows;
  vgal.totalH = Math.max(0, y);
}

function layoutGal(){
  if (!vgal) return;
  vgal.host.style.position = 'relative';
  vgal.host.style.margin = '0 -20px';
  const w = vgal.host.getBoundingClientRect().width || window.innerWidth;
  vgal.cellW = Math.max(60, (w - vgal.gap * (vgal.cols - 1)) / vgal.cols);
  vgal.cellH = vgal.cellW;
  buildGalRows();
  vgal.host.style.height = vgal.totalH + 'px';
}

function paintGal(){
  if (!vgal) return;
  const top = vgal.host.getBoundingClientRect().top + window.scrollY;
  const y0 = window.scrollY - top - 400;
  const y1 = window.scrollY + window.innerHeight - top + 400;
  const keep = new Set();

  for (const row of vgal.rows) {
    if (row.y + row.h < y0 || row.y > y1) continue;
    if (row.type === 'h') {
      keep.add('h' + row.y);
      let el = vgal.heads.get('h' + row.y);
      if (!el) {
        el = document.createElement('div');
        el.className = 'day-head';
        el.style.cssText = 'position:absolute;right:20px;left:20px;top:' + row.y + 'px;height:38px;' +
          'display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:var(--ink)';
        el.textContent = row.label;
        vgal.host.appendChild(el);
        vgal.heads.set('h' + row.y, el);
      }
    } else {
      row.items.forEach((it, col) => {
        const key = it.id;
        keep.add(key);
        let cell = vgal.cells.get(key);
        if (!cell) {
          cell = makeCell(it, vgal.list);
          cell.style.position = 'absolute';
          cell.style.top = row.y + 'px';
          cell.style.right = (col * (vgal.cellW + vgal.gap)) + 'px';
          cell.style.width = vgal.cellW + 'px';
          cell.style.height = vgal.cellH + 'px';
          vgal.host.appendChild(cell);
          vgal.cells.set(key, cell);
        }
      });
    }
  }
  for (const [k, el] of vgal.cells) { if (!keep.has(k)) { releaseCell(el); el.remove(); vgal.cells.delete(k); } }
  for (const [k, el] of vgal.heads) { if (!keep.has(k)) { el.remove(); vgal.heads.delete(k); } }
}

function scheduleGalPaint(){
  if (!vgal || vgalRaf) return;
  vgalRaf = requestAnimationFrame(() => { vgalRaf = 0; paintGal(); });
}

window.addEventListener('scroll', scheduleGalPaint, { passive: true });
window.addEventListener('resize', () => { if (vgal) { layoutGal(); paintGal(); } });

/* ---------- the viewer: three photos in the page, never the whole album ----------
   The old viewer put every photo in one long strip; with a thousand photos that
   strip was hundreds of thousands of pixels wide and the phone choked on it.
   This one keeps the previous, the current and the next, and swaps them as he
   moves, so the page is the same weight with ten photos or with ten thousand. */
let galSlots = [];

window.openReels = function (list, startId) {
  if (!list || !list.length) return;
  reelList = list;
  reelIdx = Math.max(0, list.findIndex(x => x.id === startId));
  const feed = $('reelsFeed');
  feed.innerHTML = '';
  galSlots = [];
  for (let s = 0; s < 3; s++) {
    const sec = document.createElement('section');
    sec.className = 'reel';
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.onerror = () => {
      img.style.background = 'linear-gradient(135deg,#2a1a22,#16100f)';
      img.removeAttribute('src');
      try { markMissing(sec, reelList[reelIdx]); } catch (e) {}
    };
    sec.appendChild(img);
    feed.appendChild(sec);
    galSlots.push({ sec: sec, img: img, id: null });
  }
  vDrag = 0; hDrag = 0; vScale = 1; zoomed = false; zoomScale = 1; panX = 0; panY = 0; lastTapAt = 0;
  feed.style.opacity = '1';
  $('reelsView').classList.remove('hidden');
  paintSlots();
  feed.style.transition = 'none';
  paintViewer(false);
  bindViewer();
  const view = $('reelsView');
  view.style.transition = 'none';
  view.style.transform = 'translateY(100%)';
  requestAnimationFrame(() => {
    view.style.transition = 'transform .28s cubic-bezier(.22,.61,.36,1)';
    view.style.transform = 'translateY(0)';
  });
  paintBar();
};

/* slot 0 is the one before, slot 1 the one he is looking at, slot 2 the next */
function paintSlots(){
  for (let s = 0; s < galSlots.length; s++) {
    const it = reelList[reelIdx + (s - 1)];
    const slot = galSlots[s];
    if (!it) {
      slot.img.removeAttribute('src');
      slot.img.style.visibility = 'hidden';
      slot.id = null;
      continue;
    }
    slot.img.style.visibility = '';
    slot.img.style.transform = 'none';
    const stale = slot.sec.querySelector('.missing-note');
    if (stale) stale.remove();
    if (slot.id === it.id) continue;
    slot.id = it.id;
    const src = viewerSource(it);
    if (src) {
      slot.img.style.background = '';
      slot.img.src = URL.createObjectURL(src);
    } else {
      slot.img.removeAttribute('src');
      slot.img.style.background = 'linear-gradient(135deg,#2a1a22,#16100f)';
      if (s === 1) markMissing(slot.sec, it);
    }
  }
}

window.currentPhoto = function () {
  return galSlots[1] ? galSlots[1].img : null;
};

window.paintViewer = function (animate) {
  const feed = $('reelsFeed');
  feed.style.transition = animate ? 'transform .3s ' + VIEW_EASE : 'none';
  feed.style.transform = 'translate3d(calc(-100% + ' + hDrag + 'px), ' + vDrag + 'px, 0) scale(' + vScale + ')';
};

window.viewerGoTo = function (i) {
  const n = reelList.length;
  const next = Math.min(n - 1, Math.max(0, i));
  if (next === reelIdx) { hDrag = 0; paintViewer(true); return; }
  const feed = $('reelsFeed');
  const out = next > reelIdx ? -200 : 0;
  feed.style.transition = 'transform .2s ' + VIEW_EASE;
  feed.style.transform = 'translate3d(' + out + '%, 0, 0)';
  setTimeout(() => {
    reelIdx = next;
    vDrag = 0; hDrag = 0; vScale = 1;
    feed.style.transition = 'none';
    paintSlots();
    feed.style.transform = 'translate3d(-100%, 0, 0)';
    paintBar();
  }, 200);
};

window.viewerExitDown = function () {
  const feed = $('reelsFeed');
  const h = Math.max(window.innerHeight, 480);
  feed.style.transition = 'transform .26s cubic-bezier(.32,.72,.32,1), opacity .26s ease';
  feed.style.transform = 'translate3d(-100%, ' + h + 'px, 0) scale(.6)';
  feed.style.opacity = '0';
  setTimeout(() => {
    closeReels();
    vDrag = 0; hDrag = 0; vScale = 1;
    feed.style.transition = 'none';
    feed.style.opacity = '1';
    paintViewer(false);
  }, 270);
};

function currentItem(){
  return reelList && reelList[reelIdx] ? reelList[reelIdx] : null;
}

function paintBar(){
  const bar = $('reelsBar');
  if (!bar) return;
  const it = currentItem();
  const counter = bar.querySelector('.bar-count');
  if (counter) counter.textContent = (reelIdx + 1) + ' / ' + reelList.length;
  const dl = bar.querySelector('.bar-date');
  if (dl) dl.textContent = it ? dayLabel(it.takenAt) : '';
}

const galGoTo = viewerGoTo;
window.viewerGoTo = function (i) {
  galGoTo(i);
  paintBar();
};

async function shareCurrent(){
  const it = currentItem();
  if (!it || !it.blob) { toast('الصورة دي مش موجودة.'); return; }
  const name = it.name || ('photo-' + (it.id || 'x') + '.jpg');
  try {
    const file = new File([it.blob], name, { type: it.blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
  } catch (e) {}
  try {
    const url = URL.createObjectURL(it.blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) { toast('مش قادر أشارك الصورة دي.'); }
}

function deleteCurrent(){
  const it = currentItem();
  if (!it) return;
  modalOpen({
    title: 'تمسح الصورة دي؟',
    bodyHtml: '<p class="note">هتتشال من الألبوم خالص.</p>',
    actions: [
      { label: 'امسح', style: 'danger', onClick: async () => {
          await dbDel('items', it.id);
          $('reelsView').classList.add('hidden');
          await loadData(); renderAll();
          toast('اتمسحت.');
      } },
      { label: 'لا', style: 'ghost' }
    ]
  });
}

function closeViewer(){
  const view = $('reelsView');
  view.style.transition = 'transform .22s ease-in';
  view.style.transform = 'translateY(100%)';
  setTimeout(() => {
    view.classList.add('hidden');
    view.style.transition = 'none';
    view.style.transform = '';
  }, 220);
}

function wireBar(){
  const bar = $('reelsBar');
  if (!bar) return;
  bar.querySelector('.bar-share').onclick = shareCurrent;
  bar.querySelector('.bar-delete').onclick = deleteCurrent;
  bar.querySelector('.bar-close').onclick = closeViewer;
  const old = $('reelsClose');
  if (old) old.onclick = closeViewer;
}

/* wire the bar once the page is ready */
try { wireBar(); } catch (e) {}
document.addEventListener('visibilitychange', () => { try { if (!document.hidden) paintBar(); } catch (e) {} });
