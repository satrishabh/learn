## Streams

**Streams** process data piece by piece with constant memory:

```js
import { createReadStream, createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';

await pipeline(createReadStream('big.log'), createGzip(), createWriteStream('big.log.gz'));
```

## Worker threads

**Worker threads** move CPU work off the event loop:

```js
import { Worker } from 'node:worker_threads';
const worker = new Worker(new URL('./hash-worker.js', import.meta.url), { workerData: input });
worker.on('message', (result) => console.log(result));
```

**Profiling**

- `node --inspect` with Chrome DevTools
- `node --prof` or clinic.js to find event-loop blocking
- Monitor event-loop lag with `perf_hooks.monitorEventLoopDelay()`

Scale across cores with multiple processes (Kubernetes replicas or the cluster module).