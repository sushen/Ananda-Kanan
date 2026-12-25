import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {readFileSync,existsSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {chapterPayment} from './payment/chapter-test.mjs'

const port=Number(process.env.PORT)||4174
const host=process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1')
// Render sets RENDER=true: accept the public onrender.com / custom-domain Host header there.
// Locally (no RENDER) only 127.0.0.1:<port> is accepted, exactly as before.
const hosted=process.env.RENDER==='true'
const pages=new Map([
 ['/campaign.html', 'campaign.html'],
 ['/campaign/index.html', 'campaign/index.html'],
 ['/usdt-qr.png', 'usdt-qr.png'],
 ['/campaign/pathchakra-vangogh.jpg', 'campaign/pathchakra-vangogh.jpg']
])

// Reader map data: aggregated, verified purchase places from the separate, read-only campaign Apps Script
// (campaign/Locations.gs). Independent of payments: never uses the payment Apps Script or its payment ticket.
// Source: CAMPAIGN_LOCATIONS_URL (+ optional CAMPAIGN_LOCATIONS_TOKEN), else .author/campaign-locations.json {url, token}.
const locationsFile=new URL('.author/campaign-locations.json',import.meta.url)
function locationsSource(){
 const env=process.env.CAMPAIGN_LOCATIONS_URL?.trim()
 if(env)return {url:env,token:process.env.CAMPAIGN_LOCATIONS_TOKEN?.trim()||''}
 try{
  if(!existsSync(locationsFile))return null
  const saved=JSON.parse(readFileSync(locationsFile,'utf8'))
  const u=String(saved.url||'').trim()
  return u?{url:u,token:String(saved.token||'').trim()}:null
 }catch{return null}
}
const LOCATIONS_TTL=60000
let locationsCache=null,locationsAt=0,locationsPending=null
function cleanLocations(data){
 const locations=[]
 for(const item of Array.isArray(data.locations)?data.locations:[]){
  const place=typeof item?.place==='string'?item.place.trim().slice(0,100):''
  const count=Math.floor(Number(item?.count))
  if(!place||!(count>0))continue
  const volumes=(Array.isArray(item.volumes)?item.volumes:[]).map(Number).filter(v=>Number.isInteger(v)&&v>=1&&v<=20)
  locations.push({place,count,volumes})
 }
 const total=n=>Math.max(0,Math.floor(Number(n))||0)
 return {available:true,locations,totalPurchases:total(data.totalPurchases),totalReaders:total(data.totalReaders)}
}
async function fetchLocations(){
 const source=locationsSource()
 if(!source)throw Error('not configured')
 const target=new URL(source.url)
 if(source.token)target.searchParams.set('token',source.token)
 const r=await fetch(target,{method:'GET',redirect:'follow',signal:AbortSignal.timeout(25000)})
 if(!r.ok)throw Error('unavailable')
 const data=await r.json()
 if(!data||data.ok!==true||!Array.isArray(data.locations))throw Error('unavailable')
 return cleanLocations(data)
}
async function campaignLocations(){
 if(locationsCache&&Date.now()-locationsAt<LOCATIONS_TTL)return locationsCache
 if(!locationsPending)locationsPending=fetchLocations().then(data=>{locationsCache=data;locationsAt=Date.now();return data}).finally(()=>{locationsPending=null})
 try{return await locationsPending}
 catch{return locationsCache?{...locationsCache,stale:true}:{available:false,locations:[],totalPurchases:0,totalReaders:0}}
}

const url=`http://${host==='0.0.0.0'?'127.0.0.1':host}:${port}/`
function ready(){
 console.log(hosted?`Listening on ${host}:${port}`:url)
 if(process.argv.includes('--open'))execFile('explorer.exe',[url])
}

createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(req.headers.host!=='127.0.0.1:'+port && !(hosted&&req.headers.host))return res.writeHead(403).end()
 const path=req.url.split('?')[0]
 if(['/', '/index.html','/setup','/check','/resume','/usdt-verify','/usdt-session','/usdt-poll'].includes(path)){
  req.url=path==='/index.html'?'/':path
  return chapterPayment(req,res)
 }
 if(path==='/campaign/locations'){
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405,{Allow:'GET, HEAD'}).end()
  const data=await campaignLocations()
  res.setHeader('Content-Type','application/json; charset=utf-8')
  return res.end(req.method==='HEAD'?undefined:JSON.stringify(data))
 }
 const file=pages.get(path)
 if(!file)return res.writeHead(404).end()
 if(!['GET','HEAD'].includes(req.method))return res.writeHead(405,{Allow:'GET, HEAD'}).end()
 try{
  const data=await readFile(new URL(file,import.meta.url))
  res.setHeader('Content-Type',file.endsWith('.png')?'image/png':file.endsWith('.jpg')||file.endsWith('.jpeg')?'image/jpeg':'text/html; charset=utf-8')
  res.end(data)
 }catch{
  res.writeHead(500).end()
 }
}).once('error',async error=>{
 if(error.code!=='EADDRINUSE')throw error
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(5000)})
 if(!response.ok || !(await response.text()).includes('function unlock(event)'))throw error
 ready()
}).listen(port,host,ready)
