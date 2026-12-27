export default {
  devIndicators:false,
  webpack(config){
    config.module.rules.push({test:/\.geojson$/,type:'json'})
    return config
  },
  async rewrites(){return [{source:'/v1/:path*',destination:(process.env.INTERNAL_API||'http://127.0.0.1:4310')+'/v1/:path*'}]}
}
