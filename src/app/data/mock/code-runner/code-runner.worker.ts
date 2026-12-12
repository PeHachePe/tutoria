import { runJob } from './run-job';
import type { RunRequest } from '../../code-runner/run-result';

// The name shows in the developer tools. It also gave the file a new hash (3.2): the browser keeps a
// worker with the headers it came with, and the old ones did not let it evaluate the code (D-183).
self.name = 'code-runner';

// Mock code runner (4.3): one Worker per run, so an endless loop only blocks this thread, which
// the page ends when it runs out of time, and a run never sees what the previous one left behind.
addEventListener('message', ({ data }: MessageEvent<RunRequest>) => {
  runJob(data, (message) => postMessage(message));
});
