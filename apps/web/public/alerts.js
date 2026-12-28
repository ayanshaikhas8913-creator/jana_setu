self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('JanaSetu · Indore',{
   body:'Open My reports to review a new update.',tag:'janasetu-reports',icon:'/icon.svg?v=bridge'
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const path=event.notification.tag==='janasetu-staff'?'/desk':'/reports'
 event.waitUntil(self.clients.openWindow(path))
})
