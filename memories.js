/* ================= فيديو ذكريات =================
   Pick a few photos from the album, pick a look, add music if he wants, and the
   app draws them into a video on the phone. No editor: three ready looks, one
   length, one button. Everything happens in the browser; nothing is uploaded. */

const MEM_W = 720, MEM_H = 1280, MEM_FPS = 25;

function withTimeout(promise, ms, fallback){
  return Promise.race([
    promise,
    new Promise(res => setTimeout(() => res(fallback), ms))
  ]);
}

const MEM_TEMPLATES = [
  { id: 'memories', name: 'ذكريات', per: 1.8, zoom: 0.12, fade: 0.55, slide: 0, title: 'ذكرياتنا' },
  { id: 'fast', name: 'سريع', per: 1.1, zoom: 0, fade: 0.18, slide: 1, title: '' },
  { id: 'classic', name: 'كلاسيك', per: 2.2, zoom: -0.08, fade: 0.7, slide: 0, title: '' }
];

let mem = { items: [], template: 'memories', audio: null, busy: false, url: null };

function memEl(id){ return document.getElementById(id); }

function buildMemoriesUI(){
  if (memEl('memView')) return;
  const sec = document.createElement('section');
  sec.id = 'memView';
  sec.className = 'screen mem hidden';
  sec.innerHTML = ''
    + '<header class="topbar"><div class="topbar-row">'
    + '<button id="memClose" class="icon-btn" aria-label="رجوع"><svg><use href="#i-close"/></svg></button>'
    + '<span class="app-name">ريلز</span></div>'
    + '<p class="app-sub" id="memCount">اختار من ٣ لـ ٢٠ صورة</p></header>'
    + '<div class="mem-body">'
    + '<div id="memGrid" class="mem-grid"></div>'
    + '<div class="mem-row"><span class="mem-label">الشكل</span><div id="memTemplates" class="mem-chips"></div></div>'
    + '<div class="mem-row"><span class="mem-label">موسيقى</span>'
    + '<button id="memAudioBtn" class="btn outline">اختار موسيقى</button>'
    + '<button id="memAudioClear" class="btn quiet">من غير موسيقى</button>'
    + '<input id="memAudioInput" type="file" accept="audio/*" class="hidden"></div>'
    + '<p class="note" id="memAudioName"></p>'
    + '<button id="memMakeBtn" class="btn primary wide">اعمل الفيديو</button>'
    + '<p class="note" id="memProgress"></p>'
    + '<div id="memResult" class="mem-result hidden">'
    + '<video id="memVideo" playsinline controls></video>'
    + '<div class="mem-row"><button id="memSaveBtn" class="btn primary">احفظ الفيديو</button>'
    + '<button id="memShareBtn" class="btn outline">شارك</button>'
    + '<button id="memAgainBtn" class="btn quiet">واحد تاني</button></div>'
    + '</div>'
    + '</div>';
  document.body.appendChild(sec);

  memEl('memClose').onclick = closeMemories;
  memEl('memAudioBtn').onclick = () => memEl('memAudioInput').click();
  memEl('memAudioClear').onclick = () => { mem.audio = null; memEl('memAudioName').textContent = 'من غير موسيقى'; };
  memEl('memAudioInput').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    mem.audio = f || null;
    memEl('memAudioName').textContent = f ? ('الموسيقى: ' + (f.name || 'ملف')) : 'من غير موسيقى';
    e.target.value = '';
  };
  memEl('memMakeBtn').onclick = makeMemoriesVideo;
  memEl('memSaveBtn').onclick = saveMemoriesVideo;
  memEl('memShareBtn').onclick = shareMemoriesVideo;
  memEl('memAgainBtn').onclick = () => { memEl('memResult').classList.add('hidden'); };
}

async function loadReels(){
  try { const ids = await metaGet('reels', []); mem.items = Array.isArray(ids) ? ids.filter(Boolean) : []; }
  catch (e) { mem.items = []; }
}

async function saveReels(){
  try { await metaSet('reels', mem.items.slice()); } catch (e) {}
}

async function addToReels(ids){
  await loadReels();
  for (const id of ids) if (mem.items.indexOf(id) < 0) mem.items.push(id);
  if (mem.items.length > 60) mem.items = mem.items.slice(0, 60);
  await saveReels();
}

async function openMemories(){
  buildMemoriesUI();
  await loadReels();
  memEl('memResult').classList.add('hidden');
  memEl('memProgress').textContent = '';
  memEl('memAudioName').textContent = mem.audio ? ('الموسيقى: ' + (mem.audio.name || 'ملف')) : 'من غير موسيقى';
  drawMemGrid();
  drawMemTemplates();
  memEl('memView').classList.remove('hidden');
}

function closeMemories(){
  memEl('memView').classList.add('hidden');
  if (mem.url) { try { URL.revokeObjectURL(mem.url); } catch (e) {} mem.url = null; }
}

function drawMemGrid(){
  const grid = memEl('memGrid');
  grid.innerHTML = '';
  const chosen = mem.items.map(id => state.items.find(x => x.id === id)).filter(Boolean);
  memEl('memCount').textContent = chosen.length
    ? (chosen.length + ' صورة في الريلز — دوس على أي صورة تشيلها')
    : 'الريلز فاضي. من الشبكة: دوس «تحديد»، اختار صور، وبعدين «أضف للريلز».';
  if (!chosen.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.style.gridColumn = '1 / -1';
    p.textContent = 'مفيش صور هنا لسه.';
    grid.appendChild(p);
    return;
  }
  for (const it of chosen) {
    const cell = document.createElement('div');
    cell.className = 'mem-cell on';
    const img = document.createElement('img');
    img.loading = 'lazy';
    if (it.thumb) img.src = URL.createObjectURL(it.thumb);
    else if (it.blob) img.src = URL.createObjectURL(it.blob);
    const tick = document.createElement('span');
    tick.className = 'mem-tick';
    tick.textContent = String(mem.items.indexOf(it.id) + 1);
    cell.appendChild(img);
    cell.appendChild(tick);
    cell.onclick = async () => {
      const at = mem.items.indexOf(it.id);
      if (at >= 0) mem.items.splice(at, 1);
      await saveReels();
      drawMemGrid();
    };
    grid.appendChild(cell);
  }
}

function drawMemTemplates(){
  const wrap = memEl('memTemplates');
  wrap.innerHTML = '';
  for (const t of MEM_TEMPLATES) {
    const b = document.createElement('button');
    b.className = 'mem-chip' + (mem.template === t.id ? ' on' : '');
    b.textContent = t.name;
    b.onclick = () => { mem.template = t.id; drawMemTemplates(); };
    wrap.appendChild(b);
  }
}

/* ---------- drawing ---------- */
function memPickMime(){
  const options = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  for (const m of options) {
    try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; } catch (e) {}
  }
  return '';
}

function drawCover(ctx, bmp, scale, alpha, dx){
  const w = bmp.width, h = bmp.height;
  const cover = Math.max(MEM_W / w, MEM_H / h) * scale;
  const dw = w * cover, dh = h * cover;
  ctx.globalAlpha = alpha;
  ctx.drawImage(bmp, (MEM_W - dw) / 2 + (dx || 0), (MEM_H - dh) / 2, dw, dh);
  ctx.globalAlpha = 1;
}

async function makeMemoriesVideo(){
  if (mem.busy) return;
  try { await makeMemoriesVideoInner(); } finally { mem.busy = false; try { memEl('memMakeBtn').disabled = false; } catch (e) {} }
}

async function makeMemoriesVideoInner(){
  if (mem.busy) return;
  const chosen = mem.items.map(id => state.items.find(x => x.id === id)).filter(Boolean);
  if (chosen.length < 3) { toast('اختار ٣ صور على الأقل.'); return; }
  if (!window.MediaRecorder) { modalInfo('المتصفح ده مش قادر يعمل فيديو. جرّب تفتح التطبيق من سفاري.', 'مش ممكن'); return; }

  mem.busy = true;
  memEl('memMakeBtn').disabled = true;
  const prog = memEl('memProgress');
  const tpl = MEM_TEMPLATES.find(t => t.id === mem.template) || MEM_TEMPLATES[0];
  const canvas = document.createElement('canvas');
  canvas.width = MEM_W; canvas.height = MEM_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d0a09';
  ctx.fillRect(0, 0, MEM_W, MEM_H);

  let audioCtx = null, audioSrc = null;
  const stream = canvas.captureStream(MEM_FPS);
  try {
    if (mem.audio) {
      prog.textContent = 'بجهز الموسيقى...';
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const ab = await mem.audio.arrayBuffer();
      const buf = await withTimeout(audioCtx.decodeAudioData(ab), 6000, null);
      if (!buf) throw new Error('audio-timeout');
      const dest = audioCtx.createMediaStreamDestination();
      audioSrc = audioCtx.createBufferSource();
      audioSrc.buffer = buf; audioSrc.loop = true;
      audioSrc.connect(dest);
      const track = dest.stream.getAudioTracks()[0];
      if (track) stream.addTrack(track);
    }
  } catch (e) { audioCtx = null; audioSrc = null; }

  const mime = memPickMime();
  let rec;
  try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3500000 } : { videoBitsPerSecond: 3500000 }); }
  catch (e) { mem.busy = false; memEl('memMakeBtn').disabled = false; prog.textContent = ''; modalInfo('التليفون مش قادر يسجّل الفيديو ده.', 'مش ممكن'); return; }

  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise(res => { rec.onstop = res; });

  // decode every photo first, so nothing stalls in the middle of recording
  prog.textContent = 'بجهز الصور...';
  const bitmaps = [];
  for (let i = 0; i < chosen.length; i++) {
    const it = chosen[i];
    try {
      const src = it.display || it.thumb || it.blob;
      const bmp = await withTimeout(createImageBitmap(src), 8000, null);
      bitmaps.push(bmp);
    } catch (e) { bitmaps.push(null); }
  }

  if (!bitmaps.some(Boolean)) {
    mem.busy = false;
    memEl('memMakeBtn').disabled = false;
    prog.textContent = '';
    modalInfo('الصور دي مش قادرة تتقرا على التليفون. جرّب صور تانية.', 'مش ممكن');
    return;
  }
  rec.start(250);
  if (audioSrc) { try { await audioCtx.resume(); audioSrc.start(); } catch (e) {} }

  const per = tpl.per * 1000;
  const total = bitmaps.length * per;
  const start = performance.now();
  let shown = -1;

  const hardStop = setTimeout(() => { try { rec.stop(); } catch (e) {} }, total + 15000);
  await new Promise(resolve => {
    function frame(){
      const now = performance.now() - start;
      if (now >= total) { resolve(); return; }
      const idx = Math.min(bitmaps.length - 1, Math.floor(now / per));
      const p = (now - idx * per) / per;
      if (idx !== shown) { shown = idx; prog.textContent = 'بيعمل الفيديو... ' + (idx + 1) + ' من ' + bitmaps.length; }

      ctx.fillStyle = '#0d0a09';
      ctx.fillRect(0, 0, MEM_W, MEM_H);
      const cur = bitmaps[idx];
      if (cur) {
        const scale = 1 + tpl.zoom * p;
        const slide = tpl.slide ? (1 - Math.min(1, p * 6)) * MEM_W * 0.35 : 0;
        drawCover(ctx, cur, scale, 1, slide);
      }
      const nxt = bitmaps[idx + 1];
      if (nxt && tpl.fade > 0) {
        const fadeStart = 1 - tpl.fade;
        if (p > fadeStart) {
          const a = (p - fadeStart) / tpl.fade;
          drawCover(ctx, nxt, 1 + tpl.zoom * 0, a, 0);
        }
      }
      if (tpl.title && now < 1600) {
        const a = now < 500 ? now / 500 : (now > 1100 ? Math.max(0, 1 - (now - 1100) / 500) : 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff';
        ctx.font = '600 54px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tpl.title, MEM_W / 2, MEM_H * 0.5);
        ctx.globalAlpha = 1;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });

  clearTimeout(hardStop);
  try { rec.stop(); } catch (e) {}
  await withTimeout(done, 8000, null);
  if (audioSrc) { try { audioSrc.stop(); } catch (e) {} }
  if (audioCtx) { try { await audioCtx.close(); } catch (e) {} }
  bitmaps.forEach(b => { if (b && b.close) b.close(); });

  const type = (mime || 'video/mp4').split(';')[0];
  const blob = new Blob(chunks, { type: type });
  if (!blob.size) {
    mem.busy = false; memEl('memMakeBtn').disabled = false;
    prog.textContent = '';
    modalInfo('الفيديو مطلعش فاضي. جرّب تاني بعد ما تقفل التطبيق وتفتحه.', 'مش ات عمل');
    return;
  }
  if (mem.url) { try { URL.revokeObjectURL(mem.url); } catch (e) {} }
  mem.url = URL.createObjectURL(blob);
  memEl('memVideo').src = mem.url;
  memEl('memResult').classList.remove('hidden');
  prog.textContent = 'خلص. الفيديو ' + Math.round(blob.size / 1048576 * 10) / 10 + ' ميجا، وطوله ' + Math.round(total / 1000) + ' ثانية.';
  mem.busy = false;
  memEl('memMakeBtn').disabled = false;
  try { memEl('memResult').scrollIntoView({ block: 'center' }); } catch (e) {}
}

function memFileName(){
  const t = new Date();
  return 'ذكريات-' + t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2) + '.mp4';
}

function saveMemoriesVideo(){
  if (!mem.url) return;
  const a = document.createElement('a');
  a.href = mem.url;
  a.download = memFileName();
  document.body.appendChild(a); a.click(); a.remove();
  toast('لو مش اتحفظ، دوس مطوّل على الفيديو واختار «حفظ».');
}

async function shareMemoriesVideo(){
  if (!mem.url) return;
  try {
    const blob = await (await fetch(mem.url)).blob();
    const file = new File([blob], memFileName(), { type: blob.type || 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
  } catch (e) {}
  saveMemoriesVideo();
}

/* the button that opens it */
function wireMemoriesButton(){
  const b = document.getElementById('memoriesBtn');
  if (b) b.onclick = openMemories;
}
try { wireMemoriesButton(); } catch (e) {}
