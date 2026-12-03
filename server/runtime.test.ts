import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  hasExplicitPortFlag,
  resolveExistingDistDir,
  resolveServerPort,
  resolveWritableDir,
  shouldServeStaticDist,
} from './runtime.ts';

test('resolveServerPort prefers explicit --port flag, falls back to PORT env, then 3000', () => {
  assert.equal(resolveServerPort('8080', []), 8080);
  assert.equal(
    resolveServerPort('8080', [], { nginxPort: '8080', defaultAppPort: '3000' }),
    3000
  );
  assert.equal(
    resolveServerPort('8080', ['--port', '8080'], { nginxPort: '8080', defaultAppPort: '3000' }),
    8080
  );
  assert.equal(resolveServerPort('8080', ['--port', '3000']), 3000);
  assert.equal(resolveServerPort(undefined, ['--port', '4100']), 4100);
  assert.equal(resolveServerPort('', ['--port=4200']), 4200);
  assert.equal(resolveServerPort('not-a-number', []), 3000);
  assert.equal(resolveServerPort(undefined, []), 3000);
  assert.equal(hasExplicitPortFlag(['--port', '3000']), true);
  assert.equal(hasExplicitPortFlag(['--port=8080']), true);
  assert.equal(hasExplicitPortFlag([]), false);
});

test('shouldServeStaticDist serves built dist on Cloud Run even when NODE_ENV is unset or inherited as development', () => {
  assert.equal(
    shouldServeStaticDist({
      nodeEnv: 'production',
      npmLifecycleEvent: 'start',
      execArgv: [],
      hasDistBuild: true,
    }),
    true
  );

  assert.equal(
    shouldServeStaticDist({
      nodeEnv: undefined,
      npmLifecycleEvent: 'start',
      execArgv: [],
      hasDistBuild: true,
    }),
    true
  );

  assert.equal(
    shouldServeStaticDist({
      nodeEnv: 'development',
      npmLifecycleEvent: 'start',
      execArgv: [],
      hasDistBuild: true,
    }),
    true
  );

  assert.equal(
    shouldServeStaticDist({
      nodeEnv: undefined,
      npmLifecycleEvent: undefined,
      execArgv: [],
      hasDistBuild: false,
      kService: 'kova-goods',
    }),
    true
  );

  assert.equal(
    shouldServeStaticDist({
      nodeEnv: undefined,
      npmLifecycleEvent: undefined,
      execArgv: [],
      hasDistBuild: false,
    }),
    false
  );
});

test('shouldServeStaticDist keeps Vite dev middleware active under tsx or npm run dev', () => {
  assert.equal(
    shouldServeStaticDist({
      nodeEnv: undefined,
      npmLifecycleEvent: 'dev',
      execArgv: ['--require', '/app/node_modules/tsx/dist/preflight.cjs'],
      hasDistBuild: true,
    }),
    false
  );

  assert.equal(
    shouldServeStaticDist({
      nodeEnv: 'development',
      npmLifecycleEvent: undefined,
      execArgv: ['--import', 'file:///app/node_modules/tsx/dist/loader.mjs'],
      hasDistBuild: true,
    }),
    false
  );
});

test('resolveExistingDistDir and resolveWritableDir select valid candidates safely', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kova-runtime-test-'));
  try {
    const missingDist = path.join(tempRoot, 'missing-dist');
    const realDist = path.join(tempRoot, 'real-dist');
    fs.mkdirSync(realDist, { recursive: true });
    fs.writeFileSync(path.join(realDist, 'index.html'), '<html></html>');

    assert.equal(resolveExistingDistDir([missingDist, realDist]), realDist);

    const writable = resolveWritableDir([path.join(tempRoot, 'uploads')]);
    assert.equal(writable, path.join(tempRoot, 'uploads'));
    assert.equal(fs.existsSync(writable), true);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
