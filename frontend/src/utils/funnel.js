// Count ordered steps once per tab per IST day without sending a visitor identifier.
const key = 'hr.application.steps.v1';
const order = ['visit', 'signup', 'download'];
const channels = ['college', 'placement', 'linkedin', 'instagram', 'x', 'reddit', 'guide', 'direct'];
export function recordStep(step, send, storage, search = '', now = Date.now()) {
  const date = new Date(now + 330 * 60000).toISOString().slice(0, 10);
  let previous;
  try {
    previous = JSON.parse(storage.getItem(key));
  } catch {
    return;
  }
  if (previous?.date !== date || !channels.includes(previous?.channel)) previous = null;
  if (step === 'visit' && previous) return;
  if (step !== 'visit' && (!previous || order[previous.index + 1] !== step)) return;
  const raw = new URLSearchParams(search).get('utm_source')?.toLowerCase();
  const source = raw === 'twitter' ? 'x' : raw;
  const channel = previous?.channel || (channels.includes(source) ? source : 'direct');
  try {
    storage.setItem(key, JSON.stringify({ date, channel, index: order.indexOf(step) }));
  } catch {
    return;
  }
  send('funnel_' + channel + '_' + step);
}
export function resetSteps() {
  try {
    sessionStorage.removeItem(key);
  } catch {}
}
