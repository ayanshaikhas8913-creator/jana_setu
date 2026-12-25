import './style.css'
export const metadata={title:'JanaSetu · Civic services',referrer:'no-referrer'}
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body><header><a href="/">Jana<span>Setu</span></a><nav><a href="/">Report</a><a href="/reports">My reports</a><a href="/overview">City overview</a><a href="/desk">Staff desk</a></nav><small>{process.env.NEXT_PUBLIC_TEXT_ONLY==='1'?'TEXT PREVIEW':'LOCAL DEMO'}</small></header><main>{children}</main></body></html>
}
