# Privacy Policy — Seize Your Attention

Effective date: 2026-12-09

Seize Your Attention is an open-source Chrome and Edge browser extension (Manifest V3, MIT licensed; GitHub: `Bumo666/seize-your-attention`). This policy explains how the extension handles data.

## 1. What data is processed

When you use the extension, it processes:

- The text in the currently focused text box on the page.
- The answers you provide in the extension's panel.
- Your local settings: endpoint URL, model name, API key, mode (Ask or Rewrite), and mock switch.

## 2. When data is processed

Data is processed only when you explicitly press the `Alt+Shift+S` hotkey while focused in a text box, and when you interact with the extension's panel. Nothing is read or sent automatically. Text is inserted into the page only after you press `Ctrl+Enter` or `Enter`, and `Ctrl+Z` restores the original text.

In Mock mode, no API key is needed and no network requests are made.

## 3. Where data goes

When Mock mode is off and you press the hotkey, the text of the focused box (and your answers in the panel) is sent directly to the single OpenAI-compatible endpoint you configured, and nowhere else.

There is no developer server. None of your text, answers, or settings are sent to the extension's developers.

## 4. Storage

Your settings (endpoint URL, model name, API key, mode, and mock switch) are stored only in `chrome.storage.local` on your device and are not synced across devices.

Your API key is used only by the extension's background service worker.

## 5. What is never collected

- Password, email, phone, URL, number, and credit-card fields are never read.
- No developer server is operated by the extension.
- No analytics, no tracking, no ads, and no selling of data.

## 6. Permissions

- `storage`: Stores your settings (endpoint URL, model name, API key, mode, and mock switch) in `chrome.storage.local` on your device only.
- `activeTab`: Grants temporary access to the active tab only after you press `Alt+Shift+S` so the extension can interact with the focused text box.
- `scripting`: Allows reading from and writing to the focused text box only after you press the hotkey.
- Optional host permission (user's configured endpoint): Requested when you save settings so the background service worker can send requests only to the single endpoint you configured.

## 7. Third-party endpoints

Seize Your Attention uses a bring-your-own-key (BYOK) model and connects only to the OpenAI-compatible endpoint you configure. Any data you send to that endpoint is governed by your chosen provider's own privacy policy and terms, not this policy.

## 8. Changes to this policy

Changes to this privacy policy will be published in the project's GitHub repository (`Bumo666/seize-your-attention`) with an updated effective date.

## 9. Contact

For questions or reports regarding this policy, please open an issue on GitHub at the project repository: `Bumo666/seize-your-attention`.

---

# 隐私政策 — Seize Your Attention

生效日期：2026-12-09

Seize Your Attention 是一款适用于 Chrome 与 Edge 的开源浏览器扩展（Manifest V3，MIT 许可；GitHub 仓库：`Bumo666/seize-your-attention`）。本政策说明扩展如何处理数据。

## 1. 处理的数据

在使用本扩展时，扩展会处理以下数据：

- 页面中当前焦点文本框内的文字。
- 你在扩展面板中选择或输入的回答。
- 你的本地设置：接口地址（endpoint URL）、模型名称、API Key、模式（提问模式或改写模式）以及模拟模式开关。

## 2. 何时处理数据

仅当你将光标置于文本框并主动按下 `Alt+Shift+S` 快捷键（以及在随后的面板中操作）时，扩展才会处理数据。扩展不会在后台自动读取或发送任何内容。只有在你按下 `Ctrl+Enter` 或 `Enter` 后，内容才会被插入页面；按 `Ctrl+Z` 可恢复原文。

启用模拟模式（Mock mode）时，无需填写 API Key，且不会发起任何网络请求。

## 3. 数据去向

当未启用模拟模式且你按下快捷键时，当前焦点文本框中的文字（以及你在面板中的回答）仅会直接发送到你所配置的唯一 OpenAI 兼容接口，不会发送到其他任何地方。

本扩展没有开发者服务器。你的文本、回答和设置都不会发送到扩展开发者处。

## 4. 存储方式

你的设置（接口地址、模型名称、API Key、模式、模拟模式开关）仅保存在本设备的 `chrome.storage.local` 中，不会跨设备同步。

你的 API Key 仅由扩展的后台 Service Worker 使用。

## 5. 绝不收集的数据

- 绝不读取密码、邮箱、电话、网址、数字及信用卡类型的输入框。
- 无开发者服务器。
- 无统计分析、无追踪、无广告、不出售数据。

## 6. 权限说明

- `storage`：仅在本设备的 `chrome.storage.local` 中保存你的设置（接口地址、模型名称、API Key、模式、模拟模式开关）。
- `activeTab`：仅在你按下 `Alt+Shift+S` 后授予对当前活动标签页的临时访问权限，以便扩展与当前焦点文本框交互。
- `scripting`：仅在你按下快捷键后用于读取和写入当前焦点文本框。
- 可选主机权限（用户自定义接口地址）：仅在你保存设置时请求，用于让后台 Service Worker 仅向你配置的唯一接口发起请求。

## 7. 第三方接口说明

Seize Your Attention 采用自带密钥（BYOK）模式，仅连接到你自行配置的 OpenAI 兼容接口。发送至该接口的任何数据均受你所选服务提供方自身的隐私政策与条款约束，而非本政策。

## 8. 政策变更

本隐私政策的更新将发布于项目 GitHub 仓库（`Bumo666/seize-your-attention`），并同步更新生效日期。

## 9. 联系方式

如对本隐私政策有疑问或需要反馈，请在项目 GitHub 仓库提交 Issue：`Bumo666/seize-your-attention`。
