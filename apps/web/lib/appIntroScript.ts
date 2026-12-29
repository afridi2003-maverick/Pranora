/**
 * Runs in <head>, before anything is drawn. Shows the loading screen once each time the
 * installed app is opened on its first page. A link or a tapped notification goes straight
 * to its own page, and a normal browser tab never gets it. Reloading or coming back from
 * another page is not opening the app. It cannot remember this in sessionStorage, which
 * useSession empties for visitors.
 */
export const APP_INTRO_SCRIPT = `
(function() {
  try {
    var root = document.documentElement;
    var installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    var visit = performance.getEntriesByType('navigation')[0];
    var justOpened = !document.referrer && (!visit || visit.type === 'navigate');
    if (!installed || !justOpened || !/^\\/(bn|en)?\\/?$/.test(location.pathname)) return;
    root.setAttribute('data-intro', '');
    var end = function() { root.removeAttribute('data-intro'); };
    document.addEventListener('click', function(e) {
      if (e.target.closest && e.target.closest('#app-intro')) end();
    });
    document.addEventListener('animationend', function(e) {
      if (e.animationName === 'app-intro-exit') end();
    });
  } catch (e) {}
})();
`;
