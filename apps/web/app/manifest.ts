import type {MetadataRoute} from 'next'
export default function manifest():MetadataRoute.Manifest{
 return {
   name:'JanaSetu Civic Services',short_name:'JanaSetu',start_url:'/',display:'standalone',
   theme_color:'#006d61',background_color:'#f8faf6',
   icons:[
     {src:'/bridge-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
     {src:'/bridge-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
     {src:'/bridge-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
   ]
 }
}
