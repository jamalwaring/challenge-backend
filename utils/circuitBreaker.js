/**
 * Note States:
 * - CLOSED: Normal operation, requests pass through
 * - OPEN: Service failing, reject requests 
 * - HALF_OPEN: Testing if service has recovered
 */

const STATES = {
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN'
};

class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 3;
    this.failureWindow = options.failureWindow || 30000; // 30 seconds
    this.retryTimeout = options.retryTimeout || 60000; // 60 seconds

    this.state = STATES.CLOSED;
    this.failures = []; // Array of failure timestamps
    this.nextAttemptTime = null;
  }

  async execute(fn) {
    // Check current state
    if (this.state === STATES.OPEN) {
      // Check if we should transition to HALF_OPEN
      if (Date.now() >= this.nextAttemptTime) {
        console.log('[Circuit Breaker] Transitioning to HALF_OPEN state - testing service recovery');
        this.state = STATES.HALF_OPEN;
      } else {
        // Still in OPEN state, fail fast
        const error = new Error('Circuit breaker is OPEN - service temporarily unavailable');
        error.circuitBreakerOpen = true;
        throw error;
      }
    }

    try {
      // Execute the function
      const result = await fn();

      // Success - reset if we were in HALF_OPEN
      if (this.state === STATES.HALF_OPEN) {
        console.log('[Circuit Breaker] Service recovered - transitioning to CLOSED state');
        this.reset();
      }

      return result;
    } catch (error) {
      // Record the failure
      this.recordFailure();
      throw error;
    }
  }

  recordFailure() {
    const now = Date.now();
    this.failures.push(now);

    // Remove old failures outside the window
    this.failures = this.failures.filter(
      timestamp => now - timestamp < this.failureWindow
    );

    console.log(`[Circuit Breaker] Recorded failure. Recent failures: ${this.failures.length}/${this.failureThreshold}`);

    // Check if we should open the circuit
    if (this.failures.length >= this.failureThreshold) {
      this.open();
    }
  }

  open() {
    if (this.state !== STATES.OPEN) {
      console.log(`[Circuit Breaker] OPENING circuit - ${this.failures.length} failures detected within ${this.failureWindow}ms window`);
      this.state = STATES.OPEN;
      this.nextAttemptTime = Date.now() + this.retryTimeout;
      console.log(`[Circuit Breaker] Will attempt recovery test in ${this.retryTimeout}ms`);
    }
  }

  reset() {
    this.state = STATES.CLOSED;
    this.failures = [];
    this.nextAttemptTime = null;
  }

  getState() {
    return {
      state: this.state,
      failureCount: this.failures.length,
      failureThreshold: this.failureThreshold,
      nextAttemptTime: this.nextAttemptTime
    };
  }
}

module.exports = CircuitBreaker;
