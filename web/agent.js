'use strict';
const predict=makePredictor(globalThis.PARCEL_MODEL);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let stopping=false;

// Agent 读的是页面上的字段。把 DOM 选择器集中在此处便于适配布局。
function observe(){
  return {id:$('order').textContent,state:$('shipping').textContent,text:$('message').textContent};
}
function analyze(order){
  const prediction=predict(order.text);
  return {...order,...prediction,...decide(order,prediction)};
}
function actionButton(action){
  if(!Object.hasOwn(labels,action)) throw Error('未注册的操作');
  return $('actions').querySelector('[data-action="'+action+'"]');
}
function explain(){
  const row=selected();
  const result=row.trace || analyze(observe());
  $('bars').replaceChildren();
  for(const {label,score} of result.ranked.slice(0,3)){
    const line=document.createElement('div');
    line.className='score';
    line.innerHTML='<div></div><progress></progress><span></span>';
    line.children[0].textContent=label;
    line.children[1].value=score;
    line.children[2].textContent=(score*100).toFixed(1)+'%';
    $('bars').append(line);
  }
  $('suggest').textContent=labels[result.action];
  $('reason').textContent=result.reason;
  $('decision').classList.toggle('hold',result.action==='manual');
  actionButton(row.action || result.action).classList.add(row.action?'chosen':'suggested');
  $('step').disabled=busy || !!row.action;
  $('run').disabled=busy?stopping:!rows.some(r=>!r.action);
}
function lock(value){
  busy=value;
  for(const id of ['add','reset','filter','openLab','saveLabel','truth']) $(id).disabled=value;
  for(const id of ['list','actions']) $(id).classList.toggle('frozen',value);
  $('run').textContent=value?'暂停处理':'▶　自动处理';
  explain();
}
async function processOne(id){
  active=id;
  render();
  $('list').querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest'});
  $('status').textContent='读取 '+id;
  const plan=analyze(observe());
  await wait(480);
  if(stopping) return;
  const btn=actionButton(plan.action);
  if(!btn || btn.disabled) throw Error('按钮不可用');
  btn.classList.add('executing');
  $('status').textContent='准备'+labels[plan.action];
  await wait(700);
  if(stopping) return;
  const now=observe();
  if(plan.id!==id || now.id!==id || now.text!==plan.text || now.state!==plan.state ||
      selected().action || !btn.isConnected || btn.disabled) throw Error('工单或页面已变化');
  // 仅在同步点击的这一刻放行当前操作，无论成功与否都收回。
  approved=plan;
  try {btn.click();} finally {approved=null;}
  if($('receipt').dataset.action!==plan.action || !$('receipt').textContent.includes(id))
    throw Error('回执未通过核对，请人工检查');
  $('status').textContent=id+' 回执已核对';

}
async function run(single){
  if(busy){
    stopping=true;
    $('run').disabled=true;
    return;
  }
  const queue=(single?[selected()]:rows).filter(r=>!r.action).map(r=>r.id);
  if(!queue.length) return;
  stopping=false;
  $('filter').value='all';
  lock(true);
  try{
    for(const id of queue){
      await processOne(id);
      if(stopping) break;
      if(id!==queue.at(-1)) await wait(420);
      if(stopping) break;
    }
    $('status').textContent=stopping?'已暂停':single?'当前单已处理':'队列已处理完';
  }catch(error){
    $('status').textContent='已停止 · '+error.message;
  }finally{
    lock(false);
    render();
  }
}
document.addEventListener('desk-rendered',explain);
$('step').onclick=()=>run(true);
$('run').onclick=()=>run(false);
explain();
