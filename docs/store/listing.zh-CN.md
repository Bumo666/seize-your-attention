# Chrome 应用商店上架文案（简体中文）

## 名称

Seize Your Attention

## 简短说明

在文本框中按 Alt+Shift+S，回答 0–3 个简短选择题并将回答追加到原文后，支持使用自己的 API Key。

## 详细说明

Seize Your Attention 是一款适用于 Chrome 与 Edge 的开源浏览器扩展（Manifest V3，MIT 许可）。

在默认的提问模式（Ask mode）下，在任意文本框中按下 Alt+Shift+S 后，扩展会读取当前焦点文本框中的文字，并提出 0–3 个只有你知道答案的简短选择题（例如“已取消的订单是否计入？”）。按下 Ctrl+Enter 后，你的回答会追加到原文之后，原文不会被修改。

设置中还提供可选的改写模式（Rewrite mode），可给出改写后的提示词建议，并为每处补充说明原因与来源。

说明：
- 问题来自 53 张“信息采集卡”（intake cards），提炼自 poteto 的 pstack（MIT 许可）并改写自 Anthropic 的提示词文档，每个问题均附带来源链接。
- 扩展不会自动发送或插入任何内容；必须由你按 Ctrl+Enter 或 Enter 确认插入，按 Ctrl+Z 可恢复原文。
- 支持使用你自己的 API Key 连接任意 OpenAI 兼容接口（BYOK）。同时提供模拟模式（Mock mode），无需 Key 且不发起任何网络请求，模拟结果会明确标注。
- 仅当你按下快捷键时，当前焦点文本框中的文字（以及你在面板中的回答）才会发送到你所配置的唯一接口，不会发送到其他任何位置。
- 绝不读取密码、邮箱、电话、网址、数字及信用卡类型的输入框。
- 设置项（接口地址、模型名称、API Key、模式、模拟模式开关）仅保存在本设备的 chrome.storage.local 中，不进行跨设备同步；API Key 仅由扩展的后台 Service Worker 使用。
- 无开发者服务器，无统计分析，无追踪，无广告，不出售数据。

源码与问题反馈：GitHub 仓库 Bumo666/seize-your-attention

## 单一用途

Seize Your Attention 在用户按下 Alt+Shift+S 时读取当前焦点文本框中的内容，提出 0–3 个只有用户自己知道的简短选择题并将回答追加到原文后，或在可选的改写模式下提供附带原因与来源的提示词改写建议。所有请求仅在用户主动触发后发送至用户自行配置的 OpenAI 兼容接口，或完全在无网络的模拟模式下运行。

## 权限说明

- `storage`：仅在本设备的 `chrome.storage.local` 中保存用户设置（接口地址、模型名称、API Key、模式及模拟模式开关），不进行跨设备同步。
- `activeTab`：仅在用户按下 Alt+Shift+S 快捷键后授予对当前活动标签页的访问权限，以便扩展与当前焦点文本框交互。
- `scripting`：仅在用户按下快捷键后注入所需脚本，用于读取当前焦点文本框的文字并将用户确认后的内容插入其中。
- 可选主机权限（用户自定义接口地址）：仅在用户保存设置时请求，用于让后台 Service Worker 仅向用户配置的唯一 OpenAI 兼容接口发起请求。

## 上传用的压缩包

运行 `npm run pack:ext`：先构建插件，再生成 `dist/store/seize-your-attention-<版本号>.zip`（`manifest.json` 在压缩包根目录），这就是商店上传页面要的文件。包约 430 KB，大头是内置的 Inter 字体。每次重新上传前，先把 `extension/manifest.json` 里的 `version` 加一，商店不接受重复的版本号。
