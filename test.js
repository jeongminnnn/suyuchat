  btnMy?.addEventListener("click", async () => {
    try {
      const {
        coords: { latitude, longitude },
      } = await getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 5000,
      });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.setLevel(initialLevel);
      map.panTo(userPos);
-     new kakao.maps.CustomOverlay({
-       map,
-       position: userPos,
-       content: '<div class="myLocation"></div>',
-       yAnchor: 1,
-     });
+     if (!isMobileVersion()) {
+       new kakao.maps.CustomOverlay({
+         map,
+         position: userPos,
+         content: '<div class="myLocation"></div>',
+         yAnchor: 1,
+       });
+     }
      btnMy.classList.add("isNone");
    } catch (err) {
      alert("위치 정보를 가져올 수 없습니다:\n" + err.message);
    }
  });
