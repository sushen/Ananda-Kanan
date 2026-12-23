import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// In-memory "Volume 1 test" sheet, 16 columns A-P.
const grid=[]
const rowAt=n=>grid[n-1]??=Array(16).fill('')
const tab={
 getLastRow:()=>{let n=grid.length;while(n>0&&grid[n-1].every(v=>v===''))n--;return n},
 deleteRow:n=>{grid.splice(n-1,1)},
 getRange:(i,j,h=1,w=1)=>({
  getValues:()=>Array.from({length:h},(_,a)=>Array.from({length:w},(_,b)=>rowAt(i+a)[j-1+b]??'')),
  setValues:vals=>vals.forEach((vals_,a)=>vals_.forEach((v,b)=>{rowAt(i+a)[j-1+b]=v})),
  setValue:v=>{rowAt(i)[j-1]=v},
  setNumberFormat(){}
 })
}
const props={receiver:'mock',previewTicket:'invite',readerForm:'mockForm'}
let uuid=0
const mock={
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 SpreadsheetApp:{openById:()=>({getSheetByName:()=>tab}),flush(){}},
 Utilities:{getUuid:()=>'u'+(++uuid)},
 FormApp:{ItemType:{TEXT:1},openById:()=>({
  isPublished:()=>true,isAcceptingResponses:()=>true,
  getItems:()=>Array.from({length:6},()=>({getType:()=>1,asTextItem:()=>({createResponse:x=>x})})),
  createResponse:()=>({withItemResponse(){},submit:()=>({getId:()=>'form'})})
 })},
 ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}
}
vm.runInNewContext(fs.readFileSync(new URL('Preview.gs',import.meta.url),'utf8'),mock)
const post=(previewMatches)=>mock.doPost({postData:{contents:JSON.stringify({key:'mock',previewMatches})}})
const request=(browser,volume,body={})=>mock.doPost({postData:{contents:JSON.stringify({action:'volume',browser:browser.repeat(48),ticket:'invite',volume,...body})}})
const dataRows=()=>grid.slice(1).filter(r=>r[0])
const receivedTotal=()=>dataRows().reduce((s,r)=>s+(Number(r[12])||0),0)
const find=(browser,volume)=>dataRows().find(r=>r[5]===browser.repeat(48)&&r[8]===volume)

grid.push(['Order','bKash ID','Status','Submitted','Matched','Browser','','Private buyer test link','Volume','Name','Phone','Location','Received (Tk)','Spent (Tk)','Balance after (Tk)','Verified TrxID'])
const ami={name:'Ami',phone:'01912287553',place:'Cox Bazar'}

// Original browser "a": Ami pays 13,500 Tk for Volume 1 with DL34D1IMR8.
assert.ok(request('a',1,{profile:ami}).registered)
assert.ok(request('a',1,{id:'DL34D1IMR8'}).pending)
const [order]=post([]).orders
assert.equal(order.id,'DL34D1IMR8')
post([{...order,paid:1350000,phone:ami.phone}])
const first=request('a',1)
assert.ok(first.matched)
assert.equal(first.balance,1335000)
assert.equal(receivedTotal(),13500)
assert.equal(find('a',1)[15],'DL34D1IMR8')

// 1) Phone-match recovery, same volume already unlocked (Volume 1), new browser "b". Phone stored with a leading apostrophe on the sheet.
find('a',1)[10]="'"+ami.phone
assert.ok(request('b',1,{profile:ami}).registered)
const linked1=request('b',1,{id:'DL34D1IMR8'})
assert.equal(linked1.matched,true)
assert.equal(linked1.linked,true)
assert.equal(linked1.balance,1335000)
assert.equal(linked1.due,0)
assert.equal(receivedTotal(),13500,'Received (Tk) must be counted only once')
assert.equal(dataRows().filter(r=>r[5]==='a'.repeat(48)).length,0,'old browser rows moved')
assert.equal(dataRows().filter(r=>r[5]==='b'.repeat(48)&&r[8]===1).length,1,'redundant Registered row removed')
assert.ok(request('b',1).matched,'resume on new browser opens Volume 1')
// Remaining balance unlocks Volume 2 on the new browser.
assert.ok(request('b',2,{profile:ami}).registered)
assert.equal(request('b',2).due,0)
const spent2=request('b',2,{spend:true})
assert.ok(spent2.matched)
assert.equal(spent2.balance,1320000)
assert.equal(receivedTotal(),13500)
console.log('PASS phone-match recovery for already-unlocked Volume 1, no double credit, balance kept')

// 2) Phone-match recovery on a different volume (Volume 3) from new browser "c".
assert.ok(request('c',3,{profile:ami}).registered)
const linked3=request('c',3,{id:'DL34D1IMR8'})
assert.equal(linked3.linked,true)
assert.equal(linked3.registered,true)
assert.equal(linked3.matched,undefined)
assert.equal(linked3.balance,1320000)
assert.equal(linked3.due,0)
assert.equal(receivedTotal(),13500)
assert.ok(request('c',1).matched,'Volume 1 moved to browser c')
assert.ok(request('c',2).matched,'Volume 2 moved to browser c')
const spent3=request('c',3,{spend:true})
assert.ok(spent3.matched)
assert.equal(spent3.balance,1305000)
assert.equal(receivedTotal(),13500,'no double credit after unlocking from balance')
console.log('PASS phone-match recovery for a different volume, unlock from balance, no double credit')

// 3) Phone mismatch: different phone + DL34D1IMR8 is still rejected, nothing moves.
const stranger={name:'Other',phone:'01800000000',place:'Dhaka'}
assert.ok(request('d',1,{profile:stranger}).registered)
const before=JSON.stringify(grid)
const rejected=request('d',1,{id:'DL34D1IMR8'})
assert.equal(rejected.duplicate,true)
assert.equal(rejected.linked,undefined)
assert.equal(JSON.stringify(grid),before,'sheet unchanged on mismatch')
assert.ok(!request('d',1).matched)
assert.equal(request('d',1).balance,0)
// Unknown TrxID path still works for the stranger.
assert.ok(request('d',1,{id:'NEWTX00001'}).pending)
console.log('PASS phone-mismatch rejection leaves Browser column unchanged')

// 4) TrxID recorded only in column P (Verified TrxID) is also recognised for linking.
find('c',1)[1]=''
assert.ok(request('e',1,{profile:ami}).registered)
const linkedP=request('e',1,{id:'DL34D1IMR8'})
assert.equal(linkedP.matched,true)
assert.equal(linkedP.linked,true)
assert.equal(receivedTotal(),13500)
console.log('PASS linking by Verified TrxID in column P')
