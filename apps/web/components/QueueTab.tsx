'use client';
import { useRef, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import type { QueueData, QueueItem, QueueStatus, Settings } from '@/lib/types';

const ICON: Record<QueueStatus, string> = { DONE: '✔', WORKING: '⚙', WAITING: '⏳', FAILED: '✖', SKIPPED: '⤼' };
const WORD: Record<QueueStatus, string> = { DONE: 'done', WORKING: 'working', WAITING: 'waiting', FAILED: 'failed', SKIPPED: 'skipped' };

interface Props {
  queue: QueueData;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: () => void;
}

export function QueueTab({ queue, selectedId, onSelect, onChange }: Props) {
  const { items, settings, counts } = queue;
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [upload, setUpload] = useState<number | null>(null);
  const [links, setLinks] = useState('');
  const [error, setError] = useState('');
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); onChange(); } catch (e) { setError((e as Error).message); }
  };

  const onFiles = (list: FileList | null) => {
    if (!list?.length) return;
    const all = Array.from(list);
    setUpload(0);
    run(() => api.upload(all, setUpload)).finally(() => setUpload(null));
  };

  const setting = (k: keyof Settings, v: boolean) => run(() => api.updateSettings({ [k]: v }));
  const toggle = (id: string) => setChecked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const targets = checked.size ? [...checked] : selectedId ? [selectedId] : [];

  const addLinks = () => {
    const urls = links.split(/\s+/).filter(Boolean);
    if (urls.length) run(async () => { await api.addLinks(urls); setLinks(''); });
  };

  const detail = (i: QueueItem) =>
    i.queueStatus === 'WORKING' ? `working… ${i.progress}%` : i.queueStatus === 'FAILED' && i.error ? i.error : WORD[i.queueStatus];

  const pct = counts.total ? Math.round((counts.done / counts.total) * 100) : 0;

  return (
    <div className="stack">
      <p className="hint">
        Add many videos. Khmer Dub processes them one after another, first to last: Khmer text, Khmer voice, then an exported dubbed video. Name a Khmer subtitle file like the video (<code>S01E01.km.srt</code>) to use it instead of translating.
      </p>

      <div className="toolbar">
        <button onClick={() => files.current?.click()}>＋ Add videos</button>
        <button onClick={() => folder.current?.click()}>Add folder</button>
        <button className="icon" aria-label="Move up" disabled={!selectedId} onClick={() => selectedId && run(() => api.move(selectedId, 'up'))}>▲</button>
        <button className="icon" aria-label="Move down" disabled={!selectedId} onClick={() => selectedId && run(() => api.move(selectedId, 'down'))}>▼</button>
        <button className="icon" aria-label="Remove selected" disabled={!targets.length} onClick={() => run(async () => { await api.remove(targets); setChecked(new Set()); })}>✖</button>
        <button className="icon" aria-label="Retry failed" onClick={() => run(() => api.retry(checked.size ? [...checked] : undefined))}>↻</button>
        <button disabled={!items.length || settings.batchRunning} onClick={() => confirm('Remove every video from the queue?') && run(async () => { await api.clear(); setChecked(new Set()); })}>Clear</button>
        <input ref={files} type="file" hidden multiple accept="video/*,.srt,.mkv" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
        <input ref={(el) => { folder.current = el; el?.setAttribute('webkitdirectory', ''); }} type="file" hidden multiple onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      </div>

      {upload !== null && (
        <div><div className="bar"><div style={{ width: `${upload}%` }} /></div><p className="hint">Uploading… {upload}%</p></div>
      )}

      <details className="links">
        <summary>Add links instead (Bilibili, Douyin, YouTube…)</summary>
        <textarea rows={3} placeholder="One link per line" value={links} onChange={(e) => setLinks(e.target.value)} />
        <button onClick={addLinks} disabled={!links.trim()}>Add links</button>
      </details>

      {error && <p className="error">{error}</p>}

      <ul className="queue" role="listbox" aria-label="Video queue">
        {items.length === 0 && <li className="empty">The queue is empty.</li>}
        {items.map((i, n) => (
          <li key={i.id} className={`q ${i.queueStatus.toLowerCase()} ${i.id === selectedId ? 'sel' : ''}`} role="option" aria-selected={i.id === selectedId}>
            <input type="checkbox" aria-label={`Select ${i.title}`} checked={checked.has(i.id)} onChange={() => toggle(i.id)} />
            <button className="q-main" onClick={() => onSelect(i.id)}>
              <span className="q-icon" aria-hidden>{ICON[i.queueStatus]}</span>
              <span className="q-name">{String(n + 1).padStart(2, '0')}.  {i.title}</span>
              <span className="q-state">{detail(i)}</span>
            </button>
            {i.outputPath && <a className="q-dl" href={fileUrl(i.outputPath)} download aria-label={`Download ${i.title}`}>⬇</a>}
          </li>
        ))}
      </ul>

      <div className="opts">
        <label className="check"><input type="checkbox" checked={settings.useExistingSrt} onChange={(e) => setting('useExistingSrt', e.target.checked)} /> Use a Khmer SRT uploaded with the video (…km.srt)</label>
        <label className="check"><input type="checkbox" checked={settings.skipExisting} onChange={(e) => setting('skipExisting', e.target.checked)} /> Skip videos whose dubbed file already exists</label>
        <label className="check"><input type="checkbox" checked={settings.burnSubtitles} onChange={(e) => setting('burnSubtitles', e.target.checked)} /> Burn Khmer subtitles into the exported video</label>
      </div>

      <p className="summary">{counts.total} videos · ✔ {counts.done} done · ⏳ {counts.waiting} waiting · ✖ {counts.failed} failed</p>
      <div className="bar"><div style={{ width: `${pct}%` }} /></div>

      {settings.batchRunning
        ? <button className="cta stop" onClick={() => run(() => api.stop())}>Stop after this video</button>
        : <button className="cta" disabled={!counts.waiting} onClick={() => run(() => api.start())}>Start auto-dub (first → last)</button>}
    </div>
  );
}
