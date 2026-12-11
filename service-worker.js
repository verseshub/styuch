/* Studio Yuch PWA protocol 4: network-first navigation, scoped cache, exact build handshake. */
const YUCH_SW_PROTOCOL=4;
const VERSION="0.8-1796991975482";
const PREFIX='yuch:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION;
const DOC=new URL('index.html',self.registration.scope).href;
const ROOT=new URL('./',self.registration.scope).href;
const REQUIRED=["./index.html","./content/library.js","./media/audio/pro-ai/2025-08-14-2640-8281776-267d4b22.mp3","./media/audio/book-47/2014-04-03-4312-3920372-99427245.mp3"];
const OPTIONAL=["./yuch-icons/0.3/icon-192.png","./icon-192.png","./yuch-icons/0.3/icon-512.png","./icon-512.png","./yuch-icons/0.3/apple-touch-icon.png","./apple-touch-icon.png","./yuch-icons/0.3/favicon-32.png","./favicon-32.png","./yuch-icons/0.3/favicon-16.png","./favicon-16.png","./yuch-icons/0.3/favicon.ico","./favicon.ico","./yuch-icons/0.3/icon-maskable.png","./icon-maskable.png","./manifest.webmanifest"];
const absolute=p=>new URL(p,self.registration.scope).href;
const NAV_TIMEOUT=1500;
const network=async request=>{
 const controller=new AbortController();let timer;
 try{return await Promise.race([fetch(request,{cache:'no-store',signal:controller.signal}),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Network timeout'));},NAV_TIMEOUT);})]);}
 finally{clearTimeout(timer);}
};
const sameBuild=async response=>{
 if(!response||!response.ok)return false;
 const html=await response.clone().text();
 return html.includes('name="yuch-version" content="'+VERSION+'"');
};
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  const response=await fetch(DOC,{cache:'reload'});
  if(!await sameBuild(response))throw new Error('Wrong or unavailable release document');
  await cache.put(ROOT,response.clone());
  await cache.put(DOC,response);
  for(const path of REQUIRED){const url=absolute(path);if(url!==DOC){const r=await fetch(url,{cache:'reload'});if(!r.ok)throw new Error('Required resource '+path);if(path==='./content/library.js'&&!(await r.clone().text()).startsWith('/* STYUCHI RELEASE '+VERSION+' */\n'))throw new Error('Wrong library release');await cache.put(url,r);}}
  await Promise.all(OPTIONAL.map(async path=>{try{const url=absolute(path);const r=await fetch(url,{cache:'reload'});if(r.ok)await cache.put(url,r);}catch(e){console.warn('Optional icon/manifest unavailable',path);}}));
  await self.skipWaiting();
 }catch(error){await caches.delete(CACHE);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{if(event.data==='YUCH_VERSION'&&event.ports[0])event.ports[0].postMessage({version:VERSION,cache:CACHE,protocol:YUCH_SW_PROTOCOL});});
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);if(!url.href.startsWith(ROOT))return;
 if(request.mode==='navigate'){
  const path=url.origin+url.pathname;
  if(path!==ROOT&&path!==DOC)return; // do not replace arbitrary 404s with the game
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   // Never serve an old page first when online; never mix a new document into an old release cache.
   const cached=await cache.match(DOC);
   if(cached&&self.navigator?.onLine===false)return cached;
   try{const response=await network(request);if(response.ok){if(await sameBuild(response)){await cache.put(DOC,response.clone());await cache.put(ROOT,response.clone());return response;}if(!cached)return response; // retain an atomic release until the new worker activates
   }if(!cached&&response.status<500)return response;}catch(e){}
   return (await cache.match(DOC))||Response.error();
  })());return;
 }
 const known=[...REQUIRED,...OPTIONAL].map(absolute).includes(url.href);
 if(!known)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  // Version-local cache first: JS/WASM/audio must match the controlled release.
  const hit=await cache.match(request,{ignoreVary:true});
  if(!hit){if(REQUIRED.map(absolute).includes(url.href))return Response.error();try{return await network(request);}catch(e){return Response.error();}}
  const range=request.headers.get('range');
  if(range){const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match)return hit;const bytes=await hit.arrayBuffer();const total=bytes.byteLength;let start=match[1]?Number(match[1]):Math.max(0,total-Number(match[2]));let end=match[1]&&match[2]?Math.min(total-1,Number(match[2])):total-1;if(start>=total||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}});return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':hit.headers.get('Content-Type')||'application/octet-stream','Content-Range':`bytes ${start}-${end}/${total}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});}
  return hit;
 })());
});
