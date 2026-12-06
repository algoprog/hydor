import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentCatalog } from '@shared/types';
import { handoffOptions } from './handoff-options';

const catalog: AgentCatalog = {
  models: [{ value: 'default-model', label: 'Default model', isDefault: true, efforts: [] }],
  modes: [
    { value: 'auto', label: 'Auto', description: '' },
    { value: 'full', label: 'Full access', description: '' },
  ],
  defaultMode: 'full',
};

test('a Codex handoff sends the Full access default shown before sending', () => {
  const options = handoffOptions({ agent: 'codex', model: null, mode: null }, catalog);
  assert.equal(options.mode, 'full');
  assert.equal(options.model, 'default-model');
});

test('an explicit Auto choice overrides the Full access default', () => {
  const options = handoffOptions({ agent: 'codex', model: 'picked-model', mode: 'auto' }, catalog);
  assert.equal(options.mode, 'auto');
  assert.equal(options.model, 'picked-model');
});

test('an agent with no displayed permission mode uses its own default', () => {
  const options = handoffOptions({ agent: 'acp', acp: 'external', model: null }, { models: [], modes: [], defaultMode: '' });
  assert.equal(options.mode, undefined);
  assert.equal(options.acpAgent, 'external');
});
