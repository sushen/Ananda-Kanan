import {paymentHandler} from './chapter-test.mjs'
import {createServer} from 'node:http'
import {readFileSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const file=join(tmpdir(),randomUUID())
const server=createServer(paymentHandler(file))
const request=fetch
let matched=false
globalThis.fetch=async (_,options)=>{
 const data=JSON.parse(options.body)
 if(data.ticket!=='mock')return Response.json({error:'Denied'})
 if(data.action==='volume')return Response.json({volume:data.volume,matched,pending:!matched})
 assert.ok(['','TEST123'].includes(data.id))
 return Response.json({matched,pending:!matched})
}
server.listen(0,'127.0.0.1',async()=>{
 try{
 const origin='http://127.0.0.1:'+server.address().port
 const page=await request(origin)
 const html=await page.text()
 assert.ok(html.includes('id=\\"receipt\\"'))
 assert.ok(!html.includes('!resume&&'))
 for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(code)
 let cookie=page.headers.get('set-cookie').split(';')[0]
 const post=(path,body)=>request(origin+path,{method:'POST',headers:{cookie,origin},redirect:'manual',body})
 const check=async()=> (await post('/check','{"volume":1,"id":"TEST123"}')).json()
 assert.ok((await check()).error)
 const endpoint=readFileSync(new URL('Preview.gs',import.meta.url),'utf8').match(/https:\/\/script.google.com\/macros\/s\/[^#]+/)[0]
 const setup=t=>post('/setup',new URLSearchParams({link:endpoint+'#'+t}))
 assert.equal((await setup('invalid')).status,400)
 assert.equal((await setup('mock')).status,303)
 server.removeAllListeners('request').on('request',paymentHandler(file))
 cookie=(await request(origin)).headers.get('set-cookie').split(';')[0]
 assert.equal((await setup('other')).status,409)
 assert.deepEqual(await check(),{pending:true,registered:false})
 matched=true
 assert.deepEqual(Object.keys((await check()).chapters),['1','2','3','4','5'])
 assert.ok((await (await post('/resume','{"volume":1}')).json()).chapters[1])
 console.log('PASS form, setup, pending, match, resume')
 }finally{globalThis.fetch=request;server.close();unlinkSync(file)}
})
