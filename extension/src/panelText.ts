// Every word the panel shows, in the language of the prompt being rewritten. Pure, so the
// wording can be unit-tested without a DOM.

export type Lang = "zh" | "en";

export interface Labels {
  rewriting: string;
  unchanged: string;
  additionsTitle: string;
  accept: string;
  dismiss: string;
  copy: string;
  copied: string;
  copyFailed: string;
  openSettings: string;
  acceptHint: string;
  dismissHint: string;
  copyHint: string;
  draftChanged: string;
  draftChangedNote: string;
  blocked: string;
  blockedNote: string;
  boxGone: string;
  boxGoneNote: string;
  undo: string;
  replaced: string;
  restored: string;
  keptEdits: string;
  productName: string;
  source: string;
  noTextTarget: string;
  privateField: string;
  emptyBox: string;
  targetGone: string;
  noApiKey: string;
  cardsLoadFailed: string;
  requestFailed: string;
  badRequest: string;
  apiKeyRejected: string;
  endpointForbidden: string;
  endpointNotFound: string;
  timedOut: string;
  noUsableApiKey: string;
  unreadableReply: string;
  networkFailed: string;
  asking: string;
  /** The loading line after a few seconds (ask mode): the model is now writing the questions. */
  waitHint: string;
  /** The loading line once the wait is long: reassurance, not a stopwatch. */
  waitSlow: string;
  /** Loading footer: the dismiss button reads "Cancel" while a request is in flight. */
  cancel: string;
  cancelHint: string;
  /** Under "already clear": the panel closes by itself. */
  clearNote: string;
  alreadyClear: string;
  previewTitle: string;
  orType: string;
  commonSense: string;
  insert: string;
  insertHint: string;
  askCopy: string;
  askReplaced: string;
  askDraftChanged: string;
  askBlocked: string;
  askBoxGone: string;
  mockBadge: string;
  tryMock: string;
}

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

export function detectLang(text: string): Lang {
  return CJK.test(text) ? "zh" : "en";
}

const EN: Labels = {
  rewriting: "Rewriting…",
  unchanged: "Already clear — nothing to add",
  additionsTitle: "What was added and why",
  accept: "Accept",
  dismiss: "Dismiss",
  copy: "Copy rewrite",
  copied: "Copied",
  copyFailed: "Copy failed — select the text above",
  openSettings: "Open settings",
  acceptHint: "Enter / Tab to accept · Esc to dismiss",
  dismissHint: "Esc to dismiss",
  copyHint: "Esc to dismiss",
  draftChanged: "Your draft changed — copy the rewrite instead",
  draftChangedNote: "",
  blocked: "This site doesn't allow automatic insert",
  blockedNote: "Copy the text below and paste it into the box.",
  boxGone: "The text box is gone — copy the rewrite instead",
  boxGoneNote: "",
  undo: "Undo",
  replaced: "Prompt replaced.",
  restored: "Original prompt restored.",
  keptEdits: "You edited after accepting, so the original was not restored.",
  productName: "Seize Your Attention",
  source: "source",
  noTextTarget: "Click into a text box first, then press the shortcut again.",
  privateField: "This field looks private, so it is never read. Click your chat box and try again.",
  emptyBox: "The box is empty — type your rough prompt first.",
  targetGone: "The text box is gone. Click into it and press the shortcut again.",
  noApiKey: "No API key yet. Add one in Settings, or try mock mode first.",
  cardsLoadFailed: "The card library could not be loaded. Reload the extension and try again.",
  requestFailed: "Something went wrong. Try again.",
  badRequest: "The model rejected the request (HTTP 400). Check the model and reasoning settings in Settings.",
  apiKeyRejected: "The API key was rejected (HTTP 401). Check it in Settings.",
  endpointForbidden: "The endpoint refused the request (HTTP 403). Check the key and model in Settings.",
  endpointNotFound: "The endpoint was not found (HTTP 404). Check the Base URL in Settings.",
  timedOut: "The model did not answer in time. Try again or check the Base URL in Settings.",
  noUsableApiKey: "No usable API key. Add one in Settings.",
  unreadableReply: "The model's reply could not be read. Try again or switch models in Settings.",
  networkFailed: "Could not reach the model endpoint. Check the Base URL and your network.",
  asking: "Checking what's missing…",
  waitHint: "Drafting 1–3 quick questions…",
  waitSlow: "This model takes a while — almost there…",
  cancel: "Cancel",
  cancelHint: "Esc to cancel",
  clearNote: "Closing shortly · Esc to close",
  alreadyClear: "Already clear — ready to send",
  previewTitle: "Prompt preview",
  orType: "or type…",
  commonSense: "common sense",
  insert: "Insert",
  insertHint: "Ctrl+Enter insert · Tab next · Esc close",
  askCopy: "Copy composed prompt",
  askReplaced: "Added to your prompt",
  askDraftChanged: "You edited the box while waiting, so nothing was written — copy the prompt below",
  askBlocked: "This site doesn't allow automatic insert — copy the prompt below and paste it",
  askBoxGone: "The text box is gone — copy the prompt below and paste it",
  mockBadge: "Mock · no AI call",
  tryMock: "Try mock mode",
};

const ZH: Labels = {
  rewriting: "正在改写…",
  unchanged: "已经够清楚了，没有要补的",
  additionsTitle: "补充了什么，为什么",
  accept: "采用",
  dismiss: "关闭",
  copy: "复制改写结果",
  copied: "已复制",
  copyFailed: "复制失败，请手动选中上面的文字",
  openSettings: "打开设置",
  acceptHint: "回车 / Tab 采用 · Esc 关闭",
  dismissHint: "Esc 关闭",
  copyHint: "Esc 关闭",
  draftChanged: "草稿已更改，请复制改写结果",
  draftChangedNote: "你在改写期间又动了草稿，所以没有写回，请复制改写结果。",
  blocked: "这个网站不允许自动写入",
  blockedNote: "请复制下面的改写结果，手动粘贴到输入框。",
  boxGone: "输入框已经不在页面上了，请复制改写结果",
  boxGoneNote: "输入框已经不在页面上了，请复制改写结果。",
  undo: "撤销",
  replaced: "已替换为改写结果。",
  restored: "已恢复原提示词。",
  keptEdits: "你在采用后又改过了，所以没有恢复原提示词。",
  productName: "Seize Your Attention",
  source: "来源",
  noTextTarget: "请先点击文本框，再按快捷键。",
  privateField: "这个输入框看起来是私密信息，插件不会读取。请点击聊天输入框再试。",
  emptyBox: "输入框是空的，请先写下粗略的提示词。",
  targetGone: "输入框已经不在页面上了，请重新点击输入框并按快捷键。",
  noApiKey: "还没配置接口密钥。去设置里填写，或先用模拟模式体验。",
  cardsLoadFailed: "卡片库加载失败，请重新加载扩展后重试。",
  requestFailed: "操作失败，请重试。",
  badRequest: "模型拒绝了请求（状态码 400），请到设置里检查模型和推理配置。",
  apiKeyRejected: "接口密钥被拒绝了（状态码 401），请到设置里检查。",
  endpointForbidden: "接口拒绝了请求（状态码 403），请到设置里检查密钥和模型。",
  endpointNotFound: "找不到接口（状态码 404），请到设置里检查接口地址。",
  timedOut: "模型没有及时响应，请重试或到设置里检查接口地址。",
  noUsableApiKey: "还没有可用的接口密钥，请到设置里填写。",
  unreadableReply: "无法读取模型的回复，请重试或到设置里更换模型。",
  networkFailed: "无法连接模型接口，请检查接口地址和网络。",
  asking: "正在看缺了什么…",
  waitHint: "正在整理 1–3 个关键问题…",
  waitSlow: "这个模型想得久一点，马上就好…",
  cancel: "取消",
  cancelHint: "Esc 取消",
  clearNote: "即将自动收起 · Esc 关闭",
  alreadyClear: "已经够清楚了，可以直接发送",
  previewTitle: "补充后的提示词",
  orType: "或者自己写…",
  commonSense: "常识",
  insert: "插入",
  insertHint: "Ctrl+回车 插入 · Tab 切换 · Esc 关闭",
  askCopy: "复制补充后的提示词",
  askReplaced: "已补充到输入框",
  askDraftChanged: "等待期间你改过输入框，为免覆盖没有写入，请复制下面的提示词",
  askBlocked: "这个网站不允许自动写入，请复制下面的提示词，手动粘贴",
  askBoxGone: "找不到原来的输入框了，请复制下面的提示词，手动粘贴",
  mockBadge: "模拟模式 · 未调用 AI",
  tryMock: "先试用模拟模式",
};

export function labelsFor(lang: Lang): Labels {
  return lang === "zh" ? ZH : EN;
}

export interface TagSource {
  title: string;
  titleZh: string;
}

/** Chinese prompts get the card's Chinese title; English prompts get the English one. */
export function additionTag(addition: TagSource, lang: Lang): string {
  if (lang !== "zh") return addition.title;
  return addition.titleZh !== "" ? addition.titleZh : addition.title;
}

export function privacyLine(host: string, lang: Lang = "en", mock = false): string {
  if (mock) return lang === "zh" ? "模拟模式：不发送任何内容" : "Mock mode: nothing is sent";
  if (host === "") return "";
  return lang === "zh" ? `只发送到 ${host}` : `Sent only to ${host}`;
}

const ERROR_LABEL_KEYS = [
  "noTextTarget",
  "privateField",
  "emptyBox",
  "targetGone",
  "noApiKey",
  "cardsLoadFailed",
  "requestFailed",
  "badRequest",
  "apiKeyRejected",
  "endpointForbidden",
  "endpointNotFound",
  "timedOut",
  "noUsableApiKey",
  "unreadableReply",
  "networkFailed",
] as const;

/** Translate the panel model's fixed errors, retaining any unknown technical detail. */
export function localizedError(raw: string, lang: Lang): string {
  if (/^Model endpoint returned HTTP 400\b/.test(raw)) return labelsFor(lang).badRequest;
  if (lang === "en") return raw;
  for (const key of ERROR_LABEL_KEYS) {
    if (EN[key] === raw) return ZH[key];
  }
  return raw === "" ? ZH.requestFailed : `${ZH.requestFailed} ${raw}`;
}
