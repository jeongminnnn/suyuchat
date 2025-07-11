import { Utils } from "./components/utils.js";
import { UI } from "./components/uiManager.js";
import { MapManager } from "./components/mapManager.js";

// 페이지 로드
window.addEventListener("load", async () => {
  // 1) 뷰포트 CSS 변수
  Utils.setViewportHeight();

  // 2) UI 반응형 / no-result 링크
  UI.initResponsive();
  UI.setupNoResultLink();

  // 3) 마커 데이터 로드
  const locations = await fetch("/data/markers.json").then((r) =>
    r.ok ? r.json() : Promise.reject(r.status)
  );

  // 전역으로 참조 가능하게
  window.markersData = locations;

  // 4) 맵 매니저 초기화
  window.mapMgr = new MapManager(locations);
  await mapMgr.init();

  // 5) “검색” 버튼 눌렀을 때
  document.getElementById("searchHere").addEventListener("click", () => {
    document.getElementById("searchHere").classList.add("isNone");
    mapMgr._updateViewport();
    UI.updateList(locations, mapMgr.markers, mapMgr.userPos);
    if (Utils.isMobileVersion()) {
      document.getElementById("markers").style.height = "0px";
      document.querySelector("main")?.classList.remove("showList");
      document.getElementById("markersList")?.classList.remove("isNone");
    }
  });

  // 6) 리스트 버튼 눌렀을 때 (모듈 내 로직 재사용)
  document.getElementById("markersList").addEventListener("click", () => {
    UI.openPanel(mapMgr.initialMarkersHeight);
    UI.updateList(locations, mapMgr.markers, mapMgr.userPos);
  });

  // 7) 리스트 스크롤 (모바일 최상단 아이템 클릭)
  if (Utils.isMobileVersion()) {
    const listEl = document.querySelector("#markers ul");
    listEl.addEventListener(
      "scroll",
      () => {
        const top = listEl.getBoundingClientRect().top;
        for (const li of listEl.children) {
          if (li.getBoundingClientRect().top >= top) {
            const idx = +li.dataset.idx;
            li.classList.add("clicked");
            mapMgr.handleMarkerClick(idx);
            break;
          }
        }
      },
      { passive: true }
    );
  }
});
