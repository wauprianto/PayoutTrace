from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 options={'args':['--disable-gpu']}
 if os.getenv('CHROMIUM_PATH'):options['executable_path']=os.getenv('CHROMIUM_PATH')
 b=pw.chromium.launch(**options)
 p=b.new_page(reduced_motion='reduce',viewport={'width':1440,'height':1000})
 p.context.set_offline(True);req=[];err=[]
 p.on('request',lambda r:req.append(r.url) if r.url.startswith(('http:','https:')) else None);p.on('pageerror',lambda e:err.append(str(e)))
 p.goto((root/'dist/PayoutTrace.html').as_uri())
 for w in (320,375,390,768,1024,1440):
  p.set_viewport_size({'width':w,'height':1000})
  p.evaluate('scrollTo(0,0)')
  before=p.evaluate('''()=>{
  const nodes=['#studio-summary','.studio-flow','#reconciliation-ledger','#receipt-preview','nav'].map(s=>document.querySelector(s));
  window.__nodes=nodes;return {html:document.querySelector('#app').innerHTML,bounds:nodes.map(n=>[n.offsetWidth,n.offsetHeight,n.getBoundingClientRect().x,n.getBoundingClientRect().y])};}''')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),('light',w)
  p.locator('[data-act=theme]').click()
  after=p.evaluate('''()=>({html:document.querySelector('#app').innerHTML,bounds:window.__nodes.map(n=>[n.offsetWidth,n.offsetHeight,n.getBoundingClientRect().x,n.getBoundingClientRect().y])})''')
  assert before==after,(w,before['bounds'],after['bounds'])
  assert p.evaluate('window.__nodes.every(n=>n.isConnected)&&document.documentElement.scrollWidth<=innerWidth'),('dark',w)
  assert p.locator('#studio-summary .studio-kpi').count()==3
  assert p.locator('#receipt-preview').is_visible()
  if w<1080:
   p.locator('[data-act=receipt-jump]').click()
   expect(p.locator('#receipt-preview')).to_be_focused()
  p.locator('[data-act=theme]').click()
  print(w,'same DOM geometry and no overflow',flush=True)
 assert not req and not err,(req,err)
 print('zero external HTTP(S) requests and JS errors',flush=True)
 b.close()
