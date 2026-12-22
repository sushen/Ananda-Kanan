import {next,prompt} from './server.mjs'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('.',import.meta.url))
const [arg='next',section]=process.argv.slice(2)
const areas={
 reader:['index.html',/^function (render|show|markdown|catalog)\(/],
 payment:['index.html',/^function accessForm|^async function unlock|if\(info.written && lang/],
 writer:['server.mjs',/^export function (prompt|next|server|issue)|^function provider|async function run/],
 build:['sync-chapters.py',/^def |^if "--author"/],
 workspace:['workspace.html',/<nav |id="continuous"|function failureMonitor/],
 optional:['AUTHOR-SERVER.md',/^#|^The server calls/]
}
if(Object.hasOwn(areas,arg)){
 const [file,pattern]=areas[arg]
 readFileSync(new URL(file,import.meta.url),'utf8').split(/\r?\n/).forEach((line,i)=>{
  if(line.length<600&&pattern.test(line))console.log(file+':'+(i+1),line.trim().slice(0,80))
 })
}else{
 if(arg!=='next'&&!/^[1-9]\d*$/.test(arg))throw Error('Unknown area or chapter')
 const c=next(root,arg==='next'?undefined:Number(arg))
 if(!c){console.log('No matching chapter');process.exit()}
 console.log(c.path,c.existing?'saved':'unwritten')
 if(section){
  const i=Number(section)
  if(!c.headings[i]||!Number.isInteger(i)||i<1)throw Error('Unknown section')
  console.log(c.headings[i])
  const body=c.existing&&readFileSync(c.path,'utf8').split(/^## /m)[i]
  if(body)console.log(body.slice(body.indexOf('\n')).trim())
 }else{
  console.log(c.headings.join('\n'))
  console.log('Prompt characters',prompt(c).length,'prior context',c.previous.length)
 }
}
