# Chrome Web Store Listing (English)

## Name

Seize Your Attention

## Short description

Press Alt+Shift+S in a text box to answer 0–3 short multiple-choice questions and append your answers to your text.

## Detailed description

Seize Your Attention is an open-source Chrome and Edge extension (Manifest V3, MIT licensed).

In Ask mode (the default), pressing Alt+Shift+S reads the text in the focused text box and asks 0–3 short multiple-choice questions about facts only you know, such as "Do cancelled orders count?". After you press Ctrl+Enter, your answers are appended to your original text. Your original text is never edited.

An optional Rewrite mode is available in settings. It suggests a rewritten prompt with a reason and source for each addition.

Details:
- Questions come from 53 "intake cards" distilled from poteto's pstack (MIT) and Anthropic's prompting docs (paraphrased); each question links its source.
- Nothing is sent automatically. You must press Ctrl+Enter or Enter to insert, and Ctrl+Z restores the original text.
- Works with your own API key for any OpenAI-compatible endpoint (BYOK). Mock mode works without a key and makes no network requests; mock results are clearly labelled.
- Only when you press the hotkey is the text of the focused box (and your answers in the panel) sent, and only to the single endpoint you configured.
- Password, email, phone, URL, number, and credit-card fields are never read.
- Settings (endpoint URL, model name, API key, mode, and mock switch) are stored in chrome.storage.local on your device only and are not synced. The API key is used only by the background service worker.
- No developer server, no analytics, no tracking, no ads, and no selling data.

Source code and issues: GitHub Bumo666/seize-your-attention

## Single purpose

Seize Your Attention reads the text in a focused text box when the user presses Alt+Shift+S to ask 0–3 short multiple-choice questions about facts only the user knows and append their answers to the original text, or optionally suggest a rewritten prompt in Rewrite mode. All requests run only on user action against the user's configured OpenAI-compatible endpoint or in offline mock mode.

## Permission justifications

- `storage`: Stores the user's settings (endpoint URL, model name, API key, mode, and mock switch) locally on the device in `chrome.storage.local` without syncing.
- `activeTab`: Grants temporary access to the active tab only after the user presses the Alt+Shift+S hotkey so the extension can interact with the focused text box.
- `scripting`: Injects the script needed to read text from and insert user-confirmed text into the focused text box only after the user presses the hotkey.
- Optional host permission (user's configured endpoint): Requested when the user saves settings so the background service worker can send requests only to the single OpenAI-compatible endpoint the user configured.

## Package to upload

Run `npm run pack:ext`. It builds the extension and writes `dist/store/seize-your-attention-<version>.zip`, with `manifest.json` at the root; this is the file the store upload form expects. The zip is about 430 KB, most of it the bundled Inter font. Bump `version` in `extension/manifest.json` before each new upload, because the store rejects a version it has already seen.
