let map, mapContainer;

window.addEventListener('load', () => {
  kakao.maps.load(initMap);
});

async function initMap() {
  // 1. 지도 생성
  mapContainer = document.getElementById('map');
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.9780),
    level: 2
  });

  // 2. Geolocation (권한 거부 시 생략)
  try {
    const {
      coords: { latitude, longitude }
    } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    const userLatLng = new kakao.maps.LatLng(latitude, longitude);

    map.setCenter(userLatLng);
    new kakao.maps.CustomOverlay({
      map,
      position: userLatLng,
      content: `<div class="myLocation"></div>`,
      yAnchor: 1
    });
  } catch (e) {
    console.warn('Geolocation failed:', e.message);
  }

  // 3. “내 위치로 이동” 버튼 핸들러
  const moveBtn = document.getElementById('moveToMyLocation');
  if (moveBtn) {
    moveBtn.addEventListener('click', async () => {
      try {
        const {
          coords: { latitude, longitude }
        } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
        const userLatLng = new kakao.maps.LatLng(latitude, longitude);

        map.panTo(userLatLng);
        new kakao.maps.CustomOverlay({
          map,
          position: userLatLng,
          content: `<div class="myLocation"></div>`,
          yAnchor: 1
        });
      } catch (err) {
        alert('현재 위치 정보를 가져올 수 없습니다.\n' + err.message);
      }
    });
  }

  // 4. 마커 이미지 준비
  const size   = new kakao.maps.Size(24, 35);
  const anchor = new kakao.maps.Point(12, 35);
  const blueImg = new kakao.maps.MarkerImage('/img/marker_blue.png', size, { offset: anchor });
  const redImg  = new kakao.maps.MarkerImage('/img/marker_pink.png', size, { offset: anchor });

  // 5. 외부 JSON 로딩
  const locations = await fetch('/data/markers.json')
    .then(res => res.ok ? res.json() : Promise.reject(res.status));

  // 6. 클러스터러 생성
  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    minLevel: 7,
    disableClickZoom: false
  });

  // 7. 마커 생성 & 이벤트 연결
  const markers = locations.map(loc => {
    const icon = loc.roomType === '가족수유실' ? blueImg : redImg;
    const marker = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      image: icon
    });

    kakao.maps.event.addListener(marker, 'click', () =>
      showPopup(map, marker.getPosition(), loc)
    );

    const closePopup = () => {
      const prev = mapContainer.querySelector('.popup');
      if (prev) prev.remove();
    };
    kakao.maps.event.addListener(map, 'dragstart', closePopup);
    kakao.maps.event.addListener(map, 'zoom_changed', closePopup);

    return marker;
  });
  clusterer.addMarkers(markers);
}

// Geolocation을 Promise로 래핑
function getCurrentPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(resolve, reject, options)
      : reject(new Error('Geolocation unsupported'));
  });
}

// 팝업 생성 함수
function showPopup(map, latlng, loc) {
  // (A) 기존 팝업 제거
  const prev = mapContainer.querySelector('.popup');
  if (prev) prev.remove();

  // (B) 팝업 엘리먼트 생성
  const popup = document.createElement('div');
  popup.className = 'popup';
  popup.innerHTML = `
    <div class="inner">
      <p class="title"><b>${loc.name}</b><span class="close">×</span></p>
      <p class="address">${loc.address}</p>
      <p class="location">${loc.location}</p>
      <p class="link"><a href="#">길찾기</a></p>
    </div>`;
  mapContainer.appendChild(popup);

  // (C) 위치 계산 & (D) 화면 내 클램핑
  const projection = map.getProjection();
  const point      = projection.containerPointFromCoords(latlng);
  const cw = mapContainer.clientWidth;
  const ch = mapContainer.clientHeight;
  const pw = popup.offsetWidth;
  const ph = popup.offsetHeight;
  const margin = 10;
  const offsetY = 10;
  let left = point.x - pw / 2;
  let top  = point.y - ph - offsetY - 30;
  left = Math.max(margin, Math.min(left, cw - pw - margin));
  top  = Math.max(margin, Math.min(top, ch - ph - margin));
  popup.style.left = `${left}px`;
  popup.style.top  = `${top}px`;

  // (E) 닫기 버튼
  popup.querySelector('.close').onclick = () => popup.remove();

  // (F) 길찾기 링크
  const linkEl = popup.querySelector('.link a');
  linkEl.addEventListener('click', async e => {
    e.preventDefault();
    try {
      const {
        coords: { latitude, longitude }
      } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      const destLat  = loc.lat;
      const destLng  = loc.lng;
      const destName = encodeURIComponent(loc.name);
      const url = `https://map.naver.com/index.nhn?` +
        `slng=${longitude}&slat=${latitude}&stext=내%20위치` +
        `&elng=${destLng}&elat=${destLat}&etext=${destName}` +
        `&menu=route`;
      window.open(url, '_blank');
    } catch (err) {
      alert('현재 위치 정보를 가져올 수 없습니다.\n' + err.message);
    }
  });
}
