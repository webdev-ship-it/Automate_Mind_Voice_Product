import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAdminEmailAllowlist } from '../config/env';

test('parseAdminEmailAllowlist trims, lowercases, deduplicates, and removes empty entries', () => {
  assert.deepEqual(
    parseAdminEmailAllowlist(' Admin@Example.com, admin@example.com, ,other@example.com '),
    ['admin@example.com', 'other@example.com']
  );
});

test('parseAdminEmailAllowlist handles an omitted value', () => {
  assert.deepEqual(parseAdminEmailAllowlist(), []);
});
