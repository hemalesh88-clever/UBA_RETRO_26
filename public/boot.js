(function () {
  try {
    var stored = localStorage.getItem('retro_theme');
    var theme =
      stored === 'light' || stored === 'dark'
        ? stored
        : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B0F14' : '#FFF4E8');
  } catch {
    // Ignore storage access failures in strict privacy contexts
  }

  try {
    var reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.add(reduced ? 'intro-seen' : 'intro-pending');
  } catch {
    document.documentElement.classList.add('intro-pending');
  }
})();
