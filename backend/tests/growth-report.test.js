const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseOptions, getWindow, buildPipeline, summarize } = require('../scripts/growth-report');

test('uses the current UTC day and 29 preceding dates', () => {
  const window = getWindow(30, new Date('2026-11-29T18:00:00Z'));
  assert.equal(window.start.toISOString(), '2026-10-31T00:00:00.000Z');
  assert.equal(window.endDate, '2026-11-29');
  assert.equal(window.end.toISOString(), '2026-11-29T18:00:00.000Z');
});

test('validates options and deduplicates excluded test account IDs', () => {
  const id = '507f1f77bcf86cd799439011';
  assert.deepEqual(parseOptions(['--days', '7', '--exclude-user', id, '--exclude-user', id]), { days: 7, excludedIds: [id] });
  assert.throws(() => parseOptions(['--days', '0']));
  assert.throws(() => parseOptions(['--days', '366']));
  assert.throws(() => parseOptions(['--exclude-user', 'not-an-id']));
});

test('pipeline groups once per account, limits activity lookup, and avoids reading resume payloads', () => {
  const window = getWindow(7, new Date('2026-11-29T18:00:00Z'));
  const pipeline = buildPipeline(window, ['excluded']);
  assert.deepEqual(pipeline[0].$match._id, { $nin: ['excluded'] });
  assert.deepEqual(pipeline[1].$project, { _id: 1, createdAt: 1 });
  for (const stage of pipeline.filter((s) => s.$lookup)) {
    assert.deepEqual(stage.$lookup.pipeline[1], { $limit: 1 });
    assert.deepEqual(stage.$lookup.pipeline[2], { $project: { _id: 1 } });
  }
  assert.deepEqual(pipeline[5].$set.active, { $or: ['$resume', '$ai'] });
  assert.equal(pipeline[6].$group._id, null);
});

test('zero data stays zero and an undefined rate is not misrepresented', () => {
  const zero = summarize();
  assert.equal(zero.activeAccounts, 0);
  assert.equal(zero.newAccountActivityRatePercent, null);
  assert.equal(summarize({ newAccounts: 10, newActiveAccounts: 3 }).newAccountActivityRatePercent, 30);
});
