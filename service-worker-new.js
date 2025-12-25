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
  // Only cache GET requests; skip POST (Firestore uses POST)
  if(req.method !== 'GET') return;
  if(req.mode === 'navigate'){
    e.respondWith(fetch(req).catch(()=>caches.match('/index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(res=>res || fetch(req).then(fres=>{
    return caches.open(CACHE_NAME).then(cache=>{cache.put(req, fres.clone()); return fres;});
  })).catch(()=>{}));
});
