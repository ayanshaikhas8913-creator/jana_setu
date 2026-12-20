import {categories, places, type Draft} from '../contracts/intake'

const rules = [/pothole|road|गड्ढ|गढ्ढ|सड़क|sadak|gaddh/i,/water|leak|पानी|नल/i,/garbage|trash|कचरा|कूड़ा/i,/light|बत्ती|लाइट/i,/sewer|drain|नाली|सीवर/i,/\bpark\b|garden|पार्क|बगीचा/i,/traffic|signal|यातायात|सिग्नल/i,/electricity|power cut|बिजली/i,/public building|school|अस्पताल|स्कूल/i]
export class InvalidInput extends Error {}
export function advance(d:Draft, input:string):Draft {
  const yes = /^(yes|हाँ|हां)$/i.test(input)
  const no = /^(no|नहीं)$/i.test(input)
  switch(d.step){
    case 'consent':
      if(yes) return {step:'describe',consent:'demo-v1'}
      break
    case 'describe': {
      const matches = categories.filter((_,i)=>rules[i]?.test(input))
      return {...d,description:input,step:matches.length===1?'category':'select',category:matches.length===1?matches[0]:undefined}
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
      if(yes && d.place && d.confirmed && d.category && d.consent && d.description) return {...d,step:'done'}
  }
  throw new InvalidInput()
}
