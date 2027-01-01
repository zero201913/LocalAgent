const test=require('node:test');
const assert=require('node:assert/strict');
require('../web/model.js');
const predict=require('../web/inference.js')(globalThis.PARCEL_MODEL);
const decide=require('../web/policy.js');
const ref=require('../reference.json');
const action=(text,state='待发货')=>decide({text,state},predict(text)).action;
test('比对 Python 与 JS 全部测试句的每一类分数',()=>{
  ref.texts.forEach((text,i)=>{
    const {ranked}=predict(text);
    for(const {label,score} of ranked){
      const j=globalThis.PARCEL_MODEL.classes.indexOf(label);
      assert.ok(Math.abs(score-ref.probs[i][j])<1e-10,text);
    }
  });
});
test('同一句留言，三种订单状态',()=>{
  const text='订单已经付款了，怎么还没发货？';
  assert.deepEqual(['待发货','运输中','已签收'].map(s=>action(text,s)),['urge','track','manual']);
});
test('退款只进审核',()=>assert.equal(action('买错了，麻烦帮我退款'),'refund'));
test('缺少信息、投诉、冲突、否定、未知状态不自动处理',()=>{
  for(const text of ['','🌙','能帮忙看看吗？','我要投诉你们的客服','商品破损我要退款','我不想退款','先别退款，我想问一下物流'])
    assert.equal(action(text),'manual',text);
  assert.equal(action('怎么还没发货','已取消'),'manual');
});
test('破损与换货检查签收状态',()=>{
  for(const [text,expected] of [['刚拆开包裹，杯子已经碎了','damage'],['尺码太小了，想换大一码','exchange']]){
    assert.equal(action(text,'已签收'),expected);
    assert.equal(action(text,'运输中'),'manual');
  }
});
