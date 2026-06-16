// Prompt Pilot Content Script — Phase 3 (Manifest V3)
// Injected into ChatGPT, Claude, and Gemini

(function () {
  if (window.hasOwnProperty("__prompt_pilot_injected__")) return;
  window.__prompt_pilot_injected__ = true;

  const CONFIG = {
    WIDGET_CLASS: "prompt-pilot-container",
    REQUEST_TIMEOUT: 30000,
  };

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

  const state = {
    injectedElements: new WeakSet(),
    lastPersona: "Developer",
    isEnhancing: false,
    tone: 50,
    detail: 50,
    creativity: 50,
  };

  const PERSONAS = [
    { name: "Student", icon: "🎓" },
    { name: "Developer", icon: "💻" },
    { name: "Teacher", icon: "🏫" },
    { name: "Freelancer", icon: "🧑‍💼" },
    { name: "Content Creator", icon: "🎬" },
    { name: "Marketer", icon: "📣" },
    { name: "Doctor", icon: "🩺" },
    { name: "Salesperson", icon: "🤝" }
  ];

  // Load persisted persona
  chrome.storage.local.get(["lastPersona"], (data) => {
    if (data.lastPersona) state.lastPersona = data.lastPersona;
  });

  // ═══════════════════════════════════════════
  // RESPONSE VALIDATION
  // ═══════════════════════════════════════════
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

  // ═══════════════════════════════════════════
  // STYLES
  // ═══════════════════════════════════════════
  const styles = `
    .prompt-pilot-container {
      position: fixed; z-index: 9999; display: inline-block;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      right: 12px; bottom: 12px;
    }
    .prompt-pilot-container.chatgpt-layout { right: 88px; bottom: 10px; }
    .prompt-pilot-container.claude-layout { right: 76px; bottom: 8px; }
    .prompt-pilot-container.gemini-layout { right: 56px; bottom: 8px; }

    .prompt-pilot-wand-btn {
      width: 36px; height: 36px; border-radius: 50%;
      background: linear-gradient(135deg, #8a2be2, #00ffff);
      border: none; cursor: pointer; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 15px rgba(138, 43, 226, 0.45);
      transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); padding: 0;
    }
    .prompt-pilot-wand-btn:hover {
      transform: scale(1.15) rotate(15deg);
      box-shadow: 0 6px 20px rgba(138, 43, 226, 0.6), 0 0 12px rgba(0, 255, 255, 0.5);
    }
    .prompt-pilot-wand-btn svg { width: 18px; height: 18px; fill: #fff; }

    /* ── Panel ── */
    .pp-panel {
      position: absolute; bottom: 50px; right: 0; width: 640px;
      background: rgba(14, 14, 22, 0.98); backdrop-filter: blur(16px);
      border: 1px solid rgba(255,255,255,0.08); border-radius: 14px;
      box-shadow: 0 12px 48px rgba(0,0,0,0.7), 0 0 1px rgba(255,255,255,0.2);
      display: none; flex-direction: column;
      animation: ppFadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      z-index: 10000; overflow: hidden; color: #e2e8f0;
    }
    .pp-panel.show { display: flex; }

    .pp-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 16px; background: rgba(255,255,255,0.02);
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    .pp-header-left { display: flex; align-items: center; gap: 10px; }
    .pp-header-title { font-weight: 700; font-size: 13px; display: flex; align-items: center; gap: 6px; }
    .pp-close { cursor: pointer; background: none; border: none; color: #64748b; font-size: 18px; padding: 4px; line-height: 1; }
    .pp-close:hover { color: #fff; }

    /* ── Tone Sliders ── */
    .pp-sliders { display: flex; gap: 16px; padding: 8px 16px; border-bottom: 1px solid rgba(255,255,255,0.06); background: rgba(0,0,0,0.15); }
    .pp-slider-group { flex: 1; display: flex; flex-direction: column; gap: 2px; }
    .pp-slider-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px; color: #64748b; font-weight: 600; display: flex; justify-content: space-between; }
    .pp-slider-val { color: #00ffff; }
    .pp-slider {
      -webkit-appearance: none; appearance: none; width: 100%; height: 4px;
      background: rgba(255,255,255,0.08); border-radius: 2px; outline: none;
    }
    .pp-slider::-webkit-slider-thumb {
      -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%;
      background: linear-gradient(135deg, #8a2be2, #00ffff); cursor: pointer;
      box-shadow: 0 0 6px rgba(138,43,226,0.5);
    }

    /* ── Body ── */
    .pp-body { display: flex; width: 100%; border-bottom: 1px solid rgba(255,255,255,0.06); }
    .pp-col { flex: 1; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; width: 50%; }
    .pp-col-left { border-right: 1px solid rgba(255,255,255,0.06); }
    .pp-col-title { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; font-weight: 700; }
    .pp-textarea {
      width: 100%; height: 180px; background: rgba(0,0,0,0.25);
      border: 1px solid rgba(255,255,255,0.04); border-radius: 8px;
      padding: 10px; color: #e2e8f0; font-size: 13px; line-height: 1.55;
      resize: none; font-family: inherit;
    }
    .pp-textarea:focus { outline: none; border-color: rgba(138,43,226,0.4); }
    .pp-textarea[readonly] { color: #94a3b8; }

    /* ── Score Gauges ── */
    .pp-scores {
      display: flex; align-items: center; justify-content: center; gap: 24px;
      padding: 10px 16px; border-bottom: 1px solid rgba(255,255,255,0.06);
      background: rgba(0,0,0,0.1);
    }
    .pp-score-gauge {
      width: 56px; height: 56px; border-radius: 50%; position: relative;
      display: flex; align-items: center; justify-content: center;
    }
    .pp-score-num { font-size: 16px; font-weight: 800; z-index: 1; font-family: 'Outfit', sans-serif; }
    .pp-score-label { font-size: 10px; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
    .pp-score-arrow { font-size: 22px; color: #00ffff; animation: ppArrowPulse 1.5s ease-in-out infinite; }
    @keyframes ppArrowPulse { 0%,100%{opacity:0.5;transform:translateX(0)} 50%{opacity:1;transform:translateX(4px)} }
    .pp-cache-badge { font-size: 10px; background: rgba(0,255,255,0.1); color: #00ffff; padding: 2px 8px; border-radius: 10px; font-weight: 600; }

    /* ── Diagnostics ── */
    .pp-diagnostics { padding: 0 16px; border-bottom: 1px solid rgba(255,255,255,0.06); }
    .pp-diag-toggle {
      width: 100%; background: none; border: none; color: #94a3b8; font-size: 12px;
      padding: 8px 0; cursor: pointer; display: flex; align-items: center; gap: 6px; font-weight: 600;
    }
    .pp-diag-toggle:hover { color: #00ffff; }
    .pp-diag-arrow { transition: transform 0.2s; font-size: 10px; }
    .pp-diag-arrow.open { transform: rotate(90deg); }
    .pp-diag-content { display: none; padding: 0 0 10px 0; }
    .pp-diag-content.show { display: block; }
    .pp-diag-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
    .pp-diag-chip {
      display: inline-flex; align-items: center; gap: 4px;
      background: rgba(138,43,226,0.12); border: 1px solid rgba(138,43,226,0.2);
      color: #c4b5fd; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 12px;
    }
    .pp-diag-summary { font-size: 12px; color: #94a3b8; line-height: 1.5; margin-top: 4px; }
    .pp-diag-list { list-style: none; padding: 0; margin: 4px 0 0 0; }
    .pp-diag-list li { font-size: 11px; color: #94a3b8; padding: 3px 0; border-bottom: 1px solid rgba(255,255,255,0.03); display: flex; gap: 6px; }
    .pp-diag-list li:last-child { border-bottom: none; }
    .pp-diag-cat { color: #00ffff; font-weight: 600; min-width: 80px; }

    /* ── Footer ── */
    .pp-footer { display: flex; justify-content: flex-end; padding: 10px 16px; gap: 10px; background: rgba(0,0,0,0.15); }
    .pp-btn { padding: 8px 18px; border-radius: 8px; font-size: 13px; font-weight: 700; cursor: pointer; border: none; transition: all 0.2s; }
    .pp-btn-cancel { background: transparent; color: #94a3b8; }
    .pp-btn-cancel:hover { background: rgba(255,255,255,0.08); color: #fff; }
    .pp-btn-retry { background: rgba(255,255,255,0.06); color: #e2e8f0; }
    .pp-btn-retry:hover { background: rgba(255,255,255,0.12); }
    .pp-btn-insert { background: linear-gradient(135deg, #8a2be2, #00ffff); color: #fff; box-shadow: 0 2px 10px rgba(138,43,226,0.4); }
    .pp-btn-insert:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(138,43,226,0.6); }

    .pp-persona-select { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); color: #fff; border-radius: 6px; padding: 4px 8px; font-size: 12px; outline: none; }
    .pp-persona-select option { background: #0e0e16; color: #fff; }

    /* ── Toast ── */
    .pp-toast-container { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 10001; display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
    .pp-toast {
      background: rgba(14,14,22,0.96); border: 1px solid rgba(255,255,255,0.08);
      color: #fff; padding: 10px 20px; border-radius: 10px; font-size: 13px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.5);
      display: flex; align-items: center; gap: 8px;
      animation: ppSlideUp 0.3s cubic-bezier(0.16,1,0.3,1);
      pointer-events: auto;
    }
    .pp-toast.success { border-left: 3px solid #00ffff; }
    .pp-toast.error { border-left: 3px solid #ff4757; }

    @keyframes ppFadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
    @keyframes ppSlideUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
    @keyframes ppFadeOut { to{opacity:0;transform:translateY(-8px)} }
    .prompt-pilot-loading-spinner { animation: ppSpin 1s infinite linear; }
    @keyframes ppSpin { 100%{transform:rotate(360deg)} }
    .pp-pulsing { animation: ppPulse 1.5s infinite ease-in-out !important; }
    @keyframes ppPulse { 0%{box-shadow:inset 0 0 4px rgba(138,43,226,0.2)} 50%{box-shadow:inset 0 0 16px rgba(138,43,226,0.5)} 100%{box-shadow:inset 0 0 4px rgba(138,43,226,0.2)} }

    /* ── Quick Actions ── */
    .pp-quick-actions {
      display: flex; gap: 6px; padding: 8px 16px;
      border-bottom: 1px solid rgba(255,255,255,0.06); background: rgba(0,0,0,0.1);
      flex-wrap: wrap;
    }
    .pp-quick-btn {
      background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08);
      color: #94a3b8; font-size: 11px; font-weight: 600; padding: 4px 12px;
      border-radius: 14px; cursor: pointer; transition: all 0.2s;
      display: flex; align-items: center; gap: 4px;
    }
    .pp-quick-btn:hover { background: rgba(138,43,226,0.12); color: #c4b5fd; border-color: rgba(138,43,226,0.3); }
    .pp-quick-btn.loading { opacity: 0.5; pointer-events: none; }
  `;

  const styleEl = document.createElement("style");
  styleEl.textContent = styles;
  styleEl.id = "prompt-pilot-styles";
  (document.head || document.documentElement).appendChild(styleEl);

  // ═══════════════════════════════════════════
  // TOAST SYSTEM
  // ═══════════════════════════════════════════
  const toastContainer = document.createElement("div");
  toastContainer.className = "pp-toast-container";
  document.body.appendChild(toastContainer);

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
    messageSpan.textContent = message;  // ✅ Safe from XSS
    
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

  // ═══════════════════════════════════════════
  // SVGs
  // ═══════════════════════════════════════════
  function createWandSVG() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M7.5 5.6L10 7 8.6 4.5 10 2 7.5 3.4 5 2l1.4 2.5L5 7zm12 9.8l-2.5-1.4 1.4 2.5-1.4 2.5 2.5-1.4 2.5 1.4-1.4-2.5 1.4-2.5zm0-9l-2.5-1.4 1.4 2.5-1.4 2.5 2.5-1.4 2.5 1.4-1.4-2.5 1.4-2.5zm-5.7 3.3L3 20.5V21h.5l10.8-10.8-2.6-2.6z");
    svg.appendChild(path);
    return svg;
  }
  function createSpinnerSVG() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "prompt-pilot-loading-spinner");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83");
    path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "2.5"); path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    return svg;
  }

  // ═══════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════
  function isVisible(el) {
    try {
      const s = window.getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== "none" && s.visibility !== "hidden" && s.opacity !== "0" && r.width > 0 && r.height > 0;
    } catch { return false; }
  }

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
        return rect.height > CONSTANTS.MIN_INPUT_HEIGHT && rect.width > CONSTANTS.MIN_INPUT_WIDTH;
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

  function detectHinglish(text) {
    if (!text || text.length < 3) return false;
    const kw = ["yaar","kya","hai","likh","bol","mujhe","thoda","karo","do","ka","mera","meri","hum","tum","samjhao","likho","nhi","nahi","aur","toh","bhai","dost","chalega","hota","hoti","ache","acche","badiya","dhanyavaad"];
    const words = text.toLowerCase().split(/\s+/);
    const count = words.filter(w => kw.includes(w.replace(/[^\w]/g, ""))).length;
    return words.length > 0 && (count / words.length) > CONSTANTS.HINGLISH_THRESHOLD;  // ✅ Use constant
  }

  function triggerDOMEvent(el) {
    if (!el) return;
    const o = { bubbles: true, cancelable: true };
    el.dispatchEvent(new Event("input", o));
    el.dispatchEvent(new Event("change", o));
    // Dispatch a harmless key event to wake up framework listeners (space then backspace trick)
    el.dispatchEvent(new KeyboardEvent("keydown", { ...o, key: "a", keyCode: 65 }));
    el.dispatchEvent(new KeyboardEvent("keyup", { ...o, key: "a", keyCode: 65 }));
  }

  // Robust text insertion that works on ChatGPT, Claude, and Gemini
  function insertTextIntoElement(el, text) {
    if (!el || !text) return false;

    el.focus();

    // ── Strategy 1: contenteditable elements (ChatGPT, Claude, Gemini) ──
    if (el.isContentEditable || el.getAttribute("contenteditable") === "true") {
      
      // Step 1: Select ALL existing content and delete it
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
      
      // Step 2: Try execCommand to replace selection
      const inserted = document.execCommand("insertText", false, text);
      
      if (!inserted || el.innerText.trim() !== text.trim()) {
        // Fallback: Directly set content via DOM
        // Clear the element
        el.innerHTML = "";
        
        // For ProseMirror (Claude) — insert as paragraph
        if (el.classList.contains("ProseMirror")) {
          const p = document.createElement("p");
          p.textContent = text;
          el.appendChild(p);
        } else {
          // For ChatGPT and Gemini — insert as plain text node
          el.textContent = text;
        }
      }

      // Step 3: Fire events to make the framework recognize the change
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("textInput", { bubbles: true }));

      // Move cursor to end
      try {
        const newRange = document.createRange();
        newRange.selectNodeContents(el);
        newRange.collapse(false);
        selection.removeAllRanges();
        selection.addRange(newRange);
      } catch (_) {}

      return true;
    }

    // ── Strategy 2: Real <textarea> or <input> elements ──
    try {
      // Use the native value setter to bypass React/Angular state
      const proto = el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;

      if (nativeSetter) {
        nativeSetter.call(el, text);
      } else {
        el.value = text;
      }

      // Fire React-compatible events
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    } catch (_) {
      el.value = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
  }

  function getScoreColor(score) {
    if (score >= 70) return "#00ffcc";
    if (score >= 40) return "#fbbf24";
    return "#ff4757";
  }

  // ═══════════════════════════════════════════
  // PANEL UI BUILDER
  // ═══════════════════════════════════════════
  function createPanelUI(inputElement, widget) {
    const panel = document.createElement("div");
    panel.className = "pp-panel";

    // ── Header ──
    const header = document.createElement("div");
    header.className = "pp-header";
    const headerLeft = document.createElement("div");
    headerLeft.className = "pp-header-left";
    const title = document.createElement("div");
    title.className = "pp-header-title";
    title.innerHTML = `🛩️ Prompt Pilot`;

    const personaSelect = document.createElement("select");
    personaSelect.className = "pp-persona-select";
    PERSONAS.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = `${p.icon} ${p.name}`;
      if (p.name === state.lastPersona) opt.selected = true;
      personaSelect.appendChild(opt);
    });

    const closeBtn = document.createElement("button");
    closeBtn.className = "pp-close";
    closeBtn.innerHTML = "✕";
    closeBtn.onclick = () => panel.classList.remove("show");

    headerLeft.appendChild(title);
    headerLeft.appendChild(personaSelect);
    header.appendChild(headerLeft);
    header.appendChild(closeBtn);

    // ── Tone Sliders ──
    const sliders = document.createElement("div");
    sliders.className = "pp-sliders";

    function makeSlider(label, key, val) {
      const group = document.createElement("div");
      group.className = "pp-slider-group";
      const lbl = document.createElement("div");
      lbl.className = "pp-slider-label";
      lbl.innerHTML = `<span>${label}</span><span class="pp-slider-val">${val}</span>`;
      const input = document.createElement("input");
      input.type = "range"; input.min = "0"; input.max = "100"; input.value = val;
      input.className = "pp-slider";
      input.oninput = () => {
        state[key] = parseInt(input.value);
        lbl.querySelector(".pp-slider-val").textContent = input.value;
      };
      group.appendChild(lbl);
      group.appendChild(input);
      return group;
    }

    sliders.appendChild(makeSlider("Formality", "tone", state.tone));
    sliders.appendChild(makeSlider("Detail", "detail", state.detail));
    sliders.appendChild(makeSlider("Creativity", "creativity", state.creativity));

    // ── Body (Side-by-Side) ──
    const body = document.createElement("div");
    body.className = "pp-body";

    const colLeft = document.createElement("div");
    colLeft.className = "pp-col pp-col-left";
    colLeft.innerHTML = `<div class="pp-col-title">Original</div>`;
    const origText = document.createElement("textarea");
    origText.className = "pp-textarea";
    origText.readOnly = true;
    colLeft.appendChild(origText);

    const colRight = document.createElement("div");
    colRight.className = "pp-col";
    colRight.innerHTML = `<div class="pp-col-title">Enhanced</div>`;
    const enhancedText = document.createElement("textarea");
    enhancedText.className = "pp-textarea";
    colRight.appendChild(enhancedText);

    body.appendChild(colLeft);
    body.appendChild(colRight);

    // ── Score Gauges ──
    const scores = document.createElement("div");
    scores.className = "pp-scores";
    scores.innerHTML = `
      <div style="text-align:center">
        <div class="pp-score-gauge" id="pp-gauge-before"><span class="pp-score-num" id="pp-score-before">—</span></div>
        <div class="pp-score-label">Before</div>
      </div>
      <div class="pp-score-arrow">→</div>
      <div style="text-align:center">
        <div class="pp-score-gauge" id="pp-gauge-after"><span class="pp-score-num" id="pp-score-after">—</span></div>
        <div class="pp-score-label">After</div>
      </div>
      <div id="pp-cache-indicator" style="display:none"><span class="pp-cache-badge">⚡ Cached</span></div>
    `;

    // ── Diagnostics ──
    const diagnostics = document.createElement("div");
    diagnostics.className = "pp-diagnostics";
    diagnostics.innerHTML = `
      <button class="pp-diag-toggle" id="pp-diag-toggle">
        <span class="pp-diag-arrow" id="pp-diag-arrow">▶</span>
        <span>What changed?</span>
        <span id="pp-diag-count" style="color:#00ffff"></span>
      </button>
      <div class="pp-diag-content" id="pp-diag-content">
        <div class="pp-diag-chips" id="pp-diag-chips"></div>
        <ul class="pp-diag-list" id="pp-diag-list"></ul>
        <div class="pp-diag-summary" id="pp-diag-summary"></div>
      </div>
    `;

    // ── Footer ──
    const footer = document.createElement("div");
    footer.className = "pp-footer";

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "pp-btn pp-btn-cancel";
    cancelBtn.textContent = "Cancel";
    cancelBtn.onclick = () => panel.classList.remove("show");

    const retryBtn = document.createElement("button");
    retryBtn.className = "pp-btn pp-btn-retry";
    retryBtn.textContent = "🔄 Retry";
    retryBtn.onclick = () => runEnhancement(inputElement, widget, panel, origText, enhancedText);

    const insertBtn = document.createElement("button");
    insertBtn.className = "pp-btn pp-btn-insert";
    insertBtn.textContent = "✅ Insert Prompt";
    insertBtn.onclick = () => {
      const textToInsert = enhancedText.value;
      if (!textToInsert || textToInsert.startsWith("Error") || textToInsert.startsWith("✨")) {
        showToast("No enhanced prompt to insert.", "error");
        return;
      }
      const success = insertTextIntoElement(inputElement, textToInsert);
      panel.classList.remove("show");
      if (success) {
        showToast("Prompt enhanced & inserted!", "success");
      } else {
        // Last resort: copy to clipboard
        navigator.clipboard.writeText(textToInsert).then(() => {
          showToast("Copied to clipboard! Paste it manually.", "success");
        }).catch(() => {
          showToast("Insert failed. Please copy manually from the panel.", "error");
        });
      }
    };

    footer.appendChild(cancelBtn);
    footer.appendChild(retryBtn);
    footer.appendChild(insertBtn);

    // ── Quick Action Buttons ──
    const quickActions = document.createElement("div");
    quickActions.className = "pp-quick-actions";
    const modes = [
      { mode: "shorter", label: "✂️ Shorter" },
      { mode: "professional", label: "👔 More Pro" },
      { mode: "examples", label: "💡 Add Examples" },
      { mode: "structured", label: "📋 Structure" }
    ];
    modes.forEach(m => {
      const btn = document.createElement("button");
      btn.className = "pp-quick-btn";
      btn.textContent = m.label;
      btn.onclick = () => runQuickEnhance(m.mode, enhancedText, btn);
      quickActions.appendChild(btn);
    });

    // Assemble
    panel.appendChild(header);
    panel.appendChild(sliders);
    panel.appendChild(body);
    panel.appendChild(scores);
    panel.appendChild(diagnostics);
    panel.appendChild(quickActions);
    panel.appendChild(footer);

    // Diagnostics toggle
    panel.querySelector("#pp-diag-toggle").onclick = () => {
      const content = panel.querySelector("#pp-diag-content");
      const arrow = panel.querySelector("#pp-diag-arrow");
      content.classList.toggle("show");
      arrow.classList.toggle("open");
    };

    // Persona change triggers re-enhance
    personaSelect.onchange = (e) => {
      state.lastPersona = e.target.value;
      chrome.storage.local.set({ lastPersona: state.lastPersona });
      runEnhancement(inputElement, widget, panel, origText, enhancedText);
    };

    return { panel, origText, enhancedText };
  }

  // ═══════════════════════════════════════════
  // SCORE GAUGE RENDERER
  // ═══════════════════════════════════════════
  function renderScoreGauge(panel, beforeScore, afterScore, fromCache) {
    const gaugeB = panel.querySelector("#pp-gauge-before");
    const gaugeA = panel.querySelector("#pp-gauge-after");
    const numB = panel.querySelector("#pp-score-before");
    const numA = panel.querySelector("#pp-score-after");
    const cacheInd = panel.querySelector("#pp-cache-indicator");

    const colorB = getScoreColor(beforeScore);
    const colorA = getScoreColor(afterScore);

    gaugeB.style.background = `conic-gradient(${colorB} ${beforeScore * 3.6}deg, rgba(255,255,255,0.06) 0deg)`;
    gaugeA.style.background = `conic-gradient(${colorA} ${afterScore * 3.6}deg, rgba(255,255,255,0.06) 0deg)`;

    // Animate number count-up
    animateNumber(numB, 0, beforeScore, 600, colorB);
    animateNumber(numA, 0, afterScore, 800, colorA);

    cacheInd.style.display = fromCache ? "block" : "none";
  }

  function animateNumber(el, from, to, duration, color) {
    const start = performance.now();
    el.style.color = color;
    function step(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      el.textContent = Math.round(from + (to - from) * eased);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // ═══════════════════════════════════════════
  // DIAGNOSTICS RENDERER
  // ═══════════════════════════════════════════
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

  // ═══════════════════════════════════════════
  // ENHANCEMENT ENGINE
  // ═══════════════════════════════════════════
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
        }, CONSTANTS.REQUEST_TIMEOUT_MS);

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
          showToast("⚡ Returned from cache (instant!)", "success", CONSTANTS.TOAST_DURATION_SHORT);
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
      showToast(errorMsg, "error", CONSTANTS.TOAST_DURATION_LONG);
    } finally {
      state.isEnhancing = false;
      wandBtn.innerHTML = "";
      wandBtn.appendChild(createWandSVG());
      wandBtn.disabled = false;
      inputElement.classList.remove("pp-pulsing");
    }
  }

  // ═══════════════════════════════════════════
  // WIDGET ATTACHMENT
  // ═══════════════════════════════════════════
  function attachWidget(inputElement) {
    if (!inputElement || state.injectedElements.has(inputElement)) return;
    
    // Remove existing widget if any (singleton pattern)
    const existing = document.querySelector("." + CONFIG.WIDGET_CLASS);
    if (existing) existing.remove();
    
    const parent = document.body;

    const widget = document.createElement("div");
    widget.className = CONFIG.WIDGET_CLASS;
    const host = window.location.hostname;
    if (host.includes("chatgpt.com")) widget.classList.add("chatgpt-layout");
    else if (host.includes("claude.ai")) widget.classList.add("claude-layout");
    else if (host.includes("gemini.google.com")) widget.classList.add("gemini-layout");

    const wandBtn = document.createElement("button");
    wandBtn.className = "prompt-pilot-wand-btn";
    wandBtn.title = "Enhance with Prompt Pilot";
    wandBtn.appendChild(createWandSVG());

    const { panel, origText, enhancedText } = createPanelUI(inputElement, widget);

    wandBtn.onclick = (e) => {
      e.stopPropagation();
      if (panel.classList.contains("show")) panel.classList.remove("show");
      else runEnhancement(inputElement, widget, panel, origText, enhancedText);
    };

    widget.appendChild(wandBtn);
    widget.appendChild(panel);
    parent.appendChild(widget);
    state.injectedElements.add(inputElement);
  }

  // ═══════════════════════════════════════════
  // QUICK ENHANCE
  // ═══════════════════════════════════════════
  async function runQuickEnhance(mode, enhancedTextNode, btn) {
    const currentText = enhancedTextNode.value;
    if (!currentText || currentText.startsWith("Error") || currentText.startsWith("✨")) {
      showToast("Enhance a prompt first, then use quick actions.", "error");
      return;
    }
    
    btn.classList.add("loading");
    btn.textContent = "⏳ Working...";
    
    try {
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
          action: "QUICK_ENHANCE",
          rawPrompt: currentText,
          mode
        }, (res) => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve(res);
        });
      });
      
      if (response && response.success) {
        enhancedTextNode.value = response.improvedPrompt;
        showToast(`Quick enhance: ${mode} applied!`, "success", 2000);
      } else {
        showToast(response?.error || "Quick enhance failed", "error");
      }
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      btn.classList.remove("loading");
      const labels = { shorter: "✂️ Shorter", professional: "👔 More Pro", examples: "💡 Add Examples", structured: "📋 Structure" };
      btn.textContent = labels[mode] || mode;
    }
  }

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
          // Pause observer when tab is hidden, but don't full cleanup
          if (this.observer) {
            this.observer.disconnect();
          }
          if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
          }
        } else {
          // Re-initialize when tab becomes visible again
          if (!this.isPageUnloading) {
            this.init();
          }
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
      }, CONSTANTS.DEBOUNCE_MS);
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

  // Keyboard shortcut listener (keep this separate)
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === "TOGGLE_PILOT") {
      const input = findActiveInput();
      if (!input) {
        showToast("No prompt input found on this page.", "error");
        return true;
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
    return true;
  });

})();
