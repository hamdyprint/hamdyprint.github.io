/* ================= وضع التحديد =================
   A small button turns the grid into a picker: tap photos to select them, then
   delete them, share them, or send them straight into the memories video.
   Nothing about the grid or the viewer changes; this only listens to taps. */

let selMode = false;
let selIds = [];

function selCell(){
  const b = document.getElementById('selBar');
  if (!b) return;
  b.querySelector('.sel-count').textContent = selIds.length ? (selIds.length + ' مختارة') : 'اختار صور';
  b.querySelector('.sel-del').disabled = !selIds.length;
  b.querySelector('.sel-share').disabled = !selIds.length;
  b.querySelector('.sel-reel').disabled = selIds.length < 3;
}

function selPaint(){
  for (const cell of document.querySelectorAll('#timeline .cell')) {
    const id = cell.dataset.id;
    const on = id && selIds.indexOf(id) >= 0;
    cell.classList.toggle('sel-on', !!on);
    let tick = cell.querySelector('.sel-tick');
    if (on) {
      if (!tick) {
        tick = document.createElement('span');
        tick.className = 'sel-tick';
        cell.appendChild(tick);
      }
      tick.textContent = String(selIds.indexOf(id) + 1);
    } else if (tick) tick.remove();
  }
  selCell();
}

function selToggle(id){
  const at = selIds.indexOf(id);
  if (at >= 0) selIds.splice(at, 1);
  else selIds.push(id);
  selPaint();
}

function setSelMode(on){
  selMode = !!on;
  selIds = [];
  const bar = document.getElementById('selBar');
  const btn = document.getElementById('selectBtn');
  if (bar) bar.classList.toggle('hidden', !selMode);
  if (btn) btn.classList.toggle('active', selMode);
  document.body.classList.toggle('selecting', selMode);
  selPaint();
}

async function selDelete(){
  if (!selIds.length) return;
  const n = selIds.length;
  modalOpen({
    title: 'تمسح ' + n + ' صورة؟',
    bodyHtml: '<p class="note">هيتشالوا من الألبوم خالص. الصور الأصلية في تطبيق «صور» مش هتتأثر.</p>',
    actions: [
      { label: 'امسح', style: 'danger', onClick: async () => {
          for (const id of selIds.slice()) { try { await dbDel('items', id); } catch (e) {} }
          setSelMode(false);
          await loadData(); renderAll();
          toast('اتمسح ' + n + ' صورة.');
      } },
      { label: 'لا', style: 'ghost' }
    ]
  });
}

async function selShare(){
  if (!selIds.length) return;
  const items = selIds.map(id => state.items.find(x => x.id === id)).filter(it => it && it.blob);
  if (!items.length) { toast('مفيش حاجة تتبعت.'); return; }
  const files = items.slice(0, 20).map((it, i) => new File([it.blob], it.name || ('photo-' + i + '.jpg'), { type: it.blob.type || 'image/jpeg' }));
  try {
    if (navigator.canShare && navigator.canShare({ files: files })) {
      await navigator.share({ files: files });
      return;
    }
  } catch (e) {}
  toast('المشاركة مش متاحة هنا. امسك الصورة في الشبكة وشاركها واحدة واحدة.');
}

function selToReels(){
  if (selIds.length < 3) { toast('اختار ٣ صور على الأقل للريلز.'); return; }
  const ids = selIds.slice();
  setSelMode(false);
  openMemories();
  mem.items = ids.slice(0, 20);
  drawMemGrid();
  document.getElementById('memCount').textContent = ids.length + ' صورة مختارة';
  try { document.getElementById('memMakeBtn').scrollIntoView({ block: 'center' }); } catch (e) {}
}

function buildSelBar(){
  if (document.getElementById('selBar')) return;
  const bar = document.createElement('div');
  bar.id = 'selBar';
  bar.className = 'sel-bar hidden';
  bar.innerHTML = ''
    + '<span class="sel-count">اختار صور</span>'
    + '<button class="sel-btn sel-share" disabled>مشاركة</button>'
    + '<button class="sel-btn sel-reel" disabled>ريلز</button>'
    + '<button class="sel-btn danger sel-del" disabled>حذف</button>'
    + '<button class="sel-btn ghost sel-cancel">إلغاء</button>';
  document.body.appendChild(bar);
  bar.querySelector('.sel-del').onclick = selDelete;
  bar.querySelector('.sel-share').onclick = selShare;
  bar.querySelector('.sel-reel').onclick = selToReels;
  bar.querySelector('.sel-cancel').onclick = () => setSelMode(false);
}

/* a tap in selection mode picks the photo instead of opening it */
const selOpenReels = window.openReels;
window.openReels = function (list, startId) {
  if (selMode) {
    if (startId) selToggle(startId);
    return;
  }
  return selOpenReels(list, startId);
};

function wireSelectButton(){
  buildSelBar();
  const b = document.getElementById('selectBtn');
  if (b) b.onclick = () => setSelMode(!selMode);
}
try { wireSelectButton(); } catch (e) {}
