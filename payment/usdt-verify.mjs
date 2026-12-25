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
 let total=0n
 for(const log of Array.isArray(receipt.logs)?receipt.logs:[]){
  if(String(log.address||'').toLowerCase()!==USDT_CONTRACT)continue
  const topics=Array.isArray(log.topics)?log.topics:[]
  if(topics.length<3||String(topics[0]).toLowerCase()!==TRANSFER_TOPIC)continue
  if(topicAddress(topics[2])!==wallet.toLowerCase())continue
  try{total+=BigInt(log.data)}catch{}
 }
 return total>=USDT_PRICE?{ok:true,amount:total.toString()}:{reason:'nomatch'}
}

export async function verifyUsdt(txHash){
 const found=await bscReceipt(txHash)
 if(found.unavailable)return {reason:'offline'}
 return checkUsdtTransfer(found.receipt)
}
export {usedUsdtTx,USDT_WALLET}
