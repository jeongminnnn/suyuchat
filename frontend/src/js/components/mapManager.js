import { Utils } from "./utils.js";
import { UI } from "./uiManager.js";

const GRID_SIZE_PX = 80;
const PRIORITY_BY_TYPE = {
  landmark: 3,
  station: 3,
  convenience: 2,
  cafe: 2,
  restaurant: 1,
  shop: 1,
};

export class MapManager {
  constructor(locations) {
    this.map = null;
    this.mapContainer = null;
    this.clusterer = null;
    this.markers = [];
    this.labelOverlays = [];
    this.locations = locations;
    this.userPos = null;
    this.initialLevel = 2;
    this.initialMarkersHeight = 0;
    this.myLocationOverlay = null;
  }

  async init() {
    // 1) 지도
    this.mapContainer = document.getElementById("map");
    this.map = new kakao.maps.Map(this.mapContainer, {
      center: new kakao.maps.LatLng(37.5665, 126.978),
      level: this.initialLevel,
    });

    // 2) 패널 초기 높이
    const markersEl = document.getElementById("markers");
    this.initialMarkersHeight = parseInt(
      getComputedStyle(markersEl).height,
      10
    );

    // 3) 내 위치
    await this._setMyLocation();

    // 4) 마커·클러스터·라벨
    this._initMarkers();
    this._attachIdleHandler();

    // 5) 초기 렌더링
    this._updateViewport();
    UI.updateList(this.locations, this.markers, this.userPos);
  }

  async _setMyLocation() {
    try {
      const {
        coords: { latitude, longitude },
      } = await Utils.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 5000,
      });
      this.userPos = new kakao.maps.LatLng(latitude, longitude);
      this.map.setCenter(this.userPos);
      this.myLocationOverlay?.setMap(null);
      this.myLocationOverlay = new kakao.maps.CustomOverlay({
        map: this.map,
        position: this.userPos,
        content: '<div class="myLocation"></div>',
        yAnchor: 1,
      });
    } catch (e) {
      console.warn("Geolocation failed:", e.message);
    }
  }

  _initMarkers() {
    // 클러스터러
    this.clusterer = new kakao.maps.MarkerClusterer({
      map: this.map,
      averageCenter: true,
      minLevel: 7,
    });

    // 마커
    this.markers = this.locations.map((loc, i) => {
      const marker = new kakao.maps.Marker({
        position: new kakao.maps.LatLng(loc.lat, loc.lng),
        image: this._makeIcon(loc),
      });
      kakao.maps.event.addListener(marker, "click", () =>
        this.handleMarkerClick(i)
      );
      return marker;
    });

    // 라벨 오버레이
    this.labelOverlays = this.locations.map((loc) => {
      const ov = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(loc.lat, loc.lng),
        content: `<div class="marker-label">${loc.name}</div>`,
        yAnchor: -0.2,
      });
      ov.setMap(null);
      return ov;
    });
  }

  _makeIcon(loc, scale = 1) {
    const size = new kakao.maps.Size(24 * scale, 35 * scale);
    const anchor = new kakao.maps.Point(12 * scale, 35 * scale);
    const url =
      loc.roomType === "가족수유실"
        ? "/img/marker_blue.png"
        : "/img/marker_pink.png";
    return new kakao.maps.MarkerImage(url, size, { offset: anchor });
  }

  _attachIdleHandler() {
    kakao.maps.event.addListener(this.map, "idle", () => {
      document.getElementById("moveToMyLocation")?.classList.remove("isNone");
      this._updateViewport();
      UI.updateList(this.locations, this.markers, this.userPos);
    });
  }

  _updateViewport() {
    const bounds = this.map.getBounds();
    // 클러스터
    this.clusterer.clear();
    this.clusterer.addMarkers(
      this.markers.filter((m) => bounds.contain(m.getPosition()))
    );
    // 라벨 기본 SHOW/HIDE
    this.locations.forEach((loc, i) => {
      const ov = this.labelOverlays[i];
      const p = new kakao.maps.LatLng(loc.lat, loc.lng);
      ov.setMap(bounds.contain(p) ? this.map : null);
    });
    // 격자+우선순위 디클러터링
    this._declutterLabels();
  }

  _declutterLabels() {
    const grid = {},
      proj = this.map.getProjection();
    // 먼저 끈다
    this.labelOverlays.forEach((ov) => ov.setMap(null));

    this.locations.forEach((loc, i) => {
      const p = new kakao.maps.LatLng(loc.lat, loc.lng);
      if (!this.map.getBounds().contain(p)) return;
      const pri = PRIORITY_BY_TYPE[loc.type] || 0;
      // 줌 레벨별 필터
      const zl = this.map.getLevel();
      if (zl <= 5 && pri < 3) return;
      if (zl <= 8 && pri < 2) return;
      // 화면좌표
      const cp = proj.containerPointFromCoords(p);
      const key = `${Math.floor(cp.x / GRID_SIZE_PX)},${Math.floor(
        cp.y / GRID_SIZE_PX
      )}`;
      // 같은 격자 우선순위 비교
      if (
        !grid[key] ||
        (PRIORITY_BY_TYPE[this.locations[grid[key]].type] || 0) < pri
      ) {
        grid[key] = i;
      }
    });

    // 격자별 하나씩만 켠다
    Object.values(grid).forEach((i) => this.labelOverlays[i].setMap(this.map));
  }

  handleMarkerClick(idx) {
    // 리스트 갱신 + 패널 열기
    UI.updateList(this.locations, this.markers, this.userPos);
    if (Utils.isMobileVersion()) {
      UI.openPanel(this.initialMarkersHeight);
    }

    // 아이콘 리셋 & 확대
    this.markers.forEach((m, i) =>
      m.setImage(this._makeIcon(this.locations[i]))
    );
    this.markers[idx].setImage(this._makeIcon(this.locations[idx], 1.5));

    // 레벨 초기화 + 중앙패닝
    this.map.setLevel(this.initialLevel);
    const rect = this.mapContainer.getBoundingClientRect();
    const proj = this.map.getProjection();
    const mp = proj.containerPointFromCoords(this.markers[idx].getPosition());
    this.map.panBy(-(rect.width / 2 - mp.x), -(rect.height / 2 - mp.y));

    // 리스트 강조
    selectedIdx = idx;
    UI.highlightListItem(idx);
  }
}
