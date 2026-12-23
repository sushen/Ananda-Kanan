import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const rows=[],answers=[]
let accepting=true, submissions=0
const tab={getLastRow:()=>rows.length+1,getRange:(i,j)=>({
 getValues:()=>rows,setValues:([row])=>rows[i-2]=row,setValue:value=>rows[i-2][j-1]=value
})}
const props={receiver:'mock',previewTicket:'invite'}
const mock={
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 SpreadsheetApp:{openById:()=>({getSheetByName:()=>tab}),flush(){}},
 Utilities:{getUuid:()=>'private'},
 FormApp:{ItemType:{TEXT:1},openById:()=>({
   isPublished:()=>accepting,isAcceptingResponses:()=>accepting,
   getItems:()=>Array.from({length:6},()=>({getType:()=>1,asTextItem:()=>({createResponse:x=>x})})),
   createResponse:()=>({withItemResponse:x=>answers.push(x),submit:()=>{submissions++;return {getId:()=>'example'}}})
 })},
 ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}
}
vm.runInNewContext(fs.readFileSync(new URL('Preview.gs',import.meta.url),'utf8'),mock)
const post=(previewMatches,key='mock')=>mock.doPost({postData:{contents:JSON.stringify({key,previewMatches})}})
const buyer=(id,b='a')=>mock.buyerTest('invite',b.repeat(48),id)
assert.throws(()=>mock.buyerTest('wrong','a'.repeat(48),'TEST01'))
assert.ok(buyer('TEST01').pending)
assert.equal(answers[5],'TEST01')
assert.ok(post([],'bad').error)
const [order]=post([]).orders
assert.equal(order.due,15000)
assert.equal(post([{...order,id:'WRONG1'}]).orders.length,1)
assert.ok(buyer('').pending)
assert.equal(post([order]).orders.length,0)
assert.ok(buyer('').sample)
assert.ok(!buyer('','b').sample)
assert.throws(()=>buyer('TEST01','b'))
assert.equal(post([order]).orders.length,0)
accepting=false
assert.ok(buyer('TEST02','b').pending)
assert.equal(submissions,1)
assert.equal(post([]).orders[0].order,'PREVIEW-private')
assert.equal(post([{order:'PREVIEW-private',id:'TEST02'}]).orders.length,0)
assert.ok(buyer('','b').sample)
console.log('Preview flow passed')

accepting=true
props.readerForm='mockForm'
tab.getRange=(i,j)=>({
 getValues:()=>rows,
 setNumberFormat(){},
 setValues:([values])=>{
  if(i===1)return
  const row=rows[i-2]??=[]
  values.forEach((value,k)=>row[j-1+k]=value)
 },
 setValue:value=>rows[i-2][j-1]=value
})
const request=(volume,body={})=>mock.doPost({postData:{contents:JSON.stringify({action:'volume',browser:'c'.repeat(48),ticket:'invite',volume,...body})}})
const profile={name:'Test Reader',phone:'01700000000',place:'My village'}
assert.ok(request(2,{id:'TEST03'}).error)
assert.ok(request(2,{profile}).registered)
assert.ok(request(2,{id:'TEST03'}).pending)
assert.deepEqual(answers.slice(-6),['Test Reader','01700000000','My village','Volume 2','bKash','TEST03'])
rows[2][1]='FIXED3'
const [corrected]=post([]).orders
assert.equal(corrected.id,'FIXED3')
post([{...corrected,paid:1350000,phone:'01700000001'}])
assert.ok(request(2).pending)
post([{...corrected,paid:1350000,phone:profile.phone}])
assert.ok(request(2).matched)
assert.equal(request(2).balance,1335000)
assert.ok(!request(3).matched)
assert.ok(request(3,{profile}).registered)
assert.equal(request(3).due,0)
assert.equal(request(3,{spend:true}).balance,1320000)
assert.equal(request(3,{spend:true}).balance,1320000)
const other={...profile,phone:'01800000000'}
assert.equal(request(4,{profile:other}).due,15000)
assert.ok(request(4,{id:'FIXED3'}).duplicate)
assert.ok(request(4,{id:'SMALL1'}).pending)
post([{...post([]).orders[0],phone:other.phone,paid:10000}])
assert.equal(request(4).due,5000)
assert.ok(request(4,{id:'SMALL2'}).pending)
post([{...post([]).orders[0],phone:other.phone,paid:5000}])
assert.equal(request(4).balance,0)
assert.ok(request(4).matched)
console.log('PASS free text, Form, manual correction, phone match, volume isolation')
