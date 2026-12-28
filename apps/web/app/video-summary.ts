import {categories} from '../../../packages/contracts/intake'
import {advance} from '../../../packages/modules/intake'

export const hiCategories=['सड़क','जल आपूर्ति','सफ़ाई','स्ट्रीट लाइट','सीवर','पार्क','यातायात','बिजली','सार्वजनिक भवन','अन्य']

export function videoSummary(frames:string[],speech:string,en:boolean){
 const spoken=advance({step:'describe'},speech).category
 const votes=categories.map(category=>({category,count:frames.filter(x=>x===category).length}))
   .filter(x=>x.count>0).sort((a,b)=>b.count-a.count)
 const best=votes[0]
 const visual=best&&best.count>(votes[1]?.count??0)?best.category:undefined
 const conflict=!!(spoken&&visual&&spoken!==visual)
 const category=conflict?undefined:spoken??visual
 const summary=category&&!spoken?(en?
   'Please check the '+category.toLowerCase()+' issue shown in the video.':
   'वीडियो में दिखाई गई '+hiCategories[categories.indexOf(category)]+' की समस्या की जाँच करें।'):''
 return {category,conflict,description:[speech.trim(),summary].filter(Boolean).join(' ')}
}
