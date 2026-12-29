import {categories, places, type Draft} from '../contracts/intake'

type Category=typeof categories[number]
export function departmentFor(category:Category){
  return category==='Roads'?'Public Works':category==='Other'?'General triage':category
}

// A road or park mentioned as a landmark should not override the reported fault.
const faults:Partial<Record<Category,RegExp>>={
  Roads:/\b(potholes?|gadd?ha|gaddhe|gaddha|broken road|damaged road|cracked pavement)\b|गड्ढ|गढ्ढ|सड़क टूटी/i,
  'Water supply':/\b(leak(ing|age)?|burst pipe|no water|water supply|water pipe|paani nahi|pani nahi)\b|पानी नहीं|रिसाव|पाइप फट/i,
  Sanitation:/\b(garbage|trash|litter|rubbish|waste|dumping|dustbins?|kachr?a|kachara|kooda|kuda)\b|कचरा|कूड़ा|सफाई|गंदगी/i,
  Streetlights:/\b(street[ -]?(light|lamp)s?|lamp ?post|road light|batti)\b|स्ट्रीट लाइट|सड़क की बत्ती/i,
  Sewerage:/\b(sewers?|sewage|drains?|drainage|manholes?|naali|nali|nala|naala)\b|नाली|सीवर|नाला|मैनहोल/i,
  Parks:/\b(fallen tree|tree (fell|fallen)|tree cutting|broken swing)\b|पेड़ गिर|पेड़ कट/i,
  Traffic:/\b(traffic|signals?|congestion)\b|यातायात|सिग्नल|ट्रैफिक/i,
  Electricity:/\b(transformer|power (cut|outage)|live wires?|exposed wires?|bijli|electricity)\b|बिजली|करंट|ट्रांसफार्मर/i,
  'Public buildings':/\b(public building|damaged school|broken school|hospital roof)\b|सार्वजनिक भवन/i
}
const subjects:Partial<Record<Category,RegExp>>={
  Roads:/\b(roads?|sadak|footpath|pavement)\b|सड़क|फुटपाथ/i,
  'Water supply':/\b(water|paani|pani|nal|tap|pipe|pipeline)\b|पानी|नल|पाइप/i,
  Streetlights:/\blights?\b|बत्ती|लाइट/i,
  Parks:/\b(park|garden|playground|bagicha)\b|पार्क|बगीचा/i,
  'Public buildings':/\b(school|hospital|clinic|aspatal)\b|अस्पताल|स्कूल/i
}
export function issueCategory(text:string){
  for(const group of [faults,subjects]){
    const matches=categories.filter(c=>group[c]?.test(text))
    if(matches.length)return matches.length===1?matches[0]:undefined
  }
}
export class InvalidInput extends Error {}
export function advance(d:Draft, input:string):Draft {
  const yes = /^(yes|हाँ|हां)$/i.test(input)
  const no = /^(no|नहीं)$/i.test(input)
  switch(d.step){
    case 'consent':
      if(yes) return {step:'describe',consent:'demo-v1'}
      break
    case 'describe': {
      const category=issueCategory(input)
      return {...d,description:input,step:category?'category':'select',category}
    }
    case 'select': {
      const category=categories.find(c=>c===input)
      if(category) return {...d,category,step:'category'}
      break
    }
    case 'category':
      if(no) return {...d,category:undefined,step:'select'}
      if(yes && d.category) return {...d,confirmed:true,step:'locate'}
      break
    case 'locate': {
      const place=places.find(p=>p===input)
      if(place) return {...d,place,step:'location'}
      break
    }
    case 'location':
      if(no) return {...d,place:undefined,step:'locate'}
      if(yes && d.place && (d.confirmed||d.suggested) && d.category && d.consent && d.description) return {...d,confirmed:true,step:'done'}
  }
  throw new InvalidInput()
}
