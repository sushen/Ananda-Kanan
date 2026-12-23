import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {createServer} from 'node:http'

// (a) Standalone campaign/Locations.gs: aggregates Matched rows by Location (column L) without leaking PII.
const grid=[['Order','bKash ID','Status','Submitted','Matched','Browser','','','Volume','Name','Phone','Location','Received (Tk)','Spent (Tk)','Balance after (Tk)','Verified TrxID']]
const row=(browser,status,volume,name,phone,place,trx='')=>{const r=Array(16).fill('');Object.assign(r,{0:'PREVIEW-'+browser+volume,1:trx,2:status,5:browser.repeat(48),8:volume,9:name,10:phone,11:place,15:trx});return r}
grid.push(row('a','Matched',1,'Ami','01912287553','Cox Bazar','DL34D1IMR8'))
grid.push(row('a','Matched',2,'Ami','01912287553','Cox Bazar'))
grid.push(row('a','Matched',3,'Ami','01912287553','Cox Bazar'))
grid.push(row('f','Registered',1,'Pending Person','01811111111','Sylhet'))
grid.push(row('g','Pending',1,'Waiting Person','01822222222','Dhaka','WAIT000001'))
grid.push(row('h','Matched',1,'Dhaka Reader',"'01733333333",'dhaka','DHAKA00001'))
const rowAt=n=>grid[n-1]??=Array(16).fill('')
let writes=0
const tab={getLastRow:()=>grid.length,getLastColumn:()=>16,getRange:(i,j,h=1,w=1)=>({getValues:()=>Array.from({length:h},(_,a)=>Array.from({length:w},(_,b)=>rowAt(i+a)[j-1+b]??'')),setValue:()=>{writes++},setValues:()=>{writes++}})}
const props={sheet:'sheet-id'}
const store={}
let opened=''
const mock={
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null})},
 SpreadsheetApp:{openById:id=>{opened=id;return {getSheetByName:n=>n==='Volume 1 test'?tab:null}}},
 CacheService:{getScriptCache:()=>({get:k=>store[k]??null,put:(k,v)=>{store[k]=v}})},
 ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}
}
const locationsSource=fs.readFileSync(new URL('Locations.gs',import.meta.url),'utf8')
assert.ok(!/setValue|appendRow|deleteRow|insertSheet|FormApp|MailApp/.test(locationsSource),'Locations.gs must be read-only')
vm.runInNewContext(locationsSource,mock)
const get=params=>JSON.parse(JSON.stringify(mock.doGet({parameter:params||{}})))
const before=JSON.stringify(grid)
const result=get()
assert.equal(opened,'sheet-id')
assert.deepEqual(result,{
 ok:true,
 locations:[{place:'Cox Bazar',count:3,volumes:[1,2,3]},{place:'dhaka',count:1,volumes:[1]}],
 totalPurchases:4,totalReaders:2
})
assert.equal(JSON.stringify(grid),before,'locations is read-only')
assert.equal(writes,0)
const text=JSON.stringify(result)
for(const secret of ['Ami','Pending Person','Waiting Person','Dhaka Reader','01912287553','01811111111','01822222222','01733333333','DL34D1IMR8','DHAKA00001','WAIT000001','a'.repeat(48),'h'.repeat(48),'PREVIEW','Sylhet'])
 assert.ok(!text.includes(secret),'must not expose '+secret)
assert.deepEqual(Object.keys(result).sort(),['locations','ok','totalPurchases','totalReaders'])
for(const item of result.locations)assert.deepEqual(Object.keys(item).sort(),['count','place','volumes'])
// Optional token: enforced only when the locationsToken Script Property is set.
props.locationsToken='map-secret'
assert.deepEqual(get(),{ok:false,error:'Denied'})
assert.deepEqual(get({token:'wrong'}),{ok:false,error:'Denied'})
assert.equal(get({token:'map-secret'}).ok,true)
delete props.locationsToken
// Default spreadsheet id when the sheet property is missing.
delete props.sheet
for(const k of Object.keys(store))delete store[k]
assert.equal(get().ok,true)
assert.equal(opened,'1L4IdUtNPxGsHnsxknTKYYrbLzyzq2nlXS_RxFjC6ifU')
console.log('PASS campaign/Locations.gs aggregates Matched places (Cox Bazar) without PII, optional token, read-only')

// (b) Reader map normalises location spellings, e.g. Cox Bazar / Cox's Bazar / কক্সবাজার -> Cox's Bazar.
const html=fs.readFileSync(new URL('index.html',import.meta.url),'utf8')
const script=html.split('<script>')[1].split('</script>')[0]
const live=script.slice(script.indexOf('// ---- Live purchase locations'),script.indexOf("if(location.protocol!=='http:'"))
const ctx={}
vm.runInNewContext(live+'\n;globalThis.api={placeKey,aggregate,normPlace}',ctx)
const {placeKey,aggregate}=ctx.api
for(const spelling of ['Cox Bazar',"Cox's Bazar",'Coxs Bazar','Cox’s Bazar','cox bazar','COX\'S BAZAR','Coxsbazar','কক্সবাজার','কক্সবাজার সদর',"Cox's Bazar, Bangladesh"])
 assert.equal(placeKey(spelling),'coxsbazar',spelling+' -> Cox\'s Bazar')
for(const [spelling,key] of [['Dhaka','dhaka'],['ঢাকা','dhaka'],['Chittagong','chattogram'],['চট্টগ্রাম','chattogram'],['Barisal','barishal'],['Comilla','cumilla'],['Jashore','jashore'],['Jessore','jashore'],['বগুড়া','bogura'],['Sylhet ','sylhet']])
 assert.equal(placeKey(spelling),key,spelling)
assert.notEqual(placeKey('Rangamati'),'coxsbazar')
const groups=aggregate({locations:[{place:'Cox Bazar',count:2,volumes:[1,2]},{place:"Cox's Bazar",count:1,volumes:[3]},{place:'কক্সবাজার',count:1,volumes:[1]},{place:'Dhaka',count:1,volumes:[1]}]})
assert.equal(groups.length,2)
assert.equal(groups[0].key,'coxsbazar')
assert.equal(groups[0].en,"Cox's Bazar")
assert.equal(groups[0].bn,'কক্সবাজার')
assert.equal(groups[0].count,4)
assert.deepEqual([...groups[0].volumes].sort(),[1,2,3])
assert.ok(Number.isFinite(groups[0].x)&&Number.isFinite(groups[0].y),'Cox\'s Bazar has a map position')
const single=aggregate({locations:[{place:'Cox Bazar',count:1,volumes:[1]}]})
assert.equal(single[0].count,1,'one purchase from Cox\'s Bazar still shows')
console.log('PASS reader map maps Cox Bazar / Cox\'s Bazar / Coxs Bazar / কক্সবাজার to Cox\'s Bazar')

// (c) reader-server.mjs /campaign/locations uses CAMPAIGN_LOCATIONS_URL (separate script), never the payment ticket.
const {spawn}=await import('node:child_process')
const os=await import('node:os')
const path=await import('node:path')
const seen=[]
const fake=createServer((req,res)=>{
 seen.push(req.url)
 const token=new URL(req.url,'http://x').searchParams.get('token')
 res.setHeader('Content-Type','application/json')
 if(token!=='tok')return res.end(JSON.stringify({ok:false,error:'Denied'}))
 res.end(JSON.stringify({ok:true,locations:[{place:'Cox Bazar',count:3,volumes:[1,2,3],name:'leak'}],totalPurchases:3,totalReaders:1,phone:'01912287553'}))
})
await new Promise(r=>fake.listen(0,'127.0.0.1',r))
const port=41900+Math.floor(Math.random()*80)
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ak-map-'))
for(const f of ['reader-server.mjs','campaign.html'])fs.copyFileSync(new URL('../'+f,import.meta.url),path.join(root,f))
fs.mkdirSync(path.join(root,'campaign'));fs.mkdirSync(path.join(root,'payment'));fs.mkdirSync(path.join(root,'.author'))
fs.copyFileSync(new URL('index.html',import.meta.url),path.join(root,'campaign','index.html'))
fs.copyFileSync(new URL('../payment/chapter-test.mjs',import.meta.url),path.join(root,'payment','chapter-test.mjs'))
fs.copyFileSync(new URL('../payment/Preview.gs',import.meta.url),path.join(root,'payment','Preview.gs'))
const start=env=>{const child=spawn(process.execPath,['reader-server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),RENDER:'',CAMPAIGN_LOCATIONS_URL:'',CAMPAIGN_LOCATIONS_TOKEN:'',READER_PAYMENT_TICKET:'payment-ticket-must-not-be-used',...env}});return child}
const getJson=async p=>{for(let i=0;i<40;i++){try{const r=await fetch(`http://127.0.0.1:${port}${p}`);return {status:r.status,body:await r.text()}}catch{await new Promise(r=>setTimeout(r,150))}}throw Error('server did not start')}
let child=start({CAMPAIGN_LOCATIONS_URL:`http://127.0.0.1:${fake.address().port}/exec`,CAMPAIGN_LOCATIONS_TOKEN:'tok'})
try{
 const ok=await getJson('/campaign/locations')
 assert.equal(ok.status,200)
 assert.deepEqual(JSON.parse(ok.body),{available:true,locations:[{place:'Cox Bazar',count:3,volumes:[1,2,3]}],totalPurchases:3,totalReaders:1})
 assert.ok(seen.every(u=>u.includes('token=tok')))
 assert.equal((await getJson('/campaign.html')).status,200)
}finally{child.kill()}
await new Promise(r=>setTimeout(r,300))
child=start({})
try{
 assert.deepEqual(JSON.parse((await getJson('/campaign/locations')).body),{available:false,locations:[],totalPurchases:0,totalReaders:0},'unconfigured map reports unavailable')
}finally{child.kill()}
await new Promise(r=>setTimeout(r,300))
fs.writeFileSync(path.join(root,'.author','campaign-locations.json'),JSON.stringify({url:`http://127.0.0.1:${fake.address().port}/exec`,token:'tok'}))
child=start({})
try{
 assert.equal(JSON.parse((await getJson('/campaign/locations')).body).locations[0].place,'Cox Bazar','local .author/campaign-locations.json fallback')
}finally{child.kill();fake.close();fs.rmSync(root,{recursive:true,force:true})}
const server=fs.readFileSync(new URL('../reader-server.mjs',import.meta.url),'utf8')
assert.ok(!/READER_PAYMENT_TICKET|reader-payment\.json|Preview\.gs/.test(server),'reader-server must not use payment credentials for the map')
console.log('PASS /campaign/locations uses CAMPAIGN_LOCATIONS_URL or .author/campaign-locations.json, strips extra fields, independent of payments')
