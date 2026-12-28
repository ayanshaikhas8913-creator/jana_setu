import './style.css'
import './portal.css'
import {Shell} from './shell'
export const metadata={title:'JanaSetu · Indore',description:'Report neighbourhood issues in the Indore pilot, track progress and review repairs.',referrer:'no-referrer',icons:{icon:'/icon.svg?v=bridge',apple:{url:'/apple-touch-icon.png',sizes:'180x180',type:'image/png'}}}
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body><Shell>{children}</Shell></body></html>
}
