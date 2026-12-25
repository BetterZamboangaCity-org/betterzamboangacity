// Runs suites side by side, each in its own process with its own browser: node tests/run.mjs navigation swagger
// Suites share only the read-only app server. TEST_JOBS=1 runs them one at a time.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const queue = process.argv.slice(2);
if (!queue.length) throw new Error('Name at least one suite, for example: node tests/run.mjs navigation');
const jobs = Number(process.env.TEST_JOBS) || Math.min(4, availableParallelism());
const seconds = start => `${((Date.now() - start) / 1000).toFixed(1)}s`;
const start = Date.now();
const total = queue.length;
const failed = [];

const run = suite => new Promise(resolve => {
  const suiteStart = Date.now();
  let output = '';
  const child = spawn(process.execPath, [`tests/${suite}.mjs`], { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', chunk => { output += chunk; });
  child.on('close', code => {
    if (code !== 0) failed.push(suite);
    console.log(`--- ${suite}: ${code === 0 ? 'ok' : 'FAILED'} in ${seconds(suiteStart)}\n${output.trimEnd()}`);
    resolve();
  });
});

await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
console.log(`\n${total - failed.length}/${total} suites passed in ${seconds(start)} with ${jobs} at a time${failed.length ? `. FAILED: ${failed.join(', ')}` : ''}`);
process.exitCode = failed.length ? 1 : 0;
