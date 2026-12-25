import {createServer} from 'node:http'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const endpoint=process.env.APPS_SCRIPT_URL?.trim()||read('Preview.gs').match(/https:\/\/script.google.com\/macros\/s\/[^#]+/)[0]
import {pathToFileURL} from 'node:url'
import {verifyUsdt,usedUsdtTx,createUsdtSession,pollUsdtSession} from './usdt-verify.mjs'
async function verify(ticket,browser,id,request){
 const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:request?'volume':'chapterTest',browser,ticket,id,...request}),signal:AbortSignal.timeout(25000)})
 if(!r.ok)throw Error('Verifier unavailable')
 return r.json()
}
function renderReader(){
 const qr=readFileSync(new URL('bkash-qr.jpg',import.meta.url),'base64')
 const receipt=JSON.stringify(read('receipt.html').replace('bkash-qr.jpg','data:image/jpeg;base64,'+qr))
 const reader=read('../index.html').replaceAll('\r','')
 const from=reader.indexOf('if(info.written){',reader.indexOf('function show(n)'))
 const to=reader.indexOf('const list=',from)
 if(from<0||to<0)throw Error('Reader template changed')
 return (reader.slice(0,from)+'if(info.written)html='+receipt+';\n'+reader.slice(to))
  .replace('render(html,labels[n]||c.title,true)',match=>match+';paymentUI(book)')
  .replace('show(0)\nlocalize()',()=>read('reader-ui.js')+'\nshow(3)\nlocalize()')
}
function chapters(volume){
 const catalog=JSON.parse(read('../index.html').match(/^const catalogData=(.+)$/m)[1])
 const result={}
 for(const [id] of catalog[volume-1][1]){
  const path='../chapter-'+String(id).padStart(2,'0')+'.md'
  if(Number.isInteger(id)&&existsSync(new URL(path,import.meta.url)))result[id]=read(path)
 }
 return result
}
// Secret payment ticket: READER_PAYMENT_TICKET env var (Render) first, else the local .author/reader-payment.json file.
const envTicket=()=>process.env.READER_PAYMENT_TICKET?.trim()||''
const hasTicket=file=>Boolean(envTicket())||existsSync(file)
const readTicket=file=>envTicket()||JSON.parse(readFileSync(file,'utf8')).ticket

export function paymentHandler(file){
 return async function chapterPayment(req,res){
 const local='127.0.0.1:'+req.socket.localPort
 // On Render (RENDER=true) the Host header is the public hostname; accept it and require a same-origin Origin.
 const hosted=process.env.RENDER==='true'&&typeof req.headers.host==='string'&&req.headers.host!==''&&req.headers.host!==local
 const host=hosted?req.headers.host:local
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 if(req.headers.host!==host)return res.writeHead(403).end()
 const cookie=req.headers.cookie?.match(/(?:^|; )chapterTest=([a-f0-9]{48})/)?.[1]
 if(req.method==='GET'&&['/','/setup'].includes(req.url)){
  if(req.url==='/setup'&&hasTicket(file))return res.end('Payment connection already saved on this computer.')
  const sid=cookie||randomBytes(24).toString('hex')
  res.setHeader('Set-Cookie','chapterTest='+sid+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=34560000')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  let html
  try{if(req.url==='/')html=renderReader()}catch{return res.writeHead(500).end('Reader unavailable')}
  return res.end(req.url==='/'?html:'<meta charset="utf-8"><title>Chapter 1 setup</title><h1>Chapter 1 bKash test</h1><p>Paste the private link from Volume 1 test, cell H2. Use an existing receipt only.</p><form autocomplete="off" method="post" action="/setup"><label>Private test link<input name="link" type="password" autocomplete="off"></label><button>Verify and save on this computer</button></form>')
 }
 if(!cookie||req.method!=='POST'||!(hosted?['https://'+host,'http://'+host]:['http://'+host]).includes(req.headers.origin))return send({error:'পরীক্ষার মেয়াদ শেষ। আবার সংযোগ করুন।'})
 try{
  let body=''
  for await(const chunk of req){body+=chunk;if(body.length>1024)return res.writeHead(413).end()}
  if(req.url==='/setup'){
   const link=new URLSearchParams(body).get('link')?.trim()||''
   if(!link.startsWith(endpoint+'#')||!link.split('#')[1])return res.writeHead(400).end()
   if(existsSync(file))return res.writeHead(409).end('Already configured')
   const ticket=link.split('#')[1]
   const result=await verify(ticket,cookie,'')
   if(typeof result.matched!=='boolean'||typeof result.pending!=='boolean')return res.writeHead(400).end('Connection rejected. Check the private link.')
   writeFileSync(file,JSON.stringify({ticket}),{flag:'wx',mode:0o600})
   return res.writeHead(303,{Location:'/'}).end()
  }
  if(req.url==='/usdt-verify'){
   let usdtBody
   try{usdtBody=JSON.parse(body)}catch{return res.writeHead(400).end()}
   const volume=usdtBody?.volume, txHash=String(usdtBody?.txHash||'').trim().toLowerCase()
   if(!Number.isInteger(volume)||volume<1||volume>20||!/^0x[0-9a-f]{64}$/.test(txHash))return send({reason:'bad'})
   const usedFor=usedUsdtTx.get(txHash)
   if(usedFor&&usedFor!==volume)return send({reason:'used'})
   const verdict=await verifyUsdt(txHash)
   if(!verdict.ok)return send({reason:verdict.reason})
   usedUsdtTx.set(txHash,volume)
   return send({chapters:chapters(volume),network:'BSC',amount:verdict.amount,from:verdict.from||''})
  }
  if(req.url==='/usdt-session'||req.url==='/usdt-poll'){
   let usdtBody
   try{usdtBody=JSON.parse(body)}catch{return res.writeHead(400).end()}
   const volume=usdtBody?.volume
   if(!Number.isInteger(volume)||volume<1||volume>20)return res.writeHead(400).end()
   if(req.url==='/usdt-session')return send(await createUsdtSession(cookie,volume))
   const polled=await pollUsdtSession(cookie,volume)
   if(polled.status==='paid'){
    const {chaptersVolume,...rest}=polled
    return send({...rest,chapters:chapters(volume)})
   }
   return send(polled)
  }
  if(!['/check','/resume'].includes(req.url)||!hasTicket(file))return send({error:'পেমেন্ট যাচাই এখন বন্ধ আছে। টাকা পাঠাবেন না।'})
  const {volume,id,profile,spend}=JSON.parse(body)
  if(!Number.isInteger(volume)||volume<1||volume>20)return res.writeHead(400).end()
  const resume=req.url==='/resume'
  if(!resume&&!profile&&spend!==true&&(typeof id!=='string'||!/^[A-Z0-9]{5,32}$/.test(id)))return send({error:'সঠিক TrxID লিখুন।'})
  const ticket=readTicket(file)
  const data=await verify(ticket,cookie,resume||profile||spend?'':id,{volume,profile:resume?undefined:profile,spend:!resume&&spend===true})
  if(data.volume!==volume)return send({error:'তথ্য যাচাই করা যায়নি। আবার টাকা পাঠাবেন না।'})
  if(data.duplicate)return send({error:'এই TrxID আগে জমা হয়েছে। লেখকের সঙ্গে যোগাযোগ করুন। আবার টাকা পাঠাবেন না।'})
  if(data.matched===true)return send({chapters:chapters(volume),balance:data.balance,...(data.linked===true?{linked:true}:{})})
  send({pending:data.pending===true,registered:data.registered===true,balance:data.balance,due:data.due,...(data.linked===true?{linked:true}:{})})
 }catch{send({error:'সংযোগ পাওয়া যায়নি। আবার চেষ্টা করুন।'})}
}
}
export const chapterPayment=paymentHandler(new URL('../.author/reader-payment.json',import.meta.url))
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
 createServer(chapterPayment).listen(41377,'127.0.0.1',()=>console.log('http://127.0.0.1:41377'))
