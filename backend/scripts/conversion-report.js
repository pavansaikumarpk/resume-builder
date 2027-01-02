function report(counts) {
  const rows = new Map();
  const empty = () => ({ visit: 0, signup: 0, download: 0 });
  const total = empty();
  for (const { _id, count } of counts) {
    const match =
      /^funnel_(college|placement|linkedin|instagram|x|reddit|guide|direct)_(visit|signup|download)$/.exec(_id);
    if (!match) continue;
    const [, channel, step] = match;
    if (!rows.has(channel)) rows.set(channel, empty());
    total[step] += count;
    rows.get(channel)[step] += count;
  }
  rows.set('all', total);
  const rate = (n, d) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—');
  return [...rows].map(([channel, r]) => ({
    channel,
    ...r,
    signupPerVisit: rate(r.signup, r.visit),
    downloadPerSignup: rate(r.download, r.signup),
    downloadPerVisit: rate(r.download, r.visit),
  }));
}
async function main() {
  require('dotenv').config({ quiet: true });
  const days = Number(process.argv[2] || 7);
  if (!Number.isInteger(days) || days < 1 || days > 90) throw Error('Choose 1 to 90 days');
  const today = Date.now() + 330 * 60000;
  const start = new Date(today - (days - 1) * 86400000).toISOString().slice(0, 10);
  const { MongoClient } = require('mongoose').mongo;
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const counts = await client
      .db()
      .collection('experiencemetrics')
      .aggregate(
        [
          { $match: { date: { $gte: start }, event: /^funnel_/, outcome: 'ok' } },
          { $group: { _id: '$event', count: { $sum: '$count' } } },
        ],
        { maxTimeMS: 15000 },
      )
      .toArray();
    console.log('Since', start, 'IST including today. Ordered tab-day steps, PDF download initiated.');
    console.table(report(counts));
  } finally {
    await client.close();
  }
}
if (require.main === module)
  main().catch(() => {
    console.error('Report unavailable. Check MONGO_URI, access and day range (1–90).');
    process.exitCode = 1;
  });
module.exports = { report };
