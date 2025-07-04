let map, mapContainer;

window.addEventListener('load', () => kakao.maps.load(initMap));

async function initMap() {
    // 1. 지도 생성
    mapContainer = document.getElementById('map');
    map = new kakao.maps.Map(mapContainer, {
        center: new kakao.maps.LatLng(37.5665, 126.9780),
        level: 2
    });

    // 2. Geolocation (권한 거부 시 생략)
    try {
        const { coords: { latitude, longitude } } =
            await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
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
                const { coords: { latitude, longitude } } =
                    await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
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

    // 4. 마커 이미지 기본 크기 정의
    const size   = new kakao.maps.Size(24, 35);
    const anchor = new kakao.maps.Point(12, 35);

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

    // 7. 마커 생성 & 클릭 시 scale 적용
    const markers = locations.map((loc, idx) => {
        const iconUrl = loc.roomType === '가족수유실'
            ? '/img/marker_blue.png'
            : '/img/marker_pink.png';

        const defaultIcon = new kakao.maps.MarkerImage(iconUrl, size, { offset: anchor });
        const marker = new kakao.maps.Marker({
            position: new kakao.maps.LatLng(loc.lat, loc.lng),
            image: defaultIcon
        });

        kakao.maps.event.addListener(marker, 'click', () => {
            // 1) 모든 마커 기본 크기로 복원
            markers.forEach((m, i) => {
                const url = locations[i].roomType === '가족수유실'
                    ? '/img/marker_blue.png'
                    : '/img/marker_pink.png';
                m.setImage(new kakao.maps.MarkerImage(url, size, { offset: anchor }));
            });
            // 2) 클릭된 마커만 확대
            const scale = 1.5;
            const scaledSize   = new kakao.maps.Size(size.width * scale, size.height * scale);
            const scaledAnchor = new kakao.maps.Point(anchor.x * scale, anchor.y * scale);
            marker.setImage(new kakao.maps.MarkerImage(iconUrl, scaledSize, { offset: scaledAnchor }));

            // 3) 사이드바 li에도 clicked 클래스 추가
            document.querySelectorAll('#markers ul li').forEach(el => el.classList.remove('clicked'));
            const targetLi = document.querySelector(`#markers ul li[data-idx="${idx}"]`);
            if (targetLi) targetLi.classList.add('clicked');
        });

        return marker;
    });
    clusterer.addMarkers(markers);

    // 8. 화면에 보이는 마커 리스트 렌더링
    const markerContainer = document.getElementById('markers');
    const markersListEl   = markerContainer.querySelector('ul');

    function updateMarkerList() {
        markersListEl.innerHTML = '';
        const bounds = map.getBounds();

        markers.forEach((marker, idx) => {
            if (bounds.contain(marker.getPosition())) {
                const loc = locations[idx];
                const li = document.createElement('li');
                li.dataset.idx = idx;
                li.innerHTML = `
                    <img src="/img/icon_pin.png" alt="pin">
                    <div>
                        <b>${loc.name}</b>
                        <p class="address">${loc.address}</p>
                        <p class="location">${loc.location}</p>
                        <p class="link"><a href="#">길찾기</a></p>
                    </div>`;
                // 길찾기 클릭 핸들러
                li.querySelector('.link a').addEventListener('click', async (e) => {
                    e.preventDefault();
                    try {
                        const { coords: { latitude, longitude } } =
                            await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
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
                markersListEl.appendChild(li);
            }
        });
        // isNone 클래스 토글
        if (markersListEl.children.length === 0) markerContainer.classList.add('isNone');
        else markerContainer.classList.remove('isNone');
    }
    kakao.maps.event.addListener(map, 'idle', updateMarkerList);
    updateMarkerList();
}

// Geolocation을 Promise로 래핑
function getCurrentPosition(options) {
    return new Promise((resolve, reject) => {
        navigator.geolocation
            ? navigator.geolocation.getCurrentPosition(resolve, reject, options)
            : reject(new Error('Geolocation unsupported'));
    });
}
