
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

function input(value=''){return {value,reportValidity:()=>true}}
function setup(storage,{blocked=false}={}){
 const fields={readerName:input(),phone:input(),place:input(),trx:input()}
 const nodes={dialog:{open:false,showModal(){this.open=true},close(){this.open=false},querySelectorAll:()=>Object.values(fields)},'.start':{},'.checkout':{hidden:true},'.notice':{},'#trx':fields.trx,'#receiptState':{},'.close':{},'dialog output':{}}
 const form={elements:fields,isConnected:true,querySelector:s=>nodes[s],querySelectorAll:()=>[]}
 const localStorage={
  getItem(k){if(blocked)throw Error('blocked');return k in storage?storage[k]:null},
  setItem(k,v){if(blocked)throw Error('blocked');storage[k]=String(v)},
  removeItem(k){if(blocked)throw Error('blocked');delete storage[k]}
 }
 const ctx={document:{querySelector:s=>s==='#receipt'?form:null},localStorage,fetch:async()=>({json:async()=>({})}),setTimeout(){},console}
 vm.createContext(ctx)
 vm.runInContext(readFileSync(new URL('reader-ui.js',import.meta.url),'utf8')+'\npaymentUI({id:2,title:'+JSON.stringify('Volume 2')+',parts:[]})',ctx)
 return {fields,nodes,form}
}
const tick=()=>new Promise(r=>setTimeout(r,20))

// Submit a valid profile: it is saved to localStorage.
const storage={}
let ui=setup(storage)
ui.nodes.dialog.open=true
ui.fields.readerName.value=' Ami '
ui.fields.phone.value='\u09E6\u09E7\u09EF\u09E7\u09E8\u09E8\u09EE\u09ED\u09EB\u09EB\u09E9'
ui.fields.place.value='Cox Bazar'
ui.form.onsubmit({preventDefault(){}})
await tick()
assert.deepEqual(JSON.parse(storage['anandaKanan.readerProfile']),{name:'Ami',phone:'01912287553',place:'Cox Bazar'})

// An invalid profile is not saved.
const before=storage['anandaKanan.readerProfile']
ui=setup(storage)
ui.fields.readerName.value='Bad';ui.fields.phone.value='12345';ui.fields.place.value='X'
ui.form.onsubmit({preventDefault(){}})
assert.equal(storage['anandaKanan.readerProfile'],before)

// A fresh page load pre-fills the saved values, and opening the modal again keeps them filled.
ui=setup(storage)
assert.equal(ui.fields.readerName.value,'Ami')
assert.equal(ui.fields.phone.value,'01912287553')
assert.equal(ui.fields.place.value,'Cox Bazar')
ui.fields.readerName.value=''
ui.nodes['.start'].onclick()
assert.equal(ui.nodes.dialog.open,true)
assert.equal(ui.fields.readerName.value,'Ami')

// Values the reader is typing are not overwritten.
ui.fields.readerName.value='Other'
ui.nodes.dialog.showModal()
assert.equal(ui.fields.readerName.value,'Other')

// Blocked storage never breaks the form.
ui=setup({}, {blocked:true})
ui.fields.readerName.value='Ami';ui.fields.phone.value='01912287553';ui.fields.place.value='Cox Bazar'
ui.form.onsubmit({preventDefault(){}})
await tick()
ui.nodes.dialog.showModal()
assert.equal(ui.fields.readerName.value,'Ami')
console.log('PASS saved reader profile prefill')
