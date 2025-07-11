// uiManager.js
import { Utils } from "./utils.js";

export const UI = {
  // currently selected list index
  selectedIdx: null,

  // 1) 반응형 클래스 토글
  initResponsive() {
    const apply = () => {
      const mobile = Utils.isMobileVersion();
      document.body.classList.toggle("mobile", mobile);
      document.querySelector("main")?.classList.toggle("mobile", mobile);
      if (mobile) {
        ["moveToMyLocation", "searchHere", "markersList"].forEach((id) =>
          document.getElementById(id)?.classList.add("isNone")
        );
      }
    };
    window.addEventListener("resize", apply);
    apply();
  },

  // 2) no-result 이메일 링크
  setupNoResultLink() {
    document.querySelectorAll("#noResult a").forEach((a) => {
      a.href = "mailto:contact@su-yoo.kr";
      a.target = "_blank";
    });
  },

  // 3) 리스트 패널 열기
  openPanel(panelH) {
    const markersEl = document.getElementById("markers");
    const markersListBtn = document.getElementById("markersList");
    markersEl.style.height = `${panelH}px`;
    this.resizeMapForPanel(panelH);
    markersListBtn.classList.add("isNone");
    document.querySelector("main")?.classList.add("showList");
  },

  // 4) 패널 열 때 지도 크기 재조정 (푸터+광고 높이 제외)
  resizeMapForPanel(panelH) {
    const footerH = 60;
    const adH = 90; // px
    const mapContainer = document.getElementById("map");
    mapContainer.style.height = `calc(var(--vh,1vh)*100 - ${panelH}px - ${
      footerH + adH
    }px)`;
  },

  // 5) 리스트 항목 렌더링 및 거리순 정렬
  updateList(locations, markers, userPos) {
    const listEl = document.querySelector("#markers ul");
    const noResultEl = document.querySelector("#noResult");
    listEl.innerHTML = "";

    // grab the currently selected index
    const selected = this.selectedIdx;

    const items = locations
      .map((loc, i) => {
        const pos = markers[i].getPosition();
        if (!window.mapMgr.map.getBounds().contain(pos)) return null;
        const dist = userPos
          ? Utils.getDistance(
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

    items.forEach(({ idx, loc, pos, dist }) => {
      const li = document.createElement("li");
      li.dataset.idx = idx;
      if (idx === selected) li.classList.add("clicked");

      const distanceText =
        dist == null
          ? "-"
          : dist >= 1000
          ? `${(dist / 1000).toFixed(2)} km`
          : `${Math.round(dist)} m`;

      li.innerHTML = `
        <img src="/img/icon_pin.png" alt="pin">
        <div>
          <b>${loc.name}</b>
          <p class="address">${loc.address}</p>
          <p class="location">${loc.location}</p>
          <p class="distance">거리: ${distanceText}</p>
          <p class="link"><a href="#">길찾기</a></p>
        </div>`.trim();

      // when clicking a list item:
      li.onclick = () => {
        // highlight this item
        this.highlightListItem(idx);
        // trigger the corresponding marker's click event
        kakao.maps.event.trigger(markers[idx], "click");
      };

      // 네이버 길찾기 링크
      const [sx, sy, ex, ey] = [
        userPos?.getLng(),
        userPos?.getLat(),
        pos.getLng(),
        pos.getLat(),
      ];
      const a = li.querySelector(".link a");
      a.href =
        `http://m.map.naver.com/route.nhn?menu=route` +
        `&sname=내 위치&sx=${sx}&sy=${sy}` +
        `&ename=${encodeURIComponent(loc.name)}&ex=${ex}&ey=${ey}` +
        `&pathType=0&showMap=true`;
      a.target = "_blank";

      listEl.appendChild(li);
    });

    const hasItems = items.length > 0;
    noResultEl?.classList.toggle("isNone", hasItems);
    listEl.classList.toggle("isNone", !hasItems);
  },

  // 6) 리스트 항목 강조
  highlightListItem(idx) {
    // store the new selection
    this.selectedIdx = idx;

    document
      .querySelectorAll("#markers ul li")
      .forEach((li) => li.classList.toggle("clicked", +li.dataset.idx === idx));
  },
};
