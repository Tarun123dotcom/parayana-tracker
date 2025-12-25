const CACHE_NAME = 'parayana-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/script.js'
];

self.addEventListener('install', (e)=>{
  e.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e)=>{
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e)=>{
  const req = e.request;

  // Skip non-GET requests (Firestore and other APIs use POST/PUT)
  if (req.method !== 'GET') return;

  // Only cache same-origin GET requests — avoid chrome-extension:, firebase POSTs, etc.
  let url;
  try{ url = new URL(req.url); } catch(_) { return; }
  if (url.origin !== self.location.origin) return;

  // Navigation requests: try network then fallback to cached index.html
  if(req.mode === 'navigate'){
    e.respondWith(fetch(req).catch(()=>caches.match('/index.html')));
    return;
  }

  e.respondWith(
    caches.match(req).then(res => {
      if(res) return res;
      return fetch(req).then(fres => {
        // Don't cache opaque or failed responses
        if(!fres || !fres.ok) return fres;
        return caches.open(CACHE_NAME).then(cache => {
          // put can still fail for some requests; catch to avoid unhandled rejection
          cache.put(req, fres.clone()).catch(()=>{});
          return fres;
        });
      }).catch(()=>{/* network failed */});
    })
  );
});
