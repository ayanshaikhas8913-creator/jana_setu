self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))

// Only retry page loads. Never cache private pages or replay submissions.
self.addEventListener('fetch',event=>{
 const request=event.request
 const url=new URL(request.url)
 if(request.mode!=='navigate'||request.method!=='GET'||url.origin!==self.location.origin||
    !['/','/report','/reports','/track','/overview','/desk'].includes(url.pathname))return
 event.respondWith(openPage(request))
})

async function openPage(request){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),8000)
 try{
   const response=await fetch(request,{signal:controller.signal})
   if(![502,503,504].includes(response.status))return response
 }catch{
   // Offline and slow starts share the same bounded recovery screen.
 }finally{clearTimeout(timer)}
 return new Response(`<!doctype html>
 <html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Connecting to JanaSetu</title>
 <style>
 :root{color-scheme:light dark;--accent:#087044}
 @media(prefers-color-scheme:dark){:root{--accent:#70dca9}}
 body{font:1rem/1.6 system-ui;margin:0;display:grid;place-items:center;min-height:92vh}
 main{max-width:25rem;padding:2rem}strong{color:var(--accent)}h1{line-height:1.25;font-size:1.65rem}
 button{font:inherit;font-weight:600;background:var(--accent);color:Canvas;border:0;border-radius:10px;padding:.65rem 1.25rem;cursor:pointer}
 </style>
 <main><strong>JanaSetu · Indore</strong><h1>Connecting to JanaSetu…</h1>
 <p role="status">This can take a minute after a quiet period. This page will reopen automatically when the service is ready.</p>
 <button onclick="location.reload()">Retry now</button></main>
 <script>
 const deadline=Date.now()+90000
 async function reconnect(){
   const key='js-reconnect'
   let previous=0
   try{previous=Number(sessionStorage.getItem(key))}catch{}
   if(Date.now()>deadline||Date.now()-previous<30000){
     document.querySelector('h1').textContent='Still unable to connect'
     document.querySelector('p').textContent='Check your connection and retry in a moment.'
     return
   }
   try{
     const response=await fetch('/v1/health',{cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
     if(response.ok&&(await response.json()).status==='ok'){
       try{sessionStorage.setItem(key,String(Date.now()))}catch{}
       location.reload()
       return
     }
   }catch{}
   setTimeout(reconnect,3000)
 }
 reconnect()
 </script></html>`,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})
}

self.addEventListener('push',event=>{
 const staff=event.data?.text()==='staff'
 event.waitUntil(self.registration.showNotification('JanaSetu · Indore',{
   body:staff?'Open your staff desk for a work update.':'Open My reports to review a new update.',tag:staff?'janasetu-staff':'janasetu-reports',icon:'/icon.svg?v=bridge'
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const path=event.notification.tag==='janasetu-staff'?'/desk':'/reports'
 event.waitUntil(self.clients.openWindow(path))
})
