(function () {
  try {
    var t = localStorage.getItem("superconsole-theme");
    if (t === "light") {
      document.documentElement.classList.remove("dark");
    } else {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {}
  try {
    var ua = navigator.userAgent || "";
    var platform = navigator.platform || "";
    var touchPoints = navigator.maxTouchPoints || 0;
    var isTouch = /Android|iPhone|iPad|iPod/i.test(ua) || (touchPoints > 0 && (/Macintosh|Mac OS/.test(ua) || platform === "MacIntel" || platform === "iPad"));
    if (isTouch) {
      document.documentElement.classList.add("is-real-mobile");
      var isTablet = /iPad/i.test(ua) || platform === "iPad" || (touchPoints > 0 && /Macintosh/.test(ua)) || (screen.width >= 768 && screen.height >= 768);
      if (isTablet) {
        document.documentElement.classList.add("is-real-tablet");
      } else {
        document.documentElement.classList.add("is-real-phone");
      }
    }
  } catch (e) {}
})();
