// Online only. Sensitive responses are never put in a cache.
self.addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(fetch(e.request,{cache:'no-store'}))})
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(self.clients.openWindow('/'))})
self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('Founder Hub',{body:'Your team workspace changed. Review it privately.',tag:'team-change'})))
