# 🚀 Prompt Pilot Chrome Extension

Prompt Pilot is a powerful Manifest V3 Chrome Extension designed to elevate your AI prompts across popular LLM interfaces like ChatGPT, Claude, and Gemini. By leveraging the **Gemini 2.5 Flash API**, Prompt Pilot acts as your dynamic prompt engineering assistant directly within your workflow.

---

## ✨ Features

- **Direct Interface Integration:** Smoothly overlays on ChatGPT, Claude, and Gemini text input areas.
- **Dynamic Prompt Enhancement:** Instantly rewrite and optimize prompts using the power of Gemini.
- **Custom Personas:** Create, edit, and delete custom AI personas to align the prompt output with specific styles or roles (e.g., Writer, Developer, Analyst).
- **History Tracking & Export:** Access and review your previous enhanced prompts and export them as a single JSON file.
- **Keyboard Shortcuts:** Trigger enhancements quickly using the standard `Ctrl+Shift+Y` shortcut.
- **Hinglish Mode Support:** Tailor AI prompts specifically for bilingual / Hinglish communication.

---

## 🛠️ Installation & Setup

### 1. Clone or Download the Repository
Clone this repository to your local machine:
```bash
git clone https://github.com/YOUR_USERNAME/prompt-pilot-extension.git
cd prompt-pilot-extension
```

### 2. Install the Extension in Chrome
1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** using the toggle switch in the top-right corner.
3. Click on the **Load unpacked** button in the top-left corner.
4. Select the project directory (containing `manifest.json`).

### 3. Add your Gemini API Key
1. Click the Prompt Pilot icon in your browser toolbar.
2. Enter your **Gemini API Key** (supports both newer keys starting with `AQ...` and traditional keys starting with `AIza...`).
3. Click **Save** to initialize.

---

## 📁 Project Structure

```bash
├── manifest.json         # Extension configuration (Manifest V3)
├── background.js        # Background service worker (API calls & orchestration)
├── content.js           # Content script matching LLM inputs
├── popup.html           # Main popup interface UI
├── popup.css            # Popup stylesheet
├── popup.js             # Popup interaction and state logic
├── onboarding.html      # First-time onboarding flow layout
├── onboarding.js        # Onboarding script and key validation
├── privacy-policy.html  # Compliance privacy policy document
├── icons/               # Extension icons (16px, 48px, 128px)
└── docs_archive/        # Project design plans, reviews, and logs
```

---

## 🔒 Privacy & Security

Prompt Pilot communicates directly with the Google Gemini API using the API key you provide. All API key storage, custom personas, and configuration choices are stored securely on your local browser using `chrome.storage.local`. No personal data is collected, tracked, or sent to external servers.

---

## 📄 License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
