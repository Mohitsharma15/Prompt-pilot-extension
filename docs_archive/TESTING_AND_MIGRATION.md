# Testing & Migration Guide

## Part 1: Unit Test Cases

### Test Suite 1: Input Validation

```javascript
describe('validateInputs()', () => {
  
  test('should reject empty prompt', () => {
    expect(() => validateInputs('', 'Developer', 50, 50, 50)).toThrow('empty');
  });

  test('should reject whitespace-only prompt', () => {
    expect(() => validateInputs('   ', 'Developer', 50, 50, 50)).toThrow('empty');
  });

  test('should reject prompt exceeding max length', () => {
    const longPrompt = 'a'.repeat(50001);
    expect(() => validateInputs(longPrompt, 'Developer', 50, 50, 50))
      .toThrow('exceeds maximum length');
  });

  test('should reject invalid profession', () => {
    expect(() => validateInputs('test', 'InvalidProfession', 50, 50, 50))
      .toThrow('Invalid profession');
  });

  test('should reject out-of-range tone', () => {
    expect(() => validateInputs('test', 'Developer', 150, 50, 50))
      .toThrow('between 0 and 100');
  });

  test('should reject negative detail value', () => {
    expect(() => validateInputs('test', 'Developer', 50, -10, 50))
      .toThrow('between 0 and 100');
  });

  test('should accept valid inputs', () => {
    expect(() => validateInputs('test prompt', 'Developer', 50, 50, 50))
      .not.toThrow();
  });

  test('should accept valid custom profession', () => {
    const customPersonas = [{ name: 'CustomRole', systemPrompt: 'test' }];
    expect(() => validateInputs('test', 'CustomRole', 50, 50, 50, customPersonas))
      .not.toThrow();
  });
});
```

### Test Suite 2: Response Validation

```javascript
describe('validateGeminiResponse()', () => {
  
  test('should throw on null response', () => {
    expect(() => validateGeminiResponse(null)).toThrow('No response data');
  });

  test('should throw on missing candidates', () => {
    expect(() => validateGeminiResponse({})).toThrow('Missing candidates');
  });

  test('should throw on empty candidates', () => {
    expect(() => validateGeminiResponse({ candidates: [] }))
      .toThrow('Empty candidates array');
  });

  test('should throw on missing content', () => {
    expect(() => validateGeminiResponse({ candidates: [{}] }))
      .toThrow('No content');
  });

  test('should throw on missing parts', () => {
    expect(() => validateGeminiResponse({
      candidates: [{ content: {} }]
    })).toThrow('No parts in content');
  });

  test('should throw on empty parts', () => {
    expect(() => validateGeminiResponse({
      candidates: [{ content: { parts: [] } }]
    })).toThrow('Empty parts array');
  });

  test('should throw on missing text', () => {
    expect(() => validateGeminiResponse({
      candidates: [{ content: { parts: [{}] } }]
    })).toThrow('Invalid or missing text');
  });

  test('should return text on valid response', () => {
    const result = validateGeminiResponse({
      candidates: [{ content: { parts: [{ text: 'Success' }] } }]
    });
    expect(result).toBe('Success');
  });

  test('should handle nested structure', () => {
    const result = validateGeminiResponse({
      candidates: [{
        content: {
          parts: [{ text: 'Multi\nLine\nResponse' }]
        }
      }]
    });
    expect(result).toContain('Multi');
  });
});
```

### Test Suite 3: LRU Cache

```javascript
describe('PromptCache', () => {
  
  let cache;
  
  beforeEach(() => {
    cache = new PromptCache(3, 10000); // 3 items, 10s TTL
  });

  test('should store and retrieve value', () => {
    cache.set('key1', 'value1');
    expect(cache.get('key1')).toBe('value1');
  });

  test('should return null for missing key', () => {
    expect(cache.get('missing')).toBeNull();
  });

  test('should evict oldest entry when full', () => {
    cache.set('key1', 'val1');
    cache.set('key2', 'val2');
    cache.set('key3', 'val3');
    cache.set('key4', 'val4'); // Should evict key1
    
    expect(cache.get('key1')).toBeNull();
    expect(cache.get('key2')).toBe('val2');
    expect(cache.get('key4')).toBe('val4');
  });

  test('should evict least recently used, not oldest', () => {
    cache.set('key1', 'val1');
    cache.set('key2', 'val2');
    cache.set('key3', 'val3');
    
    cache.get('key1'); // Access key1 - make it recent
    
    cache.set('key4', 'val4'); // Should evict key2 (least recently used)
    
    expect(cache.get('key1')).toBe('val1'); // Still there
    expect(cache.get('key2')).toBeNull(); // Evicted
    expect(cache.get('key4')).toBe('val4'); // New entry
  });

  test('should return null for expired entry', (done) => {
    const quickCache = new PromptCache(10, 100); // 100ms TTL
    quickCache.set('key1', 'val1');
    
    expect(quickCache.get('key1')).toBe('val1');
    
    setTimeout(() => {
      expect(quickCache.get('key1')).toBeNull();
      done();
    }, 150);
  });

  test('should return cache statistics', () => {
    cache.set('key1', 'val1');
    cache.set('key2', 'val2');
    
    const stats = cache.getStats();
    expect(stats.size).toBe(2);
    expect(stats.maxSize).toBe(3);
    expect(stats.utilization).toBe('66.7%');
  });

  test('should clear all entries', () => {
    cache.set('key1', 'val1');
    cache.set('key2', 'val2');
    
    cache.clear();
    
    expect(cache.get('key1')).toBeNull();
    expect(cache.get('key2')).toBeNull();
    expect(cache.cache.size).toBe(0);
  });
});
```

### Test Suite 4: Cache Key Generation

```javascript
describe('getCacheKey()', () => {
  
  test('should generate consistent key for same input', async () => {
    const key1 = await getCacheKey('prompt', 'Developer', 50, 50, 50);
    const key2 = await getCacheKey('prompt', 'Developer', 50, 50, 50);
    
    expect(key1).toBe(key2);
  });

  test('should generate different key for different prompt', async () => {
    const key1 = await getCacheKey('prompt1', 'Developer', 50, 50, 50);
    const key2 = await getCacheKey('prompt2', 'Developer', 50, 50, 50);
    
    expect(key1).not.toBe(key2);
  });

  test('should generate different key for different profession', async () => {
    const key1 = await getCacheKey('prompt', 'Developer', 50, 50, 50);
    const key2 = await getCacheKey('prompt', 'Student', 50, 50, 50);
    
    expect(key1).not.toBe(key2);
  });

  test('should generate different key for different tone', async () => {
    const key1 = await getCacheKey('prompt', 'Developer', 30, 50, 50);
    const key2 = await getCacheKey('prompt', 'Developer', 70, 50, 50);
    
    expect(key1).not.toBe(key2);
  });

  test('should return string of fixed length', async () => {
    const key = await getCacheKey('prompt', 'Developer', 50, 50, 50);
    
    expect(typeof key).toBe('string');
    expect(key.length).toBe(16); // SHA-256 truncated to 16 chars
  });
});
```

### Test Suite 5: API Retry Logic

```javascript
describe('callGeminiAPIWithRetry()', () => {
  
  let mockFetch;
  let callCount;

  beforeEach(() => {
    callCount = 0;
    // Mock fetch
    global.fetch = jest.fn(mockFetch);
  });

  test('should succeed on first try', async () => {
    mockFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'success' }] } }]
      })
    });

    const result = await callGeminiAPIWithRetry('key', 'prompt');
    expect(result).toBe('success');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('should retry on 503', async () => {
    let attempt = 0;
    mockFetch = async () => {
      attempt++;
      if (attempt < 2) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ error: { message: 'Service unavailable' } })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'success' }] } }]
        })
      };
    };

    const result = await callGeminiAPIWithRetry('key', 'prompt', { maxRetries: 3 });
    expect(result).toBe('success');
    expect(global.fetch.mock.calls.length).toBeGreaterThan(1);
  });

  test('should throw on invalid API key', async () => {
    await expect(callGeminiAPIWithRetry('', 'prompt'))
      .rejects.toThrow('API Key is invalid');
  });

  test('should throw after max retries', async () => {
    mockFetch = async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'Service unavailable' } })
    });

    await expect(callGeminiAPIWithRetry('key', 'prompt', { maxRetries: 1 }))
      .rejects.toThrow('API request failed');
  });

  test('should not retry non-retryable errors', async () => {
    mockFetch = async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: 'Bad request' } })
    });

    await expect(callGeminiAPIWithRetry('key', 'prompt', { maxRetries: 3 }))
      .rejects.toThrow('Bad request');

    expect(global.fetch).toHaveBeenCalledTimes(1); // Only called once
  });

  test('should handle timeout', async () => {
    mockFetch = async (url, options) => {
      // Simulate timeout by checking AbortSignal
      if (options.signal) {
        throw new DOMException('Aborted', 'AbortError');
      }
    };

    // This test needs proper AbortController simulation
    // Simplified version:
    await expect(callGeminiAPIWithRetry('key', 'prompt', { timeoutMs: 1 }))
      .rejects.toThrow();
  });

  test('should have exponential backoff', async () => {
    // Mock timings
    const timings = [];
    const originalSetTimeout = global.setTimeout;
    global.setTimeout = jest.fn((cb, time) => {
      timings.push(time);
      originalSetTimeout(cb, 0); // Execute immediately
    });

    mockFetch = async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'Error' } })
    });

    try {
      await callGeminiAPIWithRetry('key', 'prompt', { maxRetries: 3 });
    } catch (e) {
      // Expected to fail
    }

    // Verify exponential backoff: 1000ms, 2000ms, 4000ms
    expect(timings).toContain(1000);
    expect(timings).toContain(2000);
    expect(timings).toContain(4000);
  });
});
```

---

## Part 2: Integration Tests

```javascript
describe('Full Prompt Improvement Flow', () => {
  
  test('should improve prompt end-to-end', async () => {
    const result = await handleImprovePrompt({
      rawPrompt: 'make me a good program',
      profession: 'Developer',
      useHinglish: false,
      tone: 50,
      detail: 50,
      creativity: 50
    });

    expect(result.success).toBe(true);
    expect(result.improvedPrompt).toBeTruthy();
    expect(result.improvedPrompt.length).toBeGreaterThan(0);
    expect(result.scoring).toBeDefined();
    expect(result.scoring.before).toBeDefined();
    expect(result.scoring.after).toBeDefined();
  });

  test('should cache identical requests', async () => {
    const message = {
      rawPrompt: 'test prompt',
      profession: 'Developer',
      tone: 50,
      detail: 50,
      creativity: 50
    };

    const result1 = await handleImprovePrompt(message);
    const result2 = await handleImprovePrompt(message);

    expect(result2.fromCache).toBe(true);
  });

  test('should handle invalid persona gracefully', async () => {
    await expect(handleImprovePrompt({
      rawPrompt: 'test',
      profession: 'InvalidProfession',
      tone: 50,
      detail: 50,
      creativity: 50
    })).rejects.toThrow();
  });

  test('should fail without API key', async () => {
    // Mock settings without API key
    chrome.storage.local.get = jest.fn((keys, cb) => {
      cb({ geminiApiKey: '' });
    });

    await expect(handleImprovePrompt({
      rawPrompt: 'test',
      profession: 'Developer',
      tone: 50,
      detail: 50,
      creativity: 50
    })).rejects.toThrow('API Key is missing');
  });
});
```

---

## Part 3: Migration Checklist

### Pre-Migration

- [ ] Back up current `background.js`
- [ ] Review all changes in `CODE_REVIEW.md`
- [ ] Review implementation in `IMPLEMENTATION_SUMMARY.md`
- [ ] Understand new CONFIG structure
- [ ] Identify any custom modifications to old code
- [ ] Test old extension for baseline behavior

### Migration Steps

- [ ] Replace `background.js` with new version
- [ ] Verify no syntax errors: `npm run lint` or check console
- [ ] Check for deprecation warnings
- [ ] Verify all message handlers still work
- [ ] Test each persona type (Student, Developer, Teacher, etc.)
- [ ] Test cache behavior
- [ ] Test error scenarios

### Testing After Migration

- [ ] **Functionality**
  - [ ] Basic prompt improvement works
  - [ ] All 8 personas function correctly
  - [ ] Hinglish mode works
  - [ ] Quick enhance modes work
  - [ ] History is saved
  - [ ] Custom personas can be created
  
- [ ] **Performance**
  - [ ] First request completes in reasonable time
  - [ ] Cached requests are fast (<100ms)
  - [ ] No memory leaks during extended use
  - [ ] Cache eviction works at capacity
  
- [ ] **Error Handling**
  - [ ] Empty prompt shows error
  - [ ] Invalid persona shows error
  - [ ] Missing API key shows error
  - [ ] Out-of-range sliders show error
  - [ ] Network errors trigger retry
  - [ ] API rate limiting is handled
  
- [ ] **Security**
  - [ ] Input validation working
  - [ ] Response validation working
  - [ ] No sensitive data in logs
  - [ ] Error logging working

### Rollback Plan

If issues occur:

1. **Stop the extension**
   - Disable in `chrome://extensions/`
   
2. **Restore backup**
   ```bash
   cp background.js.bak background.js
   ```

3. **Clear cached data** (optional)
   ```javascript
   chrome.storage.local.clear();
   chrome.storage.session.clear();
   ```

4. **Reload extension**
   - Reload in `chrome://extensions/`

---

## Part 4: Deployment Checklist

### Pre-Deployment Review

- [ ] All tests passing
- [ ] No console errors
- [ ] No unhandled promise rejections
- [ ] Memory usage stable
- [ ] Cache working correctly
- [ ] Error logging working
- [ ] All personas functional
- [ ] History storage working
- [ ] No breaking changes to UI

### Version Update

```json
{
  "version": "3.0.1"  // Increment from 3.0.0
}
```

### Documentation

- [ ] Update CHANGELOG.md
- [ ] Update README if applicable
- [ ] Update user-facing docs
- [ ] Add migration notes for users

### Post-Deployment

- [ ] Monitor error logs for first 24 hours
- [ ] Check user feedback
- [ ] Verify no performance regressions
- [ ] Track cache hit rates
- [ ] Monitor retry rates

---

## Part 5: Performance Baseline

### Metrics to Track

```javascript
// Add to your monitoring
const metrics = {
  cacheHitRate: 0,        // % of requests from cache
  avgResponseTime: 0,     // ms to get improved prompt
  avgRetries: 0,          // Average retry attempts
  errorRate: 0,           // % of requests that fail
  memoryUsage: 0,         // MB
  storageUsage: 0         // KB
};
```

### Expected Results

| Metric | Expected | Range |
|--------|----------|-------|
| Cache Hit Rate | 40-60% | 30-70% |
| Response Time (first) | 2-5s | 1-10s |
| Response Time (cached) | 50-150ms | <500ms |
| Average Retries | 0.5-1 | <2 |
| Error Rate | <1% | <5% |
| Memory Growth (1hr) | 10-20MB | <50MB |

### Monitoring Query

```javascript
// Check performance
chrome.runtime.getBackgroundPage((bg) => {
  console.log({
    cacheStats: bg.responseCache.getStats(),
    queueStats: bg.requestQueue.getStats(),
    errorLogSize: bg.errorLog?.length || 0
  });
});
```

---

## Part 6: FAQ - Common Migration Issues

### Q: Cache not working after migration?
**A:** Ensure `responseCache` is instantiated at module level:
```javascript
const responseCache = new PromptCache(CONFIG.CACHE.MAX_SIZE, CONFIG.CACHE.TTL_MS);
```

### Q: "RequestQueue is not defined" error?
**A:** Ensure `RequestQueue` class is defined and `requestQueue` is instantiated:
```javascript
const requestQueue = new RequestQueue();
```

### Q: Validation errors for previously accepted input?
**A:** New validation is stricter. Check:
- Prompt length not exceeding 50KB
- Tone/detail/creativity values between 0-100
- Profession name exists in PERSONA_PROMPTS

### Q: Performance worse after migration?
**A:** Check:
- Cache cleanup interval not too aggressive
- API timeout not too short
- No duplicate message handlers registered

### Q: Error logs growing too large?
**A:** Error logs are capped at 100. If hitting cap:
- Check for repeated errors
- Review error messages
- Fix underlying issue

---

## Support

For issues during migration:
1. Check `QUICK_REFERENCE.md` for common patterns
2. Review test cases for expected behavior
3. Enable debug logging
4. Check error logs in `chrome.storage.local`

---

Created: June 1, 2026
Document Version: 1.0
