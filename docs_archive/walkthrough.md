# Walkthrough - Prompt Pilot Chrome Extension

We have built a fully featured, state-of-the-art **Prompt Pilot** Manifest V3 Chrome Extension. It is ready to load directly into Google Chrome.

---

## 📂 File Architecture Index

All files have been written directly to your workspace: [Prompt_pilot extension](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension):

1. **[manifest.json](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/manifest.json)**: Declares permissions (`storage`), content script matching rules, background worker, and default popup assets.
2. **[background.js](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/background.js)**: Holds the optimized 8 profession prompts (with Hinglish mode support) and performs secure asynchronous API requests to the Gemini API using dynamic settings substitutions.
3. **[content.js](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/content.js)**: Injects the floating "Magic Wand" trigger inside inputs/textareas on ChatGPT, Claude, and Gemini with an inline quick-select grid.
4. **[popup.html](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/popup.html)**: Custom two-panel navigation structure for prompt enhancement and settings management.
5. **[popup.css](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/popup.css)**: Visual engine with premium dark space glassmorphic designs, sliding tab indicators, card scales, and glowing neon sliders.
6. **[popup.js](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/popup.js)**: Handles UI interactions, toggles key visibilities, and passes messages to `background.js` for API fetches.
7. **[Persona.md](file:///Users/mohitsharma/Documents/Prompt_pilot%20extension/Persona.md)**: Your offline optimized prompt-engineering design system reference document.

---

## 🛠️ Step-by-Step Loading Instructions

Follow these simple steps to install and run the extension on your Google Chrome browser:

### Step 1: Open Chrome Extension Panel
1. Open Google Chrome.
2. Navigate to `chrome://extensions/` by typing it in your URL bar and hitting Enter.

### Step 2: Enable Developer Mode
1. In the top-right corner of the Extensions page, toggle the **Developer mode** switch to **ON**.

### Step 3: Load the Extension
1. In the top-left corner, click the **Load unpacked** button.
2. Select your extension directory:
   `/Users/mohitsharma/Documents/Prompt_pilot extension`
3. Click **Select** (or **Open**). 

> [!NOTE]
> Prompt Pilot will now appear as an active extension card on your screen with zero manifest errors!

---

## 🧪 Testing the Extension

### 1. Set Up Your API Key
1. Click the puzzle icon in your Chrome toolbar and pin **Prompt Pilot**.
2. Click the **Prompt Pilot** icon to open the popup.
3. If you don't have an API key saved, the extension will automatically slide you to the **Settings** tab.
4. Paste a valid **Gemini API Key** (you can create a free tier key at [Google AI Studio](https://aistudio.google.com/)).
5. Configure your optional profile settings (e.g., your default Freelancer Niche or Grade Level) and click **Save Configuration**.
6. The popup will automatically slide back to the **Enhancer** tab!

### 2. Test in the Extension Popup
1. In the **Enhancer** tab, type a rough prompt (e.g., *"write a cold email"* or *"explain gravity"*).
2. Select a target **Persona** (e.g., **Sales** or **Student**).
3. If you typed in a mix of Hindi and English, toggle **Hinglish Mode** ON.
4. Click **Pilot Prompt**. 
5. See the optimized prompt appear in the scrollable result window! Click **Copy** to copy it instantly.

### 3. Test In-Page on ChatGPT, Claude, or Gemini
1. Navigate to [ChatGPT](https://chatgpt.com), [Claude](https://claude.ai), or [Gemini](https://gemini.google.com).
2. Focus on the main message input textarea.
3. You will see a beautiful **floating purple Magic Wand** appear in the bottom-right of the input box!
4. Type a rough prompt directly into the chatbox.
5. Click the Wand button to reveal the glassmorphic persona menu.
6. Click a persona. The text input will pulse with a glow while processing and **automatically replace your rough text in-place** with the optimized prompt, ready to send!
