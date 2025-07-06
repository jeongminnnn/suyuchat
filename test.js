let map,
  mapContainer,
  selectedIdx = null;
let initialLevel = 2;
let defaultIcons, size, anchor;
const initialMarkersHeight = 250; // 기본 높이

// 모바일 판단 헬퍼
function isMobileVersion() {
  return (window.innerWidth || document.documentElement.clientWidth) <= 767;
}

// 반응형 클래스 적용 + 초기 숨김 처리
function applyResponsiveClasses() {
  const mobile = isMobileVersion();
  document.body.classList.toggle("mobile", mobile);
  document.querySelector("main")?.classList.toggle("mobile", mobile);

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
  const R = 6371000;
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
  return new Promise((res, rej) => {
    if (!navigator.geolocation)
      return rej(new Error("Geolocation unsupported"));
    navigator.geolocation.getCurrentPosition(res, rej, options);
  });
}

async function initMap() {
  // 1) 지도 생성
  mapContainer = document.getElementById("map");
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.978),
    level: initialLevel,
  });

  // 2) 위치 권한 & 내 위치 오버레이
  let userPos;
  try {
    const {
      coords: { latitude, longitude },
    } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    userPos = new kakao.maps.LatLng(latitude, longitude);
    map.setCenter(userPos);
    new kakao.maps.CustomOverlay({
      map,
      position: userPos,
      content: '<div class="myLocation"></div>',
      yAnchor: 1,
    });
  } catch (e) {
    console.warn("Geolocation failed:", e.message);
  }

  // 3) '내 위치로 이동' 버튼 핸들러
  const btnMy = document.getElementById("moveToMyLocation");
  btnMy?.addEventListener("click", async () => {
    try {
      const {
        coords: { latitude, longitude },
      } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.setLevel(initialLevel);
      map.panTo(userPos);
      new kakao.maps.CustomOverlay({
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

  // 4) 마커 & 클러스터러
  size = new kakao.maps.Size(24, 35);
  anchor = new kakao.maps.Point(12, 35);
  const locations = await fetch("/data/markers.json").then((r) =>
    r.ok ? r.json() : Promise.reject(r.status)
  );
  defaultIcons = locations.map((loc) => {
    const url =
      loc.roomType === "가족수유실"
        ? "/img/marker_blue.png"
        : "/img/marker_pink.png";
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });
  const markers = locations.map((loc, i) => {
    const m = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      image: defaultIcons[i],
    });
    kakao.maps.event.addListener(m, "click", () =>
      handleMarkerClick(i, locations, markers, userPos)
    );
    return m;
  });
  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    minLevel: 7,
  });
  function updateMarkersViewport() {
    const b = map.getBounds();
    const vis = markers.filter((m) => b.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(vis);
  }

  // 5) 초기 렌더링
  updateMarkersViewport();
  updateList(locations, markers, userPos);

  // 6) 지도 idle 시 버튼 노출
  const btnSearch = document.getElementById("searchHere");
  kakao.maps.event.addListener(map, "idle", () => {
    btnMy?.classList.remove("isNone");
    btnSearch?.classList.remove("isNone");
  });
  btnSearch?.classList.add("isNone");

  // 7) '이 주변 다시 탐색' 클릭
  btnSearch?.addEventListener("click", () => {
    btnSearch.classList.add("isNone");
    updateMarkersViewport();

    if (isMobileVersion()) {
      const mEl = document.getElementById("markers");
      const curH = parseInt(window.getComputedStyle(mEl).height, 10);

      // 접혀 있으면(0)
      if (curH === 0) {
        updateList(locations, markers, userPos);
        const visibleCount = markers.filter((m) =>
          map.getBounds().contain(m.getPosition())
        ).length;
        if (visibleCount > 0) {
          document.getElementById("markersList")?.classList.remove("isNone");
        }
        // height는 계속 0 유지
        return;
      }

      // 펼쳐져 있으면(>0)
      updateList(locations, markers, userPos);
      // height 변경 없이 그대로
      return;
    }

    // 데스크탑
    updateList(locations, markers, userPos);
  });
}

// 마커 클릭 이벤트
function handleMarkerClick(idx, locations, markers, userPos) {
  markers.forEach((m, i) => m.setImage(defaultIcons[i]));
  const scale = 1.5;
  const sz = new kakao.maps.Size(size.width * scale, size.height * scale);
  const anc = new kakao.maps.Point(anchor.x * scale, anchor.y * scale);
  const url =
    locations[idx].roomType === "가족수유실"
      ? "/img/marker_blue.png"
      : "/img/marker_pink.png";
  markers[idx].setImage(new kakao.maps.MarkerImage(url, sz, { offset: anc }));

  // 중앙 패닝
  const proj = map.getProjection();
  const cp = proj.containerPointFromCoords(markers[idx].getPosition());
  const rc = mapContainer.getBoundingClientRect();
  map.panBy(-(rc.width / 2 - cp.x), -(rc.height / 2 - cp.y));

  selectedIdx = idx;
}

// 리스트 렌더링 및 거리순 정렬
function updateList(locations, markers, userPos) {
  const listEl = document.querySelector("#markers ul");
  const noRes = document.querySelector("#noResult");
  const mainEl = document.querySelector("main");
  listEl.innerHTML = "";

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
      return { i, loc, pos, dist };
    })
    .filter(Boolean)
    .sort((a, b) => (a.dist || 0) - (b.dist || 0));

  items.forEach(({ i, loc, pos, dist }) => {
    const li = document.createElement("li");
    li.dataset.idx = i;
    if (i === selectedIdx) li.classList.add("clicked");
    const dTxt =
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
        <p class="distance">거리: ${dTxt}</p>
        <p class="link"><a href="#">길찾기</a></p>
      </div>`;
    li.addEventListener("click", () => {
      kakao.maps.event.trigger(markers[i], "click");
      document
        .querySelectorAll("#markers ul li")
        .forEach((el) => el.classList.remove("clicked"));
      li.classList.add("clicked");
    });
    const [sx, sy, ex, ey] = [
      userPos?.getLng(),
      userPos?.getLat(),
      pos.getLng(),
      pos.getLat(),
    ];
    const a = li.querySelector(".link a");
    a.href =
      `http://m.map.naver.com/route.nhn?menu=route&sname=${encodeURIComponent(
        "내 위치"
      )}` +
      `&sx=${sx}&sy=${sy}&ename=${encodeURIComponent(loc.name)}` +
      `&ex=${ex}&ey=${ey}&pathType=0&showMap=true`;
    a.target = "_blank";
    listEl.appendChild(li);
  });

  const has = items.length > 0;
  noRes?.classList.toggle("isNone", has);
  listEl.classList.toggle("isNone", !has);
}

window.addEventListener("load", () => kakao.maps.load(initMap));

// 모바일 전용: 드래그 앤 리사이즈 & markersList 클릭 복원
if (isMobileVersion()) {
  (function () {
    const mEl = document.getElementById("markers");
    if (!mEl) return;
    let handle = mEl.querySelector(".resize-handle");
    if (!handle) {
      handle = document.createElement("div");
      handle.className = "resize-handle";
      mEl.prepend(handle);
    }
    let startY, startH;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const isTouch = "ontouchstart" in window;
    const sE = isTouch ? "touchstart" : "mousedown";
    const mE = isTouch ? "touchmove" : "mousemove";
    const eE = isTouch ? "touchend" : "mouseup";
    handle.addEventListener(sE, (e) => {
      startY = isTouch ? e.touches[0].clientY : e.clientY;
      startH = mEl.getBoundingClientRect().height;
      document.addEventListener(mE, onMove);
      document.addEventListener(eE, onEnd);
      e.preventDefault();
    });
    function onMove(e) {
      const y = isTouch ? e.touches[0].clientY : e.clientY;
      mEl.style.height = clamp(startH + (startY - y), 0, 400) + "px";
      if (parseInt(mEl.style.height, 10) === 0) {
        document.getElementById("markersList")?.classList.remove("isNone");
      }
    }
    function onEnd() {
      document.removeEventListener(mE, onMove);
      document.removeEventListener(eE, onEnd);
    }
  })();

  document.getElementById("markersList")?.addEventListener("click", () => {
    const mEl = document.getElementById("markers");
    mEl.style.height = initialMarkersHeight + "px";
    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
  });
}
