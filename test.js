// 15.x) On mobile, when the markers panel finishes collapsing, reset map height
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
