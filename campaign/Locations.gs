// Standalone, read-only reader-map script. It is separate from the payment Apps Script and never writes anything.
// 1. Open https://script.new, delete the sample code, paste this file, and save as "Ananda Kanan Reader Map".
// 2. Project Settings > Script Properties: add sheet = 1L4IdUtNPxGsHnsxknTKYYrbLzyzq2nlXS_RxFjC6ifU (optional: locationsToken = any secret word).
// 3. Deploy > New deployment > Web app: Execute as "Me", Who has access "Anyone"; copy the /exec URL into CAMPAIGN_LOCATIONS_URL (Render) or .author/campaign-locations.json (local).
// 4. Test: open the /exec URL in a browser. It shows only place names and counts, never names, phones, TrxIDs or browser tokens.

const DEFAULT_SHEET_='1L4IdUtNPxGsHnsxknTKYYrbLzyzq2nlXS_RxFjC6ifU'
const TAB_='Volume 1 test'
const CACHE_KEY_='readerMapLocations'

// Columns (0-based): C 2 Status, F 5 Browser, I 8 Volume, K 10 Phone, L 11 Location.
function phoneKey_(v){
  let s=String(v==null?'':v).replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534)).replace(/['\s-]/g,'')
  s=s.replace(/^\+?88/,'')
  if(/^1[3-9][0-9]{8}$/.test(s))s='0'+s
  return s
}

function readerMapLocations_(){
  const cache=CacheService.getScriptCache()
  const hit=cache.get(CACHE_KEY_)
  if(hit)return JSON.parse(hit)
  const props=PropertiesService.getScriptProperties()
  const book=SpreadsheetApp.openById(props.getProperty('sheet')||DEFAULT_SHEET_)
  const tab=book.getSheetByName(TAB_)
  const rows=!tab||tab.getLastRow()<2?[]:tab.getRange(2,1,tab.getLastRow()-1,Math.max(12,Math.min(16,tab.getLastColumn()))).getValues()
  const groups={},readers={}
  let totalPurchases=0
  for(const x of rows){
    if(!x[0]||String(x[2]).trim()!=='Matched')continue
    totalPurchases++
    const phone=x[10]!==''&&x[10]!=null?phoneKey_(x[10]):''
    readers[phone?'p:'+phone:'b:'+x[5]]=true
    const place=String(x[11]==null?'':x[11]).replace(/^[\s']+|[\s']+$/g,'').slice(0,100)
    if(!place)continue
    const key=place.toLowerCase()
    const g=groups[key]||(groups[key]={place:place,count:0,volumes:{}})
    g.count++
    const v=Number(x[8])||1
    if(Number.isInteger(v)&&v>=1&&v<=20)g.volumes[v]=true
  }
  const locations=Object.keys(groups).map(k=>{const g=groups[k];return {place:g.place,count:g.count,volumes:Object.keys(g.volumes).map(Number).sort((a,b)=>a-b)}})
    .sort((a,b)=>b.count-a.count||(a.place<b.place?-1:a.place>b.place?1:0))
  const result={ok:true,locations:locations,totalPurchases:totalPurchases,totalReaders:Object.keys(readers).length}
  try{cache.put(CACHE_KEY_,JSON.stringify(result),60)}catch(err){}
  return result
}

function doGet(e){
  const reply=x=>ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON)
  const need=PropertiesService.getScriptProperties().getProperty('locationsToken')
  const got=e&&e.parameter&&e.parameter.token
  if(need&&got!==need)return reply({ok:false,error:'Denied'})
  try{return reply(readerMapLocations_())}catch(err){return reply({ok:false,error:'Unavailable'})}
}
