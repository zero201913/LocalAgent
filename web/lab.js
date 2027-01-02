'use strict';
(() => {
  let data, saving=false;
  const option=(value,name)=>new Option(name,value);
  const node=(tag,text,cls='')=>{
    const el=document.createElement(tag);
    el.textContent=text;
    el.className=cls;
    return el;
  };
  const note=(id,text,warn=false)=>{
    $(id).textContent=text;
    $(id).classList.toggle('warn',warn);
  };
  const current=()=>data.versions.find(v=>v.id===data.active);
  const guess=()=>predict(selected().text).ranked[0].label;
  const latest=()=>data.versions.at(-1).id;
  function annotate(){
    if(!data) return;
    const label=guess();
    const old=data.feedback.find(r=>r.text===selected().text);
    $('guess').textContent='当前预测 · '+label;
    $('truth').value=old?.label || label;
    note('hint',old?'已标注为'+old.label+'，再次保存会更新标注。':'核对分类后保存。标注不改变本次处理操作。');
  }
  function row(text,detail){
    const line=node('div','','sample');
    const msg=node('div',text);
    msg.append(node('small',detail));
    line.append(msg);
    return line;
  }
  function compare(){
    const v=data.versions.find(v=>v.id===$('compare').value);
    const a=current().report, b=v.report;
    const dest=$('metrics');
    dest.replaceChildren();
    function line(cells){
      const el=node('div','','metric');
      el.append(...cells);
      dest.append(el);
    }
    line(['指标','使用中',v.name,'变化'].map(x=>node('span',x)));
    for(const [name,key] of [['训练条数','train_rows'],['准确率','accuracy'],['Macro-F1','macro_f1']]){
      const count=key==='train_rows';
      function score(x){
        const cell=node('span',count?x:(x*100).toFixed(2)+'%');
        if(!count){
          const bar=document.createElement('progress');
          bar.value=x;
          cell.append(bar);
        }
        return cell;
      }
      const diff=b[key]-a[key];
      const delta=(diff>0?'+':'')+(count?diff:(diff*100).toFixed(2)+' pp');
      line([node('span',name),score(a[key]),score(b[key]),node('span',delta,diff<0?'down':'up')]);
    }
    $('activate').disabled=saving || v.id===data.active;
    $('activate').textContent=v.id===data.active?'使用中':v.id===latest()?'启用此版本':'切回此版本';
    $('errorTitle').textContent=v.name+' · 独立测试集 '+b.test_rows+' 条 · '+b.errors.length+' 条误判';
    $('errors').replaceChildren(...b.errors.map(r=>row(r.text,'预测 '+r.predicted+'　正确 '+r.actual)));
  }
  function draw(){
    $('current').textContent=current().name;
    $('total').textContent=data.feedback.length;
    $('baseRows').textContent=data.versions[0].report.train_rows;
    $('train').disabled=saving || !data.feedback.length;
    $('compare').replaceChildren(...data.versions.slice().reverse().map(v=>
      option(v.id,v.name+' · '+v.count+' 条反馈 '+(v.time||''))));
    if(latest()===data.active && data.versions.length>1) $('compare').value=data.versions.at(-2).id;
    compare();
    $('records').replaceChildren(...data.feedback.map(r=>{
      const line=row(r.text,r.time.replace('T',' ')+'　预测 '+r.predicted+' → 标注 '+r.label);
      const remove=node('button','移除','quiet');
      remove.onclick=()=>{
        if(confirm('从后续训练中移除此条标注？')) change('remove',{text:r.text});
      };
      line.append(remove);
      return line;
    }));
  }
  async function change(op,fields={}){
    if(saving || busy) return;
    const id=op==='save'?'hint':'notice';
    saving=true;
    $('saveLabel').disabled=true;
    $('studio').inert=true;
    note(id,op==='train'?'正在使用基础数据和全部反馈训练，请稍候…':'正在保存…');
    try {
      const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...fields,revision:data.revision})});
      const result=await res.json();
      if(!res.ok) throw Error(result.error || '保存失败');
      if(op==='activate'){ location.reload(); return; }
      data=result;
      annotate();
      note(id,{train:'训练完成。请先比较指标，再决定是否启用。',remove:'已移除标注。',save:'反馈已保存 · 打开训练中心查看或训练。'}[op]);
    }catch(err){note(id,err instanceof TypeError?'请确认本地服务仍在运行。':err.message,true);}
    finally{
      saving=false;
      $('saveLabel').disabled=false;
      $('studio').inert=false;
      draw();
    }
  }
  $('openLab').onclick=()=>{if(!busy && !saving) $('lab').showModal();};
  $('closeLab').onclick=()=>{if(!saving) $('lab').close();};
  $('lab').oncancel=e=>{if(saving) e.preventDefault();};
  $('compare').onchange=compare;
  $('train').onclick=()=>change('train');
  $('activate').onclick=()=>{
    if(confirm('切换模型并刷新？已完成工单保留原回执。')) change('activate',{id:$('compare').value});
  };
  $('saveLabel').onclick=()=>change('save',{text:selected().text,predicted:guess(),label:$('truth').value});
  document.addEventListener('desk-rendered',annotate);
  if(location.protocol==='file:') return;
  fetch('/api/state').then(r=>r.json()).then(state=>{
    if(state.active!==globalThis.PARCEL_VERSION) throw Error('version');
    data=state;
    for(const label of globalThis.PARCEL_MODEL.classes) $('truth').append(option(label,label));
    $('annotation').hidden=false;
    $('studio').hidden=false;
    note('notice','仅在本机保存。训练使用全部有效标注，结果不会自动启用。');
    draw();
    annotate();
  }).catch(()=>note('notice','无法加载模型版本，请通过 start.bat 启动并刷新页面。',true));
})();
