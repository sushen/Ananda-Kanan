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

function volumeRequest_(r){
  if(!r.ticket||r.ticket!==PropertiesService.getScriptProperties().getProperty('previewTicket')||
     !/^[a-f0-9]{48}$/.test(r.browser)||!Number.isInteger(r.volume)||r.volume<1||r.volume>20)throw Error('Invalid request')
  return locked_(()=>{
    const tab=testTab_()
    const rows=tab.getLastRow()<2?[]:tab.getRange(2,1,tab.getLastRow()-1,12).getValues()
    const index=rows.findIndex(row=>row[5]===r.browser&&row[8]===r.volume)
    const row=rows[index]
    if(row&&row[2]==='Matched')return {volume:r.volume,matched:true}
    if(row&&row[2]==='Pending')return {volume:r.volume,pending:true}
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
    }else if(r.id){
      if(!row||row[2]!=='Registered'||typeof r.id!=='string'||!/^[A-Z0-9]{5,32}$/.test(r.id)||rows.some(x=>x[1]===r.id))throw Error('Check receipt')
      if(!submitReader_([row[9],row[10],row[11],'Volume '+r.volume,'bKash',r.id],readerForm_()))throw Error('Form unavailable')
      tab.getRange(index+2,2,1,2).setValues([[r.id,'Pending']])
      return {volume:r.volume,pending:true}
    }
    return {volume:r.volume,registered:!!(row||r.profile)}
  })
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
    const rows=tab.getLastRow()<2?[]:tab.getRange(2,1,tab.getLastRow()-1,9).getValues()
    rows.forEach(([order,id,status,,,,,,volume],i)=>{
      if(status!=='Pending'||!order||!/^[A-Z0-9]{5,32}$/.test(id)||rows.some((x,j)=>i!==j&&x[1]===id))return
      if(Array.isArray(r.previewMatches)&&r.previewMatches.some(m=>m&&m.order===order&&m.id===id)){
        tab.getRange(i+2,3).setValue('Matched')
        tab.getRange(i+2,5).setValue(new Date())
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

