## How Node runs your code

Node runs JavaScript on a single thread with a non-blocking **event loop**. I/O is handed to libuv, and callbacks or promises resume when it completes. Never block the loop with heavy CPU work; use worker threads for that.

## Keep the loop free

Each callback should finish quickly. A long synchronous task delays every pending request, timer and I/O event. Measure event-loop lag in production, and move heavy work to worker threads or a separate service.