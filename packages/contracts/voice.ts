export function voiceWav(samples:Float32Array){
 if(samples.length<4000||samples.length>960000)throw Error('Choose a recording up to 60 seconds.')
 const bytes=new Uint8Array(44+2*samples.length)
 const view=new DataView(bytes.buffer)
 const tag=(at:number,value:string)=>bytes.set(new TextEncoder().encode(value),at)
 const word=(at:number,value:number)=>view.setUint16(at,value,true)
 const size=(at:number,value:number)=>view.setUint32(at,value,true)
 tag(0,'RIFF');size(4,bytes.length-8);tag(8,'WAVEfmt ');size(16,16)
 word(20,1);word(22,1);size(24,16000);size(28,32000);word(32,2);word(34,16)
 tag(36,'data');size(40,bytes.length-44)
 for(let i=0;i<samples.length;i++)view.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true)
 return bytes
}
