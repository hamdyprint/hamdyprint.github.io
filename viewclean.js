/* ================= دوسة تخفي كل حاجة =================
   In the viewer, one tap on the photo hides everything around it — the bar, the
   buttons, the counter, the line under the photo — so the photo is alone on the
   screen, like the iPhone. Another tap brings it all back.

   A double tap still zooms: the first tap waits a moment to see whether a second
   one is coming, so zooming never flickers the bar. */

let cleanTap = null;

function cleanView(){
  const v = document.getElementById('reelsView');
  return v && v.classList.contains('clean');
}

function setClean(on){
  const v = document.getElementById('reelsView');
  if (!v) return;
  v.classList.toggle('clean', !!on);
}

function toggleClean(){
  const v = document.getElementById('reelsView');
  if (!v || v.classList.contains('hidden')) return;
  if (typeof zoomed !== 'undefined' && zoomed) return;   /* zoomed in: leave the bar alone */
  setClean(!cleanView());
}

window.onViewerTap = function () {
  if (cleanTap) { clearTimeout(cleanTap); cleanTap = null; }
  cleanTap = setTimeout(function () { cleanTap = null; toggleClean(); }, 330);
};

window.onViewerDoubleTap = function () {
  if (cleanTap) { clearTimeout(cleanTap); cleanTap = null; }
  setClean(false);
};

/* opening or leaving the viewer always starts with everything visible */
const cleanOpen = window.openReels;
window.openReels = function () {
  setClean(false);
  return cleanOpen.apply(this, arguments);
};

const cleanExit = window.closeReels;
window.closeReels = function () {
  if (cleanTap) { clearTimeout(cleanTap); cleanTap = null; }
  setClean(false);
  return cleanExit.apply(this, arguments);
};

/* a swipe to another photo keeps it as he left it; a zoom keeps the bar hidden */
const cleanGo = window.viewerGoTo;
window.viewerGoTo = function () {
  return cleanGo.apply(this, arguments);
};
