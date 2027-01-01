'use strict';
const $ = id => document.getElementById(id);
const labels = {urge:'催促发货', track:'发起查件', damage:'登记破损', exchange:'登记换货', refund:'建退款审核单', manual:'转人工'};
const samples = [
  ['陶瓷马克杯','待发货','订单已经付款了，怎么还没发货？'],
  ['云朵抱枕','运输中','订单已经付款了，怎么还没发货？'],
  ['玻璃水壶','已签收','刚拆开包裹，杯子已经碎了'],
  ['棉质衬衫','已签收','尺码太小了，想换大一码'],
  ['木纹餐盘','待发货','买错了，麻烦帮我退款'],
  ['保温杯','已签收','我要投诉你们的客服'],
  ['毛绒兔','待发货','先别退款，我想问一下物流'],
  ['帆布包','运输中','能帮忙看看吗？']
];
const key = 'parcel-desk-v1';
const seed = () => samples.map(([item,state,text],i)=>({id:'P'+(2001+i),item,state,text}));
let rows=seed(), active, busy=false;
try { rows=JSON.parse(localStorage.getItem(key)) || rows; } catch {}
active=rows[0].id;
let approved=null;
const selected=()=>rows.find(r=>r.id===active);
function save(){
  try {localStorage.setItem(key,JSON.stringify(rows));}
  catch { $('status').textContent='存储受限，结果仅在本页保留'; }
}
function complete(id,action,source='手动',trace=null){
  const row=selected();
  if(row.id!==id || row.action || !Object.hasOwn(labels,action)) return;
  Object.assign(row,{action,source,trace,at:new Date().toLocaleTimeString('zh-CN')});
  save(); render();
}
function render(){
  const done=rows.filter(r=>r.action).length, manual=rows.filter(r=>r.action==='manual').length;
  $('pending').textContent=rows.length-done;
  $('sent').textContent=done-manual;
  $('review').textContent=manual;
  $('ratio').textContent=Math.round(done/rows.length*100)+'%';
  $('progress').value=done/rows.length;
  $('list').replaceChildren();
  for(const r of rows){
    const status=!r.action?'todo':r.action==='manual'?'manual':'sent';
    if(!['all',status,r.action?'done':'todo'].includes($('filter').value)) continue;
    const el=document.createElement('button');
    el.className='row'; el.dataset.id=r.id;
    el.setAttribute('aria-current',r.id===active);
    el.innerHTML='<span></span><b></b><small></small><p></p>';
    const [tag,id,state,msg]=el.children;
    tag.className='badge '+status;
    tag.textContent={todo:'待处理',manual:'转人工',sent:'已登记'}[status];
    id.textContent=r.id; state.textContent=r.state; msg.textContent=r.text;
    el.onclick=()=>{if(!busy){active=r.id;render();}};
    $('list').append(el);
  }
  if(!$('list').childElementCount) $('list').textContent='　 暂无符合条件的工单';
  const r=selected();
  $('order').textContent=r.id; $('shipping').textContent=r.state;
  $('message').textContent=r.text; $('item').textContent=r.item;
  $('actions').replaceChildren();
  for(const [code,name] of Object.entries(labels)){
    const btn=document.createElement('button');
    btn.dataset.action=code; btn.textContent=name; btn.disabled=!!r.action;
    btn.onclick=()=>{
      if(!busy) return complete(r.id,code);
      if(approved?.id===r.id && approved.action===code && approved.state===r.state && approved.text===r.text)
        complete(r.id,code,'Agent',approved);
    };
    $('actions').append(btn);
  }
  $('receipt').textContent=r.action?'✓  '+r.id+' · '+r.source+' · '+labels[r.action]+' · '+r.at:'';
  $('receipt').dataset.action=r.action||'';
  document.dispatchEvent(new Event('desk-rendered'));
}
$('filter').onchange=render;
$('reset').onclick=()=>{
  if(busy || !confirm('清空本地演示记录并恢复 8 条样例？')) return;
  rows=seed();active=rows[0].id;$('filter').value='all';save();render();
};
$('add').onclick=()=>$('dialog').showModal();
$('cancel').onclick=()=>$('dialog').close();
$('form').onsubmit=e=>{
  e.preventDefault();
  const text=$('input').value.trim();
  if(!text || busy) return;
  active='P'+(2001+rows.length);
  rows.unshift({id:active,item:'自建测试单',state:$('state').value,text});
  $('filter').value='all'; $('dialog').close();$('form').reset();save();render();
};
render();
