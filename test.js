const GRID_SIZE_PX = 80;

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
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--vh", `${vh}px`);
  }
  setViewportHeight();
  window.addEventListener("resize", setViewportHeight);
})();

function isMobileVersion() {
  return (window.innerWidth || document.documentElement.clientWidth) <= 767;
}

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

function getDistance(lat1, lon1, lat2, lon2) {
  const toRad = deg => deg * Math.PI / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2)**2 +
            Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function getCurrentPosition(opts) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) rej(new Error("Geolocation unsupported"));
    navigator.geolocation.getCurrentPosition(res, rej, opts);
  });
}

async function initMap() {
  mapContainer = document.getElementById("map");
  map = new kakao.maps.Map(mapContainer, {
    center: new kakao.maps.LatLng(37.5665, 126.978),
    level: initialLevel,
  });

  const markersEl = document.getElementById("markers");
  initialMarkersHeight = parseInt(getComputedStyle(markersEl).height, 10);

  let userPos;
  try {
    const { coords: { latitude, longitude } } = 
      await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
    userPos = new kakao.maps.LatLng(latitude, longitude);
    map.setCenter(userPos);
    myLocationOverlay?.setMap(null);
    myLocationOverlay = new kakao.maps.CustomOverlay({
      map, position: userPos,
      content: '<div class="myLocation"></div>',
      yAnchor: 1,
    });
  } catch (e) {
    console.warn("Geolocation failed:", e.message);
  }

  const btnMy = document.getElementById("moveToMyLocation");
  btnMy?.addEventListener("click", async () => {
    try {
      const { coords: { latitude, longitude } } =
        await getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 });
      userPos = new kakao.maps.LatLng(latitude, longitude);
      map.setLevel(initialLevel);
      map.panTo(userPos);
      myLocationOverlay?.setMap(null);
      myLocationOverlay = new kakao.maps.CustomOverlay({
        map, position: userPos,
        content: '<div class="myLocation"></div>',
        yAnchor: 1,
      });
      btnMy.classList.add("isNone");
    } catch (err) {
      alert("위치 정보를 가져올 수 없습니다:\n" + err.message);
    }
  });

  size = new kakao.maps.Size(24,35);
  anchor = new kakao.maps.Point(12,35);
  const locations = await fetch("/data/markers.json")
    .then(r => r.ok ? r.json() : Promise.reject(r.status));
  defaultIcons = locations.map(loc => {
    const url = loc.roomType === "가족수유실"
      ? "/img/marker_blue.png"
      : "/img/marker_pink.png";
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  });
  const markers = locations.map((loc, idx) => {
    const m = new kakao.maps.Marker({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      image: defaultIcons[idx],
    });
    kakao.maps.event.addListener(m, "click", () =>
      handleMarkerClick(idx, locations, markers, userPos)
    );
    return m;
  });

  const labelOverlays = locations.map(loc => {
    const ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(loc.lat, loc.lng),
      content: `<div class="marker-label">${loc.name}</div>`,
      yAnchor: -0.2,
    });
    ov.setMap(null);
    return ov;
  });

  const clusterer = new kakao.maps.MarkerClusterer({
    map, averageCenter: true, minLevel: 7
  });

  function updateLabelsByGrid() {
    const bounds = map.getBounds();
    const proj = map.getProjection();
    const grid = {};
    labelOverlays.forEach(ov => ov.setMap(null));
    locations.forEach((loc, i) => {
      const pos = new kakao.maps.LatLng(loc.lat, loc.lng);
      if (!bounds.contain(pos)) return;
      const p = proj.containerPointFromCoords(pos);
      const gx = Math.floor(p.x/GRID_SIZE_PX),
            gy = Math.floor(p.y/GRID_SIZE_PX),
            key = `${gx},${gy}`;
      if (!grid[key]) grid[key] = i;
    });
    Object.values(grid).forEach(i => labelOverlays[i].setMap(map));
  }

  function refreshViewport() {
    const bounds = map.getBounds();
    const vis = markers.filter(m => bounds.contain(m.getPosition()));
    clusterer.clear();
    clusterer.addMarkers(vis);
    updateLabelsByGrid();
  }

  // 이메일 링크
  document.getElementById("noResult")
    .querySelectorAll("a")
    .forEach(a => {
      a.href = "mailto:contact@su-yoo.kr";
      a.target = "_blank";
    });

  // idle 이벤트
  kakao.maps.event.addListener(map, "idle", () => {
    document.getElementById("moveToMyLocation")?.classList.remove("isNone");
    refreshViewport();
    updateList(locations, markers, userPos);
  });

  const btnSearch = document.getElementById("searchHere");
  btnSearch?.addEventListener("click", () => {
    btnSearch.classList.add("isNone");
    refreshViewport();
    updateList(locations, markers, userPos);
    if (isMobileVersion()) {
      const cnt = markers.filter(m => 
        map.getBounds().contain(m.getPosition())
      ).length;
      if (cnt > 0) {
        document.getElementById("noResult")?.classList.add("isNone");
        markersEl.style.height = "0px";
        document.querySelector("main")?.classList.remove("showList");
        document.getElementById("markersList")?.classList.remove("isNone");
        btnMy?.style.bottom = `calc(0px + 60px + 1em)`;
      }
    }
  });
  btnSearch?.classList.add("isNone");

  document.getElementById("markersList")?.addEventListener("click", () => {
    updateList(locations, markers, userPos);
    markersEl.style.removeProperty("height");
    document.querySelector("main")?.classList.add("showList");
    document.getElementById("markersList")?.classList.add("isNone");
  });

  // 초기 호출
  refreshViewport();
  updateList(locations, markers, userPos);

  // 모바일 리스트 스크롤 펑션 (unchanged)…
}

function handleMarkerClick(idx, locations, markers, userPos) {
  updateList(locations, markers, userPos);
  if (isMobileVersion()) {
    const markersEl = document.getElementById("markers");
    if (parseInt(getComputedStyle(markersEl).height,10)===0) {
      markersEl.style.height = initialMarkersHeight+"px";
      mapContainer.style.height =
        `calc(var(--vh,1vh)*100 - ${initialMarkersHeight}px - 60px)`;
      document.querySelector("main")?.classList.add("showList");
      document.getElementById("markersList")?.classList.add("isNone");
    }
    document.getElementById("markersList")?.click();
  }
  markers.forEach((m,i)=>m.setImage(defaultIcons[i]));
  const scale = 1.5,
        size2 = new kakao.maps.Size(size.width*scale, size.height*scale),
        anc2  = new kakao.maps.Point(anchor.x*scale, anchor.y*scale),
        url   = locations[idx].roomType==="가족수유실"
                ? "/img/marker_blue.png"
                : "/img/marker_pink.png";
  markers[idx].setImage(new kakao.maps.MarkerImage(url, size2, {offset: anc2}));
  map.setLevel(initialLevel);
  const proj = map.getProjection(),
        mp   = proj.containerPointFromCoords(markers[idx].getPosition()),
        rect = mapContainer.getBoundingClientRect();
  map.panBy(-(rect.width/2-mp.x),-(rect.height/2-mp.y));
  selectedIdx = idx;
  document.querySelectorAll("#markers ul li")
    .forEach(li=>li.classList.toggle("clicked", +li.dataset.idx===idx));
  document.querySelector("#markers ul li.clicked")
    ?.scrollIntoView({behavior:"smooth",block:"center"});
}

function updateList(locations, markers, userPos) {
  const listEl = document.querySelector("#markers ul"),
        noResultEl = document.querySelector("#noResult");
  listEl.innerHTML = "";
  const items = locations.map((loc,i)=>{
    const pos = markers[i].getPosition();
    if (!map.getBounds().contain(pos)) return null;
    const dist = userPos
      ? getDistance(userPos.getLat(),userPos.getLng(),pos.getLat(),pos.getLng())
      : null;
    return {idx:i,loc,pos,dist};
  })
  .filter(Boolean)
  .sort((a,b)=> (a.dist||0)-(b.dist||0));
  items.forEach(({idx,loc,pos,dist})=>{
    const li = document.createElement("li");
    li.dataset.idx=idx;
    if(idx===selectedIdx) li.classList.add("clicked");
    const dTxt = dist==null
      ? "-" : dist>=1000
      ? (dist/1000).toFixed(2)+" km"
      : Math.round(dist)+" m";
    li.innerHTML = `
      <img src="/img/icon_pin.png" alt="pin">
      <div>
        <b>${loc.name}</b>
        <p class="address">${loc.address}</p>
        <p class="location">${loc.location}</p>
        <p class="distance">거리: ${dTxt}</p>
        <p class="link"><a href="#">길찾기</a></p>
      </div>`;
    li.addEventListener("click",()=>{
      kakao.maps.event.trigger(markers[idx],"click");
      listEl.querySelectorAll("li").forEach(el=>el.classList.remove("clicked"));
      li.classList.add("clicked");
    });
    const [sx,sy,ex,ey] = [userPos?.getLng(),userPos?.getLat(),pos.getLng(),pos.getLat()];
    const a = li.querySelector(".link a");
    a.href = `http://m.map.naver.com/route.nhn?menu=route&sname=${encodeURIComponent("내 위치")}`
           + `&sx=${sx}&sy=${sy}&ename=${encodeURIComponent(loc.name)}`
           + `&ex=${ex}&ey=${ey}&pathType=0&showMap=true`;
    a.target="_blank";
    listEl.appendChild(li);
  });
  const has = items.length>0;
  noResultEl?.classList.toggle("isNone",has);
  listEl.classList.toggle("isNone",!has);
  document.querySelector("main")?.classList.toggle("showList",has);
}

window.addEventListener("load",()=>kakao.maps.load(initMap));

// 모바일 드래그 리사이즈 로직 (unchanged)…
