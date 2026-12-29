import { useState } from 'react';
import type { Sync } from './useSync.ts';

const STATUS_TEXT = {
  synced: 'Up to date on all your signed-in devices.',
  syncing: 'Syncing…',
  offline: 'Offline. Changes are saved on this device and will sync when you\'re back online.',
};

export function SyncPanel({ sync }: { sync: Sync }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function run(action: (cloud: typeof import('../data/cloud.ts')) => Promise<string | undefined>) {
    setBusy(true);
    setMessage(undefined);
    try {
      const cloud = await import('../data/cloud.ts');
      try {
        const text = await action(cloud);
        setMessage(text ? { text } : undefined);
      } catch (e) {
        setMessage({ text: cloud.explainError(e), error: true });
      }
    } catch {
      setMessage({ text: 'Syncing could not start. Try again when you\'re online.', error: true });
    }
    setBusy(false);
  }

  const note = message && <p className={message.error ? 'message error' : 'message'} role="status">{message.text}</p>;

  if (sync.user) {
    return (
      <section>
        <h2>Sync</h2>
        {sync.error
          ? <p className="message error" role="alert">Not syncing. {sync.error}</p>
          : <p role="status">{STATUS_TEXT[sync.status]}</p>}
        <div className="buttons">
          {sync.error && <button type="button" onClick={sync.retry}>Try again</button>}
          <button type="button" disabled={busy} onClick={() => void run(async cloud => {
            await cloud.signOut();
            return 'Signed out. Your moulds, mixes and glazes are still on this device.';
          })}>Sign out</button>
          <span className="hint">Signed in as {sync.user.email}</span>
        </div>
        {note}
      </section>
    );
  }

  return (
    <section>
      <h2>Sync</h2>
      <p className="hint">Sign in on each device to see the same moulds, mixes and glazes everywhere.</p>
      {sync.error && <p className="message error" role="alert">{sync.error}</p>}
      <form className="save-row" onSubmit={e => {
        e.preventDefault();
        void run(async cloud => {
          await cloud.signIn(email.trim(), password);
          setPassword('');
          return undefined;
        });
      }}>
        <label className="field">
          <span className="field-label">Email</span>
          <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        <button type="submit" className="primary" disabled={busy}>Sign in</button>
        <button type="button" disabled={busy || !email.trim()} onClick={() => void run(async cloud => {
          await cloud.sendPasswordReset(email.trim());
          return 'If that email has an account, a link to reset the password is on its way.';
        })}>Forgot password</button>
      </form>
      {note}
    </section>
  );
}
