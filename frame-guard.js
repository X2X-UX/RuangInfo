(() => {
  if (window.self === window.top) return;

  // Static hosts cannot always set X-Frame-Options or frame-ancestors headers.
  document.documentElement.classList.add("frame-blocked");
  try {
    window.top.location = window.location.href;
  } catch {}
})();
