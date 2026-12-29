declare module '*.geojson' {
 const data:{features:{properties:{name:string,center:[number,number]},geometry:{coordinates:[number,number][][][]}}[]}
 export default data
}
