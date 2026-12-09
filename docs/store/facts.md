# Facts for store listing and privacy policy (source of truth, written by the project lead)

- Name: Seize Your Attention. Chrome / Edge extension, Manifest V3, MIT licensed, open source (GitHub: Bumo666/seize-your-attention).
- What it does: in any text box, press Alt+Shift+S. Ask mode (default): it reads the text in the focused box, asks the
  user 0–3 short multiple-choice questions about facts only they know (e.g. "Do cancelled orders count?"), and
  appends the user's answers to their original text after they press Ctrl+Enter. The original text is never edited.
  Rewrite mode (optional, in settings): suggests a rewritten prompt with a reason and source for each addition.
- Questions come from 53 "intake cards" distilled from poteto's pstack (MIT) and Anthropic's prompting docs
  (paraphrased); each question links its source.
- Never sends anything automatically; the user must press Ctrl+Enter / Enter to insert; Ctrl+Z restores the original.
- Works with the user's own API key for any OpenAI-compatible endpoint (BYOK). Mock mode works without a key and
  makes no network requests; results are clearly labelled.
- Data flow: only when the user presses the hotkey, the text of the focused box (and the user's answers in the panel)
  is sent to the single endpoint the user configured, and nowhere else. No developer server, no analytics, no
  tracking, no ads, no selling data. Password, email, phone, URL, number and credit-card fields are never read.
- Storage: settings (endpoint URL, model name, API key, mode, mock switch) are stored in chrome.storage.local on the
  user's device only, not synced. The API key is used only by the extension's background service worker.
- Permissions: storage (settings), activeTab + scripting (read/write the focused box only after the hotkey),
  optional host permission for the user's own endpoint (requested when the user saves settings).
- Contact: GitHub issues on the repository.
