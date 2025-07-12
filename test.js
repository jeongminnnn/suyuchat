// ——————————————————————————————
// 1) Utility
// ——————————————————————————————
const isMobile = () => window.innerWidth <= 767;
const setVh = () => {
  document.documentElement.style.setProperty(
    "--vh",
    `${window.innerHeight * 0.01}px`
  );
};
const toRad = d => (d * Math.PI) / 180;
const getDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const getCurrentPosition = opts =>
  new Promise((res, rej) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(res, rej, opts)
      : rej(new Error("Geolocation unsupported"))
  );

// ——————————————————————————————
// 2) Responsive classes & vh
// ——————————————————————————————
const applyResponsiveClasses = () => {
  document.body.classList.toggle("mobile", isMobile());
  document.querySelector("main")?.classList.toggle("mobile", isMobile());
  if (isMobile()) {
    ["moveToMyLocation", "searchHere", "markersList"].forEach(id =>
      document.getElementById(id)?.classList.add("isNone")
    );
  }
};
window.addEventListener("resize", () => {
  setVh();
  applyResponsiveClasses();
});
setVh();
applyResponsiveClasses();

// ——————————————————————————————
// 3) Map Init
// ——————————————————————————————
async function initMap() {
  const mapContainer = document.getElementById("map");
  const map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.978),
    level: 2,
  });

  // cache panel height
  const markersEl = document.getElementById("markers");
  const initialMarkersHeight = parseInt(
    getComputedStyle(markersEl).height,
    10
  );

  // try user location
  let userPos = null;
  let myLocationOverlay = null;
  try {
    const {
      coords: { latitude, longitude },
    } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    userPos = new kakao.maps.LatLng(latitude, longitude);
    map.setCenter(userPos);
    myLocationOverlay?.setMap(null);
    myLocationOverlay = new kakao.maps.CustomOverlay({
      map,
      position: userPos,
      content: '<div class="myLocation"></div>',
      yAnchor: 1,
    });
  } catch { /* ignore */ }

  // move-to-my-location
  document.getElementById("moveToMyLocation")?.addEventListener("click", async () => {
    try {
      const {
        coords: { latitude, longitude },
      } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.setLevel(2);
      map.panTo(userPos);
      myLocationOverlay?.setMap(null);
      myLocationOverlay = new kakao.maps.CustomOverlay({
        map,
        position: userPos,
        content: '<div class="myLocation"></div>',
        yAnchor: 1,
      });
      document.getElementById("moveToMyLocation")?.classList.add("isNone");
    } catch (e) {
      alert("위치 정보를 가져올 수 없습니다:\n" + e.message);
    }
  });

  // load markers
  const size = new kakao.maps.Size(24, 35);
  const anchor = new kakao.maps.Point(12, 35);
  const locations = await fetch("/data/markers.json").then(r =>
    r.ok ? r.json() : Promise.reject(r.status)
  );
  const defaultIcons = locations.map(({ roomType }) =>
    new kakao.maps.MarkerImage(
      roomType === "가족수유실" ? "/img/marker_blue.png" : "/img/marker_pink.png",
      size,
      { offset: anchor }
    )
  );

  // create markers & labels
  const markers = [];
  const labelOverlays = locations.map(({ lat, lng, name }) => {
    const ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(lat, lng),
      content: `<div class="marker-label">${name}</div>`,
      yAnchor: -0.2,
    });
    ov.setMap(null);
    return ov;
  });

  locations.forEach((loc, i) => {
    const pos = new kakao.maps.LatLng(loc.lat, loc.lng);
    const marker = new kakao.maps.Marker({ position: pos, image: defaultIcons[i] });
    kakao.maps.event.addListener(marker, "click", () =>
      handleMarkerClick(i, locations, markers, userPos)
    );
    markers.push(marker);
  });

  // clusterer + viewport update
  const clusterer = new kakao.maps.MarkerClusterer({ map, averageCenter: true, minLevel: 7 });
  const updateMarkersViewport = () => {
    const bounds = map.getBounds();
    const vis = markers.filter(m => bounds.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(vis);
    locations.forEach((loc, i) => {
      const inside = bounds.contain(new kakao.maps.LatLng(loc.lat, loc.lng));
      labelOverlays[i].setMap(inside ? map : null);
    });
  };

  // no-result mailto
  document.querySelectorAll("#noResult a").forEach(a => {
    a.href = "mailto:contact@su-yoo.kr";
    a.target = "_blank";
  });

  // panel toggle
  document.getElementById("markersList")?.addEventListener("click", e => {
    if (e.isTrusted) updateList(locations, markers, userPos);
    markersEl.style.removeProperty("height");
    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
  });

  // initial render
  updateMarkersViewport();
  updateList(locations, markers, userPos);

  // idle → show searchHere
  const btnMy = document.getElementById("moveToMyLocation");
  const btnSearch = document.getElementById("searchHere");
  kakao.maps.event.addListener(map, "idle", () => {
    btnMy?.classList.remove("isNone");
    btnSearch?.classList.remove("isNone");
  });
  btnSearch?.classList.add("isNone");
  btnSearch?.addEventListener("click", () => {
    btnSearch.classList.add("isNone");
    updateMarkersViewport();
    updateList(locations, markers, userPos);

    if (isMobile()) {
      const count = markers.filter(m => map.getBounds().contain(m.getPosition())).length;
      if (count) {
        document.getElementById("noResult")?.classList.add("isNone");
        markersEl.style.height = "0";
        document.querySelector("main")?.classList.remove("showList");
        document.getElementById("markersList")?.classList.remove("isNone");
        btnMy.style.bottom = `calc(0 + 60px + 1em)`;
      }
    }
  });

  // mobile scroll‐to‐top highlight
  if (isMobile()) {
    document.querySelector("#markers ul")?.addEventListener(
      "scroll",
      () => {
        const top = document.querySelector("#markers ul")!.getBoundingClientRect().top;
        for (const li of document.querySelectorAll("#markers ul li")) {
          if (li.getBoundingClientRect().top >= top) {
            const idx = +li.dataset.idx!;
            document
              .querySelectorAll("#markers ul li")
              .forEach(el => el.classList.toggle("clicked", el === li));
            handleMarkerClick(idx, locations, markers, userPos);
            break;
          }
        }
      },
      { passive: true }
    );
  }

  // ——————————————————————————————
  // Marker click logic
  // ——————————————————————————————
  function handleMarkerClick(idx, locations, markers, userPos) {
    // 데스크탑에서만 리스트 갱신
    if (!isMobile()) updateList(locations, markers, userPos);

    // 모바일만 패널 열기
    if (isMobile()) {
      if (!+getComputedStyle(markersEl).height) {
        markersEl.style.height = `${initialMarkersHeight}px`;
        mapContainer.style.height = `calc(var(--vh,1vh)*100 - ${initialMarkersHeight}px - 60px)`;
        document.querySelector("main")?.classList.add("showList");
        document.getElementById("markersList")?.classList.add("isNone");
        btnMy!.style.bottom = `calc(${initialMarkersHeight}px + 60px + 1em)`;
      }
      document.getElementById("markersList")?.click();
    }

    // 아이콘 리셋 → 클릭된 것 확대
    markers.forEach((m, i) => m.setImage(defaultIcons[i]));
    const { roomType } = locations[idx];
    const scale = 1.5;
    const img = new kakao.maps.MarkerImage(
      roomType === "가족수유실" ? "/img/marker_blue.png" : "/img/marker_pink.png",
      new kakao.maps.Size(size.width * scale, size.height * scale),
      { offset: new kakao.maps.Point(anchor.x * scale, anchor.y * scale) }
    );
    markers[idx].setImage(img);

    // 중앙으로 패닝
    map.setLevel(initialLevel);
    const proj = map.getProjection();
    const mp = proj.containerPointFromCoords(markers[idx].getPosition());
    const rect = mapContainer.getBoundingClientRect();
    map.panBy(-(rect.width / 2 - mp.x), -(rect.height / 2 - mp.y));

    // 리스트 클릭 상태
    selectedIdx = idx;
    document
      .querySelectorAll("#markers ul li")
      .forEach(li => li.classList.toggle("clicked", +li.dataset.idx! === idx));
    document.querySelector("#markers ul li.clicked")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  // ——————————————————————————————
  // List rendering + sort
  // ——————————————————————————————
  function updateList(locations, markers, userPos) {
    const listEl = document.querySelector("#markers ul")!;
    listEl.innerHTML = "";
    const items = locations
      .map((loc, i) => {
        const pos = markers[i].getPosition();
        if (!map.getBounds().contain(pos)) return null;
        const dist = userPos
          ? getDistance(userPos.getLat(), userPos.getLng(), pos.getLat(), pos.getLng())
          : null;
        return { idx: i, loc, pos, dist };
      })
      .filter(Boolean)
      .sort((a, b) => (a!.dist || 0) - (b!.dist || 0));

    for (const { idx, loc, pos, dist } of items as any[]) {
      const li = document.createElement("li");
      li.dataset.idx = String(idx);
      if (idx === selectedIdx) li.classList.add("clicked");

      const distanceText = dist == null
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

      li.addEventListener("click", () =>
        kakao.maps.event.trigger(markers[idx], "click")
      );

      const [sx, sy, ex, ey] = [
        userPos?.getLng(),
        userPos?.getLat(),
        pos.getLng(),
        pos.getLat(),
      ];
      const a = li.querySelector(".link a")!;
      a.href = `
        http://m.map.naver.com/route.nhn?menu=route
        &sname=${encodeURIComponent("내 위치")}
        &sx=${sx}&sy=${sy}
        &ename=${encodeURIComponent(loc.name)}
        &ex=${ex}&ey=${ey}&pathType=0&showMap=true
      `.replace(/\s+/g, "");
      a.target = "_blank";

      listEl.appendChild(li);
    }

    const has = items.length > 0;
    document.getElementById("noResult")?.classList.toggle("isNone", has);
    listEl.classList.toggle("isNone", !has);
    document.querySelector("main")?.classList.toggle("showList", has);
  }
}

window.addEventListener("load", () => kakao.maps.load(initMap));
