import {existsSync} from 'node:fs'
if(!existsSync('.local/ai/models/Xenova/whisper-base/onnx/encoder_model_quantized.onnx')){
 throw Error('Run npm run setup:ai first')
}
process.env.LOCAL_AI='1'
process.env.GROQ_API_KEY=' '
if(process.platform==='win32'&&!process.env.CLAMD_URL)process.env.MEDIA_SCANNER??='defender'
await import('../apps/api/main.ts')
