const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createRouter } = require('../routes/support');
const { validateFeedback } = require('../utils/productFeedback');
const { validateMetric } = require('../utils/experienceMetrics');
const { report } = require('../scripts/conversion-report');
const id = '01234567-89ab-4cde-8fab-0123456789ab';
test('Support stores a message exactly once on retry and rejects arbitrary recipients', async () => {
  const app = express(),
    rows = new Map(),
    sent = [];
  const model = {
    async updateOne({ _id }, update) {
      if (update.$set) {
        Object.assign(rows.get(_id), update.$set);
        return;
      }
      if (rows.has(_id)) return { upsertedCount: 0 };
      rows.set(_id, update.$setOnInsert);
      return { upsertedCount: 1 };
    },
  };
  app.use(
    '/support',
    createRouter(model, async (values) => {
      sent.push(values);
      return true;
    }),
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const post = (body) =>
      fetch('http://127.0.0.1:' + server.address().port + '/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }).then((res) => res.status);
    const body = { id, message: 'Help with a template', email: '' };
    assert.equal(await post({ ...body, to: 'other@example.com' }), 400);
    assert.equal(await post({ ...body, email: 'bad address' }), 400);
    assert.equal(await post({ ...body, message: ' ' }), 400);
    assert.equal(await post(body), 204);
    assert.equal(await post(body), 204);
    assert.equal(sent.length, 1);
    assert.equal(rows.get(id).forwarded, true);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
test('Feedback is private unless a nonempty comment explicitly opts in', () => {
  const raw = {
    submissionId: id,
    rating: 4,
    note: 'Simple to use',
    device: 'mobile',
    browser: 'browser',
    category: null,
    source: 'general',
  };
  assert.equal(validateFeedback(raw).quoteConsent, false);
  assert.equal(validateFeedback({ ...raw, quoteConsent: true }).quoteConsent, true);
  assert.equal(validateFeedback({ ...raw, quoteConsent: 'yes' }), null);
  assert.equal(validateFeedback({ ...raw, quoteConsent: true, note: '' }), null);
});
test('Funnel accepts only defined sources, includes zero counts and reports weighted totals', () => {
  const metric = (event) =>
    validateMetric({ event, device: 'mobile', browser: 'browser', elapsedMs: 0, outcome: 'ok' });
  assert.ok(metric('funnel_placement_signup'));
  assert.equal(metric('funnel_unsafe_visit'), null);
  const rows = report([
    { _id: 'funnel_college_visit', count: 8 },
    { _id: 'funnel_college_signup', count: 4 },
    { _id: 'funnel_college_download', count: 2 },
    { _id: 'funnel_direct_visit', count: 2 },
  ]);
  assert.equal(rows[0].downloadPerSignup, '50.0%');
  assert.equal(rows.at(-1).downloadPerVisit, '20.0%');
  assert.equal(report([])[0].downloadPerVisit, '—');
});
