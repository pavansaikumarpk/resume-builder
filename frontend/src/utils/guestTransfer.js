// Keep sensitive drafts out of storage, browser history, links and analytics.
let pending, timer;
export function discardGuest() {
  clearTimeout(timer);
  pending = undefined;
}
function hold(value) {
  discardGuest();
  pending = { ...value, expires: Date.now() + 600000 };
  timer = setTimeout(discardGuest, 600000);
  timer.unref?.();
}
export function keepGuest(text, jd) {
  hold({ text, jd });
}
export function guestDraft() {
  if (pending && Date.now() >= pending.expires) discardGuest();
  return pending?.text ? pending : undefined;
}
export function linkGuestJob(id, jd) {
  hold({ id, jd });
}
export function takeGuestJob(id) {
  if (!id || pending?.id !== id) return '';
  const jd = Date.now() < pending.expires ? pending.jd : '';
  discardGuest();
  return jd;
}
