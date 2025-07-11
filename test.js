 function handleMarkerClick(idx, locations, markers, userPos) {
+  // ─────────────────────────────────────────────────────────────────────────
+  // 모바일이면서 패널이 닫혀 있으면, List 버튼 클릭 로직 실행 (패널 열기)
+  if (isMobileVersion()) {
+    const listBtn = document.getElementById("markersList");
+    if (listBtn) listBtn.click();
+  }
+  // ─────────────────────────────────────────────────────────────────────────

   // icons 초기화
   markers.forEach((m, i) => m.setImage(defaultIcons[i]));
   // ... 이하 기존 로직 유지
