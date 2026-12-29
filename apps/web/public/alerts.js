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
