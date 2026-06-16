/* ────────────────────────────────────────────────────
   Prompt Pilot Onboarding Script (External, CSP-safe)
──────────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  let currentStep = 1;

  // ── Constants & Configuration ──
  const CONSTANTS = {
    TIMING: {
      STEP_TRANSITION: 80,      // Panel visibility transition delay (ms)
      CONFETTI_LAUNCH: 350,     // Delay before launching confetti (ms)
      DEBOUNCE_RESIZE: 250,     // Resize event debounce (ms)
      STORAGE_TIMEOUT: 5000,    // Storage operation timeout (ms)
    },
    ANIMATION: {
      GRAVITY: 0.04,            // Gravity constant for particles
      MIN_DECAY: 0.003,         // Minimum particle decay rate
      MAX_DECAY: 0.008,         // Maximum particle decay rate
      MIN_VELOCITY: 2,          // Minimum particle velocity
      MAX_VELOCITY: 3,          // Maximum particle velocity
      MIN_ROTATION: -12,        // Min rotation speed
      MAX_ROTATION: 12,         // Max rotation speed
      MIN_WIDTH: 4,             // Minimum particle width
      MAX_WIDTH: 12,            // Maximum particle width
      MIN_HEIGHT: 3,            // Minimum particle height
      MAX_HEIGHT: 9,            // Maximum particle height
    }
  };

  const API_KEY_VALIDATION = {
    MIN_LENGTH: 10,
    MESSAGES: {
      EMPTY: 'Please enter your Gemini API key.',
      TOO_SHORT: 'API key is too short.',
      INVALID_FORMAT: 'API key contains invalid characters (spaces are not allowed).',
      CONTAINS_SPACES: 'API key cannot contain spaces.'
    }
  };

  const PARTICLE_CONFIG = {
    DESKTOP: 160,      // Full effect on desktop
    TABLET: 80,        // Reduced for tablets
    MOBILE: 40,        // Minimal for mobile
    LOW_BATTERY: 20,   // Emergency low-battery mode
    getCount: function() {
      const width = window.innerWidth;
      const isMobile = width < 768;
      const isTablet = width < 1024;
      if (navigator.deviceMemory && navigator.deviceMemory <= 4) {
        return this.LOW_BATTERY;
      }
      if (isMobile) return this.MOBILE;
      if (isTablet) return this.TABLET;
      return this.DESKTOP;
    }
  };

  // ── Button references ──
  const btnGetStarted = document.getElementById('btnGetStarted');
  const btnBack = document.getElementById('btnBack');
  const btnSave = document.getElementById('saveBtn');
  const btnFinish = document.getElementById('btnFinish');
  const apiKeyInput = document.getElementById('apiKey');

  // ── Navigation ──
  function goTo(step) {
    currentStep = step;

    // Move track
    const track = document.getElementById('stepsTrack');
    track.style.transform = `translateX(-${(step - 1) * 100}%)`;

    // Update circles
    for (let i = 1; i <= 3; i++) {
      const circle = document.getElementById(`sc${i}`);
      circle.classList.remove('active', 'done');
      if (i < step) circle.classList.add('done');
      else if (i === step) circle.classList.add('active');
    }

    // Update lines
    document.getElementById('sl1').classList.toggle('active', step >= 2);
    document.getElementById('sl2').classList.toggle('active', step >= 3);

    // Panel visibility
    for (let i = 1; i <= 3; i++) {
      const panel = document.getElementById(`panel${i}`);
      if (i === step) {
        setTimeout(() => panel.classList.add('visible'), CONSTANTS.TIMING.STEP_TRANSITION);
      } else {
        panel.classList.remove('visible');
      }
    }

    // Fire confetti on step 3
    if (step === 3) {
      setTimeout(launchConfetti, CONSTANTS.TIMING.CONFETTI_LAUNCH);
    }
  }

  // ── Save API Key ──
  function validateApiKey(key) {
    key = key.trim();
    
    if (!key) {
      return { valid: false, message: API_KEY_VALIDATION.MESSAGES.EMPTY };
    }
    
    if (key.includes(' ')) {
      return { valid: false, message: API_KEY_VALIDATION.MESSAGES.CONTAINS_SPACES };
    }
    
    if (key.length < API_KEY_VALIDATION.MIN_LENGTH) {
      return { valid: false, message: API_KEY_VALIDATION.MESSAGES.TOO_SHORT };
    }
    
    return { valid: true, message: '' };
  }

  function saveKey() {
    const input = document.getElementById('apiKey');
    const error = document.getElementById('inputError');
    const key = input.value.trim();

    // Validate using improved validator
    const validation = validateApiKey(key);
    if (!validation.valid) {
      error.textContent = validation.message;
      error.setAttribute('aria-invalid', 'true');
      input.focus();
      input.setAttribute('aria-invalid', 'true');
      return;
    }

    error.textContent = '';
    error.setAttribute('aria-invalid', 'false');
    input.setAttribute('aria-invalid', 'false');

    // Disable button while saving
    const btn = document.getElementById('saveBtn');
    const originalText = btn.textContent;
    btn.classList.add('btn-loading');
    btn.textContent = '';
    btn.disabled = true;

    // Set timeout for save operation (5 seconds max)
    const timeoutId = setTimeout(() => {
      btn.classList.remove('btn-loading');
      btn.textContent = originalText;
      btn.disabled = false;
      error.textContent = 'Save operation timed out. Please try again.';
      error.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-invalid', 'true');
    }, CONSTANTS.TIMING.STORAGE_TIMEOUT);

    // Use chrome.storage.local if available, else localStorage fallback
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ geminiApiKey: key }, (result) => {
        clearTimeout(timeoutId);
        
        // Check for errors
        if (chrome.runtime.lastError) {
          btn.classList.remove('btn-loading');
          btn.textContent = originalText;
          btn.disabled = false;
          error.textContent = 'Failed to save API key. Please try again.';
          error.setAttribute('aria-invalid', 'true');
          input.setAttribute('aria-invalid', 'true');
          console.error('Storage error:', chrome.runtime.lastError);
          return;
        }
        
        // Success
        goTo(3);
        btn.classList.remove('btn-loading');
        btn.textContent = originalText;
        btn.disabled = false;
      });
    } else {
      // Fallback for testing outside extension context
      try {
        localStorage.setItem('geminiApiKey', key);
        clearTimeout(timeoutId);
        
        setTimeout(() => {
          goTo(3);
          btn.classList.remove('btn-loading');
          btn.textContent = originalText;
          btn.disabled = false;
        }, 400);
      } catch (e) {
        clearTimeout(timeoutId);
        btn.classList.remove('btn-loading');
        btn.textContent = originalText;
        btn.disabled = false;
        error.textContent = 'Failed to save API key. Storage unavailable.';
        error.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-invalid', 'true');
        console.error('Storage error:', e);
      }
    }
  }

  // ── Close Tab ──
  function closeTab() {
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.getCurrent(tab => {
        if (tab) chrome.tabs.remove(tab.id);
        else window.close();
      });
    } else {
      window.close();
    }
  }

  // ── Wire up buttons ──
  // Store references for cleanup
  const eventListeners = [];

  function addListener(element, event, handler, options = false) {
    if (!element) return;
    element.addEventListener(event, handler, options);
    eventListeners.push({ element, event, handler, options });
  }

  function removeAllListeners() {
    eventListeners.forEach(({ element, event, handler, options }) => {
      element.removeEventListener(event, handler, options);
    });
    eventListeners.length = 0;
  }

  function cleanupResources() {
    // Cancel animation frame
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = null;
    }
    
    // Clear particles
    particles = [];
    
    // Clear canvas
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    // Remove event listeners
    removeAllListeners();
  }

  // Add event listeners using helper
  addListener(btnGetStarted, 'click', () => goTo(2));
  addListener(btnBack, 'click', () => goTo(1));
  addListener(btnSave, 'click', saveKey);
  addListener(btnFinish, 'click', closeTab);
  addListener(apiKeyInput, 'keydown', (e) => {
    if (e.key === 'Enter') saveKey();
  });

  // Cleanup when page unloads/navigates
  addListener(window, 'beforeunload', cleanupResources);
  addListener(window, 'unload', cleanupResources);

  // Cleanup on tab hide
  addListener(document, 'visibilitychange', () => {
    if (document.hidden) {
      cleanupResources();
    }
  });


  /* ────────────────────────────────────────────────────
     CONFETTI / SPARKLE ENGINE
  ──────────────────────────────────────────────────── */
  const canvas = document.getElementById('confettiCanvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let animFrame = null;

  let resizeTimeout = null;

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function debounceResize() {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(resizeCanvas, CONSTANTS.TIMING.DEBOUNCE_RESIZE);
  }

  addListener(window, 'resize', debounceResize);
  resizeCanvas();

  const COLORS = [
    '#8a2be2', '#00ffff', '#ff6bca', '#ffdd57',
    '#6eff8a', '#ff8a65', '#82b1ff', '#ffffff'
  ];

  class Particle {
    constructor() {
      this.reset(true);
    }
    reset(initial = false) {
      this.x = Math.random() * window.innerWidth;
      this.y = initial ? Math.random() * window.innerHeight * 0.3 - 60 : -10;
      this.w = Math.random() * (CONSTANTS.ANIMATION.MAX_WIDTH - CONSTANTS.ANIMATION.MIN_WIDTH) + CONSTANTS.ANIMATION.MIN_WIDTH;
      this.h = Math.random() * (CONSTANTS.ANIMATION.MAX_HEIGHT - CONSTANTS.ANIMATION.MIN_HEIGHT) + CONSTANTS.ANIMATION.MIN_HEIGHT;
      this.color = COLORS[Math.floor(Math.random() * COLORS.length)];
      this.vx = (Math.random() - 0.5) * 4;
      this.vy = Math.random() * (CONSTANTS.ANIMATION.MAX_VELOCITY - CONSTANTS.ANIMATION.MIN_VELOCITY) + CONSTANTS.ANIMATION.MIN_VELOCITY;
      this.rotation = Math.random() * 360;
      this.rotSpeed = (Math.random() - 0.5) * (CONSTANTS.ANIMATION.MAX_ROTATION - CONSTANTS.ANIMATION.MIN_ROTATION);
      this.opacity = 1;
      this.decay = Math.random() * (CONSTANTS.ANIMATION.MAX_DECAY - CONSTANTS.ANIMATION.MIN_DECAY) + CONSTANTS.ANIMATION.MIN_DECAY;
      this.shape = Math.random() > 0.35 ? 'rect' : 'circle';
      this.sparkle = Math.random() > 0.7;
      this.sparklePhase = Math.random() * Math.PI * 2;
    }
    update() {
      this.x += this.vx;
      this.vy += CONSTANTS.ANIMATION.GRAVITY;
      this.y += this.vy;
      this.rotation += this.rotSpeed;
      this.opacity -= this.decay;
      this.sparklePhase += 0.15;
    }
    draw() {
      if (this.opacity <= 0) return;
      ctx.save();
      ctx.globalAlpha = this.opacity;
      ctx.translate(this.x, this.y);
      ctx.rotate((this.rotation * Math.PI) / 180);

      if (this.sparkle) {
        const s = this.w * (0.6 + 0.4 * Math.sin(this.sparklePhase));
        ctx.fillStyle = this.color;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          ctx.lineTo(Math.cos(angle) * s, Math.sin(angle) * s);
          ctx.lineTo(Math.cos(angle + Math.PI / 4) * s * 0.35, Math.sin(angle + Math.PI / 4) * s * 0.35);
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.fill();
      } else if (this.shape === 'rect') {
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.w / 2, -this.h / 2, this.w, this.h);
      } else {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(0, 0, this.w / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function launchConfetti() {
    particles = [];
    const particleCount = PARTICLE_CONFIG.getCount();
    
    for (let i = 0; i < particleCount; i++) {
      const p = new Particle();
      p.x = window.innerWidth / 2 + (Math.random() - 0.5) * window.innerWidth * 0.8;
      p.y = Math.random() * -80;
      p.vy = Math.random() * 4 + 1.5;
      p.vx = (Math.random() - 0.5) * 7;
      particles.push(p);
    }
    if (!animFrame) animateConfetti();
  }

  function animateConfetti() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of particles) {
      p.update();
      p.draw();
      if (p.opacity > 0 && p.y < window.innerHeight + 20) alive++;
    }
    if (alive > 0) {
      animFrame = requestAnimationFrame(animateConfetti);
    } else {
      animFrame = null;
    }
  }
});
