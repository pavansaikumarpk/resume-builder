import React, { useState, useRef } from 'react';
import { API_BASE_URL } from '../utils/apiConfig';
import { readStoredUser } from '../utils/sessionStorage';
export default function Support() {
  const [email, setEmail] = useState(() => readStoredUser()?.email || ''),
    [message, setMessage] = useState(''),
    [state, set] = useState('idle');
  const pending = useRef(null);
  async function submit(e) {
    e.preventDefault();
    if (!message.trim() || state === 'busy') return;
    set('busy');
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 12000);
    try {
      if (!pending.current) pending.current = crypto.randomUUID();
      const r = await fetch(API_BASE_URL + '/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        body: JSON.stringify({ id: pending.current, email: email.trim(), message: message.trim() }),
      });
      if (!r.ok) throw Error();
      set('done');
      setMessage('');
      pending.current = null;
    } catch {
      set('error');
    } finally {
      clearTimeout(timer);
    }
  }
  return (
    <div id="support" className="plan">
      <h3>Contact Sai</h3>
      {state === 'done' ? (
        <p role="status">Thanks, your message is in the support inbox.</p>
      ) : (
        <form onSubmit={submit} className="grid gap-3 mt-3 text-sm">
          <label>
            How can I help?
            <textarea
              required
              rows={3}
              maxLength={1500}
              disabled={state === 'busy'}
              className="mt-1 border rounded-lg p-3 w-full text-base"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                pending.current = null;
              }}
            />
          </label>
          <label>
            Email for a reply (optional)
            <input
              type="email"
              autoComplete="email"
              maxLength={254}
              disabled={state === 'busy'}
              className="mt-1 border rounded-lg p-3 w-full text-base"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                pending.current = null;
              }}
            />
          </label>
          <small>
            Only the message and email you enter are sent. Please leave out passwords and resume details.
          </small>
          {state === 'error' && (
            <span role="alert">We couldn’t confirm delivery. Try again or email Sai directly.</span>
          )}
          <button className="primary disabled:opacity-60" disabled={state === 'busy' || !message.trim()}>
            {state === 'busy' ? 'Sending…' : 'Send message'}
          </button>
        </form>
      )}
      <a className="guide break-all" href="mailto:nahg9957@gmail.com">
        nahg9957@gmail.com
      </a>
    </div>
  );
}
