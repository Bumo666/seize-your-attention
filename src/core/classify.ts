import { TASK_TYPES } from "./types.ts";
import type { TaskType } from "./types.ts";

export interface Classification {
  types: TaskType[];
  trivial: boolean;
}

interface Rule {
  type: TaskType;
  source: string;
  weight: number;
}

// Each keyword is a regex source. Chinese sources are matched as plain substrings;
// ASCII sources are matched case-insensitively (boundaries written explicitly).
const RULES: Rule[] = [
  // coding
  { type: "coding", source: "代码", weight: 3 },
  { type: "coding", source: "编程", weight: 3 },
  { type: "coding", source: "函数", weight: 3 },
  { type: "coding", source: "脚本", weight: 3 },
  { type: "coding", source: "爬虫", weight: 3 },
  { type: "coding", source: "抓取", weight: 2 },
  { type: "coding", source: "算法", weight: 2 },
  { type: "coding", source: "程序", weight: 2 },
  { type: "coding", source: "开发", weight: 2 },
  { type: "coding", source: "实现", weight: 2 },
  { type: "coding", source: "接口", weight: 2 },
  { type: "coding", source: "\\bcode\\b", weight: 3 },
  { type: "coding", source: "\\bcoding\\b", weight: 3 },
  { type: "coding", source: "\\bpython\\b", weight: 3 },
  { type: "coding", source: "\\bjavascript\\b", weight: 3 },
  { type: "coding", source: "\\btypescript\\b", weight: 3 },
  { type: "coding", source: "\\bjava\\b", weight: 3 },
  { type: "coding", source: "\\bc\\+\\+", weight: 3 },
  { type: "coding", source: "\\brust\\b", weight: 2 },
  { type: "coding", source: "\\bgolang\\b", weight: 2 },
  { type: "coding", source: "\\breact\\b", weight: 2 },
  { type: "coding", source: "\\bnode\\.?js\\b", weight: 2 },
  { type: "coding", source: "\\bfunction\\b", weight: 2 },
  { type: "coding", source: "\\bscript\\b", weight: 2 },
  { type: "coding", source: "\\bprogram\\b", weight: 2 },
  { type: "coding", source: "\\bapi\\b", weight: 2 },
  { type: "coding", source: "\\bcrawler\\b", weight: 3 },
  { type: "coding", source: "\\bscraper\\b", weight: 3 },
  { type: "coding", source: "\\bimplement\\b", weight: 2 },
  { type: "coding", source: "\\bcompile\\b", weight: 2 },
  { type: "coding", source: "\\bjs\\b", weight: 2 },

  // debugging (strong signals outrank a passing mention of "code")
  { type: "debugging", source: "报错", weight: 4 },
  { type: "debugging", source: "崩溃", weight: 4 },
  { type: "debugging", source: "崩", weight: 4 },
  { type: "debugging", source: "闪退", weight: 3 },
  { type: "debugging", source: "没反应", weight: 4 },
  { type: "debugging", source: "卡住", weight: 3 },
  { type: "debugging", source: "越界", weight: 3 },
  { type: "debugging", source: "不对", weight: 2 },
  { type: "debugging", source: "错误", weight: 3 },
  { type: "debugging", source: "异常", weight: 3 },
  { type: "debugging", source: "排查", weight: 3 },
  { type: "debugging", source: "修复", weight: 3 },
  { type: "debugging", source: "调试", weight: 3 },
  { type: "debugging", source: "出错", weight: 3 },
  { type: "debugging", source: "跑不起来", weight: 3 },
  { type: "debugging", source: "不工作", weight: 2 },
  { type: "debugging", source: "失败", weight: 2 },
  { type: "debugging", source: "\\bbug\\b", weight: 4 },
  { type: "debugging", source: "\\bdebug\\b", weight: 4 },
  { type: "debugging", source: "\\berror\\b", weight: 3 },
  { type: "debugging", source: "\\bexception\\b", weight: 4 },
  { type: "debugging", source: "\\btraceback\\b", weight: 4 },
  { type: "debugging", source: "\\bstack trace\\b", weight: 4 },
  { type: "debugging", source: "\\bcrash\\b", weight: 4 },
  { type: "debugging", source: "\\bsegfault\\b", weight: 4 },
  { type: "debugging", source: "\\bfails?\\b", weight: 3 },
  { type: "debugging", source: "\\bfailing\\b", weight: 3 },
  { type: "debugging", source: "\\bnot working\\b", weight: 3 },
  { type: "debugging", source: "\\w+Error\\b", weight: 6 },
  { type: "debugging", source: "\\bbroken\\b", weight: 3 },
  { type: "debugging", source: "\\bfix\\b", weight: 2 },
  { type: "debugging", source: "\\bfailure\\b", weight: 2 },
  { type: "debugging", source: "\\bregression\\b", weight: 2 },

  // refactor
  { type: "refactor", source: "重构", weight: 4 },
  { type: "refactor", source: "解耦", weight: 3 },
  { type: "refactor", source: "重写", weight: 1 },
  { type: "refactor", source: "拆分", weight: 2 },
  { type: "refactor", source: "拆", weight: 4 },
  { type: "refactor", source: "抽成", weight: 4 },
  { type: "refactor", source: "合并重复", weight: 3 },
  { type: "refactor", source: "改成参数", weight: 3 },
  { type: "refactor", source: "参数传入", weight: 2 },
  { type: "refactor", source: "迁移", weight: 2 },
  { type: "refactor", source: "代码整理", weight: 2 },
  { type: "refactor", source: "\\brefactor\\w*\\b", weight: 4 },
  { type: "refactor", source: "\\brestructur\\w*\\b", weight: 3 },
  { type: "refactor", source: "\\bclean ?up\\b", weight: 2 },
  { type: "refactor", source: "\\bturn (?:it|this) into\\b", weight: 3 },
  { type: "refactor", source: "\\bcode smell\\b", weight: 3 },
  { type: "refactor", source: "\\bextract\\b", weight: 2 },
  { type: "refactor", source: "\\bdecouple\\b", weight: 3 },
  { type: "refactor", source: "\\bmigrate\\b", weight: 2 },

  // research
  { type: "research", source: "论文", weight: 4 },
  { type: "research", source: "文献", weight: 4 },
  { type: "research", source: "综述", weight: 3 },
  { type: "research", source: "调研", weight: 3 },
  { type: "research", source: "学术", weight: 3 },
  { type: "research", source: "参考文献", weight: 3 },
  { type: "research", source: "研究", weight: 2 },
  { type: "research", source: "实验", weight: 2 },
  { type: "research", source: "引用", weight: 2 },
  { type: "research", source: "选题", weight: 2 },
  { type: "research", source: "课题", weight: 2 },
  { type: "research", source: "p值", weight: 3 },
  { type: "research", source: "\\bpaper\\b", weight: 4 },
  { type: "research", source: "\\bliterature\\b", weight: 4 },
  { type: "research", source: "\\bresearch\\b", weight: 3 },
  { type: "research", source: "\\bexperiment\\b", weight: 3 },
  { type: "research", source: "\\bsurvey\\b", weight: 3 },
  { type: "research", source: "\\bcitation\\b", weight: 3 },
  { type: "research", source: "\\bthesis\\b", weight: 3 },
  { type: "research", source: "\\bdissertation\\b", weight: 3 },
  { type: "research", source: "\\bpeer.review\\w*\\b", weight: 3 },
  { type: "research", source: "\\bstudy\\b", weight: 1 },

  // data
  { type: "data", source: "数据集", weight: 3 },
  { type: "data", source: "数据分析", weight: 3 },
  { type: "data", source: "透视表", weight: 3 },
  { type: "data", source: "数据", weight: 2 },
  { type: "data", source: "表格", weight: 2 },
  { type: "data", source: "统计", weight: 2 },
  { type: "data", source: "清洗", weight: 2 },
  { type: "data", source: "可视化", weight: 2 },
  { type: "data", source: "图表", weight: 2 },
  { type: "data", source: "\\bcsv\\b", weight: 4 },
  { type: "data", source: "\\bexcel\\b", weight: 4 },
  { type: "data", source: "\\bspreadsheet\\b", weight: 4 },
  { type: "data", source: "\\bdataframe\\b", weight: 4 },
  { type: "data", source: "\\bpandas\\b", weight: 4 },
  { type: "data", source: "\\bsql\\b", weight: 4 },
  { type: "data", source: "\\bdataset\\b", weight: 3 },
  { type: "data", source: "\\bstatistics?\\b", weight: 2 },
  { type: "data", source: "\\bchart\\b", weight: 2 },
  { type: "data", source: "\\bpivot\\b", weight: 2 },

  // writing
  { type: "writing", source: "文案", weight: 4 },
  { type: "writing", source: "润色", weight: 4 },
  { type: "writing", source: "邮件", weight: 4 },
  { type: "writing", source: "写作", weight: 4 },
  { type: "writing", source: "公众号", weight: 4 },
  { type: "writing", source: "口播", weight: 4 },
  { type: "writing", source: "总结", weight: 3 },
  { type: "writing", source: "\\bvlog\\b", weight: 2 },
  { type: "writing", source: "演讲稿", weight: 3 },
  { type: "writing", source: "简历", weight: 3 },
  { type: "writing", source: "文章", weight: 2 },
  { type: "writing", source: "博客", weight: 2 },
  { type: "writing", source: "推文", weight: 2 },
  { type: "writing", source: "种草", weight: 2 },
  { type: "writing", source: "自我介绍", weight: 2 },
  { type: "writing", source: "读后感", weight: 2 },
  { type: "writing", source: "写一篇", weight: 2 },
  { type: "writing", source: "\\bessay\\b", weight: 4 },
  { type: "writing", source: "\\bemail\\b", weight: 4 },
  { type: "writing", source: "\\bcopywriting\\b", weight: 4 },
  { type: "writing", source: "\\bpolish\\b", weight: 3 },
  { type: "writing", source: "\\bwriting\\b", weight: 3 },
  { type: "writing", source: "\\bnewsletter\\b", weight: 3 },
  { type: "writing", source: "\\bresume\\b", weight: 3 },
  { type: "writing", source: "\\bwrite\\b", weight: 1 },
  { type: "writing", source: "\\bdraft\\b", weight: 2 },
  { type: "writing", source: "\\bblog\\b", weight: 2 },
  { type: "writing", source: "\\bheadline\\b", weight: 2 },
  { type: "writing", source: "\\barticle\\b", weight: 2 },
  { type: "writing", source: "\\bparagraph\\b", weight: 2 },

  // design
  { type: "design", source: "界面", weight: 3 },
  { type: "design", source: "设计", weight: 3 },
  { type: "design", source: "用户体验", weight: 3 },
  { type: "design", source: "布局", weight: 2 },
  { type: "design", source: "配色", weight: 2 },
  { type: "design", source: "交互", weight: 2 },
  { type: "design", source: "视觉", weight: 2 },
  { type: "design", source: "排版", weight: 2 },
  { type: "design", source: "海报", weight: 4 },
  { type: "design", source: "图标", weight: 2 },
  { type: "design", source: "\\bui\\b", weight: 3 },
  { type: "design", source: "\\bppts?\\b", weight: 3 },
  { type: "design", source: "\\bslides?\\b", weight: 3 },
  { type: "design", source: "\\bposter\\b", weight: 4 },
  { type: "design", source: "\\bux\\b", weight: 3 },
  { type: "design", source: "\\blogo\\b", weight: 3 },
  { type: "design", source: "\\bmockup\\b", weight: 3 },
  { type: "design", source: "\\bwireframe\\b", weight: 3 },
  { type: "design", source: "\\bfigma\\b", weight: 3 },
  { type: "design", source: "\\blanding page\\b", weight: 3 },
  { type: "design", source: "\\btypography\\b", weight: 2 },
  { type: "design", source: "\\bicon\\b", weight: 2 },
  { type: "design", source: "\\bcss\\b", weight: 2 },
  { type: "design", source: "\\bcolor palette\\b", weight: 2 },

  // learning
  { type: "learning", source: "解释", weight: 4 },
  { type: "learning", source: "讲解", weight: 4 },
  { type: "learning", source: "教我", weight: 4 },
  { type: "learning", source: "讲讲", weight: 3 },
  { type: "learning", source: "讲一下", weight: 3 },
  { type: "learning", source: "入门", weight: 3 },
  { type: "learning", source: "教程", weight: 3 },
  { type: "learning", source: "学习", weight: 2 },
  { type: "learning", source: "原理", weight: 2 },
  { type: "learning", source: "怎么理解", weight: 2 },
  { type: "learning", source: "通俗", weight: 2 },
  { type: "learning", source: "区别", weight: 2 },
  { type: "learning", source: "新手", weight: 2 },
  { type: "learning", source: "讲人话", weight: 3 },
  { type: "learning", source: "说人话", weight: 3 },
  { type: "learning", source: "学", weight: 1 },
  { type: "learning", source: "\\bexplain\\w*\\b", weight: 4 },
  { type: "learning", source: "\\beli5\\b", weight: 3 },
  { type: "learning", source: "\\bteach\\b", weight: 3 },
  { type: "learning", source: "\\btutorial\\b", weight: 3 },
  { type: "learning", source: "\\bwalk me through\\b", weight: 3 },
  { type: "learning", source: "\\bconcept\\b", weight: 2 },
  { type: "learning", source: "\\blearn\\w*\\b", weight: 1 },
  { type: "learning", source: "\\bunderstand\\b", weight: 1 },

  // agent
  { type: "agent", source: "多智能体", weight: 4 },
  { type: "agent", source: "智能体", weight: 3 },
  { type: "agent", source: "自动化", weight: 3 },
  { type: "agent", source: "工作流", weight: 3 },
  { type: "agent", source: "帮我整理", weight: 3 },
  { type: "agent", source: "整理", weight: 2 },
  { type: "agent", source: "找出", weight: 2 },
  { type: "agent", source: "汇总成表", weight: 4 },
  { type: "agent", source: "(?<!重)比较", weight: 4 },
  { type: "agent", source: "行程", weight: 3 },
  { type: "agent", source: "\\bclaude code\\b", weight: 4 },
  { type: "agent", source: "\\borgani[sz]e\\w*\\b", weight: 3 },
  { type: "agent", source: "\\bagents?\\b", weight: 3 },
  { type: "agent", source: "\\bagentic\\b", weight: 3 },
  { type: "agent", source: "\\bautomation\\b", weight: 3 },
  { type: "agent", source: "\\bautomate\\w*\\b", weight: 3 },
  { type: "agent", source: "\\bworkflow\\b", weight: 3 },
  { type: "agent", source: "\\bmcp\\b", weight: 3 },
  { type: "agent", source: "\\borchestrat\\w*\\b", weight: 3 },
  { type: "agent", source: "\\bsubagent\\w*\\b", weight: 3 },
  { type: "agent", source: "\\bcodex\\b", weight: 2 },
  { type: "agent", source: "\\bcursor\\b", weight: 2 },
];

const COMPILED: Array<Rule & { pattern: RegExp }> = RULES.map((rule) => ({
  ...rule,
  pattern: /[\p{Script=Han}]/u.test(rule.source)
    ? new RegExp(rule.source)
    : new RegExp(rule.source, "i"),
}));

const GREETING =
  /^(?:hi|hello|hey|yo|hiya|你好|您好|嗨|哈喽|哈啰|在吗|早上好|下午好|晚上好|早安|晚安|大家好)[\s,，!！。.~～?？]*$/i;
const THANKS =
  /^(?:thanks|thank you|thank u|thx|ty|much appreciated|多谢|谢谢|谢了|感谢|辛苦了)(?:[\s,，!！。.~～]*(?:a lot|so much|again|you|啦|了|哈|呀|啊|老板))?[\s,，!！。.~～]*$/i;
const ACK =
  /^(?:ok|okay|k|好的|好滴|好|收到|了解|明白|嗯+|行|可以|没问题)[\s,，!！。.~～]*$/i;

// A follow-up inside an ongoing conversation ("go on", "继续", "再来一个"): nothing to ask about.
const CONTINUE =
  /^(?:(?:ok|okay|yes|yeah|sure|好的?|嗯|行)[\s,，.!！]*)?(?:(?:please\s+)?(?:go on|continue|keep going|carry on|next|more|go ahead)|继续|接着(?:说|写|来)?|请继续|再来一?个|下一个|往下(?:说|写))(?:\s+please)?[\s,，!！。.~～]*$/i;

const FACTUAL_CN =
  /^(?:什么是|啥是|是什么|是谁|哪个|哪一个|哪里|哪儿|什么时候|多少|多大|为什么|为何|怎么读|什么意思|定义|请问)/;
const FACTUAL_EN = /^(?:what|who|when|where|which|why|how (?:many|much|old|long|far|tall|big))\b/i;

const TASK_VERB_CN =
  /(帮我|帮忙|请帮|替我|给我|写|生成|做一个|做一份|修改|优化|分析|翻译|总结|整理|设计|实现|制作|规划|列出|对比|推荐|检查|审查|创建|搭建|运行|跑一下)/;
const TASK_VERB_EN =
  /\b(?:help|write|create|generate|make|build|refactor|debug|fix|analyze|analyse|summari[sz]e|translate|design|implement|draft|review|check|find|list|compare|recommend|improve|explain|convert|merge|clean)\b/i;

function detectTypes(text: string): TaskType[] {
  const scores = new Map<TaskType, number>();
  for (const rule of COMPILED) {
    if (rule.pattern.test(text)) {
      scores.set(rule.type, (scores.get(rule.type) ?? 0) + rule.weight);
    }
  }
  const order = (type: TaskType) => TASK_TYPES.indexOf(type);
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || order(a[0]) - order(b[0]))
    .map(([type]) => type);
}

function countHan(text: string): number {
  let count = 0;
  for (const char of text) {
    if (/\p{Script=Han}/u.test(char)) count += 1;
  }
  return count;
}

function countLatinWords(text: string): number {
  return (text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) ?? []).length;
}

export function classify(text: string): Classification {
  const value = text.trim();
  if (value.length === 0) return { types: ["general"], trivial: true };

  const detected = detectTypes(value).slice(0, 3);
  const matched = detected.length > 0;

  const han = countHan(value);
  const words = countLatinWords(value);
  const short = han > 0 ? han < 6 : words < 4;

  const factualQuestion = !matched && (FACTUAL_CN.test(value) || FACTUAL_EN.test(value));
  const hasTaskVerb = TASK_VERB_CN.test(value) || TASK_VERB_EN.test(value);

  // Short chatter is trivial; short task prompts still get rewritten.
  const trivial =
    GREETING.test(value) ||
    THANKS.test(value) ||
    ACK.test(value) ||
    CONTINUE.test(value) ||
    (short && !matched) ||
    (factualQuestion && !hasTaskVerb);

  return { types: matched ? detected : ["general"], trivial };
}
