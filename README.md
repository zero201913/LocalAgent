# Parcel · 本地售后工单实验室

## V1.1 · 反馈训练

双击 `start.bat`，或在项目目录运行 `python lab.py --open`。首次使用请先运行 `python -m pip install -r requirements.txt` 安装训练依赖。服务只监听 http://127.0.0.1:8765/ ，保留终端窗口，退出时按 Ctrl+C。若服务已在运行，直接打开上面的地址即可。

1. 点击「新建工单」，输入虚构留言，例如「我这件外套的袖子短了一截，能给换个加长版吗」。核对「意图标注」，选「换货申请」并保存反馈。标注和业务操作相互独立。
2. 进入「训练中心」，查看或移除标注。点击「训练新版本」后，模型会从原始训练集加上当前全部反馈重新训练。相同留言再次保存会更新标注。系统忽略大小写、标点和空白进行去重，拒绝基础训练集、验证集和测试集中的重复句，语义近似仍需人工核对。
3. 选择版本查看准确率、Macro-F1 和误判明细。pp 表示百分点。测试集只有 50 条，新增反馈不保证提高指标。请额外用未参与训练的新工单检查效果。
4. 点击「启用此版本」刷新工作台。可随时选择「基础模型」或历史版本切回。已完成工单保留原决策，标注区显示当前模型预测。

反馈和版本保存在本地 `.parcel/`，Git 忽略该目录。每次训练都会保留样本快照、模型、报告和参考分数。移除标注只影响后续训练。基础模型指仓库的 `web/model.js`，直接运行 `train.py` 或 `train.bat` 会重新生成基础模型，日常反馈训练请使用训练中心。仅使用虚构数据。

直接打开 `index.html` 仍可离线体验基础模型，不启用训练服务。文件页和本地服务的浏览器工单记录互相独立。重置样例不会清除训练反馈。

[查看阶段分支](https://github.com/zero201913/LocalAgent/branches/all) · [对比手动版与自动版](https://github.com/zero201913/LocalAgent/compare/s2-desk...s6-agent) · [查看测试报告](report.json)

目标是让运营人员看清一次自动分流是怎么发生的。先看业务，再训练模型，最后开放自动操作。只处理合成工单，所有按钮只改本地演示状态。

## 里程碑与验收

| 阶段名 | 要解决的问题 | 怎么验收 |
|---|---|---|
| s1-plan | 哪些事情可以自动做 | 读下面的业务约定 |
| s2-desk | 人平时点哪些按钮 | 打开 index.html，手动登记一单，刷新看结果 |
| s3-data | 标签和样本如何产生 | 运行 python data/build.py，检查三个 JSONL 文件 |
| s4-model | 如何从句子学会分类 | 运行 python train.py，查看报告和失败案例 |
| s5-policy | 预测如何变成业务决策 | 执行 node --test tests/policy.test.cjs，比较同一句话的两种状态 |
| s6-agent | 如何在网页执行并核对 | 打开 index.html，单步运行再批量执行 |
| s7-check | 能否复现实验 | 运行文末回归测试，查看实测记录 |
| s8-feedback | 如何从标注重新训练 | 保存反馈、比较候选版本、启用并切回 |

## 业务约定

- 范围限定在一家虚拟店铺。每张工单只有一个最终分流结果。物流咨询在未发货时登记催发，在运输中发起查件，已签收时交人工核对。
- 破损和换货只在已签收时登记。退款只建待审记录。投诉、含糊意图、冲突或分数不足交人工。任何路径均不扣款、不发信、不接触外部商家。
- 一次执行先核对工单和状态，点击后核对回执。演示可重置，重置不影响模型。只支持单页单操作者。
- 观察自动分流数、转人工数、结果是否与预设业务预期相符。先保证没有重复操作和越权，再考虑覆盖率。

## 第一遍只看业务

把整个 LocalAgent 文件夹解压到 Windows 桌面，用 Edge 或 Chrome 打开 index.html。无需安装依赖或登录。点击「执行当前单」，看 P2001 的回执。再选 P2002，比较两单的模型分数和规则决策，然后点「自动处理」。全程约 13 秒，延时用于观察点击。结束时应有 5 条登记和 3 条转人工，登记只代表模拟分流。可以重置样例，或新建一条虚构留言。不要输入个人资料。

默认操作范围是所有待处理工单，批量时自动恢复全部视图。筛选仅作用于左侧列表。点击任意已处理工单看回执。浏览器若禁止本地文件存储，刷新会丢失结果。请勿多标签并发操作。记录保存在当前浏览器，不会自动用于训练。重训后旧的 Agent 回执仍保留当时的分数，如需重新比较请重置。

## 顺着一条工单读代码

1. 在 web/desk.js 的 samples 找到 P2001 对应的第一条数据。render 把它写到网页。先用人工按钮理解 complete 的一次性登记。
2. 在 data/build.py 的 groups 中搜索「怎么还没发货」。每个类别 12 条训练核心句，乘 8 种前缀和 5 种后缀，共 2,400 条。验证 30 句、测试 50 句单独编写，未做前后缀扩增。演示队列与训练用语相近，不能拿来评估泛化。
3. 看 train.py 的 fit_transform 和 fit。模型只用训练文本建立字符词表。验证集比较三个 C，按 Macro-F1 选取，同分取更小的 C。测试只在最后报告。report.json 混淆矩阵按 classes 排列，行是真实类别，列是预测。reference.json 保存 Python 分数。
4. 在 web/inference.js 给 logits 下断点。输入拆成连续 2 到 4 个字符的片段，累加词频乘 IDF，归一化后与各类权重做点积，加偏置，再用 softmax 得到五类分数。网页显示前三名。web/model.js 是训练产物，直接由本地脚本加载，无需 API。
5. 看 web/policy.js 的 decide。P2001 和 P2002 得到相同的物流咨询分数，但 action 分别为 urge 和 track。P2007 含「别退款」，直接转人工。70% 为演示阈值，分数未经校准。否定与多意图检测只覆盖部分表达。建议尝试「货还在路上吗」，观察模型误判时规则能否拦住。
6. 看 web/agent.js 的 processOne。observe 读 DOM，analyze 运行模型和规则，重新核对工单号、留言和状态，再通过按钮 click 触发与人工相同的处理函数，最后检查页面回执。按钮从固定集合选择。单页内防重复，真实业务还需要服务端状态校验和幂等键。
7. 在浏览器开发者工具给 processOne 和 complete 加断点，单步执行。browser_check.py 还提供独立 Python 进程从浏览器外操作同一个页面的样例。

## 如何自己训练

推荐 Windows 64 位 Python 3.12，双击 train.bat 在项目内创建 .venv 并安装依赖，首次需要联网。之后重新打开或刷新页面。也可在项目目录执行以下命令。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe train.py
```

第一次练习建议在 data/train.jsonl 末尾追加审核过的新句子，例如以下两行。每行是一个对象，使用 UTF-8 保存，group 标记同源话术。比较重训前后自己新建的相似工单分数。保留原测试集，不要把测试错例直接抄进训练集。多次依据测试集调参后需要另备最终盲测集。

```json
{"text":"请帮忙查查配送进度","label":"物流咨询","group":"my-delivery-01"}
{"text":"麻烦核实配送进度","label":"物流咨询","group":"my-delivery-01"}
```

python data/build.py 会覆盖三个数据文件，只有打算还原样例时才运行。真实数据需先脱敏、人工复核并按会话或订单分组切分。替换数据集后，权重、词表、报告和测试参考也可能含敏感片段，请勿直接分享。

## 验收与边界

- `python -m unittest discover -s tests` 验证去重、持久化、旧页面写入拦截和非法操作。安装 Playwright 后运行 `python check_feedback.py`，用本机 Edge 和临时目录验证标注、刷新、训练、切换、回滚和移除。

- Node.js 20 或更高版本下，在项目根目录执行 node --test tests/policy.test.cjs tests/flow.test.cjs。前者逐项对比 Python 的 250 个输出分数并检验规则。后者用简化 DOM 替身执行实际脚本，检查批处理、暂停、重载、状态变化和人工覆盖。
- Windows 可双击 check-edge.bat，首次自动安装 Playwright，需要已安装 Edge 和 Python。两个全新临时会话只打开本地网页。第一轮操作「执行当前单」和「自动处理」并刷新核对结果，第二轮由外部 Playwright 读取建议并逐个点击业务按钮，故页面记录来源为手动。可单独执行 .\.venv\Scripts\python.exe browser_check.py --external --channel chrome。预期动作写在验收脚本中，仅用于检查，未参与推理。
- 交付前在 Linux 工作区训练，Node 9 项测试通过。50 条合成测试句命中 47 条，Macro-F1 约 0.941。分类正确率和业务自动化成功率是两个指标。V1.1 在 Windows Edge 无头模式完成了两轮验收，8 张回执正确，刷新后保留。此版无外部店铺、数据库或真实审核流，离线运行只模拟本页登记。

## 用 Git 逐步学习

GitHub 上的阶段分支分别保留各阶段快照。以下命令适用于从 GitHub 克隆的仓库。原始离线学习包用的是本地标签，运行下方命令时去掉 origin/ 即可。先看每次修改的文件，再聚焦少量关键代码。生成数据和模型文件通常不需要逐行看。

```powershell
git log --reverse --oneline --decorate
git diff --stat origin/s2-desk origin/s3-data
git diff origin/s3-data origin/s4-model -- train.py
git diff origin/s4-model origin/s5-policy -- web/policy.js
git diff origin/s5-policy origin/s6-agent -- web/agent.js
git worktree add --detach ..\Parcel-Manual origin/s2-desk
```

最后一行按需创建单独的手动版目录，打开其中的 index.html 即可对照。原项目保留在 main。若使用 GitHub 的 Download ZIP 下载源码，压缩包不包含 Git 历史。需要查看提交时请使用 git clone https://github.com/zero201913/LocalAgent.git。
