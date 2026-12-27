import {voiceWav} from '../../../packages/contracts/voice'
export {voiceWav}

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
