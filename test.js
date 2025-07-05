let map, mapContainer, selectedIdx = null;
let initialLevel = 2;
let defaultIcons, size, anchor;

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
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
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
  mapContainer = document.getElementById('map');
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.9780),
    level: initialLevel
  });

  // 사용자 위치 설정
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

  // '내 위치로 이동' 버튼
  document.getElementById('moveToMyLocation')?.addEventListener('click', async () => {
    try {
      const { coords: { latitude, longitude } } =
        await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.setLevel(initialLevel);
      map.panTo(userPos);
      new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
      document.getElementById('searchHere')?.classList.remove('isNone');
    } catch (err) {
      alert('위치 정보를 가져올 수 없습니다.\n' + err.message);
    }
  });

  // 마커 기본 설정
  size = new kakao.maps.Size(24, 35);
  anchor = new kakao.maps.Point(12, 35);
  const locations = await fetch('/data/markers.json')
    .then(res => res.ok ? res.json() : Promise.reject(res.status));
  defaultIcons = locations.map(loc => {
    const url = loc.roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });

  // 마커 생성
  const markers = locations.map((loc, idx) => {
    const m = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      image: defaultIcons[idx]
    });
    kakao.maps.event.addListener(m, 'click', () => handleMarkerClick(idx, locations, markers, userPos));
    return m;
  });

  // 클러스터러 생성 (초기엔 마커 미추가)
  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    minLevel: 7
  });

  // 뷰포트 내 마커만 표시
  function updateMarkersViewport() {
    const bounds = map.getBounds();
    const visible = markers.filter(m => bounds.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(visible);
  }

  // 초기 렌더링
  updateMarkersViewport();
  updateList(locations, markers, userPos);

  // 지도 이동 시 '이 주변 다시 탐색' 버튼 노출
  const searchHere = document.getElementById('searchHere');
  kakao.maps.event.addListener(map, 'idle', () => {
    searchHere?.classList.remove('isNone');
    document.querySelector('#markers .noResult')?.classList.add('isNone');
  });
  searchHere?.classList.add('isNone');
  searchHere?.addEventListener('click', () => {
    updateMarkersViewport();
    updateList(locations, markers, userPos);
    searchHere.classList.add('isNone');
  });
}

// 마커 클릭 핸들러 (클릭 후 리스트만 토글, 마커 유지)
function handleMarkerClick(idx, locations, markers, userPos) {
  markers.forEach((m, i) => m.setImage(defaultIcons[i]));
  const scale = 1.5;
  const scaled = new kakao.maps.Size(Math.round(size.width * scale), Math.round(size.height * scale));
  const anch = new kakao.maps.Point(Math.round(anchor.x * scale), Math.round(anchor.y * scale));
  const url = locations[idx].roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
  markers[idx].setImage(new kakao.maps.MarkerImage(url, scaled, { offset: anch }));
  const proj = map.getProjection();
  const mp = proj.containerPointFromCoords(markers[idx].getPosition());
  const rect = mapContainer.getBoundingClientRect();
  map.panBy(Math.round(rect.width / 2 - mp.x), Math.round(rect.height / 2 - mp.y));
  selectedIdx = idx;
}

// 리스트 렌더링
function updateList(locations, markers, userPos) {
  const listEl = document.querySelector('#markers ul');
  const noResultEl = document.querySelector('#markers .noResult');
  const mainEl = document.querySelector('main');
  listEl.innerHTML = '';

  // 거리순 필터・정렬
  const bounds = map.getBounds();
  const items = locations.map((loc, i) => ({
    idx: i,
    loc,
    pos: markers[i].getPosition(),
    dist: userPos ? getDistance(userPos.getLat(), userPos.getLng(), markers[i].getPosition().getLat(), markers[i].getPosition().getLng()) : null
  })).filter(item => bounds.contain(item.pos))
    .sort((a, b) => (a.dist || 0) - (b.dist || 0));

  // 리스트 생성
  items.forEach(({ idx, loc, pos, dist }) => {
    const li = document.createElement('li');
    li.dataset.idx = idx;
    if (idx === selectedIdx) li.classList.add('clicked');
    const txt = dist == null ? '-' : (dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m');
    li.innerHTML = `
      <img src="/img/icon_pin.png" alt="pin">
      <div>
        <b>${loc.name}</b>
        <p class="address">${loc.address}</p>
        <p class="location">${loc.location}</p>
        <p class="distance">거리: ${txt}</p>
        <p class="link"><a href="#">길찾기</a></p>
      </div>`;
    li.addEventListener('click', () => {
      kakao.maps.event.trigger(markers[idx], 'click');
      document.querySelectorAll('#markers ul li').forEach(el => el.classList.remove('clicked'));
      li.classList.add('clicked');
    });
    const [sx, sy, ex, ey] = [userPos?.getLng(), userPos?.getLat(), pos.getLng(), pos.getLat()];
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

window.addEventListener('load', () => kakao.maps.load(initMap));
