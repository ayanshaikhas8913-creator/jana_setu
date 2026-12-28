import type {MetadataRoute} from 'next'
export default function manifest():MetadataRoute.Manifest{
 return {name:'JanaSetu Civic Services',short_name:'JanaSetu',start_url:'/',display:'standalone',theme_color:'#006d61',background_color:'#f8faf6',icons:[{src:'/icon-192.png?v=bridge',sizes:'192x192',type:'image/png'},{src:'/icon-512.png?v=bridge',sizes:'512x512',type:'image/png'},{src:'/icon.svg?v=bridge',sizes:'any',type:'image/svg+xml'}]}
}
