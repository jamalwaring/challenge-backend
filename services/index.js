const fastify = require('fastify')({ logger: true });
const listenMock = require('../mock-server');
const CircuitBreaker = require('../utils/circuitBreaker');
const { createLogger } = require('../utils/logger');

// Initialize logger
const logger = createLogger(fastify.log);

// Initialize circuit breakers for all external API endpoints
const addEventCircuitBreaker = new CircuitBreaker({
  failureThreshold: 3,
  failureWindow: 30000, // 30 seconds
  retryTimeout: 60000   // 60 seconds
});

const getUsersCircuitBreaker = new CircuitBreaker({
  failureThreshold: 3,
  failureWindow: 30000,
  retryTimeout: 60000
});

const getEventsCircuitBreaker = new CircuitBreaker({
  failureThreshold: 3,
  failureWindow: 30000,
  retryTimeout: 60000
});

const getEventsByUserIdCircuitBreaker = new CircuitBreaker({
  failureThreshold: 3,
  failureWindow: 30000,
  retryTimeout: 60000
});

fastify.get('/getUsers', async (request, reply) => {
  const timer = logger.startTimer();
  const endpoint = 'GET /getUsers';

  try {
    // Execute through circuit breaker
    const data = await getUsersCircuitBreaker.execute(async () => {
      const resp = await fetch('http://event.com/getUsers');

      // Check if response is ok
      if (!resp.ok) {
        const error = new Error('External service returned error');
        error.statusCode = resp.status;
        throw error;
      }

      const data = await resp.json();
      return data;
    });

    const duration = timer.end();
    logger.logSuccess(endpoint, {
      userCount: data.length,
      duration: `${duration}ms`
    });

    reply.send(data);
  } catch (err) {
    const duration = timer.end();
    logger.logFailure(endpoint, err, { duration: `${duration}ms` });

    // Handle circuit breaker open state
    if (err.circuitBreakerOpen) {
      return reply.status(503).send({
        success: false,
        error: 'Service Unavailable',
        message: 'The user service is currently experiencing issues. Please try again later.',
        endpoint: endpoint,
        timestamp: new Date().toISOString(),
        circuitBreakerState: getUsersCircuitBreaker.getState()
      });
    }

    // Handle other errors
    reply.status(err.statusCode || 500).send({
      success: false,
      error: err.message || 'Internal Server Error',
      message: 'Failed to retrieve users',
      endpoint: endpoint,
      timestamp: new Date().toISOString()
    });
  }
});

fastify.post('/addEvent', async (request, reply) => {
  const timer = logger.startTimer();
  const endpoint = 'POST /addEvent';

  try {
    // Execute through circuit breaker
    const data = await addEventCircuitBreaker.execute(async () => {
      const resp = await fetch('http://event.com/addEvent', {
        method: 'POST',
        body: JSON.stringify({
          id: new Date().getTime(),
          ...request.body
        })
      });

      const data = await resp.json();

      // Check if the response indicates a failure (503 status)
      if (resp.status === 503 || !data.success) {
        const error = new Error(data.message || 'External service unavailable');
        error.statusCode = 503;
        throw error;
      }

      return data;
    });

    const duration = timer.end();
    logger.logSuccess(endpoint, {
      eventName: request.body.name,
      userId: request.body.userId,
      duration: `${duration}ms`
    });

    reply.send(data);
  } catch(err) {
    const duration = timer.end();
    logger.logFailure(endpoint, err, {
      eventName: request.body.name,
      userId: request.body.userId,
      duration: `${duration}ms`
    });

    // Handle circuit breaker open state
    if (err.circuitBreakerOpen) {
      return reply.status(503).send({
        success: false,
        error: 'Service Unavailable',
        message: 'The event service is currently experiencing issues. Please try again later.',
        endpoint: endpoint,
        timestamp: new Date().toISOString(),
        circuitBreakerState: addEventCircuitBreaker.getState()
      });
    }

    // Handle other errors
    reply.status(err.statusCode || 500).send({
      success: false,
      error: err.message || 'Internal Server Error',
      message: err.message,
      endpoint: endpoint,
      timestamp: new Date().toISOString()
    });
  }
});

fastify.get('/getEvents', async (request, reply) => {
  const timer = logger.startTimer();
  const endpoint = 'GET /getEvents';

  try {
    // Execute through circuit breaker
    const data = await getEventsCircuitBreaker.execute(async () => {
      const resp = await fetch('http://event.com/getEvents');

      // Check if response is ok
      if (!resp.ok) {
        const error = new Error('External service returned error');
        error.statusCode = resp.status;
        throw error;
      }

      const data = await resp.json();
      return data;
    });

    const duration = timer.end();
    logger.logSuccess(endpoint, {
      eventCount: data.length,
      duration: `${duration}ms`
    });

    reply.send(data);
  } catch (err) {
    const duration = timer.end();
    logger.logFailure(endpoint, err, { duration: `${duration}ms` });

    // Handle circuit breaker open state
    if (err.circuitBreakerOpen) {
      return reply.status(503).send({
        success: false,
        error: 'Service Unavailable',
        message: 'The event service is currently experiencing issues. Please try again later.',
        endpoint: endpoint,
        timestamp: new Date().toISOString(),
        circuitBreakerState: getEventsCircuitBreaker.getState()
      });
    }

    // Handle other errors
    reply.status(err.statusCode || 500).send({
      success: false,
      error: err.message || 'Internal Server Error',
      message: 'Failed to retrieve events',
      endpoint: endpoint,
      timestamp: new Date().toISOString()
    });
  }
});

fastify.get('/getEventsByUserId/:id', async (request, reply) => {
  const timer = logger.startTimer();
  const endpoint = 'GET /getEventsByUserId/:id';
  const { id } = request.params;

  try {
    // Execute through circuit breaker
    const eventArray = await getEventsByUserIdCircuitBreaker.execute(async () => {
      // Fetch user data
      const user = await fetch('http://event.com/getUserById/' + id);

      if (!user.ok) {
        const error = new Error('Failed to fetch user data');
        error.statusCode = user.status;
        throw error;
      }

      const userData = await user.json();

      if (!userData || !userData.events) {
        const error = new Error('User not found or has no events');
        error.statusCode = 404;
        throw error;
      }

      const userEvents = userData.events;

      // Fetch all events in parallel instead of sequentially
      const eventPromises = userEvents.map(eventId =>
        fetch('http://event.com/getEventById/' + eventId)
          .then(res => {
            if (!res.ok) {
              throw new Error(`Failed to fetch event ${eventId}`);
            }
            return res.json();
          })
      );

      const eventArray = await Promise.all(eventPromises);
      return eventArray;
    });

    const duration = timer.end();
    logger.logSuccess(endpoint, {
      userId: id,
      eventCount: eventArray.length,
      duration: `${duration}ms`
    });

    reply.send(eventArray);
  } catch (err) {
    const duration = timer.end();
    logger.logFailure(endpoint, err, {
      userId: id,
      duration: `${duration}ms`
    });

    // Handle circuit breaker open state
    if (err.circuitBreakerOpen) {
      return reply.status(503).send({
        success: false,
        error: 'Service Unavailable',
        message: 'The event service is currently experiencing issues. Please try again later.',
        endpoint: endpoint,
        userId: id,
        timestamp: new Date().toISOString(),
        circuitBreakerState: getEventsByUserIdCircuitBreaker.getState()
      });
    }

    // Handle other errors
    const statusCode = err.statusCode || 500;
    reply.status(statusCode).send({
      success: false,
      error: err.message || 'Internal Server Error',
      message: `Failed to retrieve events for user ${id}`,
      endpoint: endpoint,
      userId: id,
      timestamp: new Date().toISOString()
    });
  }
});

fastify.listen({ port: 3000 }, (err) => {
    listenMock();
    if (err) {
      fastify.log.error(err);
      process.exit();
    }
});
