// Only the public site key goes to this document. There is no widget on the reveal page.
const send = (token) => parent.postMessage({ type: 'challenge', token }, location.origin);
window.addEventListener('load', () => {
  const sitekey = new URLSearchParams(location.search).get('sitekey');
  if (!window.turnstile || !sitekey) return send(null);
  window.turnstile.render('#widget', {
    sitekey,
    action: 'create',
    theme: 'dark',
    size: 'flexible',
    callback: send,
    'expired-callback': () => send(''),
    'error-callback': () => send(null),
  });
});
