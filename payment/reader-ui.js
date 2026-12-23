function paymentUI(volume){
 const form=document.querySelector('#receipt')
 if(!form)return
 const el=s=>form.querySelector(s)
 const dialog=el('dialog'),start=el('.start'),checkout=el('.checkout'),notice=el('.notice')
 const field=el('#trx'),status=el('#receiptState')
 form.querySelectorAll('.volume').forEach(t=>t.textContent=volume.title)
 const key='anandaKanan.lastTrxId.'+volume.id
 try{
  const saved=localStorage.getItem(key)||(volume.id===1&&localStorage.getItem('anandaKanan.lastTrxId'))
  if(saved&&/^[A-Z0-9]{1,32}$/.test(saved))field.value=saved
 }catch{}
 function remember(){
  try{
   if(volume.id===1)localStorage.removeItem('anandaKanan.lastTrxId')
   const id=field.value.trim().toUpperCase()
   if(/^[A-Z0-9]{1,32}$/.test(id))localStorage.setItem(key,id)
   else localStorage.removeItem(key)
  }catch{}
 }
 field.oninput=remember
 const profileKey='anandaKanan.readerProfile'
 function rememberProfile(profile){
  try{localStorage.setItem(profileKey,JSON.stringify(profile))}catch{}
 }
 function restoreProfile(){
  try{
   const saved=JSON.parse(localStorage.getItem(profileKey)||'null')
   if(!saved||typeof saved!=='object')return
   for(const [name,value] of [['readerName',saved.name],['phone',saved.phone],['place',saved.place]]){
    const input=form.elements[name]
    if(input&&!input.value&&typeof value==='string'&&value)input.value=value
   }
  }catch{}
 }
 restoreProfile()
 const openDialog=dialog.showModal.bind(dialog)
 dialog.showModal=()=>{restoreProfile();openDialog()}
 start.onclick=()=>dialog.showModal()
 el('.close').onclick=()=>dialog.close()
 let busy=false,useCredit=false
 const money=n=>'৳'+(n/100).toLocaleString('bn-BD')
 async function send(payload){
  if(busy||!form.isConnected)return
  busy=true
  const output=dialog.open?el('dialog output'):checkout.hidden?notice:status
  output.textContent='যাচাই চলছে…'
  const button=dialog.open?el('dialog .primary'):checkout.hidden?start:el('.checkout button')
  button.disabled=true
  try{
   const response=await fetch(payload?'/check':'/resume',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({volume:volume.id,...payload})})
   const result=await response.json()
   if(!form.isConnected)return
   output.textContent=''
   if(result.error){output.textContent=result.error;return}
   const welcome=result.linked===true?'স্বাগতম! আপনার আগের ব্যালেন্স এই ব্রাউজারে যুক্ত হয়েছে। ':''
   if(result.chapters){
    for(const c of volume.parts)if(result.chapters[c.id])c.md=result.chapters[c.id]
    field.value='';remember()
    if(book===volume&&volume.parts[page-3]?.md){
     show(page)
     if(Number.isInteger(result.balance)||welcome){
      const note=document.createElement('p')
      note.textContent=welcome+'খণ্ডটি খোলা হয়েছে। অবশিষ্ট ব্যালেন্স '+money(result.balance)
      document.querySelector('article.prose')?.before(note)
     }
    }
   }else if(result.pending){
    dialog.close();checkout.hidden=start.hidden=true
    notice.textContent='রসিদ যাচাই হচ্ছে। পেমেন্ট মিললে এই খণ্ডটি নিজে থেকেই খুলবে। আবার টাকা পাঠাবেন না।'
    setTimeout(()=>send(null),10000)
   }else if(result.registered){
    dialog.close();start.hidden=true;checkout.hidden=false
    const ready=Number.isInteger(result.balance)&&Number.isInteger(result.due)
    useCredit=ready&&result.due===0
    el('.paymentInstructions').hidden=useCredit||!ready
    el('.transfer').hidden=useCredit
    el('.credit').textContent=welcome+(ready?'ব্যালেন্স '+money(result.balance)+' · আর দিতে হবে '+money(result.due):'ব্যালেন্স যাচাই করা যাচ্ছে না। টাকা পাঠাবেন না।')
    el('.checkout button').textContent=useCredit?'ব্যালেন্স থেকে ১৫০ টাকা দিয়ে খণ্ড খুলুন →':'যাচাই করে খণ্ড খুলুন →'
    if(ready)el('.due').textContent=money(result.due)
    if(payload&&ready&&!useCredit)field.focus()
   }else if(!dialog.open)dialog.showModal()
  }catch{output.textContent='সংযোগ পাওয়া যায়নি। আবার চেষ্টা করুন।'}
  finally{busy=false;button.disabled=false}
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(dialog.open){
   for(const input of dialog.querySelectorAll('input,select'))if(!input.reportValidity())return
   const name=form.elements.readerName.value.trim()
   const phone=form.elements.phone.value.replace(/[০-৯]/g,x=>x.charCodeAt(0)-2534).replace(/[\s-]/g,'').replace(/^\+?88/,'')
   const place=form.elements.place.value.trim()
   if(!place||/^[=+@-]/.test(place)||!name||/^[=+@-]/.test(name)||!/^01[3-9]\d{8}$/.test(phone)){
    el('dialog output').textContent='নাম, এলাকা ও ১১ সংখ্যার মোবাইল নম্বর যাচাই করুন।';return
   }
   rememberProfile({name,phone,place})
   send({profile:{name,phone,place}})
  }else if(!checkout.hidden){
   if(useCredit)return send({spend:true})
   if(el('.transfer').hidden)return
   const id=field.value.trim().toUpperCase()
   if(!/^[A-Z0-9]{5,32}$/.test(id)){status.textContent='সঠিক TrxID লিখুন।';return}
   send({id})
  }
 }
 send(null)
}
