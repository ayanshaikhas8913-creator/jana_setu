export async function preview(file:File){
 if(!['image/jpeg','image/png'].includes(file.type)||file.size>4000000)throw Error('Choose a JPG or PNG under 4 MB.')
 const image=await createImageBitmap(file)
 const canvas=document.createElement('canvas')
 const scale=Math.min(1,400/Math.max(image.width,image.height))
 canvas.width=image.width*scale
 canvas.height=image.height*scale
 const ctx=canvas.getContext('2d')!
 ctx.drawImage(image,0,0,canvas.width,canvas.height)
 image.close()
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data
 let min=255,max=0
 for(let i=0;i<pixels.length;i+=4){
   const light=(pixels[i]+pixels[i+1]+pixels[i+2])/3
   min=Math.min(min,light)
   max=Math.max(max,light)
 }
 const data=canvas.toDataURL('image/jpeg',0.6)
 if(max-min<20||canvas.width<40||canvas.height<40||data.length>78000)throw Error('Use a clear, non-blank sample image.')
 return data
}
