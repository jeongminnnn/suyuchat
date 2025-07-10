btnSearch.addEventListener("click", () => {
  btnSearch.classList.add("isNone");
  updateMarkersViewport();

  if (isMobileVersion()) {
    const resultCount = markers.filter((m) =>
      map.getBounds().contain(m.getPosition())
    ).length;

    if (resultCount > 0) {
      // 리스트 열기
      markersEl.style.removeProperty("height");
      document.querySelector("main").classList.add("showList");
      -document.getElementById("markersList").classList.add("isNone");
      +document.getElementById("markersList").classList.remove("isNone");

      // 첫 항목 자동 클릭
      const firstLi = document.querySelector("#markers ul li");
      if (firstLi) {
        const firstIdx = +firstLi.dataset.idx;
        firstLi.classList.add("clicked");
        handleMarkerClick(firstIdx, locations, markers, userPos);
      }
    } else {
      updateList(locations, markers, userPos);
    }
    return;
  }

  updateList(locations, markers, userPos);
});
