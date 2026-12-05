const AIUsage = require('../models/aiUsageModel');

const getUtcDateKey = (date = new Date()) => date.toISOString().slice(0, 10);

const recordAIUsage = async ({ userId, usage, model }) => {
  if (!userId || !usage) return;

  const inputTokens = Number(usage.prompt_tokens ?? usage.input_tokens ?? 0);
  const outputTokens = Number(usage.completion_tokens ?? usage.output_tokens ?? 0);
  const totalTokens = Number(usage.total_tokens ?? (inputTokens + outputTokens));

  if (![inputTokens, outputTokens, totalTokens].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 10000000)) return;

  const date = getUtcDateKey();
  const modelKey = (typeof model === 'string' && /^[a-zA-Z0-9_.\/-]{1,120}$/.test(model) ? model : 'unknown').replace(/\./g, '%2E');

  await AIUsage.findOneAndUpdate(
    { userId, date },
    {
      $inc: {
        inputTokens,
        outputTokens,
        totalTokens,
        requests: 1,
        [`models.${modelKey}`]: totalTokens,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

module.exports = { recordAIUsage, getUtcDateKey };
