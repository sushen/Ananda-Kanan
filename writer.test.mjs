import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {server,next} from './server.mjs'
const root=fs.mkdtempSync(join(tmpdir(),'ak-fixture-'))
const path=f=>join(root,f)
fs.mkdirSync(path('.author'))
for(const f of fs.readdirSync('.').filter(x=>/^chapter-\d+\.md$/.test(x)||['workspace.html','index.html','table-of-contents.md','sync-chapters.py','author-reader.html'].includes(x)))fs.copyFileSync(f,path(f))
fs.writeFileSync(path('.author/volumes.json'),JSON.stringify(Object.fromEntries(Array.from({length:20},(_,i)=>[i+1,'fixture-only-secret-'+i]))))
if(fs.existsSync('.author/workspace-next.html'))fs.copyFileSync('.author/workspace-next.html',path('workspace.html'))
const c=next(root)
let calls=0
fs.writeFileSync(path('.env'),'VNAI_KEY=fixture')
const localFetch=globalThis.fetch
globalThis.fetch=async (url,options)=>{
 if(url.startsWith('http://127.0.0.1:'))return localFetch(url,options)
 assert.equal(url,'https://api.vibi.top/v1/responses')
 const request=JSON.parse(options.body)
 assert.equal(request.model,'gpt-6.2-sol')
 assert.equal(options.headers.Authorization,'Bearer fixture')
 assert.deepEqual(request.reasoning,{effort:'low'})
 assert.deepEqual(request.tools,[])
 assert.equal(request.store,false)
 const prompt=request.input[0].content
 calls++
 if(calls===3)throw Error("mock failure");const current=next(root);assert(prompt.includes(current.previous))
 await new Promise(r=>setTimeout(r,150))
 const content=current.headings.join('\n\n'+('অনুশীলন '.repeat(60))+'।\n\n')+'\n\n'+('অনুশীলন '.repeat(60))+'।'
 return Response.json({status:'completed',output:[{type:'reasoning'},{type:'message',role:'assistant',content:[{type:'output_text',text:content}]}]})
}
const app=server(root)
try{
 app.listen(0,'127.0.0.1');await once(app,'listening')
 const origin='http://127.0.0.1:'+app.address().port
 const page=async()=>await (await fetch(origin)).text()
 const key=(await page()).match(/"([\da-f-]{36})"/)[1]
 const status=async()=>await (await fetch(origin+'/status')).json()
 const post=async(route,n,o=origin)=>(await fetch(origin+route,{method:'POST',headers:{Origin:o,'X-Author':key,'X-Chapter':String(n)}})).status
 async function wait(fn){
  for(let k=0;k<500;k++){const s=await status();if(fn(s))return s;await new Promise(r=>setTimeout(r,80))}
  throw Error('timeout')
 }
 assert.equal(calls,0)
 assert.equal(await post('/continuous',c.n,'https://example.invalid'),403)
 assert.equal(await post('/continuous',c.n),202)
 assert.equal(await post('/write',c.n),409)
 assert((await status()).started>0);await page()
 await wait(s=>s.count===1&&s.running)
 assert.equal(await post('/stop',0),200)
 const done=await wait(s=>!s.running)
 assert.equal(done.started,null);assert.equal(done.count,2)
 assert.equal(calls,2)
 assert.equal(await post('/write',c.n),409)
 assert(fs.readFileSync(path('author-reader.html'),'utf8').includes('অনুশীলন অনুশীলন'))
 assert(!fs.readFileSync(path('index.html'),'utf8').includes('অনুশীলন অনুশীলন'))
 assert.equal(await post('/continuous',done.next),202)
 assert((await wait(s=>!s.running)).error)
 assert.equal(calls,3)
 assert.equal(await post('/write',done.next),202)
 assert.equal((await wait(s=>!s.running)).count,1)
 const draft=next(root)
 fs.writeFileSync(draft.path,'unfinished')
 assert.equal(await post('/continuous',draft.n),409)
 assert.equal(calls,4)
 console.log('PASS skip, refresh, duplicate, stop after two, rebuild, error, single, draft protection')
}finally{app.close();fs.rmSync(root,{recursive:true,force:true})}




