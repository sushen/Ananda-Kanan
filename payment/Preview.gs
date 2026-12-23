// Use in the private test project in place of the simulation handler.
// Keep the existing script properties. Never publish the response spreadsheet.
function testTab_(){
  const p=PropertiesService.getScriptProperties()
  const book=SpreadsheetApp.openById(p.getProperty('sheet'))
  return book.getSheetByName('Volume 1 test')
}

function preparePreview_(){
  const p=PropertiesService.getScriptProperties()
  const book=SpreadsheetApp.openById(p.getProperty('sheet'))
  if(testTab_())return
  const tab=book.insertSheet('Volume 1 test')
  tab.appendRow(['Order','bKash ID','Status','Submitted','Matched','Browser'])
  tab.getRange('B:B').setNumberFormat('@')
  const ticket=Utilities.getUuid()
  p.setProperty('previewTicket',ticket)
  tab.getRange('H1').setValue('Private buyer test link')
  tab.getRange('H2').setValue('https://script.google.com/macros/s/AKfycbxpnSdMqMwk30Yn261XU0-t4oiBtkZ02ZwQKOLoVUlGLzP1Ero5Iyq-c4TEPXg5XHGt/exec#'+ticket)
}

function locked_(fn){
  const lock=LockService.getScriptLock()
  lock.waitLock(10000)
  try{return fn()}finally{try{SpreadsheetApp.flush()}finally{lock.releaseLock()}}
}

function rows_(tab){
  return tab.getLastRow()<2?[]:tab.getRange(2,1,tab.getLastRow()-1,6).getValues().filter(r=>r[0])
}

function buyerTest(ticket,browser,id){
  if(!ticket||ticket!==PropertiesService.getScriptProperties().getProperty('previewTicket')||
     typeof browser!=='string'||!/^[a-f0-9]{48}$/.test(browser))throw Error('Use the private test link')
  return locked_(()=>{
    const tab=testTab_(),rows=rows_(tab)
    const own=rows.find(r=>r[5]===browser)
    if(own)return own[2]==='Matched'?{sample:'আনন্দকানন · প্রথম খণ্ড — পরীক্ষামূলক পাঠ\nসকালের আলোয় জানালার পাশে বসে বইটি খুললাম।'}:{pending:true}
    if(!id)return {}
    if(typeof id!=='string'||!/^[A-Z0-9]{5,32}$/.test(id))throw Error('Check the ID')
    if(rows.length>=5||rows.some(r=>r[1]===id))throw Error('Already submitted or test full')
    const saved=submitReader_(['Preview','01000000000','Dhaka','Volume 1','bKash',id])
    const testId=saved?saved.getId():Utilities.getUuid()
    tab.getRange(rows.length+2,1,1,6).setValues([['PREVIEW-'+testId,id,'Pending',new Date(),'',browser]])
    return {pending:true}
  })
}

function submitReader_(answers,form=FormApp.openById(PropertiesService.getScriptProperties().getProperty('form'))){
  if(!form.isPublished()||!form.isAcceptingResponses())return null
  const response=form.createResponse()
  form.getItems().forEach((item,i)=>{
    const field=item.getType()===FormApp.ItemType.TEXT?item.asTextItem():item.asListItem()
    response.withItemResponse(field.createResponse(answers[i]))
  })
  return response.submit()
}

function readerForm_(){
  const props=PropertiesService.getScriptProperties()
  const id=props.getProperty('readerForm')
  if(id)return FormApp.openById(id)
  const form=FormApp.create('Ananda Kanan · Reader registrations')
  for(const label of ['Name','Mobile','Location','Volume','Provider','TrxID'])form.addTextItem().setTitle(label).setRequired(true)
  form.setDestination(FormApp.DestinationType.SPREADSHEET,props.getProperty('sheet'))
  props.setProperty('readerForm',form.getId())
  return form
}

const PRICE_=15000 // poisha per volume (150 Tk)

// Columns (0-based): A 0 Order, B 1 bKash ID, C 2 Status, D 3 Submitted, E 4 Matched, F 5 Browser, G 6,
// H 7, I 8 Volume, J 9 Name, K 10 Phone, L 11 Location, M 12 Received (Tk), N 13 Spent (Tk),
// O 14 Balance after (Tk), P 15 Verified TrxID.
function phoneKey_(v){
  let s=String(v==null?'':v).replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534)).replace(/['\s-]/g,'')
  s=s.replace(/^\+?88/,'')
  if(/^1[3-9][0-9]{8}$/.test(s))s='0'+s
  return s
}

function tk_(v){
  const n=Number(String(v==null?'':v).replace(/[^0-9.-]/g,''))
  return Number.isFinite(n)?n:0
}

function volumeRows_(tab){
  if(tab.getLastRow()<2)return []
  return tab.getRange(2,1,tab.getLastRow()-1,16).getValues().map(r=>{const x=r.slice();while(x.length<16)x.push('');return x})
}

// Balance (poisha) of the account that owns this browser for this volume: same browser, and same phone when known.
function balanceFor_(rows,browser,phone){
  const key=phoneKey_(phone)
  let tk=0
  for(const x of rows){
    if(!x[0]||x[5]!==browser)continue
    if(key&&x[10]!==''&&phoneKey_(x[10])!==key)continue
    tk+=tk_(x[12])-tk_(x[13])
  }
  return Math.round(tk*100)
}

function phoneOf_(rows,index,browser){
  if(index>=0&&rows[index][10]!=='')return rows[index][10]
  const own=rows.find(x=>x[0]&&x[5]===browser&&x[10]!=='')
  return own?own[10]:''
}

function accountState_(tab,browser,volume){
  const rows=volumeRows_(tab)
  const index=rows.findIndex(x=>x[0]&&x[5]===browser&&x[8]===volume)
  const balance=balanceFor_(rows,browser,phoneOf_(rows,index,browser))
  return {rows,index,balance,due:Math.max(0,PRICE_-balance)}
}

function volumeRequest_(r){
  if(!r.ticket||r.ticket!==PropertiesService.getScriptProperties().getProperty('previewTicket')||
     !/^[a-f0-9]{48}$/.test(r.browser)||!Number.isInteger(r.volume)||r.volume<1||r.volume>20)throw Error('Invalid request')
  return locked_(()=>{
    const tab=testTab_()
    let rows=volumeRows_(tab)
    let index=rows.findIndex(row=>row[0]&&row[5]===r.browser&&row[8]===r.volume)
    let row=rows[index]
    const state=(extra={})=>{
      const s=accountState_(tab,r.browser,r.volume)
      return {volume:r.volume,...extra,balance:s.balance,due:s.index>=0&&s.rows[s.index][2]==='Matched'?0:s.due}
    }
    if(row&&row[2]==='Matched')return state({matched:true})
    if(row&&row[2]==='Pending')return state({pending:true})
    if(r.profile){
      const {name,phone,place}=r.profile
      if(typeof name!=='string'||!name.trim()||name.length>80||/^[=+@-]/.test(name.trim())||
        typeof phone!=='string'||!/^01[3-9][0-9]{8}$/.test(phone)||
        typeof place!=='string'||!place.trim()||place.length>100||/^[=+@-]/.test(place.trim()))throw Error('Invalid profile')
      tab.getRange(1,9,1,4).setValues([['Volume','Name','Phone','Location']])
      const n=row?index+2:Math.max(2,tab.getLastRow()+1)
      tab.getRange(n,11).setNumberFormat('@')
      if(!row)tab.getRange(n,1,1,6).setValues([['PREVIEW-'+Utilities.getUuid(),'','Registered',new Date(),'',r.browser]])
      tab.getRange(n,9,1,4).setValues([[r.volume,name.trim(),phone,place]])
      return state({registered:true})
    }
    if(r.spend===true){
      // Unlock this volume from the existing balance. Never charges twice.
      if(!row||row[2]!=='Registered')return state({registered:false})
      const s=accountState_(tab,r.browser,r.volume)
      if(s.balance<PRICE_)return state({registered:true})
      const spent=tk_(row[13])+PRICE_/100
      tab.getRange(index+2,3).setValue('Matched')
      tab.getRange(index+2,5).setValue(new Date())
      tab.getRange(index+2,14).setValue(spent)
      tab.getRange(index+2,15).setValue((s.balance-PRICE_)/100)
      return state({matched:true})
    }
    if(r.id){
      if(typeof r.id!=='string'||!/^[A-Z0-9]{5,32}$/.test(r.id))throw Error('Check receipt')
      const dupIndex=rows.findIndex(x=>x[0]&&(x[1]===r.id||String(x[15]||'').trim()===r.id))
      if(dupIndex>=0){
        const linked=linkReturningReader_(tab,rows,dupIndex,index,r)
        if(linked)return linked
        return {volume:r.volume,duplicate:true}
      }
      if(!row||row[2]!=='Registered')throw Error('Check receipt')
      if(!submitReader_([row[9],row[10],row[11],'Volume '+r.volume,'bKash',r.id],readerForm_()))throw Error('Form unavailable')
      tab.getRange(index+2,2,1,2).setValues([[r.id,'Pending']])
      return state({pending:true})
    }
    return state({registered:!!row})
  })
}

// Returning reader on a new browser: same phone + an already verified TrxID links the old browser's rows
// (balance and unlocked volumes) to this browser. Never credits Received (Tk) again.
function linkReturningReader_(tab,rows,dupIndex,index,r){
  const existing=rows[dupIndex]
  const row=index>=0?rows[index]:null
  if(!row||row[2]!=='Registered')return null
  const phone=phoneKey_(row[10])
  if(!phone)return null
  const holds=x=>x[1]===r.id||String(x[15]||'').trim()===r.id
  // The TrxID must belong to a verified payment made by the same phone.
  const owner=rows.find(x=>x[0]&&holds(x)&&x[2]==='Matched'&&phoneKey_(x[10])===phone)||
    (holds(existing)&&String(existing[15]||'').trim()!==''&&phoneKey_(existing[10])===phone&&
     rows.some(x=>x[0]&&x[5]===existing[5]&&x[2]==='Matched'&&phoneKey_(x[10])===phone)?existing:null)
  if(!owner)return null
  const oldBrowser=owner[5]
  if(!oldBrowser||oldBrowser===r.browser)return null
  // Move rows of the old browser that belong to this phone (or carry no phone).
  rows.forEach((x,i)=>{
    if(!x[0]||x[5]!==oldBrowser||i===index)return
    if(x[10]!==''&&phoneKey_(x[10])!==phone)return
    tab.getRange(i+2,6).setValue(r.browser)
    x[5]=r.browser
  })
  const moved=rows.some((x,i)=>x[0]&&i!==index&&x[5]===r.browser&&x[8]===r.volume&&x[2]==='Matched')
  if(moved){
    // The newly created blank Registered row is redundant now.
    if(!row[1])tab.deleteRow(index+2)
    const s=accountState_(tab,r.browser,r.volume)
    return {volume:r.volume,matched:true,linked:true,balance:s.balance,due:0}
  }
  const s=accountState_(tab,r.browser,r.volume)
  return {volume:r.volume,registered:true,linked:true,balance:s.balance,due:s.due}
}

// Phone app verified a payment. Credit Received (Tk) once, only when the paying phone matches the registered phone.
function creditPayment_(tab,rows,i,m){
  const row=rows[i]
  if(m.phone!=null&&m.phone!==''&&row[10]!==''&&phoneKey_(m.phone)!==phoneKey_(row[10]))return
  const id=row[1]
  if(rows.some((x,j)=>j!==i&&String(x[15]||'').trim()===id))return
  const known=Number.isSafeInteger(m.paid)&&m.paid>=0
  const paid=known?m.paid:PRICE_
  row[12]=tk_(row[12])+paid/100
  row[15]=id
  tab.getRange(i+2,13).setValue(row[12])
  tab.getRange(i+2,16).setValue(id)
  const balance=balanceFor_(rows,row[5],row[10])
  if(!known||balance>=PRICE_){
    row[2]='Matched'
    row[13]=tk_(row[13])+PRICE_/100
    tab.getRange(i+2,3).setValue('Matched')
    tab.getRange(i+2,5).setValue(new Date())
    tab.getRange(i+2,14).setValue(row[13])
  }else{
    // Partial payment: keep the credit, let the reader submit another TrxID.
    row[2]='Registered'
    tab.getRange(i+2,3).setValue('Registered')
  }
  tab.getRange(i+2,15).setValue(balanceFor_(rows,row[5],row[10])/100)
}

function doPost(e){
  const reply=x=>ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON)
  const deny=()=>reply({error:'Denied'})
  let r
  try{if(e.postData.contents.length>4096)return deny();r=JSON.parse(e.postData.contents)}catch(err){return deny()}
  if(r && r.action==='volume'){
    try{return reply(volumeRequest_(r))}catch(err){return deny()}
  }
  if(r && r.action==='chapterTest'){
    try{
      const result=buyerTest(r.ticket,r.browser,r.id)
      return reply({matched:!!result.sample,pending:!!result.pending})
    }catch(err){return deny()}
  }
  if(!r||!r.key||r.key!==PropertiesService.getScriptProperties().getProperty('receiver')||r.order)return deny()
  return locked_(()=>{
    const tab=testTab_(),orders=[]
    const rows=volumeRows_(tab)
    rows.forEach((cells,i)=>{
      const [order,id,status,,,,,,volume]=cells
      if(status!=='Pending'||!order||!/^[A-Z0-9]{5,32}$/.test(id)||rows.some((x,j)=>i!==j&&(x[1]===id||String(x[15]||'').trim()===id)))return
      const m=Array.isArray(r.previewMatches)?r.previewMatches.find(m=>m&&m.order===order&&m.id===id):null
      if(m){
        creditPayment_(tab,rows,i,m)
      }else orders.push({order,id,provider:'bKash',due:15000,volume:'Volume '+(volume||1),preview:true,used:false})
    })
    return reply({orders})
  })
}

function doGet(){
  return HtmlService.createHtmlOutput(`<!doctype html><meta charset="utf-8">
  <style>body{background:#f7f5ec;color:#153d34;font:18px/1.6 system-ui;margin:8vh auto;max-width:32em;padding:24px}
  input,button{font:inherit;padding:12px;border:1px solid #37635a;border-radius:8px}button{color:white;background:#153d34}article{white-space:pre-wrap}</style>
  আনন্দকানন / PRIVATE TEST<h1>Volume 1</h1>
  <p>Use an existing bKash receipt of at least ৳150. No new payment. Your transaction ID is stored in the private test Sheet.</p>
  <form hidden><label>bKash transaction ID<br><input required pattern="[a-zA-Z0-9]{5,32}" autocomplete="off"></label> <button>Check receipt</button></form>
  <article aria-live="polite">Checking access…</article>
  <script>
  const form=document.querySelector('form'),note=document.querySelector('article')
  google.script.url.getLocation(loc=>{
    const browser=sessionStorage.getItem('previewBrowser')||Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('')
    sessionStorage.setItem('previewBrowser',browser)
    function check(id){
      form.hidden=true
      google.script.run.withFailureHandler(err=>{note.textContent=err.message;form.hidden=false})
      .withSuccessHandler(data=>{
        if(data.sample){note.textContent=data.sample;return}
        if(data.pending){note.textContent='Pending · Keep this page open and refresh the connected phone inbox.';setTimeout(()=>check(''),10000);return}
        note.textContent='Keep this tab open until the sample appears.';form.hidden=false
      }).buyerTest(loc.hash,browser,id)
    }
    form.onsubmit=e=>{e.preventDefault();check(form.querySelector('input').value.trim().toUpperCase())}
    check('')
  })
  </script>`).addMetaTag('viewport','width=device-width, initial-scale=1')
}

