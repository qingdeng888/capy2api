import test from 'node:test';
import assert from 'node:assert/strict';
import { buildClientCall, matchClientTool, parseClientTools, ToolBridgeHub } from '../src/capy/application/tool-bridge.mjs';

const dshBash = {
  name: 'bash',
  description: 'Execute a bash command',
  parameters: {
    type: 'object',
    properties: {
      description: { type: 'string' },
      command: { type: 'string' },
      timeoutMs: { type: 'number' },
      workdir: { type: 'string' },
    },
    required: ['description', 'command'],
  },
};

test('buildClientCall fills missing required description from native bash args', () => {
  const built = buildClientCall('bash', { command: 'ls -la /tmp' }, dshBash);
  assert.ok(built.call, built.error);
  const args = JSON.parse(built.call.arguments);
  assert.equal(args.command, 'ls -la /tmp');
  assert.equal(args.description, 'ls -la /tmp');
});

test('buildClientCall keeps an explicit description and maps timeout/cwd', () => {
  const built = buildClientCall('bash', { command: 'pwd', description: 'Print cwd', timeoutSeconds: 30, cwd: '/root' }, dshBash);
  assert.ok(built.call, built.error);
  const args = JSON.parse(built.call.arguments);
  assert.equal(args.description, 'Print cwd');
  assert.equal(args.timeoutMs, 30000);
  assert.equal(args.workdir, '/root');
});

test('matchClientTool picks the DSH bash tool by exact name', () => {
  const tools = parseClientTools([{ type: 'function', function: dshBash }]);
  const matched = matchClientTool('bash', { command: 'ls' }, tools);
  assert.equal(matched.tool.name, 'bash');
});

test('buildClientCall still refuses genuinely missing required args', () => {
  const tool = {
    name: 'write',
    parameters: {
      type: 'object',
      properties: { file_path: { type: 'string' }, content: { type: 'string' } },
      required: ['file_path', 'content'],
    },
  };
  const built = buildClientCall('write', { content: 'hello' }, tool);
  assert.match(built.error, /缺少必需参数 file_path/);
});

test('ToolBridgeHub.closeSession only closes the session instance it owns', () => {
  const hub = new ToolBridgeHub();
  const made = [];
  const fakeRealtime = {
    stream() {
      return (async function* () {
        yield { type: 'done' };
      })();
    },
  };
  const first = hub.sessionFor('jam_1', { realtime: fakeRealtime, token: 't' });
  made.push(first);
  first.close();
  // A new turn on the same jam creates a fresh session.
  const second = hub.sessionFor('jam_1', { realtime: fakeRealtime, token: 't' });
  made.push(second);
  // The previous turn's cleanup passes its own (stale) instance: it must not
  // tear down the new turn's session.
  hub.closeSession('jam_1', first);
  assert.equal(hub.sessionOf('jam_1'), second);
  assert.equal(second.closed, false);
  // Closing with the current instance does close it.
  hub.closeSession('jam_1', second);
  assert.equal(hub.sessionOf('jam_1'), null);
});
