export function wav(){
 const data=Buffer.alloc(8044,128)
 data.write('RIFF',0);data.writeUInt32LE(8036,4);data.write('WAVEfmt ',8)
 data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22)
 data.writeUInt32LE(8000,24);data.writeUInt32LE(8000,28)
 data.writeUInt16LE(1,32);data.writeUInt16LE(8,34)
 data.write('data',36);data.writeUInt32LE(8000,40)
 return data.toString('base64')
}
