// Google Analytics 4, via the Google tag issued for the Applied Theory web stream.
// One file so every page carries the same tag. Skipped on localhost so dev traffic stays out of the reports.
(function () {
  var ID = 'GTM-M7XFMLFF';
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtm.js?id=' + ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('js', new Date());
})();
