export const categories = ['Roads','Water supply','Sanitation','Streetlights','Sewerage','Parks','Traffic','Electricity','Public buildings','Other'] as const
export const indoreWards = ['Sirpur','Chandan Nagar','Kalani Nagar',
  'Sukhdev Nagar','Raj Nagar','Malharganj','Janta Colony','Juna Risala','Vrindavan','Banganga'] as const
export const places = indoreWards
export type Draft = {
  step:'consent'|'describe'|'select'|'category'|'locate'|'location'|'done'
  category?:typeof categories[number]
  place?:string
  gps?:{lat:number,lng:number,ward:string,department?:string,population:number}
  description?:string
  suggested?:boolean
  confirmed?:boolean
  consent?:string
}
export type Reply = Pick<Draft,'step'|'category'|'place'> & {version:number,department?:string,code?:string,token?:string}
export type Tracking = {code:string,category:string,ward:string,department:string,state:string,registered_at:string,due_at:string}
