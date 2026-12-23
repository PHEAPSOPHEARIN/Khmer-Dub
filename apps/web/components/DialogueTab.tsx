'use client';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { speakerColor } from '@/lib/speakers';
import { BUSY, type Character, type DubIssue, type Line, type Project } from '@/lib/types';

const SPEEDS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5, 1.75, 2];

const fmt = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
};
/** Accepts "mm:ss.mmm", "hh:mm:ss.mmm" or plain seconds. */
const parseTime = (v: string): number | null => {
  const parts = v.trim().split(':').map(Number);
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
};

interface RowProps {
  line: Line; n: number; characters: Character[]; active: boolean; selected: boolean; disabled: boolean;
  onToggle: () => void; onSeek: (t: number) => void; onSaved: () => void;
}

function Row({ line, n, characters, active, selected, disabled, onToggle, onSeek, onSaved }: RowProps) {
  const [zh, setZh] = useState(line.zh);
  const [km, setKm] = useState(line.km);
  const [start, setStart] = useState(fmt(line.start));
  const [prev, setPrev] = useState(line);
  if (prev !== line) { // server data changed: take it, unless it equals what we have
    setPrev(line);
    setZh(line.zh); setKm(line.km); setStart(fmt(line.start));
  }

  const save = (data: Partial<Line>) => api.updateLine(line.id, data).then(onSaved).catch(() => undefined);
  const dot = line.ttsPath ? 'ok' : line.km.trim() ? 'todo' : 'none';

  return (
    <div className={`drow ${active ? 'active' : ''} ${selected ? 'selected' : ''}`} style={{ boxShadow: `inset 4px 0 0 ${speakerColor(characters, line.characterId)}` }}>
      <input type="checkbox" aria-label={`Select line ${n}`} checked={selected} onChange={onToggle} />
      <button className="num" onClick={() => onSeek(line.start)} aria-label={`Play line ${n}`}>{n}</button>
      <input className="mono" aria-label="Start time" value={start} disabled={disabled}
        onChange={(e) => setStart(e.target.value)}
        onBlur={() => {
          const t = parseTime(start);
          if (t === null) return setStart(fmt(line.start));
          if (Math.abs(t - line.start) > 0.0005) save({ start: t, end: Math.max(line.end + (t - line.start), t + 0.2) });
        }} />
      <select aria-label="Speaker" value={line.characterId ?? ''} disabled={disabled} onChange={(e) => save({ characterId: e.target.value || null })}>
        <option value="">—</option>
        {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <input className="zh" lang="zh" aria-label="Original Chinese" value={zh} disabled={disabled} onChange={(e) => setZh(e.target.value)} onBlur={() => zh !== line.zh && save({ zh })} />
      <input className="km" lang="km" aria-label="Khmer" placeholder="Khmer" value={km} disabled={disabled} onChange={(e) => setKm(e.target.value)} onBlur={() => km !== line.km && save({ km })} />
      <select aria-label="Speed" value={line.speed ?? ''} disabled={disabled} onChange={(e) => save({ speed: e.target.value ? Number(e.target.value) : null })}>
        <option value="">Auto</option>
        {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
      </select>
      <span className={`dot ${dot}`} title={dot === 'ok' ? 'Voice ready' : dot === 'todo' ? 'No voice yet' : 'No Khmer yet'} />
    </div>
  );
}

interface Props {
  project: Project | null;
  activeId: string | null;
  time: number;
  onSeek: (t: number) => void;
  onChange: () => void;
}

export function DialogueTab({ project, activeId, time, onSeek, onChange }: Props) {
  const [query, setQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [issues, setIssues] = useState<DubIssue[] | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const lines = project?.lines ?? [];
  const missing = lines.filter((l) => l.zh.trim() && !l.km.trim()).length;
  const noVoice = lines.filter((l) => l.km.trim() && !l.ttsPath).length;
  const busy = !!project && BUSY.includes(project.stage);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lines.filter((l) => (!onlyMissing || (l.zh.trim() && !l.km.trim())) && (!q || l.zh.toLowerCase().includes(q) || l.km.toLowerCase().includes(q)));
  }, [lines, query, onlyMissing]);

  if (!project) return <p className="empty">Pick a video in the Queue tab.</p>;
  const id = project.id;
  const ids = [...selected];

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setError(''); setNote('');
    try { await fn(); if (done) setNote(done); onChange(); } catch (e) { setError((e as Error).message); }
  };
  const toggle = (lineId: string) => setSelected((s) => { const n = new Set(s); if (n.has(lineId)) n.delete(lineId); else n.add(lineId); return n; });
  const closeMenu = (e: React.MouseEvent) => (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');

  if (!lines.length) return <p className="empty">Lines appear here after the Chinese speech is transcribed, or after a Khmer .srt is imported.</p>;

  return (
    <div className="dialogue">
      <div className="dtools">
        <input className="search" type="search" placeholder="Search lines…" aria-label="Search lines" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className={`warn ${onlyMissing ? 'on' : ''}`} disabled={!missing && !onlyMissing} onClick={() => setOnlyMissing((v) => !v)} aria-pressed={onlyMissing}>
          ⚠ {missing} not in Khmer
        </button>
        <button disabled={busy} onClick={() => run(() => api.addLine(id, { start: Math.round(time * 1000) / 1000 }))}>＋ Add line</button>

        <details className="menu">
          <summary className="btn">Regenerate voice ▾</summary>
          <div className="menu-pop" onClick={closeMenu}>
            <button disabled={busy || !noVoice} onClick={() => run(() => api.dub(id, 'missing'))}>Lines without voice ({noVoice})</button>
            <button disabled={busy || !selected.size} onClick={() => run(() => api.dub(id, 'lines', ids))}>Selected lines ({selected.size})</button>
            <button disabled={busy} onClick={() => confirm('Record every line again?') && run(() => api.dub(id, 'all'))}>Every line</button>
          </div>
        </details>

        <button disabled={busy} onClick={() => {
          if (selected.size) return run(() => api.translate(id, false, ids));
          if (confirm('Translate every line again? Your Khmer edits will be replaced.')) run(() => api.translate(id, false));
        }}>Translate again{selected.size ? ` (${selected.size})` : ''}</button>

        <details className="menu">
          <summary className="btn">Edit lines ▾</summary>
          <div className="menu-pop" onClick={(e) => { if ((e.target as HTMLElement).tagName === 'BUTTON') closeMenu(e); }}>
            <button onClick={() => setSelected(new Set(shown.map((l) => l.id)))}>Select all shown ({shown.length})</button>
            <button disabled={!selected.size} onClick={() => setSelected(new Set())}>Clear selection</button>
            <label>Speaker for selected
              <select disabled={busy || !selected.size} value="" onChange={(e) => e.target.value !== '' && run(() => api.bulkLines(id, { ids, action: 'patch', characterId: e.target.value === '-' ? null : e.target.value }))}>
                <option value="">Choose…</option>
                <option value="-">No speaker</option>
                {project.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Speed for selected
              <select disabled={busy || !selected.size} value="" onChange={(e) => e.target.value !== '' && run(() => api.bulkLines(id, { ids, action: 'patch', speed: e.target.value === 'auto' ? null : Number(e.target.value) }))}>
                <option value="">Choose…</option>
                <option value="auto">Auto</option>
                {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
              </select>
            </label>
            <button className="danger" disabled={busy || !selected.size} onClick={() => confirm(`Delete ${selected.size} line(s)?`) && run(async () => { await api.bulkLines(id, { ids, action: 'delete' }); setSelected(new Set()); })}>Delete selected</button>
          </div>
        </details>

        <button onClick={() => run(async () => { setIssues((await api.check(id)).issues); })}>✓ Check my dub</button>
      </div>

      {error && <p className="error">{error}</p>}
      {note && <p className="hint">{note}</p>}

      {issues && (
        <div className="issues">
          <div className="issues-head">
            <strong>{issues.length ? `${issues.length} thing(s) to fix` : 'Your dub looks good. Every line has Khmer and a voice that fits.'}</strong>
            <button className="link" onClick={() => setIssues(null)}>Close</button>
          </div>
          {issues.slice(0, 80).map((i, k) => (
            <button key={k} className="issue" onClick={() => onSeek(i.start)}>
              <span className="mono">#{i.index}</span> {i.message}
            </button>
          ))}
          {issues.length > 80 && <p className="hint">Showing the first 80.</p>}
        </div>
      )}

      <div className="dscroll">
        <div className="dtable">
          <div className="dhead">
            <span /><span>#</span><span>Start</span><span>Speaker</span><span>Original</span><span>Khmer</span><span>Speed</span><span />
          </div>
          {shown.map((l) => (
            <Row key={l.id} line={l} n={l.index + 1} characters={project.characters} active={l.id === activeId} selected={selected.has(l.id)} disabled={busy}
              onToggle={() => toggle(l.id)} onSeek={onSeek} onSaved={onChange} />
          ))}
          {!shown.length && <p className="empty pad">No lines match.</p>}
        </div>
      </div>
    </div>
  );
}
