import { useRef, useState } from 'react';
import { makeBackup, readBackup } from '../data/backup.ts';
import { importData } from '../data/records.ts';
import type { CeramicsData } from '../data/types.ts';
import type { UpdateData } from './useCeramicsData.ts';

export function BackupPanel({ data, update }: { data: CeramicsData; update: UpdateData }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();

  async function exportFile() {
    setStatus(undefined);
    let backup;
    try {
      backup = await makeBackup(data);
    } catch {
      setStatus({ text: 'The 3D models could not be read, so no backup was made.', error: true });
      return;
    }
    if (backup.missing > 0) setStatus({ text: `${backup.missing} of your 3D models aren't on this device yet, so they aren't in the backup.`, error: true });
    const url = URL.createObjectURL(new Blob([backup.json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `ceramics-backup-${new Date().toLocaleDateString('sv-SE')}.json`;
    link.click();
    // Safari can still be reading the file straight after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function importFile(file: File) {
    try {
      const incoming = await readBackup(await file.text());
      if (update(current => importData(current, incoming))) {
        setStatus({ text: `Imported ${file.name}. Where both had the same record, the newest was kept.` });
      }
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : 'That file could not be read.', error: true });
    }
  }

  return (
    <details>
      <summary>Backup</summary>
      <p className="hint">Export a file to keep a copy of your moulds, 3D models, mixes and glazes. Importing one adds to what's here, and brings back anything deleted since.</p>
      <div className="buttons">
        <button type="button" onClick={() => void exportFile()}>Export backup</button>
        <button type="button" onClick={() => fileInput.current?.click()}>Import backup</button>
      </div>
      <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) void importFile(file);
      }} />
      {status && <p className={status.error ? 'message error' : 'message'} role="status">{status.text}</p>}
    </details>
  );
}
