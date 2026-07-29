# 外研版（2019）高中英语单词打卡系统

## 系统概述

每天两轮自动推送：早 7:00 推单词卡，晚 20:00 出大检查。
词汇库基于外研版（2019）高中英语必修第一册，共 6 个单元。

## 目录结构

```
/root/.codebuddy/artifact/250b8d95-8427-41ac-8a51-44a37504b1ea/vocab/
├── progress.json          # 进度追踪：next_day + units 映射
├── unit01.json ~ unit06.json  # 6 个单元词汇（含音标）
├── vocab_page_gen.py      # 早读单词卡 HTML 生成器
├── quiz_gen3.py           # 晚间大检查 HTML 生成器
└── daily_runner.py        # 日自动化主控（morning/evening 模式）

/workspace/vocab-gzh/       # GitHub Pages 发布目录
├── index.html             # 首页，列出全部单元
├── words.html             # 当前 Day 的早读单词卡
├── quiz.html              # 当前 Day 的晚间大检查
├── words_unit1~6.html     # 全部 6 单元单词卡
└── quiz_unit1~6.html      # 全部 6 单元测验
```

## progress.json 格式

```json
{
  "next_day": 1,
  "units": {
    "1": "unit01.json",
    "2": "unit02.json",
    "3": "unit03.json",
    "4": "unit04.json",
    "5": "unit05.json",
    "6": "unit06.json"
  }
}
```

## 单元词汇 JSON 格式

```json
{
  "unit": 1,
  "title": "A New Start",
  "words": [
    {"word": "senior", "phonetic": "/ˈsiːniə/", "meaning": "adj.高的，高级的"},
    {"word": "look forward to", "phonetic": "", "meaning": "盼望；期待"}
  ]
}
```

- `word`: 英语单词或短语
- `phonetic`: 音标（短语可为空字符串）
- `meaning`: 中文释义

## 每日流程

### 早 7:00 早读推送（morning）

1. 读取 `vocab/progress.json` 获取 `next_day`，加载对应单元 JSON
2. 运行 `python3 vocab/vocab_page_gen.py <单元JSON> /workspace/vocab-gzh/words.html` 生成互动单词卡
   - 学习/自测双模式切换
   - 🔊 点击发音（Web Speech API）
   - ✅/❌ 认识/不认识标记
   - 左右滑动翻页、键盘快捷键
   - 学完显示学习报告（不认识单词列表）
3. 提交到 GitHub：`git add words.html && git commit -m "DayN 早读单词卡" && git push origin master`
4. 等待 1 分钟 GitHub Pages 构建
5. 发送「DayN 早读单词卡」链接给用户，提示转发微信群

### 晚 20:00 晚间大检查（evening）

1. 读取同一 `next_day` 单元（与当天早读同单元）
2. 运行 `python3 vocab/quiz_gen3.py <单元JSON> /workspace/vocab-gzh/quiz.html` 生成 60 题测验：
   - **10 题语音拼读**：看中文 → 孩子先读出单词 → 再逐个字母拼读（如 p-r-e-s-s-u-r-e）
     - 🎤 语音识别自动记录（Web Speech API），只显示识别结果不判对错
     - 不支持语音时降级为家长手动输入自评
     - **不显示字母拆分提示、不显示音标**
   - **20 题中→英**：看中文选英文（4 选 1，事件委托 + data 属性，无内联 onclick）
   - **20 题英→中**：看英文选中文（4 选 1）
   - **10 题词义辨析**：看单词选正确释义（4 选 1）
   - 全题型**不显示即时对错提示**，提交后统一判分 + 错题汇总
3. 提交到 GitHub：`git add quiz.html && git commit -m "DayN 晚间大检查" && git push origin master`
4. 发送「DayN 晚间大检查」链接，提示转发群让孩子答题
5. 完成后 `progress.json` 的 `next_day +1` 写回（明天自动进入下一单元）

## 异常处理

若 `next_day` 超出 `units` 范围（必修一 6 个单元已学完）：
- 通知用户「必修第一册已完成！是否继续必修第二册？」
- 不报错中断

## 关键技术细节

### 语音拼读题
- 使用 `webkitSpeechRecognition` / `SpeechRecognition` API
- 识别语言设为 `en-US`，语速 0.85
- 识别结果去空格、去连字符后与正确答案比对
- **不显示**拼写提示（字母拆分）和音标——让孩子自己回忆
- **不即时判断对错**——只显示「识别结果: xxx」
- 提交测验时才统一判分

### 选项按钮（修复过的）
- **使用事件委托 + `data-q`/`data-oi` 属性**，不使用内联 `onclick`
- 原因：内联 onclick 中选项文本含特殊字符会导致 JS 语法错误
- 点击时通过 `closest('.option-btn')` + `dataset` 获取题号和选项号
- 从 `QUESTIONS` 数组取实际值

### 麦克风权限
- 本地 `file://` 打开：每次都需要点 Allow（浏览器安全硬限制）
- **部署到 GitHub Pages（HTTPS）后：首次 Allow 永久记住**，不再重复弹窗
- 443 端口 SSH：`~/.ssh/config` 配置 `Host github.com → Hostname ssh.github.com Port 443`

### 键盘快捷键
- `← →`：上一题/下一题
- `1-4`：选择题选项
- `Ctrl+Enter`：提交全部

### 移动端适配
- 支持左右滑动手势翻页
- 微信内置浏览器兼容
- `user-scalable=no` 防止误缩放

## 扩展到必修第二册

1. 搜索外研版（2019）高中英语必修第二册词汇
2. 创建 `unit07.json ~ unit12.json`（按相同 JSON 格式）
3. 更新 `progress.json` 的 `units` 映射加入新单元
4. 生成对应的 `words_unit7~12.html` 和 `quiz_unit7~12.html`
5. 更新 `index.html` 加入新单元链接

## 部署命令参考

```bash
# 生成全部单元
for i in 1 2 3 4 5 6; do
  UNIT=$(printf "%02d" $i)
  python3 vocab/vocab_page_gen.py vocab/unit${UNIT}.json /workspace/vocab-gzh/words_unit${i}.html
  python3 vocab/quiz_gen3.py vocab/unit${UNIT}.json /workspace/vocab-gzh/quiz_unit${i}.html
done

# 复制当前 Day 文件
cp words_unit1.html words.html
cp quiz_unit1.html quiz.html

# 推送
cd /workspace/vocab-gzh
git add -A
git commit -m "Update vocab pages"
git push origin master
```

## GitHub Pages

- 仓库：`https://github.com/81368033/vocab-app`
- Pages 地址：`https://81368033.github.io/vocab-app/`
- Settings → Pages → Source: Deploy from branch → master → /(root)
