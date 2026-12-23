const divisions = ['Rangpur','Rajshahi','Mymensingh','Sylhet','Dhaka','Khulna','Barishal','Chattogram']

function setup_() {
  const props = PropertiesService.getScriptProperties()
  if (props.getProperty('form')) return
  const prices = JSON.parse(props.getProperty('prices') || '{}')
  if (!Object.keys(prices).length || Object.values(prices).some(n=>!Number.isSafeInteger(n)||n<=0||n>2147483647))
    throw Error('Configure prices in poisha before setup')
  const sheet = SpreadsheetApp.create('Ananda Kanan — Private payment submissions')
  const form = FormApp.create('আনন্দকানন · Payment submission')
  props.setProperties({form:form.getId(),sheet:sheet.getId()})
  form.setDescription('Your name and phone stay with the organizer. Only registration totals by division appear on the map. Submit once per payment. This form does not verify purchases.')
  form.addTextItem().setTitle('নাম · Name').setRequired(true)
  form.addTextItem().setTitle('মোবাইল · Phone').setRequired(true)
  form.addListItem().setTitle('বিভাগ · Division').setChoiceValues(divisions).setRequired(true)
  form.addListItem().setTitle('Volume').setChoiceValues(Object.keys(prices)).setRequired(true)
  form.addListItem().setTitle('Provider').setChoiceValues(['bKash','Nagad']).setRequired(true)
  form.addTextItem().setTitle('Transaction ID').setValidation(FormApp.createTextValidation()
    .requireTextMatchesPattern('^[A-Za-z0-9]{5,32}$').build()).setRequired(true)
  sheet.insertSheet('Payments').appendRow(['Order','Provider','Transaction','Due (poisha)','Status','SMS amount (poisha)','Time','Reason','Volume'])
  props.setProperty('receiver',Utilities.getUuid()+Utilities.getUuid())
  form.setDestination(FormApp.DestinationType.SPREADSHEET,sheet.getId())
  console.log(form.getEditUrl(),sheet.getUrl())
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index').setTitle('আনন্দকানন · Reader map')
}

function registrations() {
  const props = PropertiesService.getScriptProperties()
  const form = FormApp.openById(props.getProperty('form'))
  const tab = SpreadsheetApp.openById(props.getProperty('sheet')).getSheets().find(s=>s.getFormUrl())
  const column = tab.getRange(1,1,1,tab.getLastColumn()).getValues()[0].indexOf('বিভাগ · Division')+1
  if (!column) throw Error('Missing division column')
  const counts = divisions.map(()=>0)
  if (tab.getLastRow()>1) {
    for (const [value] of tab.getRange(2,column,tab.getLastRow()-1,1).getValues()) {
      const i = divisions.indexOf(value)
      if (i>=0) counts[i]++
    }
  }
  return {counts,url:form.getPublishedUrl()}
}



function doPost(e) {
  const json = data=>ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
  const props = PropertiesService.getScriptProperties()
  const req = JSON.parse(e.postData.contents)
  if (!req.key || req.key!==props.getProperty('receiver')) return json({error:'Unauthorized'})
  const lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    const log = SpreadsheetApp.openById(props.getProperty('sheet')).getSheetByName('Payments')
    const latest = new Map(log.getDataRange().getValues().slice(1).map(row=>[row[0],row]))
    const prices = JSON.parse(props.getProperty('prices'))
    for (const response of FormApp.openById(props.getProperty('form')).getResponses()) {
      const order = 'O-'+response.getId()
      if (latest.has(order)) continue
      const answers = Object.fromEntries(response.getItemResponses().map(item=>[item.getItem().getTitle(),item.getResponse()]))
      const volume = answers.Volume, id = answers['Transaction ID'].trim().toUpperCase()
      const due = prices[volume]
      if (!Number.isSafeInteger(due)||due<=0||!/^[A-Z0-9]{5,32}$/.test(id)) continue
      const row = [order,answers.Provider,id,due,'Pending','',new Date(),'',volume]
      log.appendRow(row)
      latest.set(order,row)
    }
    return json(processOrders_(latest,req,row=>log.appendRow(row)))
  } finally {
    try { SpreadsheetApp.flush() } finally { lock.releaseLock() }
  }
}

function processOrders_(latest,req,append) {
  const used = new Set()
  for (const [,p,id,,status] of latest.values())
    if (status==='Manually Verified') used.add(p+':'+id)
  if (req.order) {
    const row = latest.get(req.order)
    const id = String(req.id).trim().toUpperCase()
    const reason = String(req.reason||'').trim()
    if (!row||row[4]!=='Pending'||row[2]!==req.old||!/^[A-Z0-9]{5,32}$/.test(id)||
        (reason && (row[2]!==id||used.has(row[1]+':'+id)))) return {error:'Refresh order'}
    const amount = reason && Number.isSafeInteger(req.amount) && req.amount>=0 ? req.amount : ''
    const update = [row[0],row[1],id,row[3],reason?'Manually Verified':'Pending',amount,new Date(),
      reason?'Manual: '+reason.slice(0,500):'Corrected from '+row[2],row[8]]
    append(update)
    latest.set(row[0],update)
    if (reason) used.add(row[1]+':'+id)
  }
  const orders = []
  for (const [order,provider,id,due,status] of latest.values())
    if (status==='Pending') orders.push({order,provider,id,due,volume:latest.get(order)[8],used:used.has(provider+':'+id)})
  return {orders}
}

