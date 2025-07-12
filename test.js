// 모바일에서 #markers 영역 드래그로 높이(250px→300px) 조절
if (isMobileVersion()) {
  (function () {
    const markersEl = document.getElementById("markers");
    if (!markersEl) return;

    // 핸들 요소가 없으면 동적으로 생성
    let handle = markersEl.querySelector(".resize-handle");
    if (!handle) {
      handle = document.createElement("div");
      handle.className = "resize-handle";
      markersEl.prepend(handle);
    }

    let startY, startH;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const isTouch = "ontouchstart" in window;
    const startEvt = isTouch ? "touchstart" : "mousedown";
    const moveEvt = isTouch ? "touchmove" : "mousemove";
    const endEvt = isTouch ? "touchend" : "mouseup";

    handle.addEventListener(startEvt, function (e) {
      startY = isTouch ? e.touches[0].clientY : e.clientY;
      startH = markersEl.getBoundingClientRect().height;
      document.addEventListener(moveEvt, onMove);
      document.addEventListener(endEvt, onEnd);
      e.preventDefault();
    });

    function onMove(e) {
      const y = isTouch ? e.touches[0].clientY : e.clientY;
      const delta = startY - y;
      const newH = clamp(startH + delta, 0, 400);
      markersEl.style.height = newH + "px";
      if (parseInt(markersEl.style.height, 10) === 0) {
        document.getElementById("markersList")?.classList.remove("isNone");
      }
    }

    function onEnd() {
      document.removeEventListener(moveEvt, onMove);
      document.removeEventListener(endEvt, onEnd);
    }
  })();
}
