const V='cr-v1',F=['./','index.html','manifest.webmanifest','jsQR.js','qrcode.js','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(caches.match(r).then(c=>{
    const n=fetch(r).then(res=>{const k=res.clone();caches.open(V).then(x=>x.put(r,k));return res}).catch(()=>c);
    return c||n;
  }));
});
