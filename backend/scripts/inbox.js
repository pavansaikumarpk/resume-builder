// For a trusted operator's terminal only. Never expose this as a public endpoint.
async function main() {
  require('dotenv').config({ quiet: true });
  const { MongoClient } = require('mongoose').mongo;
  const client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const quotes = process.argv[2] === 'quotes';
  try {
    await client.connect();
    const inbox = client.db().collection(quotes ? 'productfeedback' : 'supportmessages');
    const rows = await inbox
      .find(
        quotes
          ? { quoteConsent: true, expireAt: { $gt: new Date() } }
          : { expireAt: { $gt: new Date() } },
        {
          projection: quotes
            ? { note: 1, createdAt: 1 }
            : { email: 1, message: 1, createdAt: 1, forwarded: 1 },
        },
      )
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await client.close();
  }
}
main().catch(() => {
  console.error('Inbox unavailable. Check database configuration.');
  process.exitCode = 1;
});
