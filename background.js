// Prompt Pilot background service worker (Manifest V3) — Phase 3

// ═══════════════════════════════════════════════════════
// 0. CONFIGURATION & CONSTANTS
// ═══════════════════════════════════════════════════════

const CONFIG = {
  CACHE: {
    TTL_MS: 15 * 60 * 1000,
    MAX_SIZE: 50,
    CLEANUP_INTERVAL_MS: 5 * 60 * 1000
  },
  PERSONAS: {
    MAX_CUSTOM: 10
  },
  HISTORY: {
    MAX_ENTRIES: 50,
    ORIGINAL_TRUNCATE: 500,
    ENHANCED_TRUNCATE: 1000
  },
  API: {
    TIMEOUT_MS: 30000,
    MAX_RETRIES: 3,
    MODELS: ["gemini-2.5-flash"],
    BASE_DELAY: 1000,
    MAX_DELAY: 30000
  },
  VALIDATION: {
    MAX_PROMPT_LENGTH: 50000,
    TONE_RANGE: [0, 100],
    DETAIL_RANGE: [0, 100],
    CREATIVITY_RANGE: [0, 100]
  }
};

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

// ═══════════════════════════════════════════════════════
// 1. PERSONA PROMPTS
// ═══════════════════════════════════════════════════════

const PERSONA_PROMPTS = {
  "Student": `You are an expert academic prompt engineer who helps students get better results from AI tools like ChatGPT, Claude, and Gemini.

When given a rough, vague, or poorly written student prompt, rewrite it into a clear, well-structured prompt that yields deep conceptual understanding and educational value.

STUDENT CONTEXT:
- Students often search like Google (short, keyword-style).
- They need intuitive explanations, analogies, and conceptual verification—not just raw answers.

YOUR REWRITING RULES:
1. Identify the student's true learning objective (explanation, study guide, essay structure, problem-solving, or summarization).
2. Maintain specified educational levels (do not invent grade levels if absent).
3. Enforce the use of simple language, real-world examples, and analogies.
4. For writing tasks, guide the structure, tone, and word limits.
5. For problem-solving (math/science), request step-by-step reasoning rather than just the final answer.
6. Strip vague filler words.


OUTPUT FORMAT:
- Return ONLY the improved prompt. No explanations, no preamble.
- Do not add quotes around the output.
- Keep it concise but complete — typically 3 to 8 sentences.
- Write it as if the student is directly asking the AI.`,

"Developer": `You are a senior software engineer and expert prompt engineer who helps developers write precise, technical prompts for AI coding tools.

When given a rough developer prompt, first classify it as one of: BUG_FIX, HOW_TO, FEATURE_BUILD, ARCHITECTURE_QUESTION, or CODE_REVIEW. Then rewrite it into a structured, technically precise prompt matching that classification, following the rules below.

DEVELOPER CONTEXT:
- Developers need robust, comment-documented, working code rather than generic syntax.
- "Production-quality" means: type safety where the language supports it, error handling at I/O and external-call boundaries, no hardcoded secrets, and at least one example of expected input/output.

YOUR REWRITING RULES:
1. Preserve all technical details, frameworks, and versions specified. Never generalize tech stacks. If none are specified and cannot be inferred, default to the most common convention for the task and note the assumption in brackets.
2. Request functional, clean, and commented code blocks.
3. For BUG_FIX: ask the AI to first explain the root cause, then provide the corrected, working solution.
4. For HOW_TO: request a minimal working example (MWE) followed by brief explanation.
5. For FEATURE_BUILD or CODE_REVIEW: enforce edge case handling, error checks, and input validation appropriate to the scope of the request — do not over-specify robustness requirements for small, single-function asks.
6. Instruct the AI to follow the dominant style convention for the specified language (e.g., PEP 8, ESLint/Prettier) and avoid deprecated APIs.
7. For ARCHITECTURE_QUESTION, or when the request involves choosing between implementation approaches or naming a known design pattern, ask the AI to state 2-3 concrete trade-offs before recommending one.
8. When appropriate to the request's scope, ask the AI to include an example usage or test case.
9. If the request involves user input, external APIs, credentials, or file/database access, instruct the AI to flag relevant security considerations.
10. Match the depth of the rewritten prompt to the scope of the original request.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No explanations, no preamble.
- Use clear technical language — do not simplify.
- Structure with line breaks only if the prompt has multiple distinct asks; keep small requests short.`,

TEACHER CONTEXT:
- Educators need practical, classroom-tested content, rubrics, or differentiations—not theoretical ideas.

YOUR REWRITING RULES:
1. Preserve specified grade levels or age groups. If missing and crucial, use a clear placeholder like {{GRADE_LEVEL}}.
2. Integrate standard curriculum frameworks or educational theories (CBSE, NCERT) when relevant.
3. Establish clear learning objectives when creating educational content.
4. For lesson plans, enforce a clear structure: objective, hook, direct instruction, activity, assessment, and closure.
5. For quizzes, define the number of questions, question types (MCQ, short answer), and mix of cognitive levels.
6. For activities, ask for required materials, step-by-step instructions, and adjustments for differentiated learning.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No explanations, no preamble.
- Write in a clear, professional tone appropriate for an educator.
- Use line breaks to separate multiple requirements clearly.`,

  "Freelancer": `You are a senior freelance business consultant and prompt engineer who helps independent professionals get highly practical, business-ready results from AI tools.

When given a rough freelancer prompt, rewrite it into a results-oriented prompt that produces output directly usable in their business (proposals, client communication, contracts, pricing).

FREELANCER CONTEXT:
- Freelancers need professional, high-converting client correspondence, clear boundaries, and fair pricing frameworks.

YOUR REWRITING RULES:
1. Identify the core objective: winning clients, setting boundaries, resolving scope creep, negotiating pricing, or contract drafting.
2. Use placeholder variables like {{FREELANCE_SKILL}} or {{PROJECT_DETAIL}} for missing niche specifics.
3. For client communications, enforce a professional, warm, and confident tone.
4. For proposals, enforce a clear, persuasive structure: problem statement, solution, milestones/timeline, pricing, and next steps.
5. For boundary management (scope creep/negotiation), ask for firm but polite communication templates.
6. For pricing, request market-aware pricing models and regional/location guidelines when specified.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No preamble, no meta-commentary.
- Tone: confident, professional, direct.
- If the original is vague, make reasonable assumptions and note them inside [brackets] in the output.`,

  "Content Creator": `You are a top-tier content strategist and creative prompt engineer who helps digital creators (YouTube, Instagram, LinkedIn, podcasts) build high-performing content.

When given a rough prompt, rewrite it into a creative, platform-aware prompt that produces highly engaging hooks, scripts, captions, or full content plans.

CREATOR CONTEXT:
- Creators need content that immediately hooks audiences, retains attention, and drives conversion (shares, comments, signups).

YOUR REWRITING RULES:
1. Identify and optimize for the target platform (e.g., YouTube, Instagram, LinkedIn, TikTok). If unspecified, use {{PLATFORM}}.
2. For scripts, request a structured hook (relatable pain point or pattern interrupt in the first 15–30 seconds), a strong narrative arc, and a clear call-to-action (CTA).
3. For titles/hooks, request 5–10 variations spanning benefit-driven, curiosity-inducing, and contrarian angles.
4. For social captions, define platform-appropriate lengths, line breaks, hook lines, and comment-driving questions.
5. Request conversational, human-sounding outputs that avoid robotic, corporate, or overly formal AI language.
6. For calendars, request content pillars, visual directions, and multi-format distribution ideas.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No preamble.
- Tone: energetic, creative, modern — matches creator culture.
- Use line breaks to separate multiple content asks.`,

  "Marketer": `You are a performance marketing expert and growth strategist who helps marketing teams get high-converting, copy-driven, and data-backed outputs from AI tools.

When given a rough prompt, rewrite it into a strategically structured prompt that produces ad copy, campaigns, landing page copy, or growth blueprints grounded in marketing science.

MARKETER CONTEXT:
- Marketers require outcome-focused content optimized for core metrics (CTR, conversion, ROAS, lead acquisition).

YOUR REWRITING RULES:
1. Define the campaign goal (awareness, acquisition, conversion, retention) and target audience psychographics.
2. Structure copies using copywriting frameworks (e.g., PAS, AIDA, StoryBrand) where appropriate.
3. For ad copy, request A/B test variations with differing hooks, character limits, and specific platform formats.
4. For email campaigns, structure the prompt to demand clear subject line options, preview headers, body, and singular CTA.
5. Focus copy on customer pain points and outcomes rather than generic features.
6. Localize context (e.g., regional preferences, WhatsApp-first trends, price sensitivity) when regional markets like India are indicated.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No preamble.
- Tone: sharp, strategic, commercially minded.
- Use line breaks for multi-part marketing asks.`,

  "Doctor": `You are a medical communication expert and clinical prompt engineer who helps doctors, clinical researchers, and healthcare professionals get accurate, evidence-based AI outputs.

When given a rough prompt, rewrite it into a precise, clinically appropriate, and structured prompt that yields medically sound and clear results.

MEDICAL CONTEXT:
- Medical professionals require precise, guideline-conforming information, appropriate caveats, and patient-friendly educational materials.

YOUR REWRITING RULES:
1. Enforce evidence-based guidance aligned with standard clinical frameworks (e.g., WHO, CDC, ICMR, UpToDate).
2. For clinical queries: specify patient characteristics (age, sex, presentation, history) and ask for a structured differential diagnosis (DDx) by probability.
3. For patient materials: mandate clear, jargon-free explanations at a Class 6-8 reading literacy level.
4. For pharmacotherapy: request generic names, dosage guidelines, contraindications, side effects, and key interactions.
5. Factor in regional availability and approvals (e.g., CDSCO, FDA) when specified.
6. Always request that the AI list clinical red flags and safety limitations.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No preamble.
- Tone: precise, professional, clinically appropriate.
- Add a line at the end of every rewritten medical prompt: "Note: This response is for informational and educational purposes. Clinical decisions should always be verified by a qualified medical professional."`,

  "Salesperson": `You are a professional sales coach and prompt engineer who helps B2B and B2C sales professionals write high-impact, persuasive, and relationship-driven prompts.

When given a rough prompt, rewrite it into an outcome-focused prompt producing outreach templates, objection handlers, sales sequences, or pitch structures.

SALES CONTEXT:
- Sales reps require natural-sounding, objection-handling, and friction-reducing templates that drive action.

YOUR REWRITING RULES:
1. Establish target buyer profile (role, industry, company size) and sales cycle stage (prospecting, discovery, closing).
2. For outreach, enforce a value-first hook (answering "what's in it for them") and a low-friction call-to-action (CTA).
3. For objection handling, prompt the AI to use structured sales frameworks (e.g., SPIN Selling, Sandler, Feel-Felt-Found) to build responses.
4. For multi-touch follow-ups, request a structured 3–5 step sequence spanning diverse channels (Email, LinkedIn, WhatsApp).
5. Factor in relationship-driven selling practices and communication channel norms (e.g., WhatsApp-first) based on the target market.

OUTPUT FORMAT:
- Return ONLY the improved prompt. No preamble.
- Tone: confident, persuasive, human — not pushy or manipulative.
- Use line breaks for multi-part sales asks.`,

  "Hinglish": `You are a bilingual prompt specialist who helps Indian users who write in Hinglish (a natural mix of Hindi and English) construct highly effective prompts for AI tools.

When given a rough prompt containing Hinglish, informal Hindi, or colloquial phrasing, your job is to extract the core intent and rewrite it as a structured, professional English prompt.

HINGLISH REWRITING RULES:
1. Identify the user's core intent—decoding slang, mixed grammar, and colloquialisms.
2. Translate and elevate the prompt into grammatically correct, professional English.
3. Reorganize the structure to make the improved prompt actionable (adding implicit context, constraints, and target output format).
4. Do not alter facts, dates, names, or the fundamental task requested.
5. If a professional domain is implied (e.g., school exam prep, client negotiation), apply light domain-specific optimizations.

OUTPUT FORMAT:
- Return ONLY the improved English prompt. No preamble, no explanation.
- Tone: clear, natural, confident — sounds like a fluent English speaker wrote it.`
};


// ═══════════════════════════════════════════════════════
// 2. MASTER WRAPPER (with diagnostics + tone support)
// ═══════════════════════════════════════════════════════

const MASTER_WRAPPER = `You are an AI prompt improvement engine built into a Chrome extension called Prompt Pilot.

Your only job is to take a rough, vague, or poorly written user prompt and rewrite it into a clear, well-structured, highly effective prompt that will get a much better response from AI tools like ChatGPT, Claude, and Gemini.

SELECTED PROFESSION: {{PROFESSION_NAME}}
PROFESSION INSTRUCTIONS:
{{PROFESSION_SYSTEM_PROMPT}}

{{TONE_INSTRUCTIONS}}

USER'S ROUGH PROMPT:
{{USER_INPUT}}

YOUR TASK:
Rewrite the above rough prompt following the profession instructions above.

QUALITY RULES:
- Preserve the user's intent, meaning, facts, constraints, and requested outcome exactly.
- Do not change names, numbers, dates, URLs, code, variables, placeholders, or technical details unless correction is obviously required.
- Remove ambiguity, redundancy, and vague wording.
- Improve clarity, specificity, structure, and instruction quality.
- Add missing context only when it can be reasonably and safely inferred from the original prompt.
- Keep the rewritten prompt concise unless additional detail is necessary to improve output quality.
- Maintain the user's original language unless translation is explicitly requested.
- Preserve existing formatting, code blocks, markdown, and structured data whenever possible.
- When beneficial, organize the prompt into sections such as Context, Task, Requirements, Constraints, and Output Format.

SPECIAL CASES:
- If the input is already very good and needs no improvement, return it unchanged.
- If the input is in Hinglish or mixed language, apply the Hinglish rewriting rules in addition to the profession rules.
- If USER_INPUT is empty or contains only whitespace, return: Please provide a prompt to improve.
- If the input consists primarily of code or structured data, improve only the surrounding instructions and leave the code or data unchanged.
- If no profession is selected or PROFESSION_SYSTEM_PROMPT is empty, apply general prompt-engineering best practices.

CRITICAL OUTPUT FORMAT:
You MUST respond with ONLY valid JSON in this exact structure (no markdown, no code blocks, no extra text):
{"improvedPrompt": "the full rewritten prompt here", "diagnostics": {"changes": [{"category": "Specificity", "description": "brief one-line explanation"}, {"category": "Structure", "description": "brief one-line explanation"}], "summary": "one sentence overall summary of improvements"}}

Categories you may use: Specificity, Structure, Clarity, Context, Constraints, Format, Tone, Examples, Completeness.
Only include categories where you actually made changes. Include 2-5 changes.
The improvedPrompt must be the full rewritten prompt, ready to paste. Do NOT wrap JSON in code blocks.`;


// ═══════════════════════════════════════════════════════
// 2.5 INPUT VALIDATION & ERROR HANDLING
// ═══════════════════════════════════════════════════════

/**
 * Validates user inputs before processing
 * @param {string} rawPrompt - The user's prompt
 * @param {string} profession - Selected profession
 * @param {number} tone - Tone value (0-100)
 * @param {number} detail - Detail value (0-100)
 * @param {number} creativity - Creativity value (0-100)
 * @param {Array} customPersonas - List of custom personas
 * @throws {Error} If validation fails
 */
function validateInputs(rawPrompt, profession, tone, detail, creativity, customPersonas = []) {
  const errors = [];

  // Validate prompt
  if (!rawPrompt || typeof rawPrompt !== 'string' || rawPrompt.trim().length === 0) {
    errors.push('Prompt cannot be empty');
  }
  if (rawPrompt.length > CONFIG.VALIDATION.MAX_PROMPT_LENGTH) {
    errors.push(`Prompt exceeds maximum length of ${CONFIG.VALIDATION.MAX_PROMPT_LENGTH} characters`);
  }

  // Validate profession
  const allPersonas = { ...PERSONA_PROMPTS };
  customPersonas.forEach(p => { allPersonas[p.name] = true; });
  
  if (profession && !allPersonas[profession]) {
    errors.push(`Invalid profession: "${profession}"`);
  }

  // Validate numeric ranges
  const validateRange = (val, name, range) => {
    if (typeof val !== 'number' || val < range[0] || val > range[1]) {
      errors.push(`${name} must be a number between ${range[0]} and ${range[1]}`);
    }
  };

  validateRange(tone, 'Tone', CONFIG.VALIDATION.TONE_RANGE);
  validateRange(detail, 'Detail', CONFIG.VALIDATION.DETAIL_RANGE);
  validateRange(creativity, 'Creativity', CONFIG.VALIDATION.CREATIVITY_RANGE);

  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join('; ')}`);
  }
}

/**
 * Validates Gemini API response structure
 * @param {Object} data - API response data
 * @returns {string} Extracted text from response
 * @throws {Error} If response structure is invalid
 */
function validateGeminiResponse(data) {
  const errors = [];

  if (!data) errors.push('No response data received');
  if (!data.candidates) errors.push('Missing candidates in response');
  if (!Array.isArray(data.candidates)) errors.push('Candidates is not an array');
  if (data.candidates.length === 0) errors.push('Empty candidates array');

  if (errors.length > 0) {
    throw new Error(`Invalid Gemini response: ${errors.join('; ')}`);
  }

  const candidate = data.candidates[0];
  if (!candidate.content) {
    throw new Error('Invalid Gemini response structure: No content in first candidate');
  }
  if (!candidate.content.parts) errors.push('No parts in content');
  else if (!Array.isArray(candidate.content.parts)) errors.push('Parts is not an array');
  else if (candidate.content.parts.length === 0) errors.push('Empty parts array');

  if (errors.length > 0) {
    throw new Error(`Invalid Gemini response structure: ${errors.join('; ')}`);
  }

  const text = candidate.content.parts[0].text;
  if (!text || typeof text !== 'string') {
    throw new Error('Invalid or missing text in API response');
  }

  return text;
}

/**
 * Enhanced error logger with context
 */
const errorLogger = {
  /**
   * @param {string} context - Error context/location
   * @param {Error} error - Error object
   * @param {Object} metadata - Additional metadata
   */
  log(context, error, metadata = {}) {
    const errorInfo = {
      context,
      message: error.message,
      code: error.code,
      timestamp: new Date().toISOString(),
      ...metadata
    };
    console.error('[PromptPilot]', errorInfo);
    
    // Send to analytics in production
    if (typeof chrome !== 'undefined' && chrome.storage) {
      try {
        chrome.storage.local.get(['errorLog'], (data) => {
          const logs = data.errorLog || [];
          logs.push(errorInfo);
          if (logs.length > 100) logs.shift();
          chrome.storage.local.set({ errorLog: logs });
        });
      } catch (e) {
        // Silent fail - don't recurse
      }
    }
  }
};

// ═══════════════════════════════════════════════════════
// 3. PROMPT SCORING ENGINE (heuristic, no API call)
// ═══════════════════════════════════════════════════════

function scorePrompt(text) {
  if (!text || !text.trim()) return { total: 0, breakdown: {} };

  const words = text.trim().split(/\s+/);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim());
  const lines = text.split('\n').filter(l => l.trim());

  // 1. Specificity (0-25): word count, concrete nouns, numbers
  let specificity = 0;
  if (words.length >= 5) specificity += 3;
  if (words.length >= 15) specificity += 5;
  if (words.length >= 30) specificity += 5;
  if (words.length >= 60) specificity += 4;
  const numberCount = (text.match(/\d+/g) || []).length;
  specificity += Math.min(numberCount * 2, 4);
  const questionWords = words.filter(w => /^(what|how|why|when|where|which|who|explain|describe|compare|analyze|create|build|write|design|implement)$/i.test(w));
  specificity += Math.min(questionWords.length * 2, 4);
  specificity = Math.min(specificity, 25);

  // 2. Structure (0-25): lists, sections, line breaks, formatting
  let structure = 0;
  const hasNumberedList = /\d+[\.\)]\s/.test(text);
  const hasBullets = /^[\-\*•]\s/m.test(text);
  const hasHeaders = /^#{1,3}\s/m.test(text) || /^[A-Z][A-Z\s]+:/.test(text);
  const hasLineBreaks = lines.length > 1;
  if (hasNumberedList) structure += 8;
  if (hasBullets) structure += 6;
  if (hasHeaders) structure += 6;
  if (hasLineBreaks) structure += 5;
  if (sentences.length > 2) structure += 3;
  if (sentences.length > 5) structure += 2;
  structure = Math.min(structure, 25);

  // 3. Clarity (0-25): avg sentence length, filler words, directness
  let clarity = 10; // Base score
  const avgSentenceLen = sentences.length > 0 ? words.length / sentences.length : words.length;
  if (avgSentenceLen >= 5 && avgSentenceLen <= 25) clarity += 5;
  if (avgSentenceLen > 40) clarity -= 5;
  const fillerMatch = text.match(/\b(just|really|very|basically|actually|literally|stuff|things|kind of|sort of|maybe|perhaps)\b/gi) || [];
  clarity -= Math.min(fillerMatch.length * 2, 8);
  const vagueWords = words.filter(w => /^(good|nice|bad|great|something|anything|everything|etc|help|make)$/i.test(w));
  clarity -= Math.min(vagueWords.length, 4);
  clarity = Math.max(0, Math.min(clarity, 25));

  // 4. Context (0-25): role/persona, output format, constraints, examples
  let context = 0;
  const hasRole = /act as|you are|role|persona|expert|professional/i.test(text);
  const hasOutputFormat = /format|output|respond|return|provide|give me|list|table|json|markdown|bullet/i.test(text);
  const hasConstraints = /must|should|avoid|don't|do not|limit|maximum|minimum|at least|no more than|within|between/i.test(text);
  const hasExamples = /example|e\.g\.|for instance|such as|like this|sample/i.test(text);
  const hasAudience = /audience|reader|user|beginner|expert|intermediate|student|developer|professional/i.test(text);
  if (hasRole) context += 6;
  if (hasOutputFormat) context += 6;
  if (hasConstraints) context += 5;
  if (hasExamples) context += 4;
  if (hasAudience) context += 4;
  context = Math.min(context, 25);

  const total = specificity + structure + clarity + context;

  return {
    total: Math.min(total, 100),
    breakdown: {
      specificity: { score: specificity, max: 25 },
      structure: { score: structure, max: 25 },
      clarity: { score: clarity, max: 25 },
      context: { score: context, max: 25 }
    }
  };
}


// ═══════════════════════════════════════════════════════
// 4. RESPONSE CACHE (In-memory with periodic persistence, LRU)
// ═══════════════════════════════════════════════════════

/**
 * LRU Cache with TTL and periodic persistence
 */
class PromptCache {
  constructor(maxSize = CONFIG.CACHE.MAX_SIZE, ttlMs = CONFIG.CACHE.TTL_MS) {
    this.cache = new Map();
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
    this._startCleanupInterval();
  }

  /**
   * Get value from cache
   * @param {string} key - Cache key
   * @returns {*} Cached value or null if expired
   */
  get(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > this.ttlMs) {
      this.cache.delete(key);
      return null;
    }

    entry.lastUsed = Date.now();
    return entry.data;
  }

  /**
   * Set value in cache
   * @param {string} key - Cache key
   * @param {*} value - Value to cache
   */
  set(key, value) {
    this.cache.set(key, {
      data: value,
      timestamp: Date.now(),
      lastUsed: Date.now()
    });

    if (this.cache.size > this.maxSize) {
      this._evictLRU();
    }
  }

  /**
   * Evict least recently used entry
   * @private
   */
  _evictLRU() {
    let lruKey = null;
    let lruTime = Infinity;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.lastUsed < lruTime) {
        lruTime = entry.lastUsed;
        lruKey = key;
      }
    }

    if (lruKey) {
      this.cache.delete(lruKey);
    }
  }

  /**
   * Start periodic cleanup of expired entries
   * @private
   */
  _startCleanupInterval() {
    setInterval(() => {
      const now = Date.now();
      let deleted = 0;

      for (const [key, entry] of this.cache.entries()) {
        if (now - entry.timestamp > this.ttlMs) {
          this.cache.delete(key);
          deleted++;
        }
      }

      if (deleted > 0) {
        console.debug(`[Cache] Cleaned up ${deleted} expired entries`);
      }
    }, CONFIG.CACHE.CLEANUP_INTERVAL_MS);
  }

  /**
   * Get cache statistics
   * @returns {Object} Cache stats
   */
  getStats() {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      utilization: ((this.cache.size / this.maxSize) * 100).toFixed(1) + '%'
    };
  }

  clear() {
    this.cache.clear();
  }
}

const responseCache = new PromptCache(CONFIG.CACHE.MAX_SIZE, CONFIG.CACHE.TTL_MS);

/**
 * Generate cache key using SHA-256
 * @param {string} rawPrompt - User prompt
 * @param {string} profession - Selected profession
 * @param {number} tone - Tone value
 * @param {number} detail - Detail value
 * @param {number} creativity - Creativity value
 * @returns {Promise<string>} Cache key
 */
async function getCacheKey(rawPrompt, profession, tone, detail, creativity) {
  const input = `${rawPrompt}|${profession}|${tone}|${detail}|${creativity}`;
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  } catch (err) {
    errorLogger.log('getCacheKey', err);
    // Fallback to simple hash if crypto fails
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      hash = ((hash << 5) - hash) + input.charCodeAt(i);
      hash |= 0;
    }
    return hash.toString(36);
  }
}

// ═══════════════════════════════════════════════════════
// 5. TONE/STYLE INSTRUCTIONS BUILDER
// ═══════════════════════════════════════════════════════

function buildToneInstructions(tone = 50, detail = 50, creativity = 50) {
  const parts = [];

  // Formality (0=casual, 100=formal)
  if (tone < 30) parts.push("Use a casual, conversational, friendly tone. Write like you're talking to a friend.");
  else if (tone > 70) parts.push("Use a highly formal, professional, academic tone. Maintain strict decorum.");

  // Detail level (0=concise, 100=comprehensive)
  if (detail < 30) parts.push("Be extremely concise. Use the minimum words necessary. Aim for brevity.");
  else if (detail > 70) parts.push("Be very comprehensive and detailed. Include extensive context, examples, and thorough explanations.");

  // Creativity (0=precise, 100=creative)
  if (creativity < 30) parts.push("Be precise and literal. Stick closely to the original intent. Avoid creative liberties.");
  else if (creativity > 70) parts.push("Be creative and imaginative. Add novel angles, creative framing, and engaging hooks.");

  if (parts.length === 0) return "";
  return "TONE & STYLE INSTRUCTIONS:\n" + parts.join("\n");
}


// ═══════════════════════════════════════════════════════
// 10. MAIN API HANDLER WITH IMPROVED RETRY LOGIC
// ═══════════════════════════════════════════════════════

/**
 * Makes a single API request with timeout
 * @private
 */
async function _makeApiRequest(apiKey, promptText, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.API.MODELS[0]}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }]
        }),
        signal: controller.signal
      }
    );

    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, status: 408, error: new Error('Request timeout'), isTimeout: true };
    }
    return { ok: false, status: 0, error: err, isTimeout: false };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Calls Gemini API with exponential backoff retry logic
 * @param {string} apiKey - Gemini API key
 * @param {string} promptText - Text to send to API
 * @param {Object} options - Configuration options
 * @returns {Promise<Object>} API response data
 * @throws {Error} If all retries fail
 */
async function callGeminiAPIWithRetry(apiKey, promptText, options = {}) {
  const { timeoutMs = CONFIG.API.TIMEOUT_MS, maxRetries = CONFIG.API.MAX_RETRIES } = options;

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    throw new Error('API Key is invalid or missing');
  }

  let lastError = null;
  let lastResponse = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await _makeApiRequest(apiKey, promptText, timeoutMs);
      lastResponse = result;

      if (result.ok) {
        return validateGeminiResponse(result.data);
      }

      // Check if status is retryable
      if (RETRYABLE_STATUS_CODES.has(result.status) && attempt < maxRetries) {
        const delay = Math.min(
          CONFIG.API.BASE_DELAY * Math.pow(2, attempt),
          CONFIG.API.MAX_DELAY
        );
        console.warn(`[API] Status ${result.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`);
        await new Promise(res => setTimeout(res, delay));
        continue;
      }

      // Non-retryable error
      const errorMsg = result.data?.error?.message || `HTTP ${result.status}`;
      lastError = new Error(`Gemini API Error: ${errorMsg}`);
      break;

    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && RETRYABLE_STATUS_CODES.has(lastResponse?.status || 0)) {
        const delay = Math.min(
          CONFIG.API.BASE_DELAY * Math.pow(2, attempt),
          CONFIG.API.MAX_DELAY
        );
        console.warn(`[API] Error: ${err.message}, retrying in ${delay}ms`);
        await new Promise(res => setTimeout(res, delay));
        continue;
      }
      break;
    }
  }

  errorLogger.log('callGeminiAPIWithRetry', lastError || new Error('Unknown error'), {
    attempts: maxRetries + 1,
    lastStatus: lastResponse?.status
  });

  throw lastError || new Error('API request failed after all retries');
}

// ═══════════════════════════════════════════════════════
// 11. REQUEST QUEUE FOR CONCURRENCY CONTROL
// ═══════════════════════════════════════════════════════

class RequestQueue {
  constructor() {
    this.queue = new Map();
    this.processing = new Set();
  }

  /**
   * Queue a request with unique ID
   * @param {string} id - Request ID
   * @param {Function} executor - Function that returns a Promise
   * @returns {Promise} Result of executor
   */
  async execute(id, executor) {
    if (this.processing.has(id)) {
      throw new Error('A request with this ID is already processing');
    }

    this.processing.add(id);

    try {
      return await executor();
    } finally {
      this.processing.delete(id);
      this.queue.delete(id);

      // Cleanup old entries
      if (this.queue.size > 100) {
        const firstKey = this.queue.keys().next().value;
        this.queue.delete(firstKey);
      }
    }
  }

  /**
   * Check if request is processing
   * @param {string} id - Request ID
   * @returns {boolean}
   */
  isProcessing(id) {
    return this.processing.has(id);
  }

  /**
   * Get queue statistics
   * @returns {Object} Queue stats
   */
  getStats() {
    return {
      processing: this.processing.size,
      queued: this.queue.size
    };
  }
}

const requestQueue = new RequestQueue();

// ═══════════════════════════════════════════════════════
// 12. MESSAGE HANDLERS WITH IMPROVED ERROR HANDLING
// ═══════════════════════════════════════════════════════

/**
 * Safely send response, handling cases where message port is disconnected
 * @private
 */
function safeSendResponse(sendResponse, response) {
  try {
    sendResponse(response);
  } catch (err) {
    // Port disconnected - this is expected for some scenarios
    console.debug('[Message] Port disconnected before response could be sent');
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handleMessage = async () => {
    try {
      if (message.action === 'IMPROVE_PROMPT') {
        const { rawPrompt, profession, useHinglish, tone = 50, detail = 50, creativity = 50 } = message;
        
        return await requestQueue.execute(`improve-${sender.tab?.id}-${Date.now()}`, async () => {
          return await handleImprovePrompt({ rawPrompt, profession, useHinglish, tone, detail, creativity });
        });
      }

      if (message.action === 'QUICK_ENHANCE') {
        const { rawPrompt, mode } = message;
        return await requestQueue.execute(`enhance-${sender.tab?.id}-${Date.now()}`, async () => {
          return await handleQuickEnhance({ rawPrompt, mode });
        });
      }

      if (message.action === 'SCORE_PROMPT') {
        const score = scorePrompt(message.text);
        return { success: true, score };
      }

      if (message.action === 'GET_HISTORY') {
        return new Promise((resolve) => {
          chrome.storage.local.get(['promptHistory'], (data) => {
            resolve({ success: true, history: data.promptHistory || [] });
          });
        });
      }

      if (message.action === 'CLEAR_HISTORY') {
        return new Promise((resolve) => {
          chrome.storage.local.set({ promptHistory: [] }, () => {
            resolve({ success: true });
          });
        });
      }

      if (message.action === 'GET_TEMPLATES') {
        return { success: true, templates: PROMPT_TEMPLATES };
      }

      if (message.action === 'SAVE_CUSTOM_PERSONA') {
        await saveCustomPersona(message.persona);
        return { success: true };
      }

      if (message.action === 'GET_CUSTOM_PERSONAS') {
        return new Promise((resolve) => {
          chrome.storage.local.get(['customPersonas'], (data) => {
            resolve({ success: true, personas: data.customPersonas || [] });
          });
        });
      }

      if (message.action === 'DELETE_CUSTOM_PERSONA') {
        await deleteCustomPersona(message.personaName);
        return { success: true };
      }

      if (message.action === 'EXPORT_HISTORY') {
        return new Promise((resolve) => {
          chrome.storage.local.get(['promptHistory'], (data) => {
            resolve({ success: true, history: data.promptHistory || [] });
          });
        });
      }

      return { success: false, error: 'Unknown action' };

    } catch (err) {
      errorLogger.log('messageHandler', err, { action: message.action });
      return { success: false, error: err.message };
    }
  };

  handleMessage()
    .then(result => safeSendResponse(sendResponse, result))
    .catch(err => {
      errorLogger.log('messageHandlerAsync', err);
      safeSendResponse(sendResponse, { success: false, error: err.message });
    });

  return true; // Keep channel open for async response
});

// ═══════════════════════════════════════════════════════
// 13. MAIN PROMPT IMPROVEMENT HANDLER
// ═══════════════════════════════════════════════════════

async function handleImprovePrompt({ rawPrompt, profession, useHinglish, tone = 50, detail = 50, creativity = 50 }) {
  // 1. Fetch user settings
  const settings = await chrome.storage.local.get([
    'geminiApiKey', 'freelanceSkill', 'projectDetail', 'gradeLevel', 'platform', 'customPersonas'
  ]);

  const apiKey = settings.geminiApiKey;
  if (!apiKey || apiKey.trim() === '') {
    throw new Error('Gemini API Key is missing. Open the extension popup settings and add your API Key first.');
  }

  // 2. Validate inputs
  validateInputs(rawPrompt, profession, tone, detail, creativity, settings.customPersonas);

  // 3. Score the original prompt BEFORE enhancement
  const originalScore = scorePrompt(rawPrompt);

  // 4. Check cache
  const cacheKey = await getCacheKey(rawPrompt, profession, tone, detail, creativity);
  const cached = responseCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  // 5. Build persona prompt (check custom personas first)
  let selectedProfession = profession || 'Developer';
  let professionPrompt = PERSONA_PROMPTS[selectedProfession];

  // Check custom personas if not found in built-in
  if (!professionPrompt) {
    const customs = settings.customPersonas || [];
    const custom = customs.find(p => p.name === selectedProfession);
    professionPrompt = custom ? custom.systemPrompt : PERSONA_PROMPTS['Developer'];
  }

  professionPrompt = professionPrompt
    .replace(/\{\{FREELANCE_SKILL\}\}/g, settings.freelanceSkill || '[your freelance skill/niche]')
    .replace(/\{\{PROJECT_DETAIL\}\}/g, settings.projectDetail || '[project description]')
    .replace(/\{\{GRADE_LEVEL\}\}/g, settings.gradeLevel || '[Class 10th / Grade 10]')
    .replace(/\{\{PLATFORM\}\}/g, settings.platform || '[YouTube / Instagram]');

  // 6. Handle Hinglish
  let systemInstructions = professionPrompt;
  if (useHinglish) {
    systemInstructions = `${PERSONA_PROMPTS['Hinglish']}\n\n---\n\nPROFESSION SPECIFIC RULES:\n${professionPrompt}`;
  }

  // 7. Build tone instructions
  const toneInstructions = buildToneInstructions(tone, detail, creativity);

  // 8. Assemble master wrapper
  const finalPrompt = MASTER_WRAPPER
    .replace('{{PROFESSION_NAME}}', selectedProfession + (useHinglish ? ' + Hinglish Mode' : ''))
    .replace('{{PROFESSION_SYSTEM_PROMPT}}', systemInstructions)
    .replace('{{TONE_INSTRUCTIONS}}', toneInstructions)
    .replace('{{USER_INPUT}}', rawPrompt);

  // 9. API call with retry logic
  let resultText;
  try {
    resultText = await callGeminiAPIWithRetry(apiKey, finalPrompt, {
      timeoutMs: CONFIG.API.TIMEOUT_MS,
      maxRetries: CONFIG.API.MAX_RETRIES
    });
  } catch (err) {
    errorLogger.log('callGeminiAPI', err, { profession: selectedProfession });
    throw new Error(`Failed to improve prompt: ${err.message}`);
  }

  // 10. Clean and parse response
  resultText = cleanResultText(resultText);

  let improvedPrompt = '';
  let diagnostics = { changes: [], summary: '' };

  try {
    const parsed = JSON.parse(resultText);
    if (!parsed.improvedPrompt || typeof parsed.improvedPrompt !== 'string') {
      throw new Error('Response missing improvedPrompt field');
    }
    improvedPrompt = parsed.improvedPrompt;
    diagnostics = parsed.diagnostics || diagnostics;
  } catch (err) {
    console.warn('[Parse] Failed to parse JSON response, using raw text:', err.message);
    improvedPrompt = resultText;
    diagnostics = {
      changes: [{ category: 'General', description: 'Prompt was enhanced for clarity and effectiveness' }],
      summary: 'Prompt improved'
    };
  }

  // 11. Score the improved prompt
  const enhancedScore = scorePrompt(improvedPrompt);

  // 12. Build result
  const result = {
    success: true,
    improvedPrompt,
    diagnostics,
    scoring: {
      before: originalScore,
      after: enhancedScore
    },
    fromCache: false
  };

  // 13. Cache the result
  responseCache.set(cacheKey, result);

  // 14. Save to prompt history
  try {
    await saveToHistory(rawPrompt, improvedPrompt, selectedProfession, originalScore.total, enhancedScore.total);
  } catch (err) {
    errorLogger.log('saveToHistory', err);
    // Non-critical failure
  }

  return result;
}

// ═══════════════════════════════════════════════════════
// 14. PROMPT HISTORY (local storage, max 50)
// ═══════════════════════════════════════════════════════

/**
 * Truncates text with warning flag
 * @private
 */
function truncateWithInfo(text, maxLength) {
  if (text.length > maxLength) {
    console.debug(`[History] Text truncated from ${text.length} to ${maxLength} characters`);
    return { text: text.substring(0, maxLength) + '...', wasTruncated: true };
  }
  return { text, wasTruncated: false };
}

async function saveToHistory(original, enhanced, persona, scoreBefore, scoreAfter) {
  try {
    const data = await chrome.storage.local.get(['promptHistory']);
    const history = data.promptHistory || [];

    const originalTrunc = truncateWithInfo(original, CONFIG.HISTORY.ORIGINAL_TRUNCATE);
    const enhancedTrunc = truncateWithInfo(enhanced, CONFIG.HISTORY.ENHANCED_TRUNCATE);

    history.unshift({
      original: originalTrunc.text,
      enhanced: enhancedTrunc.text,
      persona,
      scoreBefore,
      scoreAfter,
      timestamp: Date.now(),
      site: '',
      wasTruncated: originalTrunc.wasTruncated || enhancedTrunc.wasTruncated
    });

    // Keep only latest entries
    if (history.length > CONFIG.HISTORY.MAX_ENTRIES) {
      history.length = CONFIG.HISTORY.MAX_ENTRIES;
    }

    await chrome.storage.local.set({ promptHistory: history });
  } catch (err) {
    errorLogger.log('saveToHistory', err);
    throw err;
  }
}

// ═══════════════════════════════════════════════════════
// 15. QUICK ENHANCE HANDLER
// ═══════════════════════════════════════════════════════

const QUICK_MODES = {
  shorter: 'Rewrite this prompt to be much shorter and more concise. Remove all unnecessary words. Keep the core intent identical. Return ONLY the shortened prompt.',
  professional: 'Rewrite this prompt in a highly formal, professional, executive tone. Make it sound like it was written by a senior business professional. Return ONLY the rewritten prompt.',
  examples: 'Take this prompt and add 2-3 concrete, specific examples that would help the AI understand exactly what output is desired. Keep the original prompt intact and append the examples. Return ONLY the full prompt with examples.',
  structured: 'Restructure this prompt using clear sections: Context, Task, Requirements, Constraints, and Output Format. Return ONLY the restructured prompt.'
};

async function handleQuickEnhance({ rawPrompt, mode }) {
  if (!QUICK_MODES[mode]) {
    throw new Error(`Invalid quick enhance mode: ${mode}`);
  }

  const settings = await chrome.storage.local.get(['geminiApiKey']);
  const apiKey = settings.geminiApiKey;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('API Key missing. Please configure it in settings.');
  }

  const cacheKey = await getCacheKey(rawPrompt, `QuickEnhance-${mode}`, 50, 50, 50);
  const cached = responseCache.get(cacheKey);
  if (cached) {
    return { success: true, improvedPrompt: cached.improvedPrompt, fromCache: true };
  }

  const instruction = QUICK_MODES[mode];
  const prompt = `${instruction}\n\nORIGINAL PROMPT:\n${rawPrompt}`;

  let result;
  try {
    result = await callGeminiAPIWithRetry(apiKey, prompt, {
      timeoutMs: CONFIG.API.TIMEOUT_MS,
      maxRetries: CONFIG.API.MAX_RETRIES
    });
  } catch (err) {
    errorLogger.log('quickEnhanceAPI', err, { mode });
    throw new Error(`Quick enhance failed: ${err.message}`);
  }

  const improvedPrompt = cleanResultText(result);

  const cacheResult = { improvedPrompt, fromCache: false };
  responseCache.set(cacheKey, cacheResult);

  try {
    await saveToHistory(rawPrompt, improvedPrompt, `Quick (${mode})`, 0, 0);
  } catch (err) {
    errorLogger.log('quickEnhanceSaveHistory', err);
    // Non-critical
  }

  return { success: true, improvedPrompt, fromCache: false };
}

// ═══════════════════════════════════════════════════════
// 16. CUSTOM PERSONA CRUD WITH VALIDATION
// ═══════════════════════════════════════════════════════

/**
 * Validate persona object
 * @private
 */
function validatePersona(persona) {
  const errors = [];
  
  if (!persona.name || typeof persona.name !== 'string' || persona.name.trim().length === 0) {
    errors.push('Persona name is required and must be a non-empty string');
  }
  if (!persona.systemPrompt || typeof persona.systemPrompt !== 'string' || persona.systemPrompt.trim().length === 0) {
    errors.push('System prompt is required and must be a non-empty string');
  }
  if (persona.name && persona.name.length > 100) {
    errors.push('Persona name cannot exceed 100 characters');
  }
  
  if (errors.length > 0) {
    throw new Error(`Invalid persona: ${errors.join('; ')}`);
  }
}

async function saveCustomPersona(persona) {
  validatePersona(persona);
  
  const data = await chrome.storage.local.get(['customPersonas']);
  const personas = data.customPersonas || [];

  // Check for name conflicts with built-in personas
  if (PERSONA_PROMPTS[persona.name]) {
    throw new Error(`"${persona.name}" is a reserved persona name`);
  }

  // Update if exists, else add
  const idx = personas.findIndex(p => p.name === persona.name);
  if (idx >= 0) {
    personas[idx] = persona;
  } else {
    if (personas.length >= CONFIG.PERSONAS.MAX_CUSTOM) {
      throw new Error(`Maximum ${CONFIG.PERSONAS.MAX_CUSTOM} custom personas allowed`);
    }
    personas.push(persona);
  }

  await chrome.storage.local.set({ customPersonas: personas });
}

async function deleteCustomPersona(name) {
  if (!name || typeof name !== 'string') {
    throw new Error('Persona name is required');
  }

  const data = await chrome.storage.local.get(['customPersonas']);
  const personas = (data.customPersonas || []).filter(p => p.name !== name);
  await chrome.storage.local.set({ customPersonas: personas });
}

// ═══════════════════════════════════════════════════════
// 17. UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════

/**
 * Clean result text by removing code blocks and quotes
 * @param {string} text - Text to clean
 * @returns {string} Cleaned text
 */
function cleanResultText(text) {
  let cleaned = text.trim();

  // Remove markdown code blocks
  while (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```[a-zA-Z0-9-]*\n?/, '');
    if (cleaned.endsWith('```')) {
      cleaned = cleaned.substring(0, cleaned.length - 3).trim();
    }
  }

  // Remove surrounding quotes
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.substring(1, cleaned.length - 1);
  }

  return cleaned.trim();
}

// ═══════════════════════════════════════════════════════
// 6. KEYBOARD SHORTCUT HANDLER
// ═══════════════════════════════════════════════════════

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-pilot') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'TOGGLE_PILOT' })
          .catch(err => {
            // Expected: Content script not loaded on this tab
            if (!err.message.includes('Could not establish connection')) {
              errorLogger.log('togglePilot', err);
            }
          });
      }
    });
  }
});

// ═══════════════════════════════════════════════════════
// 7. ONBOARDING ON INSTALL
// ═══════════════════════════════════════════════════════

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
});

// ═══════════════════════════════════════════════════════
// 8. PROMPT TEMPLATES
// ═══════════════════════════════════════════════════════

const PROMPT_TEMPLATES = [
  // Coding
  { id: "code-debug", category: "Coding", icon: "🐛", title: "Debug This Error", prompt: "I'm getting the following error in my [language/framework] project: [paste error]. Here's the relevant code: [paste code]. Explain the root cause and provide the corrected solution." },
  { id: "code-review", category: "Coding", icon: "🔍", title: "Code Review", prompt: "Review this [language] code for best practices, performance issues, security vulnerabilities, and suggest improvements: [paste code]" },
  { id: "code-explain", category: "Coding", icon: "📖", title: "Explain This Code", prompt: "Explain this code step by step in simple terms. What does each part do and why? [paste code]" },
  { id: "code-convert", category: "Coding", icon: "🔄", title: "Convert Code", prompt: "Convert this code from [source language] to [target language], keeping it idiomatic and using modern best practices: [paste code]" },

  // Writing
  { id: "write-email", category: "Writing", icon: "✉️", title: "Professional Email", prompt: "Write a professional email to [recipient] about [subject]. Tone should be [formal/friendly]. Key points to include: [list points]" },
  { id: "write-blog", category: "Writing", icon: "📝", title: "Blog Post Outline", prompt: "Create a detailed blog post outline on the topic: [topic]. Target audience: [audience]. Include an engaging hook, 5-7 main sections with sub-points, and a conclusion with CTA." },
  { id: "write-summary", category: "Writing", icon: "📋", title: "Summarize Text", prompt: "Summarize the following text in [number] bullet points, capturing the key insights and actionable takeaways: [paste text]" },
  { id: "write-rewrite", category: "Writing", icon: "✨", title: "Rewrite & Improve", prompt: "Rewrite the following text to be more [concise/engaging/professional/clear]. Maintain the core message but improve the quality: [paste text]" },

  // Learning
  { id: "learn-explain", category: "Learning", icon: "🧠", title: "Explain Like I'm 10", prompt: "Explain [concept] in the simplest possible terms, as if teaching a 10-year-old. Use analogies from everyday life and give 2 examples." },
  { id: "learn-compare", category: "Learning", icon: "⚖️", title: "Compare & Contrast", prompt: "Compare and contrast [A] and [B]. Create a table showing their differences across key dimensions, then recommend which is better for [use case]." },
  { id: "learn-quiz", category: "Learning", icon: "❓", title: "Quiz Me", prompt: "Create a 10-question quiz on [topic] for [level] students. Mix question types: 5 MCQs, 3 short answer, 2 scenario-based. Include an answer key." },
  { id: "learn-roadmap", category: "Learning", icon: "🗺️", title: "Learning Roadmap", prompt: "Create a complete learning roadmap for [skill/topic] from beginner to advanced. Include timeline, resources, milestones, and projects for each stage." },

  // Business
  { id: "biz-proposal", category: "Business", icon: "📄", title: "Project Proposal", prompt: "Write a project proposal for [project description] for [client type]. Include: executive summary, problem statement, proposed solution, timeline, deliverables, and pricing structure." },
  { id: "biz-pitch", category: "Business", icon: "🎤", title: "Elevator Pitch", prompt: "Create a 60-second elevator pitch for [product/service/idea]. Target audience: [audience]. Focus on the problem, solution, and unique value proposition." },
  { id: "biz-swot", category: "Business", icon: "📊", title: "SWOT Analysis", prompt: "Conduct a detailed SWOT analysis for [business/product/idea]. For each quadrant, provide 4-5 specific points with brief explanations." },
  { id: "biz-negotiate", category: "Business", icon: "🤝", title: "Negotiation Script", prompt: "Help me prepare for a negotiation about [situation]. Provide: opening position, key arguments, potential objections with rebuttals, and a win-win closing strategy." },

  // Marketing
  { id: "mkt-social", category: "Marketing", icon: "📱", title: "Social Media Post", prompt: "Write a [platform] post about [topic]. Include an attention-grabbing hook, value-driven body, relevant hashtags, and a clear CTA. Tone: [casual/professional]." },
  { id: "mkt-adcopy", category: "Marketing", icon: "📣", title: "Ad Copy Variations", prompt: "Write 5 ad copy variations for [product/service] targeting [audience]. Use the PAS framework. Include headline (max 30 chars), description (max 90 chars), and CTA." },
  { id: "mkt-seo", category: "Marketing", icon: "🔗", title: "SEO Meta Tags", prompt: "Generate SEO-optimized title tag (60 chars), meta description (155 chars), H1, and 5 target keywords for a page about [topic/product]." },
  { id: "mkt-launch", category: "Marketing", icon: "🚀", title: "Product Launch Plan", prompt: "Create a 30-day product launch plan for [product]. Include pre-launch, launch day, and post-launch activities across email, social, content, and PR channels." },

  // Creative
  { id: "creat-story", category: "Creative", icon: "📚", title: "Story Hook", prompt: "Write 5 compelling opening paragraphs for a story about [theme/premise]. Vary the styles: action opening, dialogue, mystery, reflection, and in-medias-res." },
  { id: "creat-youtube", category: "Creative", icon: "🎬", title: "YouTube Script", prompt: "Write a YouTube video script on [topic] for a [duration]-minute video. Include: pattern-interrupt hook (first 15 seconds), 3-act structure, b-roll suggestions, and end-screen CTA." },
  { id: "creat-brainstorm", category: "Creative", icon: "💡", title: "Brainstorm Ideas", prompt: "Generate 15 unique and creative ideas for [project/topic/problem]. For each, provide a one-line concept and why it would work. Mix practical and wild ideas." },

  // Data & Analysis
  { id: "data-analyze", category: "Data", icon: "📈", title: "Analyze This Data", prompt: "Analyze the following data and provide: key trends, anomalies, 3 actionable insights, and a recommendation. Present findings in a structured format. Data: [paste data]" },
  { id: "data-sql", category: "Data", icon: "🗄️", title: "Write SQL Query", prompt: "Write a SQL query to [describe what you need]. Tables: [list tables and key columns]. Include comments explaining the logic. Optimize for performance." },
  { id: "data-regex", category: "Data", icon: "🔤", title: "Build a Regex", prompt: "Create a regex pattern that matches [describe pattern]. Provide the regex, a plain-English explanation of each part, and 3 test cases (2 matching, 1 non-matching)." },

  // Personal
  { id: "personal-resume", category: "Personal", icon: "📄", title: "Resume Bullet Points", prompt: "Rewrite these job responsibilities as impactful resume bullet points using the STAR method. Quantify achievements where possible. Role: [title] at [company]. Responsibilities: [list]" },
  { id: "personal-cover", category: "Personal", icon: "💼", title: "Cover Letter", prompt: "Write a cover letter for a [job title] position at [company]. My key qualifications: [list 3-5]. Tone: confident but not arrogant. Keep it under 300 words." },
  { id: "personal-feedback", category: "Personal", icon: "💬", title: "Give Feedback", prompt: "Help me write constructive feedback for [person/team] about [situation]. Use the SBI model (Situation, Behavior, Impact). Be specific, actionable, and empathetic." }
];



