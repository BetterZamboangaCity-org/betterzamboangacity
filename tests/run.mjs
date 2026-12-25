// Runs suites side by side against one server, each in its own process with its own browser.
// node tests/run.mjs                      every suite in test:e2e (test:browsers for Firefox and WebKit)
// node tests/run.mjs navigation swagger   only these
// TEST_JOBS sets how many run at once.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
const script = scripts[['firefox', 'webkit'].includes(process.env.BROWSER_ENGINE) ? 'test:browsers' : 'test:e2e'];
const queue = process.argv.length > 2 ? process.argv.slice(2) : [...script.matchAll(/tests\/([\w-]+)\.mjs/g)].map(match => match[1]);
if (!queue.length) throw new Error('No suites found in package.json');
const jobs = Number(process.env.TEST_JOBS) || Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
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
