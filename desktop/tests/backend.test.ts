import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackendSupervisor } from '../src/main/backend';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

test('creating and stopping a server-mode supervisor never initializes the local runtime', async () => {
  let initialized = 0;
  const backend = new BackendSupervisor(async () => { initialized++; throw new Error('No local runtime expected'); }, '/unused/book', true, () => {});
  await backend.stop();
  assert.equal(initialized, 0);
  assert.equal(backend.origin, null);
  assert.equal(backend.credential, '');
});

test('a lock failure buffered after process exit survives until stdout closes', async () => {
  const backend = new BackendSupervisor({ python: '/unused/python3', cwd: process.cwd(), version: '0.1.0' }, '/book', true, () => {});
  Reflect.set(backend, 'instanceId', 'owned');
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough() });
  const ready = Reflect.apply(Reflect.get(backend, 'awaitReady'), backend, [child]);
  child.emit('exit', 1, null);
  child.stdout.write(`${JSON.stringify({ type: 'startup_error', protocol: 1, instance_id: 'owned', version: '0.1.0', code: 'book_in_use', port: 8097 })}\n`);
  child.stdout.end();
  child.emit('close', 1, null);
  await assert.rejects(ready, /port 8097/);
  assert.equal(backend.startupFailure?.port, 8097);
});

test('stopping a closed child clears late readiness before another book is selected', async () => {
  const backend = new BackendSupervisor({ python: '/unused/python3', cwd: process.cwd(), version: '0.1.0' }, '/book', true, () => {});
  Reflect.set(backend, 'instanceId', 'owned');
  Reflect.set(backend, 'token', 'synthetic');
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough() });
  const ready = Reflect.apply(Reflect.get(backend, 'awaitReady'), backend, [child]);
  child.emit('exit', 1, null);
  child.stdout.write(`${JSON.stringify({ type: 'ready', protocol: 1, instance_id: 'owned', version: '0.1.0', port: 49123 })}\n`);
  child.stdout.end();
  child.emit('close', 1, null);
  await ready;
  await backend.stop();
  assert.equal(backend.origin, null);
  assert.equal(backend.credential, '');
  backend.setRoot('/other-book');
});

test('missing bundled interpreter returns a startup error without hanging recovery', async () => {
  const backend = new BackendSupervisor({ python: '/nonexistent/onw/python3', cwd: process.cwd(), version: '0.1.0' }, '/nonexistent/book', true, () => {});
  await assert.rejects(backend.start(), /could not start/);
  assert.equal(backend.origin, null);
  await backend.stop();
});

test('the supervisor changes root only after the owned backend is stopped', () => {
  const backend = new BackendSupervisor({ python: '/unused/python3', cwd: process.cwd(), version: '0.1.0' }, '/book/A', true, () => {});
  backend.origin = 'http://127.0.0.1:12345';
  assert.throws(() => backend.setRoot('/book/B'), /Stop the current book/);
  assert.equal(backend.bookRoot, '/book/A');
  backend.origin = null;
  backend.setRoot('/book/B');
  assert.equal(backend.bookRoot, '/book/B');
});

test('a backend that dies during startup has its stderr reported, not discarded', { skip: process.platform === 'win32' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'onw-backend-stderr-'));
  const python = join(directory, 'python3');
  await writeFile(python, '#!/bin/sh\necho "synthetic import failure" >&2\nexit 3\n', { mode: 0o755 });
  const written: string[] = [];
  const write = mock.method(process.stderr, 'write', (chunk: string | Uint8Array) => { written.push(String(chunk)); return true; });
  try {
    const backend = new BackendSupervisor({ python, cwd: directory, version: '0.1.0' }, '/book', true, () => {});
    await assert.rejects(backend.start(), /stopped during startup/);
  } finally {
    write.mock.restore();
    await rm(directory, { recursive: true, force: true });
  }
  const report = JSON.parse(written.find(line => line.includes('desktop.backend_start_failed'))!);
  assert.equal(report.exitCode, 3);
  assert.match(report.backendStderr, /synthetic import failure/);
  // Named before the stderr tail: a report cuts each line short.
  assert.equal(report.cause, 'synthetic import failure');
  assert.ok(Object.keys(report).indexOf('cause') < Object.keys(report).indexOf('backendStderr'));
});

// A stand-in backend: records the startup message, answers the readiness check on the port it
// was asked for (or 0 when that one is "taken"), and exits on shutdown.
const fakeBackend = (record: string, takenPort: number | null) => `#!${process.execPath}
const http = require('node:http'); const fs = require('node:fs'); const readline = require('node:readline');
const lines = readline.createInterface({ input: process.stdin });
let server;
lines.on('line', line => {
  const message = JSON.parse(line);
  if (message.type === 'shutdown') { server.close(); lines.close(); return; }
  fs.writeFileSync(${JSON.stringify(record)}, line);
  const wanted = message.port && message.port !== ${takenPort ?? 'null'} ? message.port : 0;
  server = http.createServer((_, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ protocol: 1, instance_id: message.instance_id, version: '0.1.0' })); });
  server.listen(wanted, '127.0.0.1', () => process.stdout.write(JSON.stringify({ type: 'ready', protocol: 1, port: server.address().port, instance_id: message.instance_id, version: '0.1.0' }) + '\\n'));
});
lines.on('close', () => server?.close());
`;

async function startWithPorts(remembered: number | null, takenPort: number | null) {
  const directory = await mkdtemp(join(tmpdir(), 'onw-backend-port-'));
  const python = join(directory, 'python3');
  const record = join(directory, 'bootstrap.json');
  await writeFile(python, fakeBackend(record, takenPort), { mode: 0o755 });
  const saved: Array<[string, number]> = [];
  const backend = new BackendSupervisor({ python, cwd: directory, version: '0.1.0' }, '/book/A', true, () => {}, { preferred: () => remembered, remember: async (root, port) => { saved.push([root, port]); } });
  try {
    await backend.start();
    const origin = backend.origin;
    await backend.stop();
    return { bootstrap: JSON.parse(await readFile(record, 'utf8')), origin, saved };
  } finally { await rm(directory, { recursive: true, force: true }); }
}

test('a book with no remembered port starts without one and remembers what it got', { skip: process.platform === 'win32' }, async () => {
  const { bootstrap, origin, saved } = await startWithPorts(null, null);
  assert.equal('port' in bootstrap, false);
  assert.deepEqual(saved, [['/book/A', Number(new URL(origin!).port)]]);
});

test('a remembered port is sent and, when the book gets it, nothing new is saved', { skip: process.platform === 'win32' }, async () => {
  const free = await new Promise<number>(resolve => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const port = (s.address() as AddressInfo).port; s.close(() => resolve(port)); }); });
  const { bootstrap, origin, saved } = await startWithPorts(free, null);
  assert.equal(bootstrap.port, free);
  assert.equal(origin, `http://127.0.0.1:${free}`);
  assert.deepEqual(saved, []);
});

test('a remembered port that was taken is replaced by the one the book got', { skip: process.platform === 'win32' }, async () => {
  const { bootstrap, origin, saved } = await startWithPorts(24567, 24567);
  assert.equal(bootstrap.port, 24567);
  assert.notEqual(origin, 'http://127.0.0.1:24567');
  assert.deepEqual(saved, [['/book/A', Number(new URL(origin!).port)]]);
});
