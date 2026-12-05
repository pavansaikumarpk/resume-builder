const axios = require('axios');
const { recordAIUsage } = require('./aiUsage');

const enabled = () => process.env.AI_ENGINE === 'python';
const client = axios.create({ timeout: 75000, maxRedirects: 0, maxBodyLength: 512 * 1024, maxContentLength: 2 * 1024 * 1024, validateStatus: () => true });

async function invoke(operation, body, userId) {
  const url = new URL(process.env.AI_SERVICE_URL || '');
  const secret = process.env.AI_SERVICE_TOKEN || '';
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) || url.username || url.password || url.search || url.hash || secret.length < 32) {
    throw new Error('Python AI service configuration is invalid.');
  }
  const response = await client.post(url.href.replace(/\/+$/, '') + '/v1/' + operation, body, { headers: { 'X-AI-Service-Token': secret, 'Content-Type': 'application/json' } });
  const usage = Array.isArray(response.data?.usage) ? response.data.usage.slice(0,100) : [];
  void Promise.allSettled(usage.filter(x => x && ['openai/gpt-oss-120b','openai/gpt-oss-20b'].includes(x.model) && x.usage).map(x => recordAIUsage({ userId, usage:x.usage, model:x.model })));
  if (response.status !== 200 || !response.data?.data || typeof response.data.data !== 'object') {
    const error = new Error('AI review could not be completed. Please retry. No resume content was changed.');
    error.status = [400,413,429,502,503,504].includes(response.status) ? response.status : 502;
    throw error;
  }
  return response.data.data;
}

function route(operation, legacy) {
  return async (req,res) => {
    if (!enabled()) {
      if(operation==='tailor' && req.body?.mode==='draft') return res.status(503).json({success:false,error:'Resume tailoring is temporarily unavailable. Please try again later.'});
      return legacy(req,res);
    }
    try { return res.json(await invoke(operation,req.body,req.user?._id)); }
    catch (error) {
      const status=Number.isInteger(error.status)&&error.status>=400&&error.status<=599?error.status:502;
      const message=status===400?'Check your resume and job description. The resume may exceed the supported size.':status===429?'AI service is busy. Please retry shortly.':status===504?'Tailoring timed out. Please retry.':status===503?'Resume tailoring is temporarily unavailable.':'AI review could not be completed. Please retry.';
      return res.status(status).json({success:false,error:message+' Your original resume is unchanged.'});
    }
  };
}

module.exports = { enabled, invoke, route };
