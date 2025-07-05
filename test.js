let map, mapContainer, selectedIdx = null;

window.addEventListener('load', () => kakao.maps.load(initMap));

// 반응형 클래스 적용 함수
function applyResponsiveClasses() {
  const windowWidth = window.innerWidth || document.documentElement.clientWidth;
  document.body.classList.toggle('mobile', windowWidth <= 767);
  document.querySelector('main')?.classList.toggle('mobile', windowWidth <= 767);
}
window.addEventListener('resize', applyResponsiveClasses);
applyResponsiveClasses();

async function initMap() {
  // 1. 지도 생성
  mapContainer = document.getElementById('map');
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.9780),
    level: 2
  });

  // 2. Geolocation
  let userPos;
  try {
    const { coords: { latitude, longitude } } =
      await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    userPos = new kakao.maps.LatLng(latitude, longitude);
    map.setCenter(userPos);
    new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
  } catch (e) {
    console.warn('Geolocation failed:', e.message);
  }

  // 3. '내 위치로 이동' 버튼 핸들러
  document.getElementById('moveToMyLocation')?.addEventListener('click', async () => {
    try {
      const { coords: { latitude, longitude } } =
        await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.panTo(userPos);
      new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
    } catch (err) {
      alert('현재 위치 정보를 가져올 수 없습니다.\n' + err.message);
    }
  });

  // 4. 마커 기본 크기
  const size = new kakao.maps.Size(24, 35);
  const anchor = new kakao.maps.Point(12, 35);

  // 5. 외부 JSON 로딩
  const locations = await fetch('/data/markers.json')
    .then(res => res.ok ? res.json() : Promise.reject(res.status));

  // 6. 클러스터러 생성
  const clusterer = new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel: 7, disableClickZoom: false });

  // 7. 기본 아이콘 배열 생성
  const defaultIcons = locations.map(loc => {
    const url = loc.roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });

  // 8. 마커 생성 및 클러스터러 추가
  const markers = locations.map((loc, idx) => {
    const marker = new kakao.maps.Marker({ position: new kakao.maps.LatLng(loc.lat, loc.lng), image: defaultIcons[idx] });
    kakao.maps.event.addListener(marker, 'click', () => {
      // 아이콘 리셋 및 확대, 중앙 패닝
      markers.forEach((m, i) => m.setImage(defaultIcons[i]));
      const scale = 1.5;
      const sSize = new kakao.maps.Size(size.width * scale, size.height * scale);
      const sAnchor = new kakao.maps.Point(anchor.x * scale, anchor.y * scale);
      marker.setImage(new kakao.maps.MarkerImage(marker.getImage()._url, sSize, { offset: sAnchor }));
      const proj = map.getProjection();
      const mp = proj.containerPointFromCoords(marker.getPosition());
      const rect = mapContainer.getBoundingClientRect();
      map.panBy(rect.width / 2 - mp.x, rect.height / 2 - mp.y);

      // 클릭된 마커 인덱스 저장 및 리스트 업데이트
      selectedIdx = idx;
      updateList();
    });
    return marker;
  });
  clusterer.addMarkers(markers);

  // 9. 지도 idle 시 리스트 갱신
  kakao.maps.event.addListener(map, 'idle', updateList);

  // 10. 리스트 렌더링 및 클릭 클래스 토글, no-result 처리
  const markerContainerEl = document.getElementById('markers');
  const listEl = markerContainerEl.querySelector('ul');
  const noResultEl = markerContainerEl.querySelector('.noResult');
  const mainEl = document.querySelector('main');

  async function updateList() {
    listEl.innerHTML = '';
    const bounds = map.getBounds();

    locations.forEach((loc, i) => {
      if (!bounds.contain(markers[i].getPosition())) return;

      const li = document.createElement('li');
      li.dataset.idx = i;
      li.innerHTML = `
        <img src="/img/icon_pin.png" alt="pin">
        <div>
          <b>${loc.name}</b>
          <p class="address">${loc.address}</p>
          <p class="location">${loc.location}</p>
          <p class="route walking">도보: 조회 중...</p>
          <p class="route transit">대중교통: 조회 중...</p>
          <p class="route driving">자동차: 조회 중...</p>
          <p class="link"><a href="#">길찾기</a></p>
        </div>`;

      // 리스트 클릭 시 마커 클릭 이벤트 트리거
      li.addEventListener('click', () => {
        kakao.maps.event.trigger(markers[i], 'click');
      });

      // 클릭 상태 반영
      if (i === selectedIdx) li.classList.add('clicked');

      // 네이버 웹 길찾기 링크 설정
      const linkEl = li.querySelector('.link a');
      const originLng = userPos.getLng();
      const originLat = userPos.getLat();
      const destLng = markers[i].getPosition().getLng();
      const destLat = markers[i].getPosition().getLat();
      const originName = encodeURIComponent('내 위치');
      const destName = encodeURIComponent(loc.name);
      linkEl.href = `http://m.map.naver.com/route.nhn?menu=route&sname=${originName}&sx=${originLng}&sy=${originLat}&ename=${destName}&ex=${destLng}&ey=${destLat}&pathType=0&showMap=true`;
      linkEl.target = '_blank';

      listEl.appendChild(li);
    });

    const hasItems = listEl.children.length > 0;
    mainEl.classList.toggle('showList', hasItems);
    if (hasItems) {
      noResultEl?.classList.add('isNone');
      listEl.classList.remove('isNone');
    } else {
      noResultEl?.classList.remove('isNone');
      listEl.classList.add('isNone');
    }
  }

  updateList();
}

// Geolocation Promise 래핑
function getCurrentPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(resolve, reject, options)
      : reject(new Error('Geolocation unsupported'));
  });
}
