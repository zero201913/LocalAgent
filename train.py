"""CPU 训练，导出字符词表、IDF、各类别权重和截距。浏览器不需要 Python。"""
import json
from pathlib import Path
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, confusion_matrix
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parent

def read(split):
    path = ROOT / 'data' / (split + '.jsonl')
    return [json.loads(line) for line in path.read_text(encoding='utf8').splitlines() if line.strip()]

def train(extra=(), output=ROOT):
    train, valid, test = map(read, ('train', 'valid', 'test'))
    train.extend(extra)
    for field in ('text','group'):
        a,b,c = [{r[field] for r in part} for part in (train,valid,test)]
        if a&b or b&c or a&c:
            raise ValueError(f'跨集合重复 {field}')
    vectorizer = TfidfVectorizer(analyzer='char', ngram_range=(2,4), lowercase=False)
    X = vectorizer.fit_transform([r['text'] for r in train])
    y = [r['label'] for r in train]
    if set(y) != {'物流咨询','退款申请','商品破损','换货申请','服务投诉'}:
        raise ValueError('类别需与决策表一致')
    dev = vectorizer.transform([r['text'] for r in valid])
    candidates = []
    for C in [0.5, 2, 8]:
        clf = LogisticRegression(C=C, max_iter=500, random_state=7).fit(X, y)
        pred = clf.predict(dev)
        score = f1_score([r['label'] for r in valid], pred, average='macro')
        candidates.append((score, C, clf))
    # 同分优先更强的正则化。测试集只用于报告。
    _, C, model = max(candidates, key=lambda x:x[0])
    texts = [r['text'] for r in test]
    actual = [r['label'] for r in test]
    probs = model.predict_proba(vectorizer.transform(texts))
    predicted = model.classes_[probs.argmax(axis=1)]
    report = dict(train_rows=len(train), train_cores=len(set(r['group'] for r in train)),
                  validation_rows=len(valid), validation_macro_f1={v:s for s,v,_ in candidates},
                  selected_C=C, test_rows=len(test), accuracy=accuracy_score(actual, predicted),
                  macro_f1=f1_score(actual,predicted,average='macro'), classes=model.classes_.tolist(),
                  confusion_matrix=confusion_matrix(actual,predicted,labels=model.classes_).tolist(),
                  errors=[dict(text=t, actual=a, predicted=p) for t,a,p in zip(texts,actual,predicted) if a!=p])
    payload = dict(classes=model.classes_.tolist(), vocab=vectorizer.get_feature_names_out().tolist(),
                   idf=vectorizer.idf_.tolist(), weights=model.coef_.tolist(), bias=model.intercept_.tolist())
    target = output/'web'/'model.js'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text('globalThis.PARCEL_MODEL='+json.dumps(payload,ensure_ascii=False,separators=(',',':'))+';\n', encoding='utf8')
    report['model_bytes'] = target.stat().st_size
    for name, obj in [('report',report),('reference',dict(texts=texts,probs=probs.tolist()))]:
        (output/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Test accuracy', report['accuracy'], 'Macro-F1', report['macro_f1'], 'bytes', report['model_bytes'])

if __name__ == '__main__':
    with threadpool_limits(limits=1):
        train()
