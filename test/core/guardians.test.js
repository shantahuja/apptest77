import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {isGuarded, allGuardianEntries} from '../../core/guardians.js';

describe('guardians: isGuarded', () => {
  const guardians = {
    experience: {
      'REG-001': {description: 'checkout regression', specs: ['checkout.spec.js']},
      'REG-002': {description: 'search ordering', specs: ['search.spec.js']}
    },
    services: {},
    _comment: 'this is metadata'
  };

  it('returns protected=true for scope with tickets', () => {
    const result = isGuarded(guardians, 'experience');
    assert.ok(result.protected);
    assert.deepStrictEqual(result.tickets, ['REG-001', 'REG-002']);
  });

  it('returns protected=false for scope with empty object', () => {
    const result = isGuarded(guardians, 'services');
    assert.ok(!result.protected);
    assert.deepStrictEqual(result.tickets, []);
  });

  it('returns protected=false for unknown scope', () => {
    const result = isGuarded(guardians, 'unknown');
    assert.ok(!result.protected);
  });

  it('ignores _comment keys', () => {
    const result = isGuarded({experience: {'_comment': 'ignore', 'REG-001': {}}}, 'experience');
    assert.deepStrictEqual(result.tickets, ['REG-001']);
  });
});

describe('guardians: allGuardianEntries', () => {
  it('collects all entries across scopes', () => {
    const guardians = {
      experience: {'REG-001': {description: 'a', specs: ['a.spec.js']}},
      services: {'REG-002': {description: 'b', specs: ['b.spec.js']}}
    };
    const entries = allGuardianEntries(guardians);
    assert.strictEqual(entries.length, 2);
    assert.strictEqual(entries[0].ticket, 'REG-001');
    assert.strictEqual(entries[1].ticket, 'REG-002');
  });

  it('returns empty for empty guardians', () => {
    assert.strictEqual(allGuardianEntries({}).length, 0);
  });

  it('skips _comment keys', () => {
    const entries = allGuardianEntries({experience: {'_comment': 'meta', 'REG-001': {}}});
    assert.strictEqual(entries.length, 1);
  });
});
