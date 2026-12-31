/* ================= shared helpers: db, exif, compress, zip, pdf ================= */

/* ---------- IndexedDB ---------- */
const DB_NAME = 'albumna';
const DB_VER = 2;
let _db = null;

function openDB(){
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('items')) {
        const s = db.createObjectStore('items', { keyPath: 'id' });
        s.createIndex('takenAt', 'takenAt');
        s.createIndex('kind', 'kind');
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      if (!db.objectStoreNames.contains('albums')) db.createObjectStore('albums', { keyPath: 'id' });
      /* files waiting to be turned into album items: bytes only, no decoding yet */
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
    };
    req.onsuccess = () => { _db = req.result; res(_db); };
    req.onerror = () => rej(req.error);
  });
}

async function dbAll(store){
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const r = tx.objectStore(store).getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}
async function dbGet(store, key){
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const r = tx.objectStore(store).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function dbPut(store, val){
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(val);
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  });
}
async function dbCount(store){
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const r = tx.objectStore(store).count();
    r.onsuccess = () => res(r.result || 0);
    r.onerror = () => rej(r.error);
  });
}
async function dbDel(store, key){
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  });
}
async function dbClear(store){
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  });
}

/* meta helpers */
async function metaGet(k, dflt){
  const row = await dbGet('meta', k);
  return row ? row.v : dflt;
}
async function metaSet(k, v){ return dbPut('meta', { k, v }); }

/* ---------- ids ---------- */
function uid(){
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

/* ---------- Arabic dates ---------- */
const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function monthLabel(y, m){ return AR_MONTHS[m] + ' ' + y; }
function fullDate(ts){
  const d = new Date(ts);
  const h = d.getHours(), mi = d.getMinutes();
  const ampm = h < 12 ? 'ص' : 'م';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return d.getDate() + ' ' + AR_MONTHS[d.getMonth()] + ' ' + d.getFullYear() +
         ' — ' + hh + ':' + String(mi).padStart(2,'0') + ' ' + ampm;
}
function shortDate(ts){
  const d = new Date(ts);
  return d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
}

/* ---------- EXIF date ---------- */
function exifDateFromJpeg(buffer){
  try {
    const view = new DataView(buffer);
    if (view.getUint16(0, false) !== 0xFFD8) return null;
    let off = 2;
    while (off < view.byteLength - 4) {
      if (view.getUint8(off) !== 0xFF) { off++; continue; }
      const marker = view.getUint8(off + 1);
      const size = view.getUint16(off + 2, false);
      if (marker === 0xE1) {
        const start = off + 4;
        if (view.getUint32(start, false) === 0x45786966) { // "Exif"
          const tiff = start + 6;
          const little = view.getUint16(tiff, false) === 0x4949;
          const ifd0 = tiff + view.getUint32(tiff + 4, little);
          const readTag = (dirStart) => {
            const count = view.getUint16(dirStart, little);
            let out = {};
            for (let i = 0; i < count; i++) {
              const entry = dirStart + 2 + i * 12;
              const tag = view.getUint16(entry, little);
              const type = view.getUint16(entry + 2, little);
              const num = view.getUint32(entry + 4, little);
              if (type === 2 && num <= 4) {
                out[tag] = String.fromCharCode(view.getUint8(entry+8), view.getUint8(entry+9),
                  view.getUint8(entry+10), view.getUint8(entry+11)).replace(/\0.*$/,'');
              } else if (type === 2) {
                const vOff = tiff + view.getUint32(entry + 8, little);
                let s = '';
                for (let j = 0; j < num && vOff + j < view.byteLength; j++) {
                  const c = view.getUint8(vOff + j);
                  if (c === 0) break;
                  s += String.fromCharCode(c);
                }
                out[tag] = s;
              } else if (type === 4) {
                out[tag] = view.getUint32(entry + 8, little);
              }
            }
            return out;
          };
          const ifd0Tags = readTag(ifd0);
          let dateStr = ifd0Tags[0x0132] || null; // DateTime
          if (ifd0Tags[0x8769]) {
            const exifIfd = tiff + ifd0Tags[0x8769];
            const exifTags = readTag(exifIfd);
            if (exifTags[0x9003]) dateStr = exifTags[0x9003]; // DateTimeOriginal
            else if (exifTags[0x9004]) dateStr = exifTags[0x9004];
          }
          if (!dateStr) return null;
          const m = dateStr.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
          if (!m) return null;
          const d = new Date(+m[1], +m[2]-1, +m[3], +m[4], +m[5], +m[6]);
          return isNaN(d.getTime()) ? null : d.getTime();
        }
      }
      off += 2 + size;
    }
  } catch (e) { /* ignore */ }
  return null;
}

/* ---------- EXIF gps ---------- */
function exifGpsFromJpeg(buffer){
  try {
    const view = new DataView(buffer);
    if (view.getUint16(0, false) !== 0xFFD8) return null;
    let off = 2;
    while (off < view.byteLength - 4) {
      if (view.getUint8(off) !== 0xFF) { off++; continue; }
      const marker = view.getUint8(off + 1);
      const size = view.getUint16(off + 2, false);
      if (marker === 0xE1) {
        const start = off + 4;
        if (view.getUint32(start, false) === 0x45786966) {
          const tiff = start + 6;
          const little = view.getUint16(tiff, false) === 0x4949;
          const ifd0 = tiff + view.getUint32(tiff + 4, little);
          const readEntries = (dirStart) => {
            const out = {};
            if (dirStart + 2 > view.byteLength) return out;
            const count = view.getUint16(dirStart, little);
            for (let i = 0; i < count; i++) {
              const entry = dirStart + 2 + i * 12;
              if (entry + 12 > view.byteLength) break;
              const tag = view.getUint16(entry, little);
              const type = view.getUint16(entry + 2, little);
              const num = view.getUint32(entry + 4, little);
              if (type === 2 && num <= 4) {
                let s2 = '';
                for (let k = 0; k < 4; k++) {
                  const c = view.getUint8(entry + 8 + k);
                  if (!c) break;
                  s2 += String.fromCharCode(c);
                }
                out[tag] = s2;
              } else if (type === 2) {
                const vOff = tiff + view.getUint32(entry + 8, little);
                let s2 = '';
                for (let j = 0; j < num && vOff + j < view.byteLength; j++) {
                  const c = view.getUint8(vOff + j);
                  if (!c) break;
                  s2 += String.fromCharCode(c);
                }
                out[tag] = s2;
              } else if (type === 4) {
                out[tag] = view.getUint32(entry + 8, little);
              } else if (type === 5) {
                const vOff = tiff + view.getUint32(entry + 8, little);
                const vals = [];
                for (let j = 0; j < num; j++) {
                  const n = view.getUint32(vOff + j * 8, little);
                  const d = view.getUint32(vOff + j * 8 + 4, little);
                  vals.push(d ? n / d : 0);
                }
                out[tag] = vals;
              }
            }
            return out;
          };
          const tags = readEntries(ifd0);
          if (!tags[0x8825]) return null;
          const g = readEntries(tiff + tags[0x8825]);
          if (!Array.isArray(g[2]) || !Array.isArray(g[4])) return null;
          const toDeg = v => v[0] + (v[1] || 0) / 60 + (v[2] || 0) / 3600;
          let lat = toDeg(g[2]), lon = toDeg(g[4]);
          if (g[1] === 'S') lat = -lat;
          if (g[3] === 'W') lon = -lon;
          if (!isFinite(lat) || !isFinite(lon) || (!lat && !lon)) return null;
          return { lat, lon };
        }
      }
      off += 2 + size;
    }
  } catch (e) { /* ignore */ }
  return null;
}

/* ---------- image compress ---------- */
/* quality: a JPEG that is already big enough is stored exactly as it came in,
   so the copy in the album is the same file he took. Only bigger or non-JPEG
   files are re-encoded, and then at 4096px / 92% which is visually identical. */
const MAX_EDGE = 4096;
const THUMB_EDGE = 420;
const DISPLAY_EDGE = 1280;   /* the copy the viewer shows: plenty for a phone screen */
const JPEG_Q = 0.92;
const KEEP_ORIGINAL_MAX_EDGE = 4096;
const KEEP_ORIGINAL_MAX_BYTES = 15 * 1024 * 1024;

/* decoding must never hang forever: if the phone will not read the photo, say so */
function loadImage(file, timeoutMs){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    let done = false, timer = null;
    const finish = (fn, val) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try { URL.revokeObjectURL(url); } catch (e) {}
      fn(val);
    };
    timer = setTimeout(() => finish(rej, new Error('image decode timeout')), timeoutMs || 20000);
    img.onload = () => finish(res, img);
    img.onerror = () => finish(rej, new Error('image decode failed'));
    img.src = url;
  });
}

function isJpegFile(file){
  const t = (file.type || '').toLowerCase();
  const n = (file.name || '').toLowerCase();
  return t === 'image/jpeg' || t === 'image/jpg' || /\.jpe?g$/.test(n);
}

/* the iPhone refuses any canvas bigger than this, so nothing we draw may pass it */
const CANVAS_MAX_PX = 16777216;

function freeCanvas(c){ try { if (c) { c.width = 0; c.height = 0; } } catch (e) {} }

/* draw into a canvas of the size we want, stepping down first when the photo is
   bigger than the phone allows, and giving the canvas back straight away */
async function canvasFromImage(img, tw, th){
  let src = img;
  let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  while (w * h > CANVAS_MAX_PX) {
    const k = Math.sqrt(CANVAS_MAX_PX / (w * h)) * 0.98;
    const nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k));
    const mid = document.createElement('canvas');
    mid.width = nw; mid.height = nh;
    mid.getContext('2d').drawImage(src, 0, 0, nw, nh);
    if (src !== img) freeCanvas(src);
    src = mid; w = nw; h = nh;
  }
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, tw, th);
  if (src !== img) freeCanvas(src);
  return c;
}

function withTimeout(p, ms, label){
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(label || 'timeout')), ms))]);
}

async function blobFromCanvas(canvas, q){
  /* the phone can sit on an encode for ever; a photo must never hold the queue */
  const blob = await withTimeout(new Promise(r => canvas.toBlob(r, 'image/jpeg', q)), 9000, 'encode-timeout');
  freeCanvas(canvas);
  if (!blob) throw new Error('canvas-encode-failed');
  return blob;
}

async function compressImage(file){
  let img;
  try {
    img = await loadImage(file, 20000);
  } catch (e) {
    /* the phone could not read it (HEIC and friends): keep the bytes exactly as they are,
       so the photo is still in the album and the browser can show it itself */
    return { blob: file, thumb: null, w: 0, h: 0, origW: 0, origH: 0, keptOriginal: true, noDecode: true };
  }
  try {
    const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) throw new Error('image-decode-failed');
    let blob, w, h, kept = false;
    if (isJpegFile(file) && Math.max(w0, h0) <= KEEP_ORIGINAL_MAX_EDGE && file.size <= KEEP_ORIGINAL_MAX_BYTES) {
      /* the original bytes are the album copy: nothing is thrown away */
      blob = file; w = w0; h = h0; kept = true;
    } else {
      const scale = Math.min(1, MAX_EDGE / Math.max(w0, h0));
      w = Math.round(w0 * scale); h = Math.round(h0 * scale);
      blob = await blobFromCanvas(await canvasFromImage(img, w, h), JPEG_Q);
    }

    const tScale = Math.min(1, THUMB_EDGE / Math.max(w0, h0));
    const tw = Math.max(1, Math.round(w0 * tScale)), th = Math.max(1, Math.round(h0 * tScale));
    const thumb = await blobFromCanvas(await canvasFromImage(img, tw, th), 0.7);

    /* the viewer's copy is made here, from the picture we already decoded: one
       decode per photo instead of two, and small enough to open instantly */
    const dScale = Math.min(1, DISPLAY_EDGE / Math.max(w0, h0));
    let display = null;
    if (dScale <= 0.94) {
      const dw = Math.max(1, Math.round(w0 * dScale)), dh = Math.max(1, Math.round(h0 * dScale));
      display = await blobFromCanvas(await canvasFromImage(img, dw, dh), 0.72);
    }

    return { blob, thumb, display, w, h, origW: w0, origH: h0, keptOriginal: kept };
  } finally {
    try { img.src = ''; } catch (e) {}
  }
}

/* what went wrong with one photo, so the app can say something true instead of "failed" */
function importErrorKind(e){
  const name = (e && e.name) || '';
  const msg = String((e && e.message) || e || '');
  if (name === 'QuotaExceededError' || /quota|storage/i.test(name + ' ' + msg)) return 'quota';
  if (/decode|encode|canvas|image/i.test(name + ' ' + msg)) return 'image';
  return 'other';
}

/* a photo the phone sent without a type still counts if its name looks like one */
function looksLikePhoto(f){
  const t = (f && f.type) || '';
  if (t) return t.startsWith('image/');
  return /\.(jpe?g|png|heic|heif|webp|gif|tiff?|bmp|dng)$/i.test((f && f.name) || '');
}
function looksLikeVideo(f){
  const t = (f && f.type) || '';
  if (t) return t.startsWith('video/');
  return /\.(mp4|mov|m4v|webm|avi|3gp|mkv)$/i.test((f && f.name) || '');
}

/* the date a video was actually filmed, read from the file itself (mp4/mov),
   so rebuilding from a backup does not scramble the timeline */
async function videoCreatedAt(file){
  try {
    const head = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
    const dv = new DataView(head);
    const len = dv.byteLength;
    const str = (o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
    const find = (type, from, to) => {
      for (let i = from; i + 8 <= to; i++) {
        if (dv.getUint8(i + 4) === type.charCodeAt(0) && dv.getUint8(i + 5) === type.charCodeAt(1) &&
            dv.getUint8(i + 6) === type.charCodeAt(2) && dv.getUint8(i + 7) === type.charCodeAt(3)) return i;
      }
      return -1;
    };
    const moov = find('moov', 0, len - 8);
    if (moov < 0) return null;
    const mvhd = find('mvhd', moov, len - 8);
    if (mvhd < 0) return null;
    const version = dv.getUint8(mvhd + 8);
    let secs;
    if (version === 1) {
      const hi = dv.getUint32(mvhd + 12), lo = dv.getUint32(mvhd + 16);
      secs = hi * 4294967296 + lo;
    } else {
      secs = dv.getUint32(mvhd + 12);
    }
    if (!secs) return null;
    const ms = (secs - 2082844800) * 1000;   /* 1904-01-01 -> 1970-01-01 */
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    if (isNaN(ms) || y < 1990 || y > 2100) return null;
    return ms;
  } catch (e) { return null; }
}

/* ---------- crc32 ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes){
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* ---------- ZIP (store only), built from blobs without loading them all ---------- */
async function crc32OfBlob(blob){
  const CH = 4 * 1024 * 1024;
  let c = 0xFFFFFFFF;
  for (let pos = 0; pos < blob.size; pos += CH) {
    const buf = new Uint8Array(await blob.slice(pos, Math.min(pos + CH, blob.size)).arrayBuffer());
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    await new Promise(r => setTimeout(r, 0));
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* entries: [{name, blob}] — each blob is read in slices, never all at once */
async function buildZipFromBlobs(entries, onStep){
  const parts = [];
  const central = [];
  let offset = 0;
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;

  for (let k = 0; k < entries.length; k++) {
    const e = entries[k];
    const blob = e.blob;
    const crc = await crc32OfBlob(blob);
    const nameBytes = enc.encode(e.name);
    const lh = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true);
    dv.setUint16(10, dosTime, true);
    dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, blob.size, true);
    dv.setUint32(22, blob.size, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);
    parts.push(lh, blob);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(ch.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, 0x0800, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint16(12, dosTime, true);
    cdv.setUint16(14, dosDate, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, blob.size, true);
    cdv.setUint32(24, blob.size, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    central.push(ch);

    offset += lh.length + blob.size;
    if (onStep) onStep(k + 1, entries.length);
    await new Promise(r => setTimeout(r, 0));
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const edv = new DataView(end.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

/* ---------- ZIP (store only) ---------- */
async function buildZip(entries){
  // entries: [{name, data:Uint8Array}]
  const chunks = [];
  const central = [];
  let offset = 0;
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;

  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const crc = crc32(e.data);
    const lh = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true); // utf8 names
    dv.setUint16(8, 0, true);      // store
    dv.setUint16(10, dosTime, true);
    dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, e.data.length, true);
    dv.setUint32(22, e.data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);
    chunks.push(lh, e.data);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(ch.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, 0x0800, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint16(12, dosTime, true);
    cdv.setUint16(14, dosDate, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, e.data.length, true);
    cdv.setUint32(24, e.data.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    central.push(ch);

    offset += lh.length + e.data.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const edv = new DataView(end.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}

/* ---------- PDF of images ---------- */
function jpegSize(bytes){
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xFF) { i++; continue; }
    const marker = bytes[i+1];
    const len = (bytes[i+2] << 8) | bytes[i+3];
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return { h: (bytes[i+5] << 8) | bytes[i+6], w: (bytes[i+7] << 8) | bytes[i+8] };
    }
    i += 2 + len;
  }
  return null;
}

async function buildPdf(items, onProgress){
  const enc = new TextEncoder();
  const objects = [];   // 1-indexed later
  const push = (bytes) => { objects.push(bytes); return objects.length; };

  // object 1: catalog (filled at end), 2: pages (filled at end)
  push(null); // 1 catalog
  push(null); // 2 pages

  const pageIds = [];
  const fontId = push(enc.encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
  let done = 0;

  for (const it of items) {
    const jpeg = new Uint8Array(await it.blob.arrayBuffer());
    const dim = jpegSize(jpeg) || { w: it.w || 1000, h: it.h || 1000 };
    const imgId = push(null); // reserve for stream object, we build manually below
    // build image object bytes
    const head = enc.encode(`<< /Type /XObject /Subtype /Image /Width ${dim.w} /Height ${dim.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    const tail = enc.encode('\nendstream');
    const imgBytes = new Uint8Array(head.length + jpeg.length + tail.length);
    imgBytes.set(head, 0); imgBytes.set(jpeg, head.length); imgBytes.set(tail, head.length + jpeg.length);
    objects[imgId - 1] = imgBytes;

    // A4 portrait 595x842
    const PW = 595.28, PH = 841.89, M = 36;
    const availW = PW - M * 2, availH = PH - M * 2;
    const s = Math.min(availW / dim.w, availH / dim.h);
    const dw = dim.w * s, dh = dim.h * s;
    const x = (PW - dw) / 2, y = (PH - dh) / 2 + 8;
    const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
    const cBytes = enc.encode(content);
    const cHead = enc.encode(`<< /Length ${cBytes.length} >>\nstream\n`);
    const cTail = enc.encode('\nendstream');
    const cObj = new Uint8Array(cHead.length + cBytes.length + cTail.length);
    cObj.set(cHead, 0); cObj.set(cBytes, cHead.length); cObj.set(cTail, cHead.length + cBytes.length);
    const contentId = push(cObj);

    const page = enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(push(page));

    done++;
    if (onProgress) onProgress(done, items.length);
    if (done % 5 === 0) await new Promise(r => setTimeout(r, 0));
  }

  objects[0] = enc.encode('<< /Type /Catalog /Pages 2 0 R >>');
  objects[1] = enc.encode(`<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map(i => i + ' 0 R').join(' ')}] >>`);

  // serialize with xref
  const parts = [enc.encode('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n')];
  let len = parts[0].length;
  const offsets = [];
  objects.forEach((obj, idx) => {
    offsets.push(len);
    const head = enc.encode(`${idx + 1} 0 obj\n`);
    const tail = enc.encode('\nendobj\n');
    parts.push(head, obj, tail);
    len += head.length + obj.length + tail.length;
  });
  const xrefStart = len;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach(o => { xref += String(o).padStart(10, '0') + ' 00000 n \n'; });
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  parts.push(enc.encode(xref));
  return new Blob(parts, { type: 'application/pdf' });
}

function asciiOnly(s){
  return s.replace(/[^\x20-\x7E]/g, '').trim();
}

/* ---------- download / share ---------- */
async function offerFile(blob, filename, title){
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: title || filename });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.getElementById('downloadLink');
  a.href = url; a.download = filename; a.textContent = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}

function bytesLabel(n){
  if (n < 1024) return n + ' بايت';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' كيلوبايت';
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' ميجا';
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' جيجا';
}
