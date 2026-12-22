const V='cr-v6',F=['./', 'index.html', 'manifest.webmanifest', 'jsQR.js', 'qrcode.js', 'icon-192.png', 'icon-512.png', 'mountains.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.allSettled(F.map(u=>c.add(new Request(u,{cache:'reload'}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(c=>{
    const n=fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const k=res.clone();caches.open(V).then(x=>x.put(r,k))}return res}).catch(()=>c);
    return c||n;
  }));
});
