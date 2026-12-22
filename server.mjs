import http from 'node:http'
import {readFileSync as read,existsSync,writeFileSync,copyFileSync,constants,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {parseEnv,promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const here=fileURLToPath(import.meta.url)
const file=n=>'chapter-'+String(n).padStart(2,'0')+'.md'
const lines=s=>s.split(/\r?\n/).map(x=>x.trim())
export function headingsFor(n,title,part){
 const rows=part.filter(x=>!x.startsWith('---')&&!x.startsWith('|---'))
 const numbered=rows.filter(x=>/^[০-৯]+\.[০-৯]+ /.test(x))
 let topics=[]
 if(!numbered.length){
  if(rows[0]?.startsWith('|'))topics=rows.slice(1).map(x=>x.split('|')[1].trim())
  else if(rows[0]?.startsWith('- '))topics=rows.map(x=>x.replace(/^- /,''))
  else topics=rows.join(' ').replace(/।$/,'').replace(/ ও ([^,]+)$/u,', $1').split(',').map(x=>x.trim()).filter(Boolean)
 }
 const bn=i=>String(i).replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[d])
 return ['# '+title,...numbered.map(x=>'## '+x),...topics.map((x,i)=>'## '+bn(n)+'.'+bn(i+1)+' '+x)]
}
export function issue(body,c){
 const headings=lines(body).filter(x=>x.startsWith('#'))
 const sections=body.split(/^## .+$/m).slice(1)
 if(body.includes('~~~')||body.includes('\x60\x60\x60'))return 'কোড ব্লক পাওয়া গেছে'
 if(headings.length!==c.headings.length)return 'শিরোনাম প্রয়োজন '+c.headings.length+', পাওয়া গেছে '+headings.length
 const bad=headings.findIndex((x,i)=>x!==c.headings[i])
 if(bad>=0)return 'শিরোনাম মেলেনি। প্রত্যাশিত '+c.headings[bad]
 if(sections.length!==headings.length-1)return 'উপশিরোনামের বিন্যাস ভুল'
 const short=sections.findIndex(s=>!/[অ-হ]/.test(s)||s.trim().split(/\s+/).length<45)
 if(short>=0)return 'বাংলা লেখা অসম্পূর্ণ, উপবিভাগ '+(short+1)
 if(!/[।?!’”]$/.test(body.trim()))return 'শেষ বাক্যের সমাপ্তি চিহ্ন নেই'
 return ''
}
export function next(root,wanted,after=0){
 const toc=read(join(root,'table-of-contents.md'),'utf8')
 for(const m of toc.matchAll(/<a id="chapter-(\d+)"><\/a>([\s\S]*?)(?=\[↑|$)/g)){
  const n=Number(m[1]), part=lines(m[2]).filter(Boolean)
  if(n<=after||wanted&&wanted!==n)continue
  const title=part.shift()?.replace(/^### /,'')
  if(!title)throw Error('outline')
  const headings=headingsFor(n,title,part)
  const path=join(root,file(n)), existing=existsSync(path)
  const body=existing?read(path,'utf8').trim():''
  const c={n,title,headings,part,path,existing}
  if(wanted||!body||issue(body,c)){
   let i=n-1
   while(i>0&&!existsSync(join(root,file(i))))i--
   const prior=join(root,file(i))
   const tail=n>1&&existsSync(prior)?read(prior,'utf8').trim().slice(-850):''
   c.previous=tail.length===850?tail.replace(/^[^\n]{0,300}\n+/,''):tail
   return c
  }
 }
 return null
}
export function prompt(c){
 return ['আনন্দকানন গ্রন্থের জন্য মৌলিক সাহিত্যিক বাংলা গদ্যে একটি সম্পূর্ণ অধ্যায় লিখুন। পূর্ববর্তী অংশের স্বর বজায় রাখুন, বাক্য বা ঘটনা পুনরাবৃত্তি করবেন না।',
 'দৈনন্দিন জীবনের নির্দিষ্ট দৃশ্য থেকে ভাবনায় প্রবেশ করুন। উপবিভাগে ১৫০–২২০ শব্দ, বৈচিত্র্যময় সূচনা ও স্বাভাবিক সংযোগ রাখুন। ব্যক্তিগত অনুভব, দর্শন ও পরীক্ষালব্ধ তথ্য আলাদা রাখুন। কাল্পনিক গবেষণা, উদ্ধৃতি, চিকিৎসা নির্দেশ ও নিশ্চিত ফলের দাবি বর্জন করুন।',
 'শুধু Markdown দিন। নিচের প্রতিটি শিরোনাম হুবহু একই ক্রমে লিখুন, প্রতিটির পর পূর্ণাঙ্গ গদ্য দিন। কোনো ভূমিকা, কোড বেড়া বা অতিরিক্ত শিরোনাম নয়।',
 c.headings.join('\n'),...c.part.filter(x=>x.startsWith('|')&&!x.startsWith('|---')),
 'আগের অধ্যায়ের শেষাংশ (শুধু শৈলীর নমুনা)',c.previous].join('\n\n')
}
function provider(root){
 const envPath=join(root,'.env')
 if(!existsSync(envPath))return null
 const url='https://api.vibi.top/v1/responses'
 return async content=>{
  const env=parseEnv(read(envPath,'utf8').replace(/^\uFEFF/,''))
  const key=env.VNAI_KEY, model=env.VIBI_MODEL||'gpt-6.2-sol'
  const effort=env.VIBI_REASONING_EFFORT||'low'
  if(!['low','medium','high'].includes(effort))throw Error()
  if(!key||!['gpt-6.2-sol','gpt-6.3-sol'].includes(model))throw Error()
  const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(300000),
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({model,reasoning:{effort},input:[{role:'user',content}],tools:[],store:false,stream:false,max_output_tokens:24000})})
  if(!r.ok)throw Error()
  const answer=await r.json()
  if(answer.status!=='completed')throw Error()
  const text=answer.output.filter(x=>x.type==='message'&&x.role==='assistant')
    .flatMap(x=>x.content).filter(x=>x.type==='output_text').map(x=>x.text).join('\n')
  if(!text||text.includes(key))throw Error()
  return text

 }
}
export function server(root,generate=provider(root)){
 const marker=join(root,'.author','rebuild.pending'),nonce=randomUUID()
 const state={running:false,stopping:false,count:0,mode:'idle',phase:'প্রস্তুত',current:null,started:null,pending:existsSync(marker),error:false}
 let target=next(root)
 const catalog=JSON.parse(read(join(root,'index.html'),'utf8').match(/^const catalogData=(.+)$/m)[1])
 function progress(){
  return catalog.map(([v,parts])=>[v,parts.map(([n,title])=>{
   const path=join(root,file(n))
   return [n,title,existsSync(path)&&!!read(path,'utf8').trim()&&!(target?.existing&&target.n===n)]
  })])
 }
 let volumes=progress()
 function status(){
  const later=!state.running&&!state.pending&&target&&volumes.flatMap(v=>v[1]).find(([n,,ready])=>!ready&&n>(state.failed||target.n))
  return {...state,volumes,skipTo:later?.[0]||null,next:target?.n??null,title:target?.title||'',blocked:!!target?.existing||!generate}
 }
 async function run(mode,after=0){
  state.failed=null
  Object.assign(state,{mode,count:0,error:false,running:true,stopping:false})
  try{
   do{
    const c=target;state.started=Date.now()
    if(!state.pending){
     if(!c)break
     if(c.existing)throw Error('draft')
     state.current=c.title
     state.phase='লেখা হচ্ছে'
     const body=(await generate(prompt(c))).trim()
     const problem=issue(body,c)
     if(problem){state.detail=problem;throw Error('invalid')}
     if(next(root,null,after)?.n!==c.n)throw Error('draft')
     const temp=join(root,'.author',randomUUID()+'.tmp')
     writeFileSync(temp,body+'\n',{flag:'wx'})
     try{copyFileSync(temp,c.path,constants.COPYFILE_EXCL)}finally{unlinkSync(temp)}
     state.pending=true
     writeFileSync(marker,String(c.n))
    }
    state.phase='বই তৈরি হচ্ছে'
    await promisify(execFile)('python',['-X','utf8','sync-chapters.py','--author'],{cwd:root,windowsHide:true})
    unlinkSync(marker)
    state.pending=false
    state.count++
    target=next(root,null,after);volumes=progress()
   }while(target&&mode==='continuous'&&!state.stopping)
   if(after)target=next(root)
   state.phase=!target?'সব অধ্যায় সম্পূর্ণ':state.stopping?'থেমেছে':after?'কাজ শেষ। বাদ দেওয়া অধ্যায় বাকি আছে।':'কাজ শেষ'
  }catch(e){
   state.error=true
   state.failed=target?.n
   state.phase=state.pending?'লেখা সংরক্ষিত। বই আবার তৈরি করুন।':e.message==='invalid'?state.detail+'। লেখা সংরক্ষিত হয়নি।':e.message==='draft'||e.code==='EEXIST'?'আগের লেখা অক্ষত আছে। ফাইলটি দেখুন।':'লেখা শেষ হয়নি। সংযোগ ও সেটিংস পরীক্ষা করুন।'
   try{target=next(root)}catch{state.phase='সূচি পরীক্ষা করুন।'}
  }finally{
   state.running=false;state.stopping=false;state.current=null;state.started=null
  }
 }
 return http.createServer((req,res)=>{
  const host='127.0.0.1:'+req.socket.localPort
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
  const send=(code,msg='',type='text/plain')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8'});res.end(msg)}
  if(req.headers.host!==host)return send(403)
  try{
   if(req.method==='GET'&&req.url==='/status')return send(200,JSON.stringify(status()),'application/json')
   if(req.method==='GET'&&req.url==='/'){
    if(!state.running){target=next(root);volumes=progress()}
    const panel=read(join(root,'workspace.html'),'utf8').replace('<!--controller-->',()=>`<script>(${client.toString()})("${nonce}")</script>`)
    return send(200,panel,'text/html')
   }
   if(req.method==='GET'&&req.url==='/reader')return send(200,read(join(root,'author-reader.html'),'utf8'),'text/html')
   if(req.method!=='POST'||!['/write','/continuous','/stop','/skip'].includes(req.url))return send(404)
   if(req.headers.origin!=='http://'+host||req.headers['x-author']!==nonce)return send(403)
   if(req.url==='/stop'){
    if(state.running)state.stopping=true
    return send(200)
   }
   if(state.running)return send(409)
   target=next(root)
   const wanted=req.headers['x-chapter']
   if(state.pending?(wanted!=='retry'||req.url!=='/write'):(!target||target.existing||wanted!==String(target.n)||!generate))return send(409)
   if(req.url==='/skip'){
    const after=state.failed||target.n
    const later=next(root,null,after)
    if(!later||later.existing||String(later.n)!==req.headers['x-skip-to'])return send(409)
    target=later
    void run('continuous',after)
   }else void run(req.url==='/continuous'?'continuous':'single')
   send(202)
  }catch{send(500)}
 })
}
function client(nonce){
 const el=id=>document.getElementById(id),one=el('writeNext'),many=el('continuous')
 let s,posting=false,previous=''
 async function refresh(){
  try{
   s=await (await fetch('/status')).json()
      many.classList.toggle('working',s.running);many.setAttribute('aria-busy',String(s.running));el('current').hidden=!s.running
   if(s.running&&s.started){
    const seconds=Math.max(0,Math.floor((Date.now()-s.started)/1000))
    const num=n=>n.toLocaleString('bn-BD',{minimumIntegerDigits:2,useGrouping:false})
    el('elapsed').textContent='চলতি অধ্যায়ে সময় · '+num(Math.floor(seconds/60))+':'+num(seconds%60)+' মিনিট'
   }
   const signature=JSON.stringify([s.next,s.volumes])
   if(previous!==signature){
    previous=signature
    const chapters=s.volumes.flatMap(v=>v[1]),done=chapters.filter(c=>c[2]).length
    const bn=n=>n.toLocaleString('bn-BD')
    el('total').textContent='সম্পন্ন '+bn(done)+' / '+bn(chapters.length)+' অধ্যায়'
    el('percent').textContent=(100*done/chapters.length).toLocaleString('bn-BD',{maximumFractionDigits:1})+'%';el('bar').max=chapters.length;el('bar').value=done
    el('list').replaceChildren()
    for(const [title,parts] of s.volumes){
     const group=document.createElement('details'),label=document.createElement('summary')
     label.textContent=title+' · '+bn(parts.filter(c=>c[2]).length)+'/'+bn(parts.length)
     group.append(label)
     for(const [n,name,ready] of parts){
      const row=document.createElement('article')
      row.textContent=(ready?'✓ ':n===s.next?'→ ':'○ ')+name
      row.className=ready?'done':n===s.next?'active':''
      if(n===s.next)group.open=true
      group.append(row)
     }
     el('list').append(group)
    }
   }
   el('upcoming').textContent=s.current||s.title
   el('skip').hidden=!s.skipTo||s.blocked
   el('skip').disabled=posting||s.running||!s.skipTo
   el('skipInfo').textContent=s.skipTo&&!s.blocked?'শুরু হবে অধ্যায় '+s.skipTo.toLocaleString('bn-BD')+' থেকে। বাদ দেওয়া অধ্যায় পরে লেখা যাবে।':''
   el('result').textContent=[s.mode==='continuous'?'ধারাবাহিক':s.mode==='single'?'একটি অধ্যায়':'',s.phase,s.stopping?'চলতি অধ্যায়ের পর থামবে':'','এই দফায় সম্পন্ন '+s.count.toLocaleString('bn-BD'),s.blocked&&!s.pending?'বিদ্যমান খসড়া বা লেখার সেটিংস দেখুন।':''].filter(Boolean).join(' · ')
   one.textContent=s.pending&&!s.running?'বই আবার তৈরি করুন':'পরের অধ্যায় লিখুন'
   one.disabled=posting||s.running||(!s.pending&&(s.blocked||!s.next))
   many.textContent=s.running?(s.stopping?'থামছে…':s.mode==='single'?'লেখা হচ্ছে…':'থামান'):s.pending?'বই আবার তৈরি করুন':'ধারাবাহিক লেখা শুরু করুন'
   many.disabled=posting||(s.running?s.stopping||s.mode==='single':one.disabled)
  }catch{one.disabled=many.disabled=true;el('result').textContent='সংযোগ বিচ্ছিন্ন। কাজ চলতে পারে।'}
 }
 async function act(path){
  if(posting)return
  posting=true;one.disabled=many.disabled=el('skip').disabled=true
  try{await fetch(path,{method:'POST',headers:{'X-Author':nonce,'X-Chapter':s.pending?'retry':String(s.next),'X-Skip-To':String(s.skipTo)}})}
  catch{el('result').textContent='সংযোগ পরীক্ষা করুন।'}
  finally{posting=false;await refresh()}
 }
 one.onclick=()=>act('/write')
 el('skip').onclick=()=>act('/skip')
 many.onclick=()=>act(s.running?'/stop':s.pending?'/write':'/continuous')
 refresh();setInterval(refresh,1600)
}

async function launch(){
 const port=Number(process.env.AUTHOR_PORT||4173)
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid AUTHOR_PORT')
 const root=fileURLToPath(new URL('.',import.meta.url))
 const url='http://127.0.0.1:'+port+'/'
 const open=process.argv.includes('--open')||process.env.OPEN_AUTHOR==='1'
 const ready=async()=>{
  try{
   const get=path=>fetch(url+path,{redirect:'error',signal:AbortSignal.timeout(2000)})
   const status=await (await get('status')).json()
   if(typeof status.running!=='boolean'||!Array.isArray(status.volumes))return false
   const page=await (await get('')).text()
   return page.includes('id="continuous"')&&page.includes('id="writeNext"')
  }catch{return false}
 }
 let started=false
 if(!await ready()){
  const app=server(root)
  try{
   await new Promise((ok,fail)=>app.once('error',fail).listen(port,'127.0.0.1',ok))
   started=true
   const staged=join(root,'.author','workspace-next.html')
   if(existsSync(staged)){copyFileSync(staged,join(root,'workspace.html'));unlinkSync(staged)}
  }catch(e){
   if(e.code!=='EADDRINUSE'){app.close();throw e}
  }
  let verified=false
  for(let i=0;i<5&&!verified;i++){
   if(i)await new Promise(r=>setTimeout(r,300))
   verified=await ready()
  }
  if(!verified){
   if(started)app.close()
   throw Error('Cannot verify the author workspace at '+url+' Check the port and workspace files.')
  }
 }
 console.log(started?'Keep this window open.':'Workspace already running.',url)
 if(open){
  try{
   await promisify(execFile)('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true})
  }catch{
   console.error('Could not launch the default browser. Open '+url)
   process.exitCode=1
  }
 }
}
if(process.argv[1]&&resolve(process.argv[1])===here){
 launch().catch(e=>{console.error(e.message);process.exitCode=1})
}






