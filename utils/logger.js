class Logger {
  constructor(fastifyLogger) {
    this.fastifyLogger = fastifyLogger;
  }

  /**
   * Log successful endpoint execution
   */
  logSuccess(endpoint, data) {
    const logData = {
      endpoint,
      timestamp: new Date().toISOString(),
      status: 'success',
      ...data
    };

    this.fastifyLogger.info(logData, `[SUCCESS] ${endpoint}`);
  }

  /**
   * Log endpoint failure
   */
  logFailure(endpoint, error, data = {}) {
    const logData = {
      endpoint,
      timestamp: new Date().toISOString(),
      status: 'failure',
      error: {
        message: error.message,
        type: error.name,
        statusCode: error.statusCode || 500,
        circuitBreakerOpen: error.circuitBreakerOpen || false
      },
      ...data
    };

    // Include stack trace for server errors (5xx)
    if (!error.statusCode || error.statusCode >= 500) {
      logData.error.stack = error.stack;
    }

    this.fastifyLogger.error(logData, `[FAILURE] ${endpoint}`);
  }

  /**
   * Log circuit breaker state change
   */
  logCircuitBreakerStateChange(endpoint, oldState, newState, data = {}) {
    const logData = {
      endpoint,
      timestamp: new Date().toISOString(),
      circuitBreaker: {
        previousState: oldState,
        newState: newState,
        ...data
      }
    };

    this.fastifyLogger.warn(logData, `[CIRCUIT BREAKER] ${endpoint} - State changed: ${oldState} → ${newState}`);
  }

  /**
   * Log performance metrics
   */
  logPerformance(endpoint, duration, data = {}) {
    const logData = {
      endpoint,
      timestamp: new Date().toISOString(),
      performance: {
        duration: `${duration}ms`,
        ...data
      }
    };

    // Warn if request took too long (>2 seconds)
    if (duration > 2000) {
      this.fastifyLogger.warn(logData, `[SLOW REQUEST] ${endpoint} took ${duration}ms`);
    } else {
      this.fastifyLogger.info(logData, `[PERFORMANCE] ${endpoint} - ${duration}ms`);
    }
  }

  /**
   * Log external API call
   */
  logExternalApiCall(endpoint, externalUrl, result, duration) {
    const logData = {
      endpoint,
      externalApi: externalUrl,
      timestamp: new Date().toISOString(),
      duration: `${duration}ms`,
      result: result
    };

    this.fastifyLogger.info(logData, `[EXTERNAL API] ${endpoint} called ${externalUrl} - ${result}`);
  }

  /**
   * Create a timer for measuring execution time
   */
  startTimer() {
    return {
      start: Date.now(),
      end: function() {
        return Date.now() - this.start;
      }
    };
  }
}

/**
 * Helper function to create logger instance
 */
function createLogger(fastifyLogger) {
  return new Logger(fastifyLogger);
}

module.exports = { Logger, createLogger };
