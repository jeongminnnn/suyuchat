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
const getCurrentPosition = (opts) =>
  new Promise((res, rej) => {
    if (!navigator.geolocation)
      return rej(new Error("Geolocation unsupported"));
    navigator.geolocation.getCurrentPosition(res, rej, opts);
  });

// ——————————————————————————————
// 2) Responsive classes & vh
// ——————————————————————————————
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
window.addEventListener("resize", () => {
  applyResponsiveClasses();
  setVh();
});
applyResponsiveClasses();
setVh();

// ——————————————————————————————
// 3) Map Init
// ——————————————————————————————
let selectedIdx = null;
let map, defaultIcons;
const initialLevel = 2;
const size = new kakao.maps.Size(24, 35);
const anchor = new kakao.maps.Point(12, 35);

async function initMap() {
  const markersEl = document.getElementById("markers");
  const btnMy = document.getElementById("moveToMyLocation");
  const mapContainer = document.getElementById("map");
  const btnSearch = document.getElementById("searchHere");
  let userPos = null;
  let myLocationOverlay = null;
  let initialMarkersHeight = +getComputedStyle(markersEl).height.replace(
    "px",
    ""
  );

  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.978),
    level: initialLevel,
  });

  // try to get user location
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

  // move-to-my-location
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

  // create markers & labels
  const locations = await fetch("/data/markers.json").then((r) =>
    r.ok ? r.json() : Promise.reject(r.status)
  );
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
  defaultIcons = locations.map(
    ({ roomType }) =>
      new kakao.maps.MarkerImage(
        roomType === "가족수유실"
          ? "/img/marker_blue.png"
          : "/img/marker_pink.png",
        size,
        { offset: anchor }
      )
  );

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

  // clusterer + viewport update
  const clusterer = new kakao.maps.MarkerClusterer({
    map,
    averageCenter: true,
    minLevel: 7,
  });
  const updateMarkersViewport = () => {
    const bounds = map.getBounds();
    const vis = markers.filter((m) => bounds.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(vis);
    locations.forEach((loc, i) => {
      const inside = bounds.contain(new kakao.maps.LatLng(loc.lat, loc.lng));
      labelOverlays[i].setMap(inside ? map : null);
    });
  };

  // panel toggle
  document.getElementById("markersList")?.addEventListener("click", () => {
    markersEl.style.removeProperty("height");
    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
    document.getElementById("moveToMyLocation").style.removeProperty("bottom");
  });

  // idle → show searchHere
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
      if (
        markers.filter((m) => map.getBounds().contain(m.getPosition())).length
      ) {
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
    document.querySelector("#markers ul").addEventListener(
      "scroll",
      () => {
        debugger;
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

  // initial render
  updateMarkersViewport();
  updateList(locations, markers, userPos);
}

// ——————————————————————————————
// Marker click logic
// ——————————————————————————————
function handleMarkerClick(idx, locations, markers, userPos) {
  const mapContainer = document.getElementById("map");
  const markersEl = document.getElementById("markers");
  if (isMobile()) {
    if (+getComputedStyle(markersEl).height === 0) {
      //   markersEl.style.height = `${initialMarkersHeight}px`;
      //   mapContainer.style.height = `calc(var(--vh,1vh)*100 - ${initialMarkersHeight}px - 60px)`;
      markersEl.style.removeProperty("height");
      mapContainer.style.removeProperty("height");

      document.querySelector("main")?.classList.add("showList");
      document.getElementById("markersList")?.classList.add("isNone");
      //   document
      //     .getElementById("moveToMyLocation")
      //     ?.style.setProperty(
      //       "bottom",
      //       `calc(${initialMarkersHeight}px + 60px + 1em)`
      //     );
      document
        .getElementById("moveToMyLocation")
        ?.style.removeProperty("height");
    }
    document.getElementById("markersList")?.click();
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

// ——————————————————————————————
// List rendering + sort
// ——————————————————————————————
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

// ——————————————————————————————
// Markers drag
// ——————————————————————————————
if (isMobile()) {
  (function () {
    const markersEl = document.getElementById("markers");
    const mapContainer = document.getElementById("map");
    let handle = markersEl.querySelector(".resize-handle");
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
      const btnMy = document.getElementById("moveToMyLocation");
      const y = isTouch ? e.touches[0].clientY : e.clientY;
      const delta = startY - y;
      const newH = clamp(startH + delta, 0, 400);
      markersEl.style.height = newH + "px";
      mapContainer.style.height = `calc(var(--vh,1vh)*100 - ${newH}px - 150px)`;
      if (parseInt(markersEl.style.height, 10) === 0) {
        document.getElementById("markersList")?.classList.remove("isNone");
      }
      if (newH > 0) {
        btnMy.style.bottom = `calc(${newH}px + 60px + 1em)`;
      }
    }

    function onEnd() {
      document.removeEventListener(moveEvt, onMove);
      document.removeEventListener(endEvt, onEnd);
    }
  })();
}

window.addEventListener("load", () => kakao.maps.load(initMap));
