# Event Management System API

A high-performance event management system built with Node.js and Fastify, featuring optimized data fetching and resilient external service integration.

This system provides a REST API for managing events and users. It integrates with external event services while maintaining high performance and resilience against external service failures.

- **Runtime**: Node.js
- **Framework**: Fastify (high-performance web framework)
- **Mocking**: MSW (Mock Service Worker) for simulating external APIs
- **Code Quality**: ESLint

- Node.js (v18 or higher recommended)
- npm
 
```bash
# Install dependencies
npm install
# Start the server
npm start
# development mode
npm run dev
```

The server will start on `http://localhost:3000`

## /getUsers
Returns a list of all users.
```json
[
  {
    "userName": "user1",
    "id": 1,
    "email": "hello@gmail.com",
    "events": ["event-1", "event-3"]
  }
]
```
### GET /getEvents
Returns a list of all events.
```json
[
  {
    "id": 1,
    "name": "Event 1",
    "userId": 1,
    "details": "This is the first event"
  }
]
```
### GET /getEventsByUserId/:id
Returns all events for a specific user.
```bash
curl http://localhost:3000/getEventsByUserId/1
```json
{
  "name": "Meeting",
  "userId": "3"
}
```bash
curl --location --request POST 'http://localhost:3000/addEvent' \
--header 'Content-Type: application/json' \
--data-raw '{
    "name": "hello",
    "userId": "3"
}'
```

#### .gitignore
Standard gitignore to exclude:
- `node_modules/` 
- `.env` files 
- IDE-specific files
- OS-specific files


Added scripts:
- `npm start` - Production
- `npm run dev` - Development --watch flag
- `npm run lint` - Check code quality

**Logging:** Added a class that uses Fastify's built-in logger while adding custom context file to utilities (didn't say I couldn't and standard for monitoring production issues 


**If more time were available, the following would be added**
-Unit tests for business logic
-Error classification: operational vs programming errors, Proper HTTP status codes,Request/response logging
-Swagger
-Dockerfile and docker-compose.yml - environment isolation 
-GitHub Actions, Automated testing, Automated deployment

## Performance Optimizations
### Problem: N+1 Query Pattern in /getEventsByUserId

**Original**
```javascript
for(let i = 0; i < userEvents.length; i++) {
    const event = await fetch('http://event.com/getEventById/' + userEvents[i]);
    const eventData = await event.json();
    eventArray.push(eventData);
}
```
**issue to be solved**
Sequential API calls with delay each
Time complexity: O(n) where n = number of events
A user with 10 events would take 5 seconds to respond

**Parallel Fetches**
```javascript
const eventPromises = userEvents.map(eventId =>
    fetch('http://event.com/getEventById/' + eventId)
        .then(res => res.json())
);
const eventArray = await Promise.all(eventPromises);
```

**Solved by All requests execute simultaneously**
1 event time process now for all events regardless of (n)events
**utils/circuitBreaker.js-simple class created previously for another AWS project** 
### Pattern implemented Circuit Breaker Protection - https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/circuit-breaker.html

**All endpointsare now protected by circuit breaker patterns**  

**Protected Endpoints:**
- `GET /getUsers` - Protected by `getUsersCircuitBreaker`
- `GET /getEvents` - Protected by `getEventsCircuitBreaker`
- `GET /getEventsByUserId/:id` - Protected by `getEventsByUserIdCircuitBreaker`
- `POST /addEvent` - Protected by `addEventCircuitBreaker`

Each circuit breaker monitors its respective external API and fails fast when the service is unavailable, protecting your application from cascading failures.

**CLOSED (Normal Operation)**
   - All requests pass through
**OPEN (Failing Fast)**
   - Immediately rejects requests without calling external API
   - Reduces load on failing service, allows recovery
**HALF_OPEN (Testing Recovery)**
   - Allows a single test request through
   - Validates service has recovered before full restoration