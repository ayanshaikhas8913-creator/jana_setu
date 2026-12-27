import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('published API matches controller paths and methods',()=>{
 const controller=readFileSync('apps/api/main.ts','utf8')
 const {paths}=JSON.parse(readFileSync('docs/openapi.json','utf8'))
 const routes=Array.from(controller.matchAll(/@(Get|Post)\('([^']+)'\)/g),m=>m[1].toLowerCase()+' /v1/'+m[2])
 const published=Object.keys(paths).flatMap(path=>Object.keys(paths[path]).map(method=>method+' '+path))
 assert.deepEqual(routes.sort(),published.sort())
})
