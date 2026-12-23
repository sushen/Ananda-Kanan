import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const read=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8')
const nodes={}
const document={getElementById:id=>nodes[id]??={children:[],add(){},selectedIndex:1}}
vm.runInNewContext(read('index.html').split('<script>')[1].split('</script>')[0],{document,location:{protocol:'file:'},Option:class{}})
assert.equal(nodes.total.textContent,'৫')
assert.equal(nodes.add.disabled,true)
nodes.clear.onclick()
assert.equal(nodes.total.textContent,'০')
nodes.add.onclick()
assert.equal(nodes.total.textContent,'১')
assert.equal(nodes.reach.textContent,'১')
const tab={getFormUrl:()=>true,getLastColumn:()=>4,getLastRow:()=>4,
 getRange(row,col,height,width){
 if(row===1)return {getValues:()=>[['Time','Name','Phone','বিভাগ · Division']]}
 assert.deepEqual([col,height,width],[4,3,1])
 return {getValues:()=>[['Dhaka'],['Sylhet'],['Dhaka']]}
 }}
const result=vm.runInNewContext(read('../payment/Code.gs')+'\nregistrations()',{
 PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})},
 FormApp:{openById:()=>({getPublishedUrl:()=>'form'})},
 SpreadsheetApp:{openById:()=>({getSheets:()=>[tab]})}
})
assert.deepEqual(JSON.parse(JSON.stringify(result)),{counts:[0,0,0,1,2,0,0,0],url:'form'})
console.log('Preview and Sheet mock passed')
