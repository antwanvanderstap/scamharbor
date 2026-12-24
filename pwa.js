// Makes the site installable and lets sw.js receive items from the Share menu.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((err) => console.error('Service worker error:', err));
}
