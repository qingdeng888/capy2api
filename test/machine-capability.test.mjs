import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MACHINE_CAPABILITY,
  machineCapabilityOf,
  refusalFor,
  allowedHandlers,
} from '../src/capy/adapters/capy/machine-capability.mjs';

test('machineCapabilityOf defaults to full when unset', () => {
  assert.equal(DEFAULT_MACHINE_CAPABILITY, 'full');
  assert.equal(machineCapabilityOf({}), 'full');
});

test('machineCapabilityOf accepts off/files/full and warns on unknown values', () => {
  assert.equal(machineCapabilityOf({ CAPY2API_MACHINE_TOOLS: 'files' }), 'files');
  assert.equal(machineCapabilityOf({ CAPY2API_MACHINE_TOOLS: 'off' }), 'off');
  let warned = '';
  assert.equal(machineCapabilityOf({ CAPY2API_MACHINE_TOOLS: 'weird' }, (m) => { warned = m; }), 'full');
  assert.match(warned, /不是 off\|files\|full/);
});

test('files capability allows file handlers but refuses bash', () => {
  assert.equal(refusalFor('read', 'files'), null);
  assert.equal(refusalFor('write', 'files'), null);
  assert.equal(allowedHandlers('files').has('bash'), false);
  assert.match(refusalFor('bash', 'files'), /命令执行已禁用/);
});

test('full capability allows bash and off refuses everything', () => {
  assert.equal(refusalFor('bash', 'full'), null);
  assert.equal(allowedHandlers('full').has('bash'), true);
  assert.match(refusalFor('read', 'off'), /所有机器工具已禁用/);
});
