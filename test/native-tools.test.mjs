import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeToolBlockReasonFor, nativeToolsPromptNote } from '../src/capy/application/chat.mjs';

test('client tools always disable native tools with an envelope instruction', () => {
  const reason = nativeToolBlockReasonFor({
    toolBridge: true,
    clientToolNames: new Set(['bash']),
    nativeToolsDisabled: true,
  });
  assert.match(reason, /bash/);
  assert.match(reason, /tool_calls/);
});

test('native tools are blocked when disabled even without client tools', () => {
  const reason = nativeToolBlockReasonFor({
    toolBridge: false,
    clientToolNames: new Set(),
    nativeToolsDisabled: true,
  });
  assert.match(reason, /没有可用的工具/);
});

test('native tools enabled and no client tools leaves the guard open', () => {
  assert.equal(nativeToolBlockReasonFor({
    toolBridge: false,
    clientToolNames: new Set(),
    nativeToolsDisabled: false,
  }), '');
});

test('no-tools prompt note is only added when native tools are disabled', () => {
  assert.match(nativeToolsPromptNote({ clientTools: [], nativeToolsDisabled: true }), /没有可用的工具/);
  assert.equal(nativeToolsPromptNote({ clientTools: [], nativeToolsDisabled: false }), '');
  assert.equal(nativeToolsPromptNote({ clientTools: [{ name: 'bash' }], nativeToolsDisabled: true }), '');
});
