// 전역 변수
let map, mapContainer, selectedIdx = null;
let defaultIcons, size, anchor; // 아이콘 및 마커 크기 전역 선언

// 반응형 클래스 적용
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
  const R = 6371000; // 지구 반경 (m)
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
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
  // 지도 생성
  mapContainer = document.getElementById('map');
  map = new kakao.maps.Map(mapContainer, { center: new kakao.maps.LatLng(37.5665, 126.9780), level: 2 });

  // 사용자 위치 가져오기
  let userPos;
  try {
    const { coords: { latitude, longitude } } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    userPos = new kakao.maps.LatLng(latitude, longitude);
    map.setCenter(userPos);
    new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
  } catch (e) {
    console.warn('Geolocation failed:', e.message);
  }

  // '내 위치로 이동' 버튼 핸들러
  document.getElementById('moveToMyLocation')?.addEventListener('click', async () => {
    try {
      const { coords: { latitude, longitude } } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.panTo(userPos);
      new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
      updateList(locations, markers, userPos);
    } catch (err) {
      alert('위치 정보를 가져올 수 없습니다:\n' + err.message);
    }
  });

  // 마커 및 클러스터러 설정
  size = new kakao.maps.Size(24, 35);
  anchor = new kakao.maps.Point(12, 35);
  const locations = await fetch('/data/markers.json').then(res => res.ok ? res.json() : Promise.reject(res.status));

  defaultIcons = locations.map(loc => {
    const url = loc.roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });

  const markers = locations.map((loc, idx) => {
    const marker = new kakao.maps.Marker({ position: new kakao.maps.LatLng(loc.lat, loc.lng), image: defaultIcons[idx] });
    kakao.maps.event.addListener(marker, 'click', () => handleMarkerClick(idx, locations, markers, userPos));
    return marker;
  });
  new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel: 7 }).addMarkers(markers);
  kakao.maps.event.addListener(map, 'idle', () => updateList(locations, markers, userPos));

  // 최초 리스트 렌더링
  updateList(locations, markers, userPos);
}

// 마커 클릭 핸들러
function handleMarkerClick(idx, locations, markers, userPos) {
  // 모든 아이콘 리셋
  markers.forEach((m, i) => m.setImage(defaultIcons[i]));
  // 클릭한 마커 확대
  const scale = 1.5;
  const sSize = new kakao.maps.Size(size.width * scale, size.height * scale);
  const sAnchor = new kakao.maps.Point(anchor.x * scale, anchor.y * scale);
  const iconUrl = defaultIcons[idx].url; // MarkerImage의 url 속성 사용
  markers[idx].setImage(new kakao.maps.MarkerImage(iconUrl, sSize, { offset: sAnchor }));
  // 중앙으로 패닝
  const proj = map.getProjection();
  const mp = proj.containerPointFromCoords(markers[idx].getPosition());
  const rect = mapContainer.getBoundingClientRect();
  map.panBy(rect.width / 2 - mp.x, rect.height / 2 - mp.y);
  // 선택 인덱스 업데이트 및 리스트 갱신
  selectedIdx = idx;
  updateList(locations, markers, userPos);
}

// 리스트 렌더링 및 거리순 정렬
function updateList(locations, markers, userPos) {
  const listEl = document.querySelector('#markers ul');
  const noResultEl = document.querySelector('#markers .noResult');
  const mainEl = document.querySelector('main');
  listEl.innerHTML = '';

  // 화면 내 마커 필터 + 거리 계산
  const items = locations.map((loc, i) => {
    const pos = markers[i].getPosition();
    if (!map.getBounds().contain(pos)) return null;
    const dist = userPos ? getDistance(userPos.getLat(), userPos.getLng(), pos.getLat(), pos.getLng()) : null;
    return { idx: i, loc, pos, dist };
  }).filter(Boolean).sort((a, b) => (a.dist || 0) - (b.dist || 0));

  // 리스트 항목 생성
  items.forEach(({ idx, loc, pos, dist }) => {
    const li = document.createElement('li');
    li.dataset.idx = idx;
    if (idx === selectedIdx) li.classList.add('clicked');
    const distanceText = dist == null ? '-' : dist >= 1000 ? (dist/1000).toFixed(2) + ' km' : Math.round(dist) + ' m';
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
    // 네이버 길찾기 링크 설정
    const [sx, sy, ex, ey] = [userPos?.getLng(), userPos?.getLat(), pos.getLng(), pos.getLat()];
    li.querySelector('.link a').href =
      `http://m.map.naver.com/route.nhn?menu=route&sname=${encodeURIComponent('내 위치')}` +
      `&sx=${sx}&sy=${sy}&ename=${encodeURIComponent(loc.name)}` +
      `&ex=${ex}&ey=${ey}&pathType=0&showMap=true`;
    li.querySelector('.link a').target = '_blank';
    listEl.appendChild(li);
  });

  // no-result 토글
  const hasItems = items.length > 0;
  mainEl.classList.toggle('showList', hasItems);
  noResultEl?.classList.toggle('isNone', hasItems);
  listEl.classList.toggle('isNone', !hasItems);
}

// 맵 초기화 호출
window.addEventListener('load', () => kakao.maps.load(initMap));