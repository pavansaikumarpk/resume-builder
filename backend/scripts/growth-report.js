const { parseArgs } = require('node:util');

function parseOptions(args) {
  const { values } = parseArgs({
    args,
    options: {
      days: { type: 'string', default: '30' },
      'exclude-user': { type: 'string', multiple: true, default: [] },
    },
    strict: true,
    allowPositionals: false,
  });
  if (!/^\d+$/.test(values.days) || Number(values.days) < 1 || Number(values.days) > 365) {
    throw new Error('--days must be an integer from 1 to 365');
  }
  if (values['exclude-user'].some((id) => !/^[a-f0-9]{24}$/i.test(id))) {
    throw new Error('--exclude-user requires a 24-character MongoDB account ID');
  }
  return { days: Number(values.days), excludedIds: [...new Set(values['exclude-user'].map((id) => id.toLowerCase()))] };
}

// Calendar-day windows in UTC, including today up to the report time.
// AI usage is recorded by UTC date rather than event timestamp.
function getWindow(days, now = new Date()) {
  if (!Number.isInteger(days) || days < 1 || days > 365 || !Number.isFinite(now.getTime())) {
    throw new Error('Invalid reporting window');
  }
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { start, end: now, startDate: start.toISOString().slice(0, 10), endDate: now.toISOString().slice(0, 10) };
}

function buildPipeline(window, excludedObjectIds = []) {
  const { start, end, startDate, endDate } = window;
  return [
    { $match: { createdAt: { $lte: end }, ...(excludedObjectIds.length ? { _id: { $nin: excludedObjectIds } } : {}) } },
    { $project: { _id: 1, createdAt: 1 } },
    { $lookup: {
      from: 'resumes', localField: '_id', foreignField: 'user',
      pipeline: [{ $match: { updatedAt: { $gte: start, $lte: end } } }, { $limit: 1 }, { $project: { _id: 1 } }],
      as: 'resumeActivity',
    } },
    { $lookup: {
      from: 'aiusages', localField: '_id', foreignField: 'userId',
      pipeline: [{ $match: { date: { $gte: startDate, $lte: endDate }, requests: { $gt: 0 } } }, { $limit: 1 }, { $project: { _id: 1 } }],
      as: 'aiActivity',
    } },
    { $project: {
      registered: { $gte: ['$createdAt', start] },
      resume: { $gt: [{ $size: '$resumeActivity' }, 0] },
      ai: { $gt: [{ $size: '$aiActivity' }, 0] },
    } },
    { $set: { active: { $or: ['$resume', '$ai'] } } },
    { $group: {
      _id: null,
      totalAccounts: { $sum: 1 },
      newAccounts: { $sum: { $cond: ['$registered', 1, 0] } },
      resumeActivityAccounts: { $sum: { $cond: ['$resume', 1, 0] } },
      aiUsageAccounts: { $sum: { $cond: ['$ai', 1, 0] } },
      activeAccounts: { $sum: { $cond: ['$active', 1, 0] } },
      newActiveAccounts: { $sum: { $cond: [{ $and: ['$registered', '$active'] }, 1, 0] } },
    } },
    { $project: { _id: 0 } },
  ];
}

function summarize(row = {}) {
  const counts = {};
  for (const key of ['totalAccounts', 'newAccounts', 'resumeActivityAccounts', 'aiUsageAccounts', 'activeAccounts', 'newActiveAccounts']) {
    counts[key] = row[key] ?? 0;
  }
  return {
    ...counts,
    newAccountActivityRatePercent: counts.newAccounts === 0 ? null : Math.round(counts.newActiveAccounts / counts.newAccounts * 10000) / 100,
  };
}

async function main() {
  require('dotenv').config({ quiet: true });
  const { MongoClient, ObjectId } = require('mongoose').mongo;
  const options = parseOptions(process.argv.slice(2));
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing; configure it locally, not in chat or Git');
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const window = getWindow(options.days);
    const pipeline = buildPipeline(window, options.excludedIds.map((id) => new ObjectId(id)));
    const [row] = await client.db().collection('users').aggregate(pipeline, { maxTimeMS: 15000 }).toArray();
    console.log(JSON.stringify({
      window: { startUtc: window.start.toISOString(), reportTimeUtc: window.end.toISOString(), aiUsageDatesUtc: [window.startDate, window.endDate] },
      excludedAccountCount: options.excludedIds.length,
      ...summarize(row),
      limitations: [
        'Account activity is a proxy, not verified human traffic or unique visitors.',
        'A resume save can be blank and recorded AI usage does not prove a successful tailored resume.',
        'PDF downloads, deleted resumes, unrecorded AI calls and campaign attribution are not measured.',
        'Exclude your own test accounts for acquisition reporting.',
      ],
    }, null, 2));
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error('Growth report failed. Check --days/--exclude-user, local MONGO_URI, database access and connectivity. No credentials or database records are printed.');
    process.exitCode = 1;
  });
}

module.exports = { parseOptions, getWindow, buildPipeline, summarize };
