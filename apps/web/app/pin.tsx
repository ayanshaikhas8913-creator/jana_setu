export type Point={x:number,y:number}
export function MapPin({pin,onChange}:{pin?:Point,onChange?:(p?:Point)=>void}){
 return <div className="pin">
   <small>Sample neighbourhood · 1 km × 600 m</small>
   <svg viewBox="0 0 500 300" aria-label="Fictional street map" onClick={e=>{
     if(!onChange)return
     const box=e.currentTarget.getBoundingClientRect()
     onChange({x:Math.round(1000*(e.clientX-box.left)/box.width),y:Math.round(600*(e.clientY-box.top)/box.height)})
   }}>
     <rect width="500" height="300" fill="#e7ede3"/>
     <path fill="#b6dcca" d="M0 0H170V120H0ZM345 173H500V300H345Z"/>
     <path d="M0 200Q170 270 265 156T500 60" stroke="#a2d7e8" fill="none" strokeWidth="32"/>
     <g stroke="white" fill="none" strokeWidth="11"><path d="M0 122H500M180 0V300M330 0V300M0 264H500M50 0V300M442 0V300M0 45H500"/></g>
     <path d="M0 122H500M180 0V300" stroke="#efbb71" strokeWidth="5"/>
     <g fontSize="15" fill="#355d57"><text x="73" y="87">Park</text><text x="350" y="233">Ground</text><text x="198" y="107">Main street</text></g>
     {pin&&<><circle cx={pin.x/2} cy={pin.y/2} r="24" fill="#076b6030"/><circle cx={pin.x/2} cy={pin.y/2} r="9" fill="#08675d" stroke="white" strokeWidth="3"/></>}
   </svg>
   {pin&&<p>East {pin.x} m · South {pin.y} m from top left</p>}
   {onChange&&<><label>East<input type="range" min="0" max="1000" value={pin?.x??500} onChange={e=>onChange({x:+e.target.value,y:pin?.y??300})}/></label>
   <label>South<input type="range" min="0" max="600" value={pin?.y??300} onChange={e=>onChange({y:+e.target.value,x:pin?.x??500})}/></label>
   {pin&&<button className="sample" onClick={()=>onChange()}>Remove pin</button>}</>}
 </div>
}
