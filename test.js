if (myLocationOverlay) {
  myLocationOverlay.setMap(null);
}
// 오버레이 생성
myLocationOverlay = new kakao.maps.CustomOverlay({
  map,
  position: userPos,
  content: '<div class="myLocation"></div>',
  yAnchor: 1,
});
