/* ================= الصور المتكررة =================
   A small word next to «تحديد» opens the duplicates screen. It shows the copies
   of the same photo side by side, marks the oldest one as the original, and lets
   him tick the copies he wants gone or delete every copy in one go.

   What counts as a copy: the same file — the same fingerprint, or (for photos
   imported before the fingerprint existed) the same file name and byte size.
   Two photos that only look alike are NOT copies and never appear here. */

let dupPick = new Set();
let dupUrls = [];

function dupSets(){
  const map = new Map();
  for (const it of state.items) {
    if (!it || it.kind !== 'photo' || it.broken) continue;
    let key = null;
    if (it.hash) key = 'h:' + it.hash;
    else if (it.origSize && it.name) key = 'n:' + it.origSize + ':' + it.name;
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(it);
  }
  const groups = [];
  for (const entry of map) {
    const list = entry[1];
    if (list.length < 2) continue;
    list.sort((a, b) => (a.takenAt || 0) - (b.takenAt || 0) || (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1));
    groups.push({ key: entry[0], list: list, keep: list[0], copies: list.slice(1) });
  }
  groups.sort((a, b) => b.copies.length - a.copies.length);
  return groups;
}

function dupExtra(groups){
  return groups.reduce((n, g) => n + g.copies.length, 0);
}

function dupUrlFor(it){
  const src = it.thumb || it.blob;
  if (!src) return null;
  const u = URL.createObjectURL(src);
  dupUrls.push(u);
  return u;
}

function dupClearUrls(){
  for (const u of dupUrls) { try { URL.revokeObjectURL(u); } catch (e) {} }
  dupUrls = [];
}

function dupFoot(groups){
  const keepIds = new Set(groups.map(g => g.keep.id));
  const picked = [...dupPick].filter(id => !keepIds.has(id));
  const all = groups.reduce((n, g) => n + g.copies.length, 0);
  const b1 = document.getElementById('dupDelSel');
  const b2 = document.getElementById('dupDelAll');
  if (b1) {
    b1.textContent = picked.length ? ('حذف المحدد (' + picked.length + ')') : 'حذف المحدد';
    b1.disabled = picked.length === 0;
  }
  if (b2) {
    b2.textContent = all ? ('حذف كل المتكرر (' + all + ')') : 'حذف كل المتكرر';
    b2.disabled = all === 0;
  }
}

function dupRender(){
  const body = document.getElementById('dupBody');
  if (!body) return;
  dupClearUrls();
  body.innerHTML = '';
  const groups = dupSets();
  const keepIds = new Set(groups.map(g => g.keep.id));
  /* anything ticked that is no longer a copy (or became the original) drops out */
  dupPick = new Set([...dupPick].filter(id => !keepIds.has(id)));

  const sum = document.createElement('p');
  sum.className = 'dup-sum';
  const extra = dupExtra(groups);
  sum.textContent = extra
    ? (extra + (extra === 1 ? ' نسخة زيادة' : ' نسخ زيادة') + ' في ' + groups.length + (groups.length === 1 ? ' مجموعة' : ' مجموعات') + '. الأصل هو الأقدم، ومش بيتشال.')
    : 'مفيش صور مكررة في الألبوم.';
  body.appendChild(sum);

  if (!groups.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.style.padding = '6px 2px';
    p.textContent = 'الصور اللي بتشبه بعض بس مش نفس الملف مش بتتحسب هنا.';
    body.appendChild(p);
    dupFoot(groups);
    return;
  }

  for (const g of groups) {
    const wrap = document.createElement('div');
    wrap.className = 'dup-group';
    const head = document.createElement('p');
    head.className = 'note';
    head.textContent = g.list.length + ' نسخ من نفس الصورة — دوس على أي نسخة تختارها';
    wrap.appendChild(head);
    const row = document.createElement('div');
    row.className = 'dup-row';
    for (const it of g.list) {
      const isKeep = it === g.keep;
      const tile = document.createElement('div');
      tile.className = 'dup-tile' + (isKeep ? ' is-keep' : '');
      if (!isKeep && dupPick.has(it.id)) tile.classList.add('is-pick');
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = '';
      const u = dupUrlFor(it);
      if (u) img.src = u;
      tile.appendChild(img);

      const badge = document.createElement('span');
      badge.className = 'dup-badge' + (isKeep ? ' orig' : '');
      badge.textContent = isKeep ? 'الأصل' : 'نسخة';
      tile.appendChild(badge);

      if (!isKeep) {
        const tick = document.createElement('span');
        tick.className = 'dup-tick';
        tick.textContent = dupPick.has(it.id) ? '✓' : '';
        tile.appendChild(tick);
        tile.onclick = () => {
          if (dupPick.has(it.id)) dupPick.delete(it.id);
          else dupPick.add(it.id);
          tile.classList.toggle('is-pick', dupPick.has(it.id));
          tick.textContent = dupPick.has(it.id) ? '✓' : '';
          dupFoot(dupSets());
        };
      }
      row.appendChild(tile);
    }
    wrap.appendChild(row);
    body.appendChild(wrap);
  }
  dupFoot(groups);
}

async function dupDelete(ids){
  const keepIds = new Set(dupSets().map(g => g.keep.id));
  const gone = ids.filter(id => !keepIds.has(id));
  if (!gone.length) return;
  for (const id of gone) {
    try { await dbDel('items', id); } catch (e) {}
    try { await metaSet('cap:' + id, ''); } catch (e) {}
  }
  dupPick = new Set();
  await loadData();
  renderAll();
  dupRender();
  toast(gone.length === 1 ? 'اتمسحت نسخة واحدة.' : ('اتمسحوا ' + gone.length + ' نسخة.'));
}

function dupConfirm(ids, all){
  const keepIds = new Set(dupSets().map(g => g.keep.id));
  const gone = ids.filter(id => !keepIds.has(id));
  if (!gone.length) return;
  modalOpen({
    title: all ? 'تحذف كل المتكرر؟' : ('تحذف ' + gone.length + ' صورة؟'),
    bodyHtml: '<p class="note">' + (gone.length === 1 ? 'هتتشال نسخة واحدة' : ('هتتشال ' + gone.length + ' نسخة')) +
      ' من الألبوم خالص. نسخة واحدة من كل صورة هتفضل زي ما هي، والأصل مش هيتلمس.</p>',
    actions: [
      { label: 'احذف', style: 'danger', onClick: () => dupDelete(gone) },
      { label: 'لا', style: 'ghost' }
    ]
  });
}

function dupOpen(){
  const groups = dupSets();
  dupPick = new Set();
  for (const g of groups) for (const c of g.copies) dupPick.add(c.id);
  dupRender();
  document.getElementById('dupView').classList.remove('hidden');
}

/* the old chip is replaced by the word next to «تحديد» */
window.renderDupChip = function () {
  const chip = document.getElementById('dupChip');
  if (chip) chip.classList.add('hidden');
};

(function dupWire(){
  const word = document.getElementById('dupWord');
  if (word) word.onclick = dupOpen;
  const close = document.getElementById('dupClose');
  if (close) close.onclick = () => document.getElementById('dupView').classList.add('hidden');
  const sel = document.getElementById('dupDelSel');
  if (sel) sel.onclick = () => dupConfirm([...dupPick], false);
  const all = document.getElementById('dupDelAll');
  if (all) all.onclick = () => {
    const ids = [];
    for (const g of dupSets()) for (const c of g.copies) ids.push(c.id);
    dupConfirm(ids, true);
  };
})();
