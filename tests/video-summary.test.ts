import {test} from 'node:test'
import assert from 'node:assert/strict'
import {videoSummary} from '../apps/web/app/video-summary'

test('video suggestions combine speech and frames without guessing on disagreement',()=>{
 const visual=videoSummary(['Roads','unclear','Roads'],'Near the market',true)
 assert.equal(visual.category,'Roads')
 assert.match(visual.description,/Near the market.*roads/)
 assert.equal(videoSummary(['unclear'],'कचरा पड़ा है',false).category,'Sanitation')
 assert.equal(videoSummary(['Roads','Traffic'],'',true).category,undefined)
 const mixed=videoSummary(['Roads'],'Water leak',true)
 assert.equal(mixed.conflict,true)
 assert.equal(mixed.category,undefined)
 assert.equal(mixed.description,'Water leak')
 assert.equal(videoSummary(['irrelevant','unclear'],'',true).description,'')
})
