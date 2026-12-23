import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {chapterPayment} from './payment/chapter-test.mjs'

const port=Number(process.env.PORT)||4174
const host=process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1')
// Render sets RENDER=true: accept the public onrender.com / custom-domain Host header there.
// Locally (no RENDER) only 127.0.0.1:<port> is accepted, exactly as before.
const hosted=process.env.RENDER==='true'
const pages=new Map([
 ['/campaign.html', 'campaign.html'],
 ['/campaign/index.html', 'campaign/index.html'],
 ['/usdt-qr.png', 'usdt-qr.png']
])

const url=`http://${host==='0.0.0.0'?'127.0.0.1':host}:${port}/`
function ready(){
 console.log(hosted?`Listening on ${host}:${port}`:url)
 if(process.argv.includes('--open'))execFile('explorer.exe',[url])
}

createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(req.headers.host!=='127.0.0.1:'+port && !(hosted&&req.headers.host))return res.writeHead(403).end()
 const path=req.url.split('?')[0]
 if(['/', '/index.html','/setup','/check','/resume'].includes(path)){
  req.url=path==='/index.html'?'/':path
  return chapterPayment(req,res)
 }
 const file=pages.get(path)
 if(!file)return res.writeHead(404).end()
 if(!['GET','HEAD'].includes(req.method))return res.writeHead(405,{Allow:'GET, HEAD'}).end()
 try{
  const data=await readFile(new URL(file,import.meta.url))
  res.setHeader('Content-Type',file.endsWith('.png')?'image/png':'text/html; charset=utf-8')
  res.end(data)
 }catch{
  res.writeHead(500).end()
 }
}).once('error',async error=>{
 if(error.code!=='EADDRINUSE')throw error
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(5000)})
 if(!response.ok || !(await response.text()).includes('function unlock(event)'))throw error
 ready()
}).listen(port,host,ready)
