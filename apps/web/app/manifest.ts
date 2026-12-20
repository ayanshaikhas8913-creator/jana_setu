import type {MetadataRoute} from 'next'
export default function manifest():MetadataRoute.Manifest{
 return {name:'JanaSetu Civic Services',short_name:'JanaSetu',start_url:'/',display:'standalone',theme_color:'#0b554d',background_color:'#f6f7f1',icons:[{src:'/icon.svg',sizes:'any',type:'image/svg+xml'}]}
}
