// GB5: book-like reader flow — Cover -> গ্রন্থপরিচয় -> আনন্দকাননের মূল দর্শন -> খণ্ডসমূহ (book covers)
// -> volume introduction -> payment -> book reading page. Runs the page script in a tiny DOM mock.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replaceAll('\r','')
const index=read('../index.html')

// The payment server (chapter-test.mjs) builds the live reader from index.html with these anchors.
const server=read('chapter-test.mjs')
assert.ok(server.includes("reader.indexOf('function show(n)')"))
const from=index.indexOf('if(info.written){',index.indexOf('function show(n)'))
assert.ok(from>0&&index.indexOf('const list=',from)>from,'receipt insertion anchors intact')
assert.ok(index.includes('render(html,labels[n]||c.title,true)'),'paymentUI hook anchor intact')
assert.ok(index.includes('show(0)\nlocalize()'),'reader-ui.js injection anchor intact')

function served(){
 const receipt=JSON.stringify(read('receipt.html'))
 return index.slice(0,from)+'if(info.written)html='+receipt+';\n'+index.slice(index.indexOf('const list=',from))
  .replace('render(html,labels[n]||c.title,true)',m=>m+';paymentUI(book)')
  .replace('show(0)\nlocalize()',()=>read('reader-ui.js')+'\nshow(3)\nlocalize()')
}

// Minimal DOM: enough for render/show/catalog and the trail markup.
function element(id=''){
 const el={id,innerHTML:'',textContent:'',hidden:false,open:false,disabled:false,dataset:{},style:{},children:[],onclick:null,
  parentElement:{style:{},closest:()=>null},classList:{toggle(){}},attrs:{},
  setAttribute(k,v){this.attrs[k]=v},querySelector(){return element()},querySelectorAll(){return []},
  insertAdjacentHTML(pos,html){this.innerHTML=html+this.innerHTML},append(){},closest(){return null}}
 return el
}
function load(html){
 const ids={}
 for(const id of ['hero','rail','volumes','paper','statusLine','prev','next','byline','theme'])ids[id]=element(id)
 ids.byline.innerHTML='লেখক: সুশেন বিশ্বাস (সু)'
 const body=element('body')
 const document={body,documentElement:{lang:'bn',dir:'ltr'},title:'',
  getElementById:id=>ids[id]||null,querySelector:s=>s==='.outline'?element():null,querySelectorAll:()=>[],
  createElement:()=>element(),createTreeWalker:()=>({nextNode:()=>false,currentNode:null})}
 const storage={}
 const ctx={document,location:{hostname:'localhost',hash:'',search:'',reload(){}},innerWidth:1280,scrollTo(){},print(){},
  localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>{storage[k]=String(v)},removeItem:k=>{delete storage[k]}},
  fetch:async()=>({json:async()=>({})}),setTimeout(){},MutationObserver:class{observe(){}},NodeFilter:{SHOW_TEXT:4},console,crypto:globalThis.crypto}
 ctx.window=ctx
 vm.createContext(ctx)
 for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(code,ctx)
 const run=code=>vm.runInContext(code,ctx)
 return {ids,run,paper:()=>ids.paper.innerHTML,page:()=>body.dataset.page}
}

for(const [name,html,bootCover] of [['served payment reader',served(),true],['author-reader.html',read('../author-reader.html'),true]]){
 const ui=load(html)
 assert.equal(ui.ids.hero.hidden,false,name+': opens on the cover')
 assert.equal(ui.page(),'0',name+': cover page')
 ui.run('show(1)')
 assert.equal(ui.page(),'1')
 assert.ok(ui.paper().includes('গ্রন্থপরিচয়')&&ui.paper().includes('class="leaf"'),name+': গ্রন্থপরিচয় page')
 assert.ok(!ui.paper().includes('শরীর আমাদের অস্তিত্বের প্রথম উদ্যান'),name+': philosophy is not inside গ্রন্থপরিচয়')
 assert.ok(ui.paper().includes('philosophy()'),name+': গ্রন্থপরিচয় links to the philosophy page')
 ui.ids.next.onclick()
 assert.equal(ui.page(),'-1',name+': next from গ্রন্থপরিচয় opens the philosophy page')
 assert.ok(ui.paper().includes('আনন্দকাননের মূল দর্শন')&&ui.paper().includes('শরীর আমাদের অস্তিত্বের প্রথম উদ্যান'),name+': philosophy page')
 assert.equal((ui.paper().match(/class="trail"/g)||[]).length,1,name+': one breadcrumb trail')
 ui.ids.next.onclick()
 assert.equal(ui.page(),'-2',name+': next opens the volume shelf')
 assert.equal((ui.paper().match(/class="volume-book"/g)||[]).length,20,name+': 20 volume covers')
 assert.equal((ui.paper().match(/class="book3d"/g)||[]).length,20,name+': each volume is a 3D book')
 assert.equal(new Set([...ui.paper().matchAll(/id="cv(\d+)g"/g)].map(m=>m[1])).size,20,name+': distinct cover artwork per volume')
 ui.run('openVolume(1)')
 assert.equal(ui.page(),'2',name+': cover click opens the volume introduction')
 assert.ok(ui.paper().includes('class="intro"')&&ui.paper().includes('দ্বিতীয় খণ্ড — শরীর'),name+': volume introduction')
 assert.ok(ui.paper().includes('মানবদেহের বিজ্ঞান, অনুভূতি ও আত্মসচেতনতা'),name+': introduction uses the volume subtitle from the contents')
 assert.ok(ui.paper().includes('অধ্যায় ৬ — নিজের শরীর সম্পর্কে সচেতনতা'),name+': introduction lists real chapter titles')
 const cta=ui.paper().match(/class="intro-cta"><button class="primary" onclick="show\((\d+)\)">([^<]+)</)
 assert.ok(cta,name+': introduction has a CTA')
 if(name.startsWith('served')){
  assert.equal(cta[2],'পেমেন্ট করে খণ্ড খুলুন →',name+': locked volume CTA goes to payment')
  ui.run('show('+cta[1]+')')
  assert.ok(ui.paper().match(/id=.receipt./),name+': payment page shows the bKash receipt form')
  assert.ok(ui.paper().match(/start/),name+': payment hooks intact')
  assert.ok(!ui.paper().includes('<article class="prose"'),name+': locked volume does not show the book text')
  ui.run('show(2)')
  ui.run("book.parts.forEach(p=>p.md='# '+p.title)")
  ui.run('show(2)')
  assert.ok(ui.paper().includes('>খণ্ডটি পড়ুন →<'),name+': unlocked volume CTA reads the book')
  ui.run('show('+cta[1]+')')
  assert.ok(ui.paper().includes('<article class="prose"')&&!ui.paper().match(/id=.receipt./),name+': unlocked volume opens the reading page')
 }else{
  assert.equal(cta[2],'খণ্ডটি পড়ুন →',name+': author copy is unlocked')
  ui.run('show('+cta[1]+')')
  assert.ok(ui.paper().includes('<article class="prose"'),name+': reading page opens')
 }
 ui.ids.prev.onclick()
 assert.equal(ui.page(),'2',name+': previous from the first chapter returns to the volume introduction')
 ui.run('catalog()')
 assert.equal(ui.page(),'-2')
 ui.ids.prev.onclick()
 assert.equal(ui.page(),'-1',name+': previous from shelf returns to philosophy')
 console.log('PASS book flow:',name)
}
