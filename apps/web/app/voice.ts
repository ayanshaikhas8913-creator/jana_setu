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

export async function decodeVoice(source:ArrayBuffer){
 const decoded=await new OfflineAudioContext(1,1,16000).decodeAudioData(source)
 if(decoded.duration>60)throw Error('Maximum duration is 60 seconds.')
 const mono=new Float32Array(decoded.length)
 for(let c=0;c<decoded.numberOfChannels;c++){
   const channel=decoded.getChannelData(c)
   for(let i=0;i<mono.length;i++)mono[i]+=channel[i]/decoded.numberOfChannels
 }
 return voiceWav(mono)
}
export function encodeVoice(bytes:Uint8Array){
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(raw)
}
