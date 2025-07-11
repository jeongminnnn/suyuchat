export const Utils = {
  // CSS 변수로 뷰포트 높이 설정
  setViewportHeight() {
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--vh", `${vh}px`);
  },

  // 모바일 여부
  isMobileVersion() {
    return (window.innerWidth || document.documentElement.clientWidth) <= 767;
  },

  // 위도/경도 거리 계산 (Haversine)
  getDistance(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  // Geolocation Promise 래핑
  getCurrentPosition(options) {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation)
        return reject(new Error("Geolocation unsupported"));
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
  },
};
