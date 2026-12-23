import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const processOrders=vm.runInNewContext(fs.readFileSync(new URL('Code.gs',import.meta.url),'utf8')+'\nprocessOrders_')
const db=new Map(['a','b','c'].map(k=>[k,[k,k==='c'?'Nagad':'bKash','ABCDE',10000,'Pending']]))
const log=[]
const run=req=>processOrders(db,req,row=>log.push(row))
const action={order:'a',id:'ABCDE',old:'ABCDE',reason:'account checked',amount:10000}
const pending=run(action).orders
assert.equal(pending.length,2)
assert.equal(pending[0].used,true)
assert.equal(pending[1].used,false)
assert.ok(run(action).error)
assert.ok(run({...action,order:'b'}).error)
assert.equal(run({...action,order:'b',reason:'',id:'ABCDEF'}).orders[0].used,false)
assert.equal(log.length,2)
console.log('Ledger checks passed')
