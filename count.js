// Visit counter. Sends the page name and, for someone arriving from another
// site, that site's name to netlify/functions/count.mjs. No cookies, nothing is
// stored on the device, and the page address is sent without anything after "?".
(() => {
  const live = /^(www\.)?scamharbor\.com$/.test(location.hostname);

  function send(data) {
    if (!live || navigator.webdriver || navigator.globalPrivacyControl) return;
    fetch('/api/count', {
      method: 'POST',
      body: JSON.stringify(data),
      keepalive: true,
      credentials: 'omit',
      referrerPolicy: 'origin',
    }).catch(() => { /* the counter must never get in the way */ });
  }

  // Used by check.js. Takes a fixed name, never anything a visitor entered.
  window.countAction = (action) => send({ action });

  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;

  let from = '';
  try { from = new URL(document.referrer).hostname; } catch { /* no referrer */ }
  const arrived = from.replace(/^www\./, '') !== 'scamharbor.com';
  send({ page: new URL(canonical.href).pathname, arrived, from: arrived ? from : '' });
})();
