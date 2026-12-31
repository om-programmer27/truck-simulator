// Use a local Vite server and a fake project so checks cannot post public notes.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
async function check(global){
  const vars={VITE_SUPABASE_URL:global?'https://test.invalid':'',VITE_SUPABASE_ANON_KEY:global?'test-key':''}
  const server=await createServer({server:{host:'127.0.0.1',port:0},define:{
    'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(vars.VITE_SUPABASE_URL),
    'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify(vars.VITE_SUPABASE_ANON_KEY)
  }})
  await server.listen()
  const page=await browser.newPage()
  try{
    page.setDefaultTimeout(15000)
    const rows=[{id:1,driver_name:'Test driver',note:'Arrived',created_at:new Date(Date.now()-7200000).toISOString()}]
    let announce
    await page.route('https://**/*',route=>{
      const req=route.request()
      assert.equal(new URL(req.url()).hostname,'test.invalid')
      if(req.url().includes('/analytics_events'))return route.fulfill({status:201})
      assert.equal(new URL(req.url()).searchParams.get('select'),'id,driver_name,note,created_at,admin_reply,replied_at')
      const insert=req.method()==='POST'
      if(insert)rows.unshift({...req.postDataJSON(),id:2,created_at:new Date().toISOString()})
      return route.fulfill({json:insert?rows[0]:rows,headers:{'Access-Control-Allow-Origin':'*'}})
    })
    await page.routeWebSocket('wss://test.invalid/**',ws=>ws.onMessage(data=>{
      // Phoenix v2 messages carry join ref, ref, topic, event and payload.
      const [join,ref,topic,event,payload]=JSON.parse(data)
      if(event!=='phx_join')return
      const binding=payload.config.postgres_changes[0]
      ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:[{...binding,id:10}]}}]))
      announce=(type='INSERT')=>ws.send(JSON.stringify([null,null,topic,'postgres_changes',{ids:[10],data:{
        type,schema:'public',table:'comments',record:rows[0],columns:[],errors:null
      }}]))
    }))
    await page.goto(server.resolvedUrls.local[0]+'#log')
    const submit=page.getByRole('button',{name:'Post Comment'})
    const note=page.locator('textarea')
    const feed=page.locator('#feed')
    await page.waitForFunction(()=>!document.querySelector('form button').disabled)
    assert.match(await page.locator('#log-status').innerText(),global?/Global driver log/:/Local driver log/)
    if(global)assert.equal(await page.locator('time').innerText(),'2h ago')
    await note.fill('a'.repeat(550))
    assert.equal((await note.inputValue()).length,500)
    await note.fill('<b>Excellent</b> route')
    await submit.click()
    await feed.getByText('Anonymous driver').waitFor()
    assert.equal(await feed.locator('b').count(),0)
    assert.equal(await feed.locator('p').first().textContent(),'<b>Excellent</b> route')
    await note.fill('Another note')
    await submit.click()
    assert.match(await page.locator('#feedback').innerText(),/wait/)
    if(global){
      assert.equal(rows.length,2)
      assert(announce)
      await page.waitForTimeout(500)
      rows.unshift({id:3,driver_name:'Remote driver',note:'Hello',created_at:new Date().toISOString()})
      announce()
      await feed.getByText('Remote driver').waitFor()
      assert.equal(await feed.locator('strong').first().textContent(),'Remote driver')
      rows[0].admin_reply='<b>Thanks!</b>'
      rows[0].replied_at=new Date(Date.now()-120000).toISOString()
      announce('UPDATE')
      const reply=feed.locator('li').first().locator('.developer-reply')
      await reply.waitFor()
      assert.equal(await reply.locator('strong').innerText(),'Developer · Om')
      assert.equal(await reply.locator('time').innerText(),'2m ago')
      assert.equal(await reply.locator('p').innerText(),rows[0].admin_reply)
      assert.equal(await feed.locator('b').count(),0)
      assert.equal(await feed.locator('.developer-reply').count(),1)
    }else{
      await page.reload()
      await feed.getByText('Anonymous driver').waitFor()
    }
    console.log(global?'Simulated Supabase inserts and Realtime passed':'Local notes persisted across reload')
  }finally{await page.close();await server.close()}
}
try{await check(false);await check(true)}finally{await browser.close()}
