# Content Script - Implementation Guide for Improvements

This guide provides ready-to-implement solutions for the security, performance, and reliability issues found in `content.js`.

---

## 🔴 CRITICAL FIX #1: DOM XSS Vulnerability

### Issue
The diagnostics rendering uses `innerHTML` with user-controlled data from the API.

### Implementation

**File:** `content.js`
**Location:** Replace the `renderDiagnostics` function (around line 839-855)

```javascript
/**
 * Safely render diagnostic changes
 * @param {HTMLElement} panel - Panel container
 * @param {Object} diagnostics - Diagnostics object from API
 */
function renderDiagnostics(panel, diagnostics) {
  const chips = panel.querySelector("#pp-diag-chips");
  const list = panel.querySelector("#pp-diag-list");
  const summary = panel.querySelector("#pp-diag-summary");
  const countEl = panel.querySelector("#pp-diag-count");

  // Clear safely
  chips.innerHTML = "";
  list.innerHTML = "";

  const changes = diagnostics.changes || [];
  countEl.textContent = changes.length > 0 ? `(${changes.length} improvements)` : "";

  const categoryIcons = {
    Specificity: "🎯", Structure: "📐", Clarity: "💎", Context: "🧩",
    Constraints: "🔒", Format: "📋", Tone: "🎨", Examples: "💡",
    Completeness: "✅", General: "✨"
  };

  changes.forEach(c => {
    // Safe chip creation with textContent
    const chip = document.createElement("span");
    chip.className = "pp-diag-chip";
    chip.textContent = `${categoryIcons[c.category] || "✨"} +${c.category}`;
    chips.appendChild(chip);

    // Safe list item creation with textContent
    const li = document.createElement("li");
    
    const catSpan = document.createElement("span");
    catSpan.className = "pp-diag-cat";
    catSpan.textContent = c.category;
    
    const descSpan = document.createElement("span");
    descSpan.textContent = c.description;
    
    li.appendChild(catSpan);
    li.appendChild(descSpan);
    list.appendChild(li);
  });

  // Safe summary text
  summary.textContent = diagnostics.summary || "";
}
```

---

## 🔴 CRITICAL FIX #2: Validate Message Responses

### Implementation

**Add this validation function** at the top of the file (after the CONFIG section):

```javascript
/**
 * Validates response from background script
 * @param {Object} response - Response object
 * @throws {Error} If validation fails
 * @returns {boolean} True if valid
 */
function validateApiResponse(response) {
  const errors = [];
  
  // Basic structure
  if (!response) {
    throw new Error('No response received from background script');
  }
  if (typeof response !== 'object') {
    throw new Error('Response is not an object');
  }
  
  // Success flag
  if (typeof response.success !== 'boolean') {
    errors.push('success must be a boolean');
  }
  
  // If successful, check required fields
  if (response.success) {
    if (typeof response.improvedPrompt !== 'string') {
      errors.push('improvedPrompt must be a string');
    }
    if (response.improvedPrompt && response.improvedPrompt.length === 0) {
      errors.push('improvedPrompt cannot be empty');
    }
  }
  
  // Validate scoring if present
  if (response.scoring) {
    if (typeof response.scoring !== 'object') {
      errors.push('scoring must be an object');
    }
    if (!Number.isFinite(response.scoring.before?.total)) {
      errors.push('scoring.before.total must be a number');
    }
    if (!Number.isFinite(response.scoring.after?.total)) {
      errors.push('scoring.after.total must be a number');
    }
    if (response.scoring.before?.total < 0 || response.scoring.before?.total > 100) {
      errors.push('scoring.before.total must be 0-100');
    }
    if (response.scoring.after?.total < 0 || response.scoring.after?.total > 100) {
      errors.push('scoring.after.total must be 0-100');
    }
  }
  
  // Validate diagnostics if present
  if (response.diagnostics) {
    if (typeof response.diagnostics !== 'object') {
      errors.push('diagnostics must be an object');
    }
    if (!Array.isArray(response.diagnostics.changes)) {
      errors.push('diagnostics.changes must be an array');
    }
    response.diagnostics.changes.forEach((change, idx) => {
      if (typeof change.category !== 'string') {
        errors.push(`diagnostics.changes[${idx}].category must be a string`);
      }
      if (typeof change.description !== 'string') {
        errors.push(`diagnostics.changes[${idx}].description must be a string`);
      }
    });
    if (typeof response.diagnostics.summary !== 'string') {
      errors.push('diagnostics.summary must be a string');
    }
  }
  
  // Check for cache flag
  if (response.fromCache !== undefined && typeof response.fromCache !== 'boolean') {
    errors.push('fromCache must be a boolean');
  }
  
  if (errors.length > 0) {
    throw new Error(`Response validation failed: ${errors.join('; ')}`);
  }
  
  return true;
}
```

**Update `runEnhancement` function** (around line 892):

```javascript
async function runEnhancement(inputElement, widget, panel, origTextNode, enhancedTextNode) {
  if (state.isEnhancing) return;

  const rawText = (inputElement.isContentEditable ? (inputElement.innerText || inputElement.textContent) : inputElement.value) || "";

  if (!rawText.trim()) {
    showToast("Please type a prompt first.", "error");
    return;
  }

  state.isEnhancing = true;
  const wandBtn = widget.querySelector(".prompt-pilot-wand-btn");
  wandBtn.innerHTML = "";
  wandBtn.appendChild(createSpinnerSVG());
  wandBtn.disabled = true;
  inputElement.classList.add("pp-pulsing");

  origTextNode.value = rawText;
  enhancedTextNode.value = "✨ Enhancing your prompt...";
  panel.classList.add("show");

  // Reset score gauges
  panel.querySelector("#pp-score-before").textContent = "—";
  panel.querySelector("#pp-score-after").textContent = "—";
  panel.querySelector("#pp-gauge-before").style.background = "rgba(255,255,255,0.06)";
  panel.querySelector("#pp-gauge-after").style.background = "rgba(255,255,255,0.06)";
  panel.querySelector("#pp-diag-chips").innerHTML = "";
  panel.querySelector("#pp-diag-list").innerHTML = "";
  panel.querySelector("#pp-diag-summary").textContent = "";
  panel.querySelector("#pp-diag-count").textContent = "";

  try {
    const response = await new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error('Request timeout after 30 seconds'));
      }, 30000);

      chrome.runtime.sendMessage({
        action: "IMPROVE_PROMPT",
        rawPrompt: rawText,
        profession: state.lastPersona,
        useHinglish: detectHinglish(rawText),
        tone: state.tone,
        detail: state.detail,
        creativity: state.creativity
      }, (res) => {
        clearTimeout(timeoutId);
        
        if (chrome.runtime.lastError) {
          reject(new Error(`Extension error: ${chrome.runtime.lastError.message}`));
        } else if (!res) {
          reject(new Error('Empty response from background script'));
        } else {
          resolve(res);
        }
      });
    });

    // ✅ NEW: Validate response
    validateApiResponse(response);

    // Safe to use response now
    if (response && response.success && response.improvedPrompt) {
      enhancedTextNode.value = response.improvedPrompt;

      // Render scores
      const bScore = response.scoring?.before?.total || 0;
      const aScore = response.scoring?.after?.total || 0;
      renderScoreGauge(panel, bScore, aScore, response.fromCache);

      // Render diagnostics
      if (response.diagnostics) {
        renderDiagnostics(panel, response.diagnostics);
      }

      if (response.fromCache) {
        showToast("⚡ Returned from cache (instant!)", "success", 2000);
      }
    } else {
      throw new Error(response?.error || "Unknown error from background script");
    }
  } catch (e) {
    console.error('Enhancement failed:', e);
    
    // Provide specific error message
    let errorMsg = e.message;
    if (errorMsg.includes('timeout')) {
      errorMsg = 'Request timeout. Please try again.';
    } else if (errorMsg.includes('Extension error')) {
      errorMsg = `Extension error: ${errorMsg.split(':')[1]?.trim() || 'Unknown'}`;
    } else if (errorMsg.includes('validation failed')) {
      errorMsg = 'Invalid response from extension. Please refresh and try again.';
    }
    
    enhancedTextNode.value = `Error: ${errorMsg}`;
    showToast(errorMsg, "error", 4000);
  } finally {
    state.isEnhancing = false;
    wandBtn.innerHTML = "";
    wandBtn.appendChild(createWandSVG());
    wandBtn.disabled = false;
    inputElement.classList.remove("pp-pulsing");
  }
}
```

---

## 🔴 CRITICAL FIX #3: Mutation Observer Cleanup

### Implementation

**Replace the mutation observer section** (around line 1063-1074):

```javascript
// ═══════════════════════════════════════════
// SAFE MUTATION OBSERVER WITH CLEANUP
// ═══════════════════════════════════════════

class WidgetManager {
  constructor() {
    this.observer = null;
    this.debounceTimer = null;
    this.lastActiveInput = null;
    this.isPageUnloading = false;
    this.setupPageUnloadHandlers();
  }

  setupPageUnloadHandlers() {
    window.addEventListener('beforeunload', () => this.onPageUnload());
    window.addEventListener('unload', () => this.cleanup());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.cleanup();
      }
    });
  }

  start() {
    // Wait for page to be fully loaded
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.init());
    } else {
      this.init();
    }
  }

  init() {
    // Do initial check
    this.checkForInput();

    // Set up observer for future changes
    const observerConfig = {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['contenteditable'],
      characterData: false
    };

    this.observer = new MutationObserver(() => this.onMutation());
    
    // Only observe main content areas, not the entire document
    const mainContent = document.querySelector('main') || 
                       document.querySelector('[role="main"]') || 
                       document.body;
    
    this.observer.observe(mainContent, observerConfig);
  }

  onMutation() {
    if (this.isPageUnloading) return;
    
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    
    this.debounceTimer = setTimeout(() => {
      this.checkForInput();
    }, 800);  // Increased from 500ms to reduce frequency
  }

  checkForInput() {
    const input = findActiveInput();
    
    // Only attach if we found a new input
    if (input && input !== this.lastActiveInput) {
      this.lastActiveInput = input;
      attachWidget(input);
    }
  }

  onPageUnload() {
    this.isPageUnloading = true;
    this.cleanup();
  }

  cleanup() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.lastActiveInput = null;
  }
}

// Initialize
const widgetManager = new WidgetManager();
widgetManager.start();

// Keyboard shortcut listener (keep this as is)
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === "TOGGLE_PILOT") {
    const input = findActiveInput();
    if (!input) {
      showToast("No prompt input found on this page.", "error");
      return;
    }
    const widget = document.querySelector("." + CONFIG.WIDGET_CLASS);
    if (widget) {
      const wandBtn = widget.querySelector(".prompt-pilot-wand-btn");
      if (wandBtn) wandBtn.click();
    } else {
      attachWidget(input);
      setTimeout(() => {
        const w = document.querySelector("." + CONFIG.WIDGET_CLASS);
        const wb = w?.querySelector(".prompt-pilot-wand-btn");
        if (wb) wb.click();
      }, 200);
    }
  }
});
```

---

## 🟠 IMPORTANT FIX #4: Safe Toast Messages

### Implementation

**Replace the `showToast` function** (around line 437):

```javascript
/**
 * Safely display a toast message
 * @param {string} message - Message text (will be sanitized)
 * @param {string} type - "success" or "error"
 * @param {number} duration - Display duration in ms
 */
function showToast(message, type = "success", duration = 3500) {
  const toast = document.createElement("div");
  toast.className = `pp-toast ${type}`;
  
  // Create icon safely
  const icon = type === "success" ? "✅" : "⚠️";
  const iconSpan = document.createElement("span");
  iconSpan.textContent = icon;
  
  // Create message safely with textContent (not innerHTML)
  const messageSpan = document.createElement("span");
  messageSpan.textContent = message;  // ✅ Safe
  
  toast.appendChild(iconSpan);
  toast.appendChild(messageSpan);
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "ppFadeOut 0.3s forwards";
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, duration);
}
```

---

## 🟠 IMPORTANT FIX #5: Element Finder Optimization

### Implementation

**Replace the `findActiveInput` function** (around line 720):

```javascript
/**
 * Optimized input finder with caching and minimal DOM queries
 */
class InputFinder {
  constructor() {
    this.lastFoundInput = null;
    this.selectors = {
      chatgpt: "#prompt-textarea",
      claude: "div[contenteditable='true'].ProseMirror",
      gemini: [
        "rich-textarea div[contenteditable='true']",
        ".ql-editor[contenteditable='true']",
        "div.ql-editor",
        ".text-input-field_textarea-wrapper div[contenteditable='true']"
      ]
    };
  }

  find() {
    // Check cached element first
    if (this.lastFoundInput && this.isElementValid(this.lastFoundInput)) {
      return this.lastFoundInput;
    }

    // Try ChatGPT
    let el = this.findBySelector(this.selectors.chatgpt);
    if (el) return this.cache(el);

    // Try Claude
    el = this.findBySelector(this.selectors.claude);
    if (el) return this.cache(el);

    // Try Gemini selectors
    for (const selector of this.selectors.gemini) {
      el = this.findBySelector(selector);
      if (el) return this.cache(el);
    }

    // Generic fallback with better selector
    el = this.findGenericInput();
    if (el) return this.cache(el);

    return null;
  }

  findBySelector(selector) {
    try {
      const el = document.querySelector(selector);
      return el && this.isElementValid(el) ? el : null;
    } catch (e) {
      return null;
    }
  }

  isElementValid(el) {
    if (!el || !document.contains(el)) return false;

    try {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }

      const rect = el.getBoundingClientRect();
      return rect.height > 20 && rect.width > 80;
    } catch {
      return false;
    }
  }

  findGenericInput() {
    try {
      // More specific fallback selector
      const selector = "textarea[placeholder*='prompt' i], textarea[placeholder*='message' i], div[contenteditable='true'][role='textbox']";
      const elements = document.querySelectorAll(selector);

      for (const el of elements) {
        if (this.isElementValid(el)) {
          return el;
        }
      }
    } catch {
      // Final fallback - very broad
      for (const el of document.querySelectorAll("textarea, div[contenteditable='true']")) {
        if (this.isElementValid(el)) {
          return el;
        }
      }
    }

    return null;
  }

  cache(el) {
    this.lastFoundInput = el;
    return el;
  }

  invalidateCache() {
    this.lastFoundInput = null;
  }
}

const inputFinder = new InputFinder();

function findActiveInput() {
  return inputFinder.find();
}
```

---

## 🟡 QUALITY FIX #6: Extract Magic Numbers

### Implementation

**Add at the top of the file** (after CONFIG):

```javascript
// ═══════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════

const CONSTANTS = {
  // Timing
  DEBOUNCE_MS: 800,
  SLIDER_UPDATE_DELAY: 200,
  REQUEST_TIMEOUT_MS: 30000,
  TOAST_DURATION_SHORT: 2000,
  TOAST_DURATION_NORMAL: 3500,
  TOAST_DURATION_LONG: 4000,
  
  // Dimensions
  MIN_INPUT_HEIGHT: 20,
  MIN_INPUT_WIDTH: 80,
  
  // Sliders
  SLIDER_MIN: 0,
  SLIDER_MAX: 100,
  
  // Z-index layers
  Z_INDEX_BUTTON: 9999,
  Z_INDEX_PANEL: 10000,
  Z_INDEX_TOAST: 10001,
  
  // Thresholds
  HINGLISH_THRESHOLD: 0.15  // 15% of words must be Hindi/Hinglish
};
```

**Update hinglish detection** to use constant:

```javascript
function detectHinglish(text) {
  if (!text || text.length < 3) return false;
  const kw = ["yaar","kya","hai","likh","bol","mujhe","thoda","karo","do","ka","mera","meri","hum","tum","samjhao","likho","nhi","nahi","aur","toh","bhai","dost","chalega","hota","hoti","ache","acche","badiya","dhanyavaad"];
  const words = text.toLowerCase().split(/\s+/);
  const count = words.filter(w => kw.includes(w.replace(/[^\w]/g, ""))).length;
  return words.length > 0 && (count / words.length) > CONSTANTS.HINGLISH_THRESHOLD;  // ✅ Use constant
}
```

---

## 🟢 Deployment Checklist

- [ ] Apply Fix #1: DOM XSS in renderDiagnostics
- [ ] Apply Fix #2: Response validation
- [ ] Apply Fix #3: Mutation observer cleanup
- [ ] Apply Fix #4: Safe toast messages
- [ ] Apply Fix #5: Element finder optimization
- [ ] Apply Fix #6: Magic number constants
- [ ] Test on ChatGPT
- [ ] Test on Claude
- [ ] Test on Gemini
- [ ] Verify no console errors
- [ ] Test enhancement works
- [ ] Test quick enhance modes
- [ ] Test keyboard shortcut
- [ ] Test error scenarios
- [ ] Check memory usage

---

## Testing Commands

```javascript
// In browser console while on ChatGPT/Claude/Gemini:

// Test 1: Check response validation
window.validateApiResponse({ success: true, improvedPrompt: "test" });

// Test 2: Check input finder
window.inputFinder.find();

// Test 3: Verify observer cleanup
console.log("Widget manager running:", window.widgetManager !== undefined);

// Test 4: Test toast
window.showToast("Test message", "success");

// Test 5: Check for console errors
// (none should appear)
```

---

## Rollback Plan

If issues occur:

1. Restore original `content.js`
2. Reload extension: Go to `chrome://extensions/` → reload
3. Clear page cache: Hard refresh (Ctrl+Shift+R)
4. Reopen ChatGPT/Claude/Gemini

---

**Implementation Time: 2-3 hours**
**Testing Time: 1-2 hours**
**Total: 3-5 hours**
