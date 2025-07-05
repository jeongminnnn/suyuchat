let map, mapContainer, selectedIdx = null;
let defaultIcons, size, anchor;
let initialLevel = 2; // 초기 줌 레벨 저장

// 반응형 클래스 적용 함수
function applyResponsiveClasses() {
  const isMobile = (window.innerWidth || document.documentElement.clientWidth) <= 767;
  document.body.classList.toggle('mobile', isMobile);
  document.querySelector('main')?.classList.toggle('mobile', isMobile);
}
window.addEventListener('resize', applyResponsiveClasses);
applyResponsiveClasses();

// 두 지점 간 거리 계산 (Haversine)
function getDistance(lat1, lon1, lat2, lon2) {
  const toRad = deg => deg * Math.PI / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Geolocation Promise 래핑
function getCurrentPosition(options) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Geolocation unsupported'));
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

// 맵 초기화
async function initMap() {
  // 1. 지도 생성
  mapContainer = document.getElementById('map');
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.9780),
    level: initialLevel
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
  const moveBtn = document.getElementById('moveToMyLocation');
  moveBtn?.addEventListener('click', async () => {
    try {
      const { coords: { latitude, longitude } } =
        await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.panTo(userPos);
      map.setLevel(initialLevel);
      new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
      document.getElementById('searchHere')?.classList.remove('isNone');
    } catch (err) {
      alert('위치 정보를 가져올 수 없습니다.\n' + err.message);
    }
  });

  // 4. 마커 및 클러스터러 세팅
  size = new kakao.maps.Size(24, 35);
  anchor = new kakao.maps.Point(12, 35);
  const locations = await fetch('/data/markers.json')
    .then(res => res.ok ? res.json() : Promise.reject(res.status));
  defaultIcons = locations.map(loc => {
    const url = loc.roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });
  const markers = locations.map((loc, idx) => {
    const m = new kakao.maps.Marker({ position: new kakao.maps.LatLng(loc.lat, loc.lng), image: defaultIcons[idx] });
    kakao.maps.event.addListener(m, 'click', () => handleMarkerClick(idx, locations, markers, userPos));
    return m;
  });
  new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel: 7 }).addMarkers(markers);

  // 5. 리스트 최초 렌더링
  updateList(locations, markers, userPos);

  // 6. 지도 이동시 '이 주변 다시 탐색' 버튼 노출
  const searchHere = document.getElementById('searchHere');
  kakao.maps.event.addListener(map, 'idle', () => {
    if (searchHere) {
      searchHere.classList.remove('isNone');
      if (!searchHere.classList.contains('isNone')) {
        document.querySelector('#markers .noResult')?.classList.add('isNone');
      }
    }
  });
  searchHere?.classList.add('isNone');
  searchHere?.addEventListener('click', () => {
    updateList(locations, markers, userPos);
    searchHere.classList.add('isNone');
  });
}

// 마커 클릭 이벤트
function handleMarkerClick(idx, locations, markers, userPos) {
  // 모든 마커 리셋
  markers.forEach((m, i) => m.setImage(defaultIcons[i]));
  // 클릭한 마커 확대
  const scale = 1.5;
  const scaledSize = new kakao.maps.Size(
    Math.round(size.width * scale),
    Math.round(size.height * scale)
  );
  const scaledAnchor = new kakao.maps.Point(
    Math.round(anchor.x * scale),
    Math.round(anchor.y * scale)
  );
  const url = locations[idx].roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
  markers[idx].setImage(new kakao.maps.MarkerImage(url, scaledSize, { offset: scaledAnchor }));
  // 중앙 패닝
  const proj = map.getProjection();
  const mp = proj.containerPointFromCoords(markers[idx].getPosition());
  const rect = mapContainer.getBoundingClientRect();
  map.panBy(
    Math.round(rect.width / 2 - mp.x),
    Math.round(rect.height / 2 - mp.y)
  );
  selectedIdx = idx;
  updateList(locations, markers, userPos);
}

// 리스트 렌더링 및 거리순 정렬
function updateList(locations, markers, userPos) {
  const listEl = document.querySelector('#markers ul');
  const noResultEl = document.querySelector('#markers .noResult');
  const mainEl = document.querySelector('main');
  listEl.innerHTML = '';
  const bounds = map.getBounds();
  const items = locations
    .map((loc, i) => ({
      idx: i,
      loc,
      pos: markers[i].getPosition(),
      dist: userPos ? getDistance(userPos.getLat(), userPos.getLng(), markers[i].getPosition().getLat(), markers[i].getPosition().getLng()) : null
    }))
    .filter(item => bounds.contain(item.pos))
    .sort((a, b) => (a.dist || 0) - (b.dist || 0));
  items.forEach(({ idx, loc, pos, dist }) => {
    const li = document.createElement('li');
    li.dataset.idx = idx;
    if (idx === selectedIdx) li.classList.add('clicked');
    const distanceText = dist == null ? '-' : (
      dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m'
    );
    li.innerHTML = `
      <img src="/img/icon_pin.png" alt="pin">
      <div>
        <b>${loc.name}</b>
        <p class="address">${loc.address}</p>
        <p class="location">${loc.location}</p>
        <p class="distance">거리: ${distanceText}</p>
        <p class="link"><a href="#">길찾기</a></p>
      </div>`;
    li.addEventListener('click', () => kakao.maps.event.trigger(markers[idx], 'click'));
    // 네이버 길찾기 링크
    const [sx, sy, ex, ey] = [
      userPos?.getLng(), userPos?.getLat(), pos.getLng(), pos.getLat()
    ];
    li.querySelector('.link a').href =
      `http://m.map.naver.com/route.nhn?menu=route&sname=${encodeURIComponent('내 위치')}` +
      `&sx=${sx}&sy=${sy}&ename=${encodeURIComponent(loc.name)}` +
      `&ex=${ex}&ey=${ey}&pathType=0&showMap=true`;
    li.querySelector('.link a').target = '_blank';
    listEl.appendChild(li);
  });
  const hasItems = items.length > 0;
  mainEl.classList.toggle('showList', hasItems);
  noResultEl?.classList.toggle('isNone', hasItems);
  listEl.classList.toggle('isNone', !hasItems);
}

// 초기 로드
window.addEventListener('load', () => kakao.maps.load(initMap));
