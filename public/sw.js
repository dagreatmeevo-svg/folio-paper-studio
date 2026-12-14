// The production build fills in the asset list and revision.
const files = /* assets */ [];
const prefix = 'folio-research-' + self.registration.scope + '-';
const cacheName = prefix + 'BUILD_REV';
self.addEventListener('install', event=>{
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
 const path='./'+url.href.slice(self.registration.scope.length);
 if(!files.includes(path))return;
 event.respondWith(caches.open(cacheName).then(c=>c.match(event.request,{ignoreVary:true})).then(hit=>hit||fetch(event.request)));
});
