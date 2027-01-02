// 在 Node 中加载实际网页脚本，用最小 DOM 替身检查事件、锁和回执。不模拟布局或浏览器权限。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

class Element{
  dataset={}; children=[]; textContent=''; disabled=false; isConnected=true;
  classList={add(){}, toggle(){}};
  setAttribute(key,value){this[key]=String(value);}
  set innerHTML(html){this.children=Array.from(html.matchAll(/<\w+>/g),()=>new Element());}
  get childElementCount(){return this.children.length;}
  append(child){this.children.push(child);}
  replaceChildren(){for(const el of this.children) el.isConnected=false;this.children=[];}
  querySelector(selector){
    return this.children.find(x=>selector==='[aria-current="true"]'?x['aria-current']==='true':
      selector==='[data-action="'+x.dataset.action+'"]');
  }
  click(){if(!this.disabled) return this.onclick();}
  reset(){}
  close(){}
  scrollIntoView(){}
}
function boot(store={},hook=()=>{}){
  const html=read('index.html');
  const fields=Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],new Element()]));
  fields.filter.value='all';
  const events={};
  const document={
    getElementById:id=>fields[id],
    createElement:()=>new Element(),
    addEventListener:(name,cb)=>(events[name]??=[]).push(cb),
    dispatchEvent:event=>events[event.type]?.forEach(cb=>cb())
  };
  const context=vm.createContext({document,location:{protocol:"file:"},Event,confirm:()=>true,
    localStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v},
    setTimeout:(cb,ms)=>{hook(fields,ms);cb();}});
  for(const [,name] of html.matchAll(/<script src="([^"]+)"/g))
    vm.runInContext(read(name),context,{filename:name});
  return fields;
}
test('单步后批量处理，8 张回执按预期分流，重载不重复',async()=>{
  const store={};
  const f=boot(store);
  assert.equal(f.suggest.textContent,'催促发货');
  await f.step.click();
  assert.equal(f.receipt.dataset.action,'urge');
  assert.equal(f.step.disabled,true);
  await f.run.click();
  assert.equal(f.status.textContent,'队列已处理完');
  assert.equal(f.pending.textContent,0);
  assert.equal(f.sent.textContent,5);
  assert.equal(f.review.textContent,3);
  const records=JSON.parse(Object.values(store)[0]);
  assert.deepEqual(records.map(r=>r.action),['urge','track','damage','exchange','refund','manual','manual','manual']);
  const fresh=boot(store);
  assert.equal(fresh.run.disabled,true);
  assert.equal(fresh.receipt.dataset.action,'urge');
  fresh.reset.click();
  assert.equal(fresh.pending.textContent,8);
});
test('执行前暂停，无写入，可恢复',async()=>{
  let once=true;
  const f=boot({},(page,ms)=>{if(ms===700 && once){once=false;page.run.click();}});
  await f.run.click();
  assert.equal(f.pending.textContent,8);
  assert.equal(f.status.textContent,'已暂停');
  await f.run.click();
  assert.equal(f.pending.textContent,0);
});
test('状态变化立即停止，不产生回执',async()=>{
  const f=boot({},(page,ms)=>{if(ms===700) page.shipping.textContent='已签收';});
  await f.run.click();
  assert.match(f.status.textContent,/工单或页面已变化/);
  assert.equal(f.pending.textContent,8);
});
test('新建工单可以覆盖建议并保留人工来源',()=>{
  const f=boot();
  f.input.value='我要投诉你们的客服';f.state.value='待发货';
  f.form.onsubmit({preventDefault(){}});
  assert.equal(f.order.textContent,'P2009');
  f.actions.querySelector('[data-action="manual"]').click();
  assert.match(f.receipt.textContent,/手动 · 转人工/);
  assert.equal(f.pending.textContent,8);
});
