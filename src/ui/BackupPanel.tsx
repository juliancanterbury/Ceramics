import { useRef, useState } from 'react';
import { importData, parseData } from '../data/records.ts';
import type { CeramicsData } from '../data/types.ts';
import type { UpdateData } from './useCeramicsData.ts';

export function BackupPanel({ data, update }: { data: CeramicsData; update: UpdateData }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `ceramics-backup-${new Date().toLocaleDateString('sv-SE')}.json`;
    link.click();
    // Safari can still be reading the file straight after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function importFile(file: File) {
    try {
      const incoming = parseData(await file.text());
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
      <p className="hint">Export a file to keep a copy of your moulds and mixes. Importing one adds to what's here, and brings back anything deleted since.</p>
      <div className="buttons">
        <button type="button" onClick={exportFile}>Export backup</button>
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
