let map, mapContainer

window.addEventListener('load', () => kakao.maps.load(initMap))

async function initMap() {
    
    // 1. 지도 표시
    mapContainer = document.getElementById('map')
    map = new kakao.maps.Map(
        document.getElementById('map'),
        { center: new kakao.maps.LatLng(37.5665, 126.9780), level: 2 }
    )

    // 2. Geolocation (권한 거부 시 건너뜀)
    try {
        const { coords: { latitude, longitude } } = 
            await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 })
            map.setCenter(new kakao.maps.LatLng(latitude, longitude))
    } catch (e) {
        console.warn('Geolocation failed:', e.message)
    }

    // 3. 컬러별 MarkerImage 준비
    const size   = new kakao.maps.Size(24, 35)
    const anchor = new kakao.maps.Point(12, 35)
    const blueImg = new kakao.maps.MarkerImage('/img/marker_blue.png', size, { offset: anchor })
    const redImg  = new kakao.maps.MarkerImage('/img/marker_pink.png', size, { offset: anchor })

    // 4. JSON 로딩
    const locations = await fetch('/data/markers.json')
        .then(res => res.ok ? res.json() : Promise.reject(res.status))

    // 5. 클러스터러 생성
    const clusterer = new kakao.maps.MarkerClusterer({
        map,
        averageCenter: true,
        minLevel: 7,
        disableClickZoom: false
    })

    // 6. 마커 생성 & 클릭 이벤트
    const markers = locations.map(loc => {

        const icon = loc.roomType === '가족수유실' ? blueImg : redImg
        const marker = new kakao.maps.Marker({
            position: new kakao.maps.LatLng(loc.lat, loc.lng),
            image: icon
        })

        // 1) 팝업창
        kakao.maps.event.addListener(marker, 'click', () => showPopup(map, marker.getPosition(), loc))

        // 2) 맵 이동/줌 변경 시 팝업 닫기
        const closePopup = () => {
            const prev = mapContainer.querySelector('.popup')
            if (prev) prev.remove()
        };
        kakao.maps.event.addListener(map, 'dragstart',  closePopup)
        kakao.maps.event.addListener(map, 'zoom_changed', closePopup)

        return marker
    })
    clusterer.addMarkers(markers)
}

function getCurrentPosition(options) {
    return new Promise((resolve, reject) => {
    navigator.geolocation
        ? navigator.geolocation.getCurrentPosition(resolve, reject, options)
        : reject(new Error('Geolocation unsupported'))
    })
}

function showPopup(map, latlng, loc) {

    // (A) 기존 팝업 제거
    const prev = mapContainer.querySelector('.popup')
    if (prev) prev.remove()

    // (B) 팝업 컨테이너 생성
    const popup = document.createElement('div')
    popup.className = 'popup'
    popup.innerHTML = `
    <div class="inner">
        <p class="title"><b>${loc.name}</b><span class="close">×</span></p>
        <p class="address">${loc.address}</p>
        <p class="location">${loc.location}</p>
        <p class="link"><a href="#">길찾기</a></p>
    </div>`
    mapContainer.appendChild(popup)
    
    // (C) 팝업창 location
    const projection = map.getProjection()
    const point      = projection.containerPointFromCoords(latlng)
    const cw = mapContainer.clientWidth
    const ch = mapContainer.clientHeight
    const pw = popup.offsetWidth
    const ph = popup.offsetHeight
    const margin = 10
    const offsetY = 10

    let left = point.x - pw / 2
    let top  = point.y - ph - offsetY - 30

    // (D) 클램핑: 뷰포트(컨테이너) 내에만 있도록 조정
    left = Math.max(margin, Math.min(left, cw - pw - margin))
    top  = Math.max(margin, Math.min(top, ch - ph - margin))

    popup.style.left = `${left}px`
    popup.style.top  = `${top}px`

    // (E) 닫기 버튼
    popup.querySelector('.close').onclick = () => popup.remove()
}