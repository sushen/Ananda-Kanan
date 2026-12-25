// USDT (BEP-20, BNB Smart Chain) public-ledger verification for English/Hebrew readers.
// Independent of bKash verification and the payment Apps Script.
const USDT_WALLET='0x167f6f62adaa8e4e8b8e1a9eebf18fffaaa78978'
const USDT_CONTRACT='0x55d398326f99059ff775485246999027b3197955'
const TRANSFER_TOPIC='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const USDT_PRICE=9n*10n**18n
const BSC_RPCS=['https://bsc-dataseed.binance.org','https://bsc-dataseed1.defibit.io','https://bsc-dataseed1.ninicoin.io','https://bsc-rpc.publicnode.com']
const usedUsdtTx=new Map()
const topicAddress=t=>'0x'+String(t||'').slice(-40).toLowerCase()

async function bscReceipt(txHash){
 let reached=false,lastError=null
 for(const url of BSC_RPCS){
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_getTransactionReceipt',params:[txHash]}),signal:AbortSignal.timeout(9000)})
   if(!r.ok)throw Error('rpc '+r.status)
   const data=await r.json()
   if(data.error)throw Error('rpc error')
   if(data.result)return {receipt:data.result}
   reached=true
  }catch(e){lastError=e}
 }
 return reached?{receipt:null}:{unavailable:true,lastError}
}

export function checkUsdtTransfer(receipt,wallet=USDT_WALLET){
 if(!receipt)return {reason:'notfound'}
 if(String(receipt.status).toLowerCase()!=='0x1')return {reason:'failed'}
 let total=0n,from=''
 for(const log of Array.isArray(receipt.logs)?receipt.logs:[]){
  if(String(log.address||'').toLowerCase()!==USDT_CONTRACT)continue
  const topics=Array.isArray(log.topics)?log.topics:[]
  if(topics.length<3||String(topics[0]).toLowerCase()!==TRANSFER_TOPIC)continue
  if(topicAddress(topics[2])!==wallet.toLowerCase())continue
  try{
   const value=BigInt(log.data)
   if(value>0n&&!from)from=topicAddress(topics[1])
   total+=value
  }catch{}
 }
 return total>=USDT_PRICE?{ok:true,amount:total.toString(),from}:{reason:'nomatch'}
}

export async function verifyUsdt(txHash){
 const found=await bscReceipt(txHash)
 if(found.unavailable)return {reason:'offline'}
 return checkUsdtTransfer(found.receipt)
}
export {usedUsdtTx,USDT_WALLET}

// ---------------------------------------------------------------------------
// Automatic payment detection (English/Hebrew USDT checkout).
// Each checkout gets a unique exact amount (9.01 .. 9.99 USDT) for 15 minutes, so an
// incoming USDT transfer to the wallet can be matched to exactly one reader + volume
// without the reader pasting a transaction hash.
const SESSION_MS=15*60*1000
const START_BLOCK_BUFFER=5
const LOG_CACHE_MS=3500
const MAX_SCAN_BLOCKS=6000
const LOG_CHUNK=2000
// Public BSC RPCs that serve eth_getLogs for the wallet-filtered USDT Transfer query.
const LOG_RPCS=[
 {url:'https://bsc-rpc.publicnode.com',chunk:LOG_CHUNK,timeout:9000},
 {url:'https://bsc.publicnode.com',chunk:LOG_CHUNK,timeout:9000},
 {url:'https://public-bsc.nownodes.io',chunk:1500,timeout:15000}
]
const usdtSessions=new Map()
const recentPaid=new Map() // "cookie:volume" -> {cookie,volume,cents,expectedWei,startBlock,createdAt,expiresAt}
const sessionKey=(cookie,volume)=>cookie+':'+volume
const padTopic=a=>'0x'+'0'.repeat(24)+a.toLowerCase().slice(2)
const hexBlock=n=>'0x'+BigInt(n).toString(16)
export const formatUsdtCents=cents=>'9.'+String(cents).padStart(2,'0')
export const weiForCents=cents=>USDT_PRICE+BigInt(cents)*10n**16n

async function rpcCall(url,method,params,timeout=9000){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(timeout)})
 if(!r.ok)throw Error('rpc '+r.status)
 const data=await r.json()
 if(data.error||data.result===undefined||data.result===null)throw Error('rpc error '+(data.error?.message||''))
 return data.result
}
export async function bscBlockNumber(){
 for(const url of ['https://bsc-rpc.publicnode.com',...BSC_RPCS]){
  try{return Number(BigInt(await rpcCall(url,'eth_blockNumber',[])))}catch{}
 }
 return null
}
function purgeSessions(now=Date.now()){
 for(const [k,s] of usdtSessions)if(s.expiresAt<=now)usdtSessions.delete(k)
}
function publicSession(s,now=Date.now()){
 return {amountDisplay:formatUsdtCents(s.cents),amountWei:s.expectedWei.toString(),wallet:USDT_WALLET,expiresAt:new Date(s.expiresAt).toISOString(),expiresInSec:Math.max(0,Math.ceil((s.expiresAt-now)/1000)),network:'BNB Smart Chain (BEP-20)'}
}
export async function createUsdtSession(cookie,volume){
 const now=Date.now()
 purgeSessions(now)
 const key=sessionKey(cookie,volume)
 const existing=usdtSessions.get(key)
 if(existing)return publicSession(existing,now)
 recentPaid.delete(key)
 const held=new Set([...usdtSessions.values()].map(s=>s.cents))
 const free=[]
 for(let c=1;c<=99;c++)if(!held.has(c))free.push(c)
 if(!free.length)return {error:'busy'}
 const cents=free[Math.floor(Math.random()*free.length)]
 const head=await bscBlockNumber()
 const session={cookie,volume,cents,expectedWei:weiForCents(cents),startBlock:head===null?null:Math.max(0,head-START_BLOCK_BUFFER),createdAt:now,expiresAt:now+SESSION_MS}
 // Another request for the same checkout may have created a session while awaiting the block number.
 const raced=usdtSessions.get(key)
 if(raced&&raced.expiresAt>Date.now())return publicSession(raced)
 usdtSessions.set(key,session)
 return publicSession(session)
}

// Recent incoming-transfer log cache: concurrent pollers share one scan every ~3.5 s.
let logCache=null // {from,to,logs,at}
let logPending=null
async function fetchLogsRange(from,to){
 let lastError=null
 for(const rpc of LOG_RPCS){
  try{
   const logs=[]
   for(let start=from;start<=to;start+=rpc.chunk){
    const end=Math.min(to,start+rpc.chunk-1)
    const part=await rpcCall(rpc.url,'eth_getLogs',[{fromBlock:hexBlock(start),toBlock:hexBlock(end),address:USDT_CONTRACT,topics:[TRANSFER_TOPIC,null,padTopic(USDT_WALLET)]}],rpc.timeout)
    if(!Array.isArray(part))throw Error('bad logs')
    logs.push(...part)
   }
   return {logs,rpc:rpc.url}
  }catch(e){lastError=e}
 }
 throw lastError||Error('no rpc')
}
async function incomingLogs(fromBlock){
 const now=Date.now()
 if(logCache&&now-logCache.at<LOG_CACHE_MS&&logCache.from<=fromBlock)return logCache
 if(logPending){await logPending.catch(()=>{});if(logCache&&Date.now()-logCache.at<LOG_CACHE_MS&&logCache.from<=fromBlock)return logCache}
 logPending=(async()=>{
  const head=await bscBlockNumber()
  if(head===null)throw Error('no head')
  let from=Math.max(0,fromBlock)
  if(head-from>MAX_SCAN_BLOCKS)from=head-MAX_SCAN_BLOCKS
  // Incremental: extend the cached scan instead of re-reading the whole window.
  if(logCache&&logCache.from<=from&&logCache.to<=head&&head-logCache.to<=MAX_SCAN_BLOCKS){
   const start=Math.max(logCache.from,logCache.to-2)
   const {logs,rpc}=await fetchLogsRange(start,head)
   const kept=logCache.logs.filter(l=>Number(BigInt(l.blockNumber))<start)
   logCache={from:logCache.from,to:head,logs:[...kept,...logs],at:Date.now(),rpc}
   return logCache
  }
  const {logs,rpc}=await fetchLogsRange(from,head)
  logCache={from,to:head,logs,at:Date.now(),rpc}
  return logCache
 })()
 try{return await logPending}finally{logPending=null}
}
export function matchSessionLog(logs,session,used=usedUsdtTx){
 for(const log of Array.isArray(logs)?logs:[]){
  if(log.removed===true)continue
  if(String(log.address||'').toLowerCase()!==USDT_CONTRACT)continue
  const topics=Array.isArray(log.topics)?log.topics:[]
  if(topics.length<3||String(topics[0]).toLowerCase()!==TRANSFER_TOPIC)continue
  if(topicAddress(topics[2])!==USDT_WALLET)continue
  if(session.startBlock!==null&&session.startBlock!==undefined&&Number(BigInt(log.blockNumber))<session.startBlock)continue
  let value
  try{value=BigInt(log.data)}catch{continue}
  if(value!==session.expectedWei)continue
  const txHash=String(log.transactionHash||'').toLowerCase()
  if(!/^0x[0-9a-f]{64}$/.test(txHash))continue
  const usedFor=used.get(txHash)
  if(usedFor!==undefined&&usedFor!==session.volume)continue
  return {txHash,from:topicAddress(topics[1]),amount:log.data,blockNumber:Number(BigInt(log.blockNumber))}
 }
 return null
}
export async function pollUsdtSession(cookie,volume){
 const now=Date.now()
 const key=sessionKey(cookie,volume)
 const session=usdtSessions.get(key)
 if(!session){const done=recentPaid.get(key);if(done&&now-done.at<120000)return {status:'paid',...done.paid}}
 if(!session||session.expiresAt<=now){if(session)usdtSessions.delete(key);return {status:'expired'}}
 if(session.startBlock===null){
  const head=await bscBlockNumber()
  if(head!==null)session.startBlock=Math.max(0,head-START_BLOCK_BUFFER-Math.ceil((Date.now()-session.createdAt)/400))
 }
 let scan=null
 if(session.startBlock!==null){
  try{scan=await incomingLogs(session.startBlock)}catch{}
 }
 // The session may have been paid/cleared by a concurrent poll while scanning.
 if(usdtSessions.get(key)!==session){
  const done=recentPaid.get(key)
  return done&&done.session===session?{status:'paid',...done.paid}:{status:'expired'}
 }
 if(session.expiresAt<=Date.now()&&!scan)return {status:'expired'}
 const hit=scan?matchSessionLog(scan.logs.filter(l=>Number(BigInt(l.blockNumber))>=session.startBlock),session):null
 if(hit){
  usedUsdtTx.set(hit.txHash,volume)
  usdtSessions.delete(key)
  const paid={chaptersVolume:volume,txHash:hit.txHash,from:hit.from,amount:hit.amount,network:'BSC'}
  recentPaid.set(key,{session,paid,at:Date.now()})
  return {status:'paid',...paid}
 }
 if(session.expiresAt<=Date.now()){usdtSessions.delete(key);return {status:'expired'}}
 return {status:'waiting',remainingSec:Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000)),amountDisplay:formatUsdtCents(session.cents),...(scan?{}:{rpc:'unavailable'})}
}
export function activeUsdtSessions(){purgeSessions();return [...usdtSessions.values()].map(s=>({volume:s.volume,cents:s.cents,startBlock:s.startBlock,expiresAt:s.expiresAt}))}
export {usdtSessions,LOG_RPCS}
