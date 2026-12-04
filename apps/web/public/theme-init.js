// Apply the saved theme before first paint so dark mode doesn't flash light.
// A file rather than an inline script, so the Content-Security-Policy can
// forbid inline scripts (security-headers.conf). Keep the key in sync with
// THEME_STORAGE_KEY (src/modules/theme/theme.ts).
(function () {
  var theme = 'system';
  try {
    theme = localStorage.getItem('helpdesk-theme') || 'system';
  } catch (e) {}
  var dark =
    theme === 'dark' ||
    (theme !== 'light' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
})();
