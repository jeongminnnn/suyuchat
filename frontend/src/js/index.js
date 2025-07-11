let map,
  mapContainer,
  selectedIdx = null;
let initialLevel = 2;
let defaultIcons, size, anchor;
let isFirstSearch = true;
let initialMarkersHeight;
let myLocationOverlay = null;

(function () {
  function setViewportHeight() {
    // 실제 innerHeight 의 1%를 --vh 에 저장
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--vh", `${vh}px`);
  }
  // 처음 실행
  setViewportHeight();
  // 주소창 토글·회전 등으로 높이 변경될 때 다시 계산
  window.addEventListener("resize", setViewportHeight);
})();

// 모바일 판단 헬퍼
function isMobileVersion() {
  return (window.innerWidth || document.documentElement.clientWidth) <= 767;
}

// 반응형 클래스 적용 함수
function applyResponsiveClasses() {
  const mobile = isMobileVersion();
  document.body.classList.toggle("mobile", mobile);
  document.querySelector("main")?.classList.toggle("mobile", mobile);

  // 모바일 초기 렌더링 시 숨김 처리
  if (mobile) {
    document.getElementById("moveToMyLocation")?.classList.add("isNone");
    document.getElementById("searchHere")?.classList.add("isNone");
    document.getElementById("markersList")?.classList.add("isNone");
  }
}
window.addEventListener("resize", applyResponsiveClasses);
applyResponsiveClasses();

// 두 지점 간 거리 계산 (Haversine)
function getDistance(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000; // 지구 반지름 (m)
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Geolocation Promise 래핑
function getCurrentPosition(options) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error("Geolocation unsupported"));
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

// 맵 초기화
async function initMap() {
  // 1. 지도 생성
  mapContainer = document.getElementById("map");
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.978),
    level: initialLevel,
  });

  // 2. markers 컨테이너 초기 높이 기록
  const markersEl = document.getElementById("markers");
  initialMarkersHeight = parseInt(getComputedStyle(markersEl).height, 10);

  // 3. 위치 권한 요청
  let userPos;
  try {
    const {
      coords: { latitude, longitude },
    } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    userPos = new kakao.maps.LatLng(latitude, longitude);
    map.setCenter(userPos);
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
  } catch (e) {
    console.warn("Geolocation failed:", e.message);
  }

  // 4. '내 위치로 이동' 버튼 핸들러
  const btnMy = document.getElementById("moveToMyLocation");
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
      btnMy.classList.add("isNone");
    } catch (err) {
      alert("위치 정보를 가져올 수 없습니다:\n" + err.message);
    }
  });

  // 5. 마커 및 클러스터러 세팅
  size = new kakao.maps.Size(24, 35);
  anchor = new kakao.maps.Point(12, 35);
  const locations = await fetch("/data/markers.json").then((res) =>
    res.ok ? res.json() : Promise.reject(res.status)
  );
  defaultIcons = locations.map((loc) => {
    const url =
      loc.roomType === "가족수유실"
        ? "/img/marker_blue.png"
        : "/img/marker_pink.png";
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });
  const markers = locations.map((loc, idx) => {
    const marker = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      image: defaultIcons[idx],
    });
    kakao.maps.event.addListener(marker, "click", () =>
      handleMarkerClick(idx, locations, markers, userPos)
    );
    return marker;
  });

  // 6. 마커 밑에 이름 표시용 오버레이
  const labelOverlays = locations.map((loc, idx) => {
    const overlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      content: `<div class="marker-label">${loc.name}</div>`,
      yAnchor: -0.2,
    });
    overlay.setMap(null);
    return overlay;
  });

  // 7. 뷰포트 내의 마커만 표시
  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    minLevel: 7,
  });
  function updateMarkersViewport() {
    const bounds = map.getBounds();
    const visible = markers.filter((m) => bounds.contain(m.getPosition()));

    // 1) 클러스터러 갱신
    clusterer.clear();
    clusterer.addMarkers(visible);

    // 2) 라벨 오버레이 보이기/숨기기
    locations.forEach((loc, idx) => {
      if (bounds.contain(new kakao.maps.LatLng(loc.lat, loc.lng))) {
        labelOverlays[idx].setMap(map);
      } else {
        labelOverlays[idx].setMap(null);
      }
    });
  }

  // 8. no-result 이메일 링크 설정
  const noResultEl = document.getElementById("noResult");
  noResultEl?.querySelectorAll("a").forEach((a) => {
    a.setAttribute("href", "mailto:contact@su-yoo.kr");
    a.setAttribute("target", "_blank");
  });

  // #markersList 클릭 시 height 복원
  document.getElementById("markersList")?.addEventListener("click", () => {
    updateList(locations, markers, userPos);
    markersEl.style.removeProperty("height");
    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
  });
  // 9. 초기 렌더링
  updateMarkersViewport();
  updateList(locations, markers, userPos);

  // 10. idle 이벤트로 재검색 버튼 표시
  const btnSearch = document.getElementById("searchHere");
  kakao.maps.event.addListener(map, "idle", () => {
    document.getElementById("moveToMyLocation")?.classList.remove("isNone");
    btnSearch?.classList.remove("isNone");
  });
  btnSearch?.classList.add("isNone");

  btnSearch.addEventListener("click", () => {
    btnSearch.classList.add("isNone");
    updateMarkersViewport();

    updateList(locations, markers, userPos);

    if (isMobileVersion()) {
      const resultCount = markers.filter((m) =>
        map.getBounds().contain(m.getPosition())
      ).length;

      if (resultCount > 0) {
        noResultEl.classList.add("isNone");
        // 리스트 열기
        markersEl.style.height = "0px";
        document.querySelector("main")?.classList.remove("showList");
        document.getElementById("markersList")?.classList.remove("isNone");

        const btnMy = document.getElementById("moveToMyLocation");
        if (btnMy) {
          btnMy.style.bottom = `calc(0px + 60px + 1em)`;
        }
      }
      return;
    }
  });

  document.getElementById("markersList")?.addEventListener("click", () => {
    // 리스트 항목을 갱신한 뒤 패널 복원
    updateList(locations, markers, userPos);
    markersEl.style.removeProperty("height");

    const btnMy = document.getElementById("moveToMyLocation");
    const currentMarkersHeight = parseInt(
      getComputedStyle(markersEl).height,
      10
    );
    if (btnMy) {
      btnMy.style.bottom = `calc(${currentMarkersHeight}px + 60px + 1em)`;
    }

    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
  });

  // 11. 모바일 전용: 리스트 스크롤 시 최상단 아이템 클릭 효과 + 지도 이동
  if (isMobileVersion()) {
    const listEl = document.querySelector("#markers ul");
    listEl.addEventListener(
      "scroll",
      () => {
        const parentRect = listEl.getBoundingClientRect();
        for (const li of listEl.children) {
          const rect = li.getBoundingClientRect();
          if (rect.top >= parentRect.top) {
            const idx = +li.dataset.idx;
            // 1) 클릭 효과 토글
            listEl
              .querySelectorAll("li")
              .forEach((el) => el.classList.toggle("clicked", el === li));
            // 2) 해당 마커로 패닝
            handleMarkerClick(idx, locations, markers, userPos);
            break;
          }
        }
      },
      { passive: true }
    );
  }
}

// 마커 클릭 이벤트
function handleMarkerClick(idx, locations, markers, userPos) {
  // 클릭할 때마다 리스트 갱신 ──
  updateList(locations, markers, userPos);

  // 모바일만 패널 강제 열기 ──
  if (isMobileVersion()) {
    const markersEl = document.getElementById("markers");
    if (parseInt(getComputedStyle(markersEl).height, 10) === 0) {
      markersEl.style.height = initialMarkersHeight + "px";
      mapContainer.style.height = `calc(var(--vh,1vh)*100 - ${initialMarkersHeight}px - 60px)`;
      document.querySelector("main")?.classList.add("showList");
      document.getElementById("markersList")?.classList.add("isNone");
      const btnMy = document.getElementById("moveToMyLocation");
      if (btnMy) {
        btnMy.style.bottom = `calc(${initialMarkersHeight}px  60px  1em)`;
      }
    }

    // 모바일이면서 패널이 닫혀 있으면, List 버튼 클릭 로직 실행 (패널 열기)
    const listBtn = document.getElementById("markersList");
    if (listBtn) listBtn.click();
  }

  markers.forEach((m, i) => m.setImage(defaultIcons[i]));

  const scale = 1.5;
  const scaledSize = new kakao.maps.Size(
    size.width * scale,
    size.height * scale
  );
  const scaledAnchor = new kakao.maps.Point(anchor.x * scale, anchor.y * scale);
  const url =
    locations[idx].roomType === "가족수유실"
      ? "/img/marker_blue.png"
      : "/img/marker_pink.png";
  markers[idx].setImage(
    new kakao.maps.MarkerImage(url, scaledSize, { offset: scaledAnchor })
  );

  // 레벨 초기화
  map.setLevel(initialLevel);

  // 중앙으로 패닝
  const proj = map.getProjection();
  const mp = proj.containerPointFromCoords(markers[idx].getPosition());
  const rect = mapContainer.getBoundingClientRect();
  map.panBy(-(rect.width / 2 - mp.x), -(rect.height / 2 - mp.y));

  selectedIdx = idx;

  // 리스트 클릭 상태 업데이트
  document.querySelectorAll("#markers ul li").forEach((li) => {
    li.classList.toggle("clicked", +li.dataset.idx === idx);
  });

  // 공통: 클릭된 항목 스크롤
  const activeEl = document.querySelector("#markers ul li.clicked");
  if (activeEl) {
    activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// 리스트 렌더링 및 거리순 정렬
function updateList(locations, markers, userPos) {
  const listEl = document.querySelector("#markers ul");
  const noResultEl = document.querySelector("#noResult");
  const mainEl = document.querySelector("main");
  listEl.innerHTML = "";

  // 1. 화면 내의 마커 필터 + 거리 계산
  const items = locations
    .map((loc, i) => {
      const pos = markers[i].getPosition();
      if (!map.getBounds().contain(pos)) return null;

      const dist = userPos
        ? getDistance(
            userPos.getLat(),
            userPos.getLng(),
            pos.getLat(),
            pos.getLng()
          )
        : null;
      return { idx: i, loc, pos, dist };
    })
    .filter(Boolean)
    .sort((a, b) => (a.dist || 0) - (b.dist || 0));

  // 항목 생성
  items.forEach(({ idx, loc, pos, dist }) => {
    const li = document.createElement("li");

    li.dataset.idx = idx;
    if (idx === selectedIdx) li.classList.add("clicked");

    const distanceText =
      dist == null
        ? "-"
        : dist >= 1000
        ? (dist / 1000).toFixed(2) + " km"
        : Math.round(dist) + " m";

    li.innerHTML = `
                <img src="/img/icon_pin.png" alt="pin">
                <div>
                    <b>${loc.name}</b>
                    <p class="address">${loc.address}</p>
                    <p class="location">${loc.location}</p>
                    <p class="distance">거리: ${distanceText}</p>
                    <p class="link"><a href="#">길찾기</a></p>
                </div>`;
    li.addEventListener("click", () => {
      kakao.maps.event.trigger(markers[idx], "click");
      document
        .querySelectorAll("#markers ul li")
        .forEach((el) => el.classList.remove("clicked"));
      li.classList.add("clicked");
    });

    // 네이버 길찾기 링크
    const [sx, sy, ex, ey] = [
      userPos?.getLng(),
      userPos?.getLat(),
      pos.getLng(),
      pos.getLat(),
    ];
    li.querySelector(".link a").href =
      `http://m.map.naver.com/route.nhn?menu=route&sname=${encodeURIComponent(
        "내 위치"
      )}` +
      `&sx=${sx}&sy=${sy}&ename=${encodeURIComponent(loc.name)}` +
      `&ex=${ex}&ey=${ey}&pathType=0&showMap=true`;
    li.querySelector(".link a").target = "_blank";
    listEl.appendChild(li);
  });

  // no-result 토글
  const hasItems = items.length > 0;
  noResultEl?.classList.toggle("isNone", hasItems);
  listEl.classList.toggle("isNone", !hasItems);
  document.querySelector("main")?.classList.toggle("showList", hasItems);
}

window.addEventListener("load", () => kakao.maps.load(initMap));

// 모바일에서 #markers 영역 드래그로 높이(250px→300px) 조절
if (isMobileVersion()) {
  (function () {
    const markersEl = document.getElementById("markers");
    if (!markersEl) return;

    // 핸들 요소가 없으면 동적으로 생성
    let handle = markersEl.querySelector(".resize-handle");
    if (!handle) {
      handle = document.createElement("div");
      handle.className = "resize-handle";
      markersEl.prepend(handle);
    }

    let startY, startH;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const isTouch = "ontouchstart" in window;
    const startEvt = isTouch ? "touchstart" : "mousedown";
    const moveEvt = isTouch ? "touchmove" : "mousemove";
    const endEvt = isTouch ? "touchend" : "mouseup";

    handle.addEventListener(startEvt, function (e) {
      startY = isTouch ? e.touches[0].clientY : e.clientY;
      startH = markersEl.getBoundingClientRect().height;
      document.addEventListener(moveEvt, onMove);
      document.addEventListener(endEvt, onEnd);
      e.preventDefault();
    });

    function onMove(e) {
      const y = isTouch ? e.touches[0].clientY : e.clientY;
      const delta = startY - y;
      const newH = clamp(startH + delta, 0, 400);
      const footerH = 60;
      const btnMy = document.getElementById("moveToMyLocation");

      // 1) markers 높이
      markersEl.style.height = newH + "px";

      // 2) map 높이 재설정 (100vh - markers - footer)
      mapContainer.style.height = `calc(var(--vh, 1vh)*100 - ${newH}px - ${footerH}px)`;

      // 3) 내위치 버튼 위치 조정 (markers 높이 + footer + 간격)
      if (btnMy) {
        btnMy.style.bottom = `calc(${newH}px + ${footerH}px + 1em)`;
      }

      // 4) 리스트 버튼 노출
      if (newH === 0) {
        document.getElementById("markersList")?.classList.remove("isNone");
      }
    }

    function onEnd() {
      document.removeEventListener(moveEvt, onMove);
      document.removeEventListener(endEvt, onEnd);
    }
  })();
}
