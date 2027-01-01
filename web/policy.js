'use strict';
// 演示阈值，未做真实业务概率校准。
const MIN_SCORE=0.70;
function decide({state,text},prediction){
  const review=reason=>({action:'manual',reason});
  if(!['待发货','运输中','已签收'].includes(state)) return review('订单状态未知');
  const top=prediction?.ranked?.[0];
  if(!top || !Number.isFinite(top.score) || !prediction.matched) return review('缺少可识别的特征');
  if(/别退|不退|不用退|不想退|不需要退|不要退|不换|别换|不想换|不是要|无需|取消退款|撤销退款|取消换货/.test(text))
    return review('出现否定或撤销表达，请人工确认');
  const count=[/退款|退钱|退货/,/换货|换个|换一|换成/,/破损|坏了|碎了/,/快递|物流|发货/,/投诉|差评/]
    .filter(pattern=>pattern.test(text)).length;
  if(count>1) return review('涉及多种诉求，需确认处理顺序');
  if(top.score<MIN_SCORE) return review('最高分低于 70%，请人工确认');
  switch(top.label){
    case '物流咨询':
      if(state==='待发货') return {action:'urge',reason:'订单待发货，提醒仓库处理'};
      if(state==='运输中') return {action:'track',reason:'订单已寄出，查询在途包裹'};
      return review('已签收，需核对实际收货情况');
    case '退款申请': return {action:'refund',reason:'仅创建审核记录，资金不变'};
    case '商品破损':
    case '换货申请':
      if(state!=='已签收') return review('尚未签收，需核对订单');
      return {action:top.label==='商品破损'?'damage':'exchange',reason:'订单已签收，可以登记售后'};
    case '服务投诉': return review('服务投诉由专人跟进');
    default: return review('不支持的诉求');
  }
}
if(typeof module!=='undefined') module.exports=decide;
