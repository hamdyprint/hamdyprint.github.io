/* ================= كلام تحت الصورة =================
   A pencil in the viewer's bar writes a line under the photo: a name, a date,
   anything.

   v83: the line lives in its own tiny record ('cap:' + id), NOT in the photo's
   record. Writing the photo record again just to save a word is what lost the
   bytes of two photos on the phone: the record came back with its words and its
   date, and with no picture. The photo record is now written once, when the
   picture is imported, and never again for a caption. */

function capSection(){
  const secs = document.querySelectorAll('#reelsFeed .reel');
  return secs[1] || null;
}

/* what the line under this photo is now:
   known=false  -> this build never wrote one, fall back to the word kept inside
                   the photo record by the older builds
   known=true   -> this build owns it; '' means he cleared it, so it stays cleared */
async function capState(id){
  if (!id) return { known: false, text: null };
  try {
    const v = await metaGet('cap:' + id, undefined);
    if (v === undefined) return { known: false, text: null };
    return { known: true, text: (typeof v === 'string' && v) ? v : null };
  } catch (e) { return { known: false, text: null }; }
}

async function capText(id, it){
  const st = await capState(id);
  if (st.known) return st.text;
  return (it && it.caption) ? it.caption : null;
}

async function capPut(id, text){
  if (!id) return false;
  try { await metaSet('cap:' + id, text || ''); return true; } catch (e) { return false; }
}

async function paintCaption(){
  const sec = capSection();
  if (!sec) return;
  const it = (typeof currentItem === 'function') ? currentItem() : null;
  if (!it) { const old = sec.querySelector('.cap'); if (old) old.remove(); return; }
  const text = await capText(it.id, it);
  if (currentItem() !== it) return;            /* the viewer moved while we were reading */
  const sec2 = capSection();
  if (!sec2) return;
  let el = sec2.querySelector('.cap');
  if (!text) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.className = 'cap';
    sec2.appendChild(el);
  }
  el.textContent = text;
}

async function editCaption(){
  const it = (typeof currentItem === 'function') ? currentItem() : null;
  if (!it) return;
  const cur = (await capText(it.id, it)) || '';
  if (currentItem() !== it) return;
  modalOpen({
    title: 'كلام تحت الصورة',
    bodyHtml: '<input id="capInput" class="field center" type="text" maxlength="120" placeholder="اكتب اسم أو أي كلام" value="' + esc(cur) + '">',
    actions: [
      { label: 'احفظ', style: 'primary', onClick: () => saveCaption(it, true) },
      { label: 'امسح الكلام', style: 'soft', onClick: () => saveCaption(it, false) },
      { label: 'إلغاء', style: 'ghost' }
    ]
  });
  setTimeout(() => { const i = document.getElementById('capInput'); if (i) { i.focus(); i.select(); } }, 120);
}

async function saveCaption(it, keep){
  const input = document.getElementById('capInput');
  const text = keep && input ? input.value.trim() : '';
  const ok = await capPut(it.id, text || '');
  if (!ok) { toast('مش قادر أحفظ الكلام.'); return; }
  it.caption = text || null;      /* memory only; the photo record is never written */
  paintCaption();
  toast(text ? 'اتحفظ الكلام.' : 'اتمسح الكلام.');
}

function buildCaptionButton(){
  const bar = document.getElementById('reelsBar');
  if (!bar || bar.querySelector('.bar-caption')) return;
  const b = document.createElement('button');
  b.className = 'bar-btn bar-caption';
  b.setAttribute('aria-label', 'كلام');
  b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4.4 19.6l4.2-1 9.6-9.6a1.9 1.9 0 0 0 0-2.7l-.9-.9a1.9 1.9 0 0 0-2.7 0L5 15l-1 4.2z"/><path d="M13.6 6.4l4 4"/></svg>';
  b.onclick = editCaption;
  const del = bar.querySelector('.bar-delete');
  if (del && del.parentNode) del.parentNode.insertBefore(b, del);
  else bar.appendChild(b);
}

/* captions written by the older builds live inside the photo record: copy them
   into their own record once, and never write the photo record again */
async function migrateCaptions(){
  try {
    const rows = await dbAll('items');
    let n = 0;
    for (const it of rows) {
      if (!it || !it.id || !it.caption) continue;
      const st = await capState(it.id);
      if (!st.known) { await metaSet('cap:' + it.id, it.caption); n++; }
    }
    if (n) console.log('captions moved: ' + n);
  } catch (e) {}
}
setTimeout(migrateCaptions, 1800);

/* keep the line under the photo whenever the viewer moves */
const capOpen = window.openReels;
window.openReels = function (list, startId) {
  const r = capOpen.apply(this, arguments);
  setTimeout(paintCaption, 60);
  return r;
};
const capGo = window.viewerGoTo;
window.viewerGoTo = function (i) {
  const r = capGo.apply(this, arguments);
  setTimeout(paintCaption, 300);
  return r;
};

try { buildCaptionButton(); } catch (e) {}
