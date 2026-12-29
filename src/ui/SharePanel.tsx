import { useEffect, useState } from 'react';
import { isSameShare, shareLink, type SharedMould } from '../data/share.ts';
import type { SavedView } from '../data/view.ts';
import { getModel } from '../model/store.ts';

const loadCloud = () => import('../data/cloud.ts');

interface Props {
  /** The open mould as last saved, with its mix. */
  current: SharedMould;
  /** How the 3D view is set up now, which is how the link will open. */
  readView: () => SavedView | undefined;
  uid?: string;
  hasUnsavedEdits: boolean;
}

/** Give it the mould's id as its key. */
export function SharePanel({ current, readView, uid, hasUnsavedEdits }: Props) {
  /** What the link shows now, if there is one. */
  const [online, setOnline] = useState<SharedMould>();
  const [busy, setBusy] = useState<string>();
  const [note, setNote] = useState<{ text: string; error?: boolean }>();
  const { mould } = current;
  const link = shareLink(location.href, mould.id);

  useEffect(() => {
    if (!uid) return;
    let ended = false;
    loadCloud().then(cloud => cloud.findShared(mould.id)).then(found => { if (!ended) setOnline(o => o ?? found); }, () => {});
    return () => { ended = true; };
  }, [uid, mould.id]);

  async function run(label: string, action: (cloud: Awaited<ReturnType<typeof loadCloud>>) => Promise<void>) {
    setBusy(label);
    setNote(undefined);
    try {
      const cloud = await loadCloud();
      try {
        await action(cloud);
      } catch (e) {
        setNote({ text: cloud.explainShareError(e), error: true });
      }
    } catch {
      setNote({ text: 'No connection. Try again when you\'re online.', error: true });
    }
    setBusy(undefined);
  }

  async function send() {
    try {
      await navigator.share({ title: `${mould.name} mould`, url: link });
    } catch {
      // Closed without sending, or the upload took so long that the phone wants another tap. The button is there for that.
    }
  }

  const upload = () => run('Making the link…', async cloud => {
    const packed = mould.model && await getModel(mould.model.id);
    if (mould.model && !packed) {
      setNote({ text: 'The 3D model hasn\'t reached this device yet. Try again once it shows above.', error: true });
      return;
    }
    const view = mould.model && readView();
    const shared = { ...current, ...(view && { view }) };
    await cloud.shareMould(uid!, shared, packed);
    setOnline(shared);
    if (online) setNote({ text: 'Link updated.' });
    if ('share' in navigator) void send();
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setNote({ text: 'Link copied.' });
    } catch {
      setNote({ text: `Copy this link: ${link}` });
    }
  };

  const upToDate = online && isSameShare(online, current);
  return (
    <div className="stack panel">
      <h2>Share “{mould.name}”</h2>
      {!uid ? <p className="hint">Sign in under Sync to make a link you can send.</p> : (
        <>
          <p className="hint">
            {!online ? 'Makes a link that opens this mould with its weights and 3D view. Anyone with the link can see it, without signing in.'
              : upToDate ? 'Anyone with the link can see this mould.'
                : 'The link still shows this mould as it was before your last changes.'}
          </p>
          <div className="buttons">
            {(!upToDate || mould.model) && (
              <button type="button" className={upToDate ? undefined : 'primary'} disabled={!!busy || hasUnsavedEdits} onClick={() => void upload()}>{online ? 'Update link' : 'Share'}</button>
            )}
            {online && 'share' in navigator && (
              <button type="button" className={upToDate ? 'primary' : undefined} disabled={!!busy} onClick={() => void send()}>Send link</button>
            )}
            {online && <button type="button" disabled={!!busy} onClick={() => void copy()}>Copy link</button>}
            {online && (
              <button type="button" disabled={!!busy} onClick={() => {
                if (!window.confirm(`Stop sharing "${mould.name}"? The link will stop working for everyone.`)) return;
                void run('Turning off the link…', async cloud => {
                  await cloud.stopSharing(uid, mould.id);
                  setOnline(undefined);
                  setNote({ text: 'The link no longer works.' });
                });
              }}>Stop sharing</button>
            )}
          </div>
          {mould.model && (
            <p className="hint">{online ? 'It opens with the 3D view as it was when you last shared. To show it another way, set up the view, then tap Update link.'
              : 'It opens with the 3D view just as you have it now.'}</p>
          )}
          {hasUnsavedEdits && <p className="hint">Save your changes first.</p>}
        </>
      )}
      {busy && <p role="status">{busy}</p>}
      {note && <p className={note.error ? 'message error' : 'message'} role="status">{note.text}</p>}
    </div>
  );
}
