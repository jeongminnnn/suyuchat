let map,
  mapContainer,
  selectedIdx = null;
let initialLevel = 2;
let defaultIcons, size, anchor;
let initialMarkersHeight;
let myLocationOverlay = null;

// 1) Viewport‐height CSS var (––vh)
(function setVh() {
  const update = () => {
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--vh", `${vh}px`);
  };
  update();
  window.addEventListener("resize", update);
})();

// 2) Mobile helper
const isMobile = () => window.innerWidth <= 767;

// 3) Apply responsive classes
function applyResponsiveClasses() {
  const mobile = isMobile();
  document.body.classList.toggle("mobile", mobile);
  document.querySelector("main")?.classList.toggle("mobile", mobile);
  if (mobile) {
    ["moveToMyLocation", "searchHere", "markersList"].forEach((id) =>
      document.getElementById(id)?.classList.add("isNone")
    );
  }
}
window.addEventListener("resize", applyResponsiveClasses);
applyResponsiveClasses();

// 4) Haversine distance
const getDistance = (lat1, lon1, lat2, lon2) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1),
    dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// 5) Geolocation Promise
const getCurrentPosition = (opts) =>
  new Promise((res, rej) => {
    if (!navigator.geolocation)
      return rej(new Error("Geolocation unsupported"));
    navigator.geolocation.getCurrentPosition(res, rej, opts);
  });

// 6) Main init
async function initMap() {
  mapContainer = document.getElementById("map");
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.978),
    level: initialLevel,
  });

  // cache panel height
  const markersEl = document.getElementById("markers");
  initialMarkersHeight = +getComputedStyle(markersEl).height.replace("px", "");

  // try to get user location
  let userPos = null;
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
  } catch (err) {
    console.warn("Geolocation failed:", err.message);
  }

  // 6.1) “Move to my location” button
  const btnMy = document.getElementById("moveToMyLocation");
  btnMy?.addEventListener("click", async () => {
    try {
      const {
        coords: { latitude, longitude },
      } = await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.setLevel(initialLevel);
      map.panTo(userPos);
      myLocationOverlay?.setMap(null);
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

  // 7) Load marker data & create icons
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

  // 8) Create markers & label overlays
  const markers = [];
  const labelOverlays = locations.map((loc, i) => {
    const ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      content: `<div class="marker-label">${loc.name}</div>`,
      yAnchor: -0.2,
    });
    ov.setMap(null);
    return ov;
  });

  locations.forEach((loc, i) => {
    const pos = new kakao.maps.LatLng(loc.lat, loc.lng);
    const marker = new kakao.maps.Marker({
      position: pos,
      image: defaultIcons[i],
    });
    kakao.maps.event.addListener(marker, "click", () =>
      handleMarkerClick(i, locations, markers, userPos)
    );
    markers.push(marker);
  });

  // 9) Clusterer & viewport update
  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    minLevel: 7,
  });
  function updateMarkersViewport() {
    const bounds = map.getBounds();
    const vis = markers.filter((m) => bounds.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(vis);
    locations.forEach((loc, i) => {
      const inside = bounds.contain(new kakao.maps.LatLng(loc.lat, loc.lng));
      labelOverlays[i].setMap(inside ? map : null);
    });
  }

  // 10) “No result” mailto
  document.querySelectorAll("#noResult a").forEach((a) => {
    a.href = "mailto:contact@su-yoo.kr";
    a.target = "_blank";
  });

  // 11) Panel toggles
  document.getElementById("markersList")?.addEventListener("click", (e) => {
    if (e.isTrusted) {
      updateList(locations, markers, userPos);
    }
    markersEl.style.removeProperty("height");
    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
  });

  // 12) Initial render
  updateMarkersViewport();
  updateList(locations, markers, userPos);

  // 13) Idle → show “search here”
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
      const count = markers.filter((m) =>
        map.getBounds().contain(m.getPosition())
      ).length;
      if (count > 0) {
        document.getElementById("noResult")?.classList.add("isNone");
        markersEl.style.height = "0";
        document.querySelector("main")?.classList.remove("showList");
        document.getElementById("markersList")?.classList.remove("isNone");
        btnMy.style.bottom = `calc(0 + 60px + 1em)`;
      }
    }
  });

  // 14) Mobile scroll‐to‐top highlight
  if (isMobile()) {
    document.querySelector("#markers ul").addEventListener(
      "scroll",
      () => {
        const parentTop = document
          .querySelector("#markers ul")
          .getBoundingClientRect().top;
        for (const li of document.querySelectorAll("#markers ul li")) {
          const { top } = li.getBoundingClientRect();
          if (top >= parentTop) {
            const idx = +li.dataset.idx;
            document
              .querySelectorAll("#markers ul li")
              .forEach((el) => el.classList.toggle("clicked", el === li));
            handleMarkerClick(idx, locations, markers, userPos);
            break;
          }
        }
      },
      { passive: true }
    );
  }
}

// 15) Marker click logic
function handleMarkerClick(idx, locations, markers, userPos) {
  //   updateList(locations, markers, userPos);

  //   if (isMobile()) {
  //     const markersEl = document.getElementById("markers");
  //     if (+getComputedStyle(markersEl).height === 0) {
  //       markersEl.style.height = `${initialMarkersHeight}px`;
  //       mapContainer.style.height = `calc(var(--vh,1vh)*100 - ${initialMarkersHeight}px - 60px)`;
  //       document.querySelector("main")?.classList.add("showList");
  //       document.getElementById("markersList")?.classList.add("isNone");
  //       document
  //         .getElementById("moveToMyLocation")
  //         ?.style.setProperty(
  //           "bottom",
  //           `calc(${initialMarkersHeight}px + 60px + 1em)`
  //         );
  //     }
  //     document.getElementById("markersList")?.click();
  //   }

  if (isMobile()) {
    const markersEl = document.getElementById("markers");

    // Listen for the end of the CSS height transition:
    markersEl.addEventListener("transitionend", (e) => {
      // only care about height transitions
      if (e.propertyName !== "height") return;

      // if panel is fully closed...
      if (getComputedStyle(markersEl).height === "0px") {
        // remove any inline height on the map so it returns to its CSS default
        mapContainer.style.removeProperty("height");

        // also reset the “my location” button if you shifted it earlier:
        const btnMy = document.getElementById("moveToMyLocation");
        btnMy?.style.removeProperty("bottom");
      }
    });

    // Fallback: if user drags but you don’t have a transition:
    markersEl.addEventListener(
      "touchend",
      () => {
        if (getComputedStyle(markersEl).height === "0px") {
          mapContainer.style.removeProperty("height");
          document
            .getElementById("moveToMyLocation")
            ?.style.removeProperty("bottom");
        }
      },
      { passive: true }
    );
  }

  // reset icons, then enlarge clicked
  markers.forEach((m, i) => m.setImage(defaultIcons[i]));
  const { lat, lng, roomType } = locations[idx];
  const scale = 1.5;
  const img = new kakao.maps.MarkerImage(
    roomType === "가족수유실" ? "/img/marker_blue.png" : "/img/marker_pink.png",
    new kakao.maps.Size(size.width * scale, size.height * scale),
    { offset: new kakao.maps.Point(anchor.x * scale, anchor.y * scale) }
  );
  markers[idx].setImage(img);

  map.setLevel(initialLevel);
  const proj = map.getProjection();
  const mp = proj.containerPointFromCoords(markers[idx].getPosition());
  const r = mapContainer.getBoundingClientRect();
  map.panBy(-(r.width / 2 - mp.x), -(r.height / 2 - mp.y));

  selectedIdx = idx;
  document
    .querySelectorAll("#markers ul li")
    .forEach((li) => li.classList.toggle("clicked", +li.dataset.idx === idx));
  document.querySelector("#markers ul li.clicked")?.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
}

// 16) List rendering + sort
function updateList(locations, markers, userPos) {
  const listEl = document.querySelector("#markers ul");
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
      return { idx: i, loc, pos, dist };
    })
    .filter((x) => x)
    .sort((a, b) => (a.dist || 0) - (b.dist || 0));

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
    });

    const [sx, sy, ex, ey] = [
      userPos?.getLng(),
      userPos?.getLat(),
      pos.getLng(),
      pos.getLat(),
    ];
    const a = li.querySelector(".link a");
    a.href =
      `http://m.map.naver.com/route.nhn?menu=route` +
      `&sname=${encodeURIComponent("내 위치")}` +
      `&sx=${sx}&sy=${sy}` +
      `&ename=${encodeURIComponent(loc.name)}` +
      `&ex=${ex}&ey=${ey}&pathType=0&showMap=true`;
    a.target = "_blank";

    listEl.appendChild(li);
  });

  const has = items.length > 0;
  document.getElementById("noResult")?.classList.toggle("isNone", has);
  listEl.classList.toggle("isNone", !has);
  document.querySelector("main")?.classList.toggle("showList", has);
}

window.addEventListener("load", () => kakao.maps.load(initMap));
