/* ================= كلام تحت الصورة =================
   A pencil in the viewer's bar writes a line under the photo: a name, a date,
   anything. It is saved on the photo itself, so it is still there tomorrow. */

function capSection(){
  const secs = document.querySelectorAll('#reelsFeed .reel');
  return secs[1] || null;
}

function paintCaption(){
  const sec = capSection();
  if (!sec) return;
  const it = (typeof currentItem === 'function') ? currentItem() : null;
  let el = sec.querySelector('.cap');
  if (!it || !it.caption) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.className = 'cap';
    sec.appendChild(el);
  }
  el.textContent = it.caption;
}

function editCaption(){
  const it = (typeof currentItem === 'function') ? currentItem() : null;
  if (!it) return;
  modalOpen({
    title: 'كلام تحت الصورة',
    bodyHtml: '<input id="capInput" class="field center" type="text" maxlength="120" placeholder="اكتب اسم أو أي كلام" value="' + esc(it.caption || '') + '">',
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
  it.caption = text || null;
  try { await dbPut('items', it); } catch (e) { toast('مش قادر أحفظ الكلام.'); }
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
  setTimeout(paintCaption, 280);
  return r;
};

try { buildCaptionButton(); } catch (e) {}
