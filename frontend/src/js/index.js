let map, mapContainer, selectedIdx = null;
let initialLevel = 2;
let defaultIcons, size, anchor
let swiper

// 반응형 클래스 적용 함수
function applyResponsiveClasses() {
  const isMobile = (window.innerWidth || document.documentElement.clientWidth) <= 767;
  document.body.classList.toggle('mobile', isMobile);
  document.querySelector('main')?.classList.toggle('mobile', isMobile);

  initOrDestroySwiper()
}
window.addEventListener('resize', applyResponsiveClasses);
applyResponsiveClasses();


// 모바일 전용 Swiper 초기화/파괴
function initOrDestroySwiper() {
  const isMobile = document.body.classList.contains('mobile');
  const container = document.getElementById('markers');
  const list = container.querySelector('ul');

  if (isMobile) {
    container.classList.add('swiper-container');
    list.classList.add('swiper-wrapper');
    // li 하나하나를 slide로
    document.querySelectorAll('#markers ul li').forEach(li => {
      li.classList.add('swiper-slide');
    });

    if (!swiper) {
      swiper = new Swiper(container, {
        slidesPerView: 1,
        spaceBetween: 8,
        observer: true,
        observeParents: true,
        scrollbar: {
          el: ".swiper-scrollbar",
          hide: true,
        },
      });
    } else {
      swiper.update();
    }
  } else {
    // 완전 해제
    if (swiper) {
      swiper.destroy(true, true);
      swiper = null;
    }
    container.classList.remove('swiper-container');
    list.classList.remove('swiper-wrapper');
    document.querySelectorAll('#markers ul li').forEach(li => {
      li.classList.remove('swiper-slide');
    });
  }
}

// 두 지점 간 거리 계산 (Haversine)
function getDistance(lat1, lon1, lat2, lon2) {
  const toRad = deg => deg * Math.PI / 180;
  const R = 6371000; // 지구 반지름 (m)
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon/2)**2;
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
  map = new kakao.maps.Map(mapContainer, { center: new kakao.maps.LatLng(37.5665, 126.9780), level: initialLevel });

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
      map.setLevel(initialLevel);
      map.panTo(userPos);
      new kakao.maps.CustomOverlay({ map, position: userPos, content: '<div class="myLocation"></div>', yAnchor: 1 });
      document.getElementById('searchHere')?.classList.remove('isNone');
    } catch (err) {
      alert('위치 정보를 가져올 수 없습니다:\n' + err.message);
    }
  });

  // 마커 및 클러스터러 세팅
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

  // 뷰포트 내 마커만 표시
  const clusterer = new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel: 7 })
  function updateMarkersViewport() {
    const bounds = map.getBounds();
    const visible = markers.filter(m => bounds.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(visible);
  }

  // 초기 렌더링
  updateMarkersViewport()
  updateList(locations, markers, userPos);
  initOrDestroySwiper()

  // 지도 이동시 '이 주변 다시 탐색' 버튼 노출 (리스트 자동 업데이트 중단)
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
    updateMarkersViewport();
    updateList(locations, markers, userPos);
    searchHere.classList.add('isNone');
  });
}


// 마커 클릭 이벤트
function handleMarkerClick(idx, locations, markers, userPos) {
  
  // 모든 마커 리셋
  markers.forEach((m, i) => m.setImage(defaultIcons[i]))
  
  // 클릭한 마커 확대
  markers.forEach((m,i) => m.setImage(defaultIcons[i]));
  const scale = 1.5;
  const scaledSize = new kakao.maps.Size(Math.round(size.width*scale), Math.round(size.height*scale));
  const scaledAnchor = new kakao.maps.Point(Math.round(anchor.x*scale), Math.round(anchor.y*scale));
  const url = locations[idx].roomType === '가족수유실' ? '/img/marker_blue.png' : '/img/marker_pink.png';
  markers[idx].setImage(new kakao.maps.MarkerImage(url, scaledSize, { offset: scaledAnchor }));
  
    // 중앙 패닝
  const proj = map.getProjection();
  const mp = proj.containerPointFromCoords(markers[idx].getPosition());
  const rect = mapContainer.getBoundingClientRect();
  map.panBy(-(rect.width/2 - mp.x), -(rect.height/2 - mp.y))
  
  // 선택 인덱스 업데이트
  selectedIdx = idx;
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


  // 항목 생성
  items.forEach(({ idx, loc, pos, dist }) => {
    const li = document.createElement('li');

    li.dataset.idx = idx;
    if (idx === selectedIdx) li.classList.add('clicked');

    const distanceText = dist == null ? '-' : dist >= 1000
      ? (dist/1000).toFixed(2)+ ' km'
      : Math.round(dist) + ' m';
    li.innerHTML = `
      <img src="/img/icon_pin.png" alt="pin">
      <div>
        <b>${loc.name}</b>
        <p class="address">${loc.address}</p>
        <p class="location">${loc.location}</p>
        <p class="distance">거리: ${distanceText}</p>
        <p class="link"><a href="#">길찾기</a></p>
      </div>`;
    li.addEventListener('click', () => {
      kakao.maps.event.trigger(markers[idx], 'click')
      document.querySelectorAll('#markers ul li').forEach(el => el.classList.remove('clicked'));
      li.classList.add('clicked');

    });
    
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
  })

  // no-result 토글
  const hasItems = items.length > 0;
  mainEl.classList.toggle('showList', hasItems);
  noResultEl?.classList.toggle('isNone', hasItems);
  listEl.classList.toggle('isNone', !hasItems);


  initOrDestroySwiper()
}

window.addEventListener('load', () => kakao.maps.load(initMap));