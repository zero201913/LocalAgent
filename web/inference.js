'use strict';
// 与 train.py 使用相同的字符 2~4 元组、词频、IDF、L2 归一化和 softmax。
function makePredictor(model){
  const index=new Map(model.vocab.map((word,i)=>[word,i]));
  return function predict(text){
    const chars=Array.from(text.replace(/\s\s+/gu,' '));
    const features=new Map();
    for(let n=2;n<=4;n++){
      for(let i=0;i+n<=chars.length;i++){
        const key=index.get(chars.slice(i,i+n).join(''));
        if(key!==undefined) features.set(key,(features.get(key)||0)+model.idf[key]);
      }
    }
    const norm=Math.hypot(...features.values())||1;
    const logits=model.weights.map((weights,k)=>{
      let score=model.bias[k];
      for(const [i,v] of features) score+=weights[i]*v/norm;
      return score;
    });
    const exps=logits.map(x=>Math.exp(x-Math.max(...logits)));
    const sum=exps.reduce((a,b)=>a+b,0);
    const ranked=model.classes.map((label,i)=>({label,score:exps[i]/sum})).sort((a,b)=>b.score-a.score);
    return {ranked,matched:features.size};
  };
}
if(typeof module!=='undefined') module.exports=makePredictor;
