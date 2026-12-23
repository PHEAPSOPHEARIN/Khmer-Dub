'use client';
import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { Project, StyleSettings } from '@/lib/types';

interface Props {
  project: Project | null;
  style: StyleSettings;
  onStyle: (s: StyleSettings) => void;
  onCommit: (s?: StyleSettings) => void;
  onChange: () => void;
}

function Slider({ label, value, min, max, step, show, onChange, onCommit }: {
  label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void; onCommit: () => void;
}) {
  return (
    <label>{label}: {show}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onCommit} onKeyUp={onCommit} />
    </label>
  );
}

export function StyleTab({ project, style, onStyle, onCommit, onChange }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  if (!project) return <p className="empty">Pick a video in the Queue tab.</p>;
  const id = project.id;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const set = (next: StyleSettings, commit = false) => { onStyle(next); if (commit) onCommit(next); };
  const c = style.cover;

  const guard = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg('');
    try { await fn(); if (ok) setMsg(ok); onChange(); } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <div className="stack">
      <p className="hint">Drag the logo and the subtitle cover directly on the video. These settings are used when you render.</p>

      <section className="panel stack">
        <h2>Khmer subtitles</h2>
        <Slider label="Text size" value={style.sub.size} min={10} max={40} step={1} show={`${style.sub.size}`} onChange={(v) => set({ ...style, sub: { ...style.sub, size: v } })} onCommit={() => onCommit()} />
        <Slider label="Distance from bottom" value={style.sub.marginV} min={0} max={100} step={1} show={`${style.sub.marginV}`} onChange={(v) => set({ ...style, sub: { ...style.sub, marginV: v } })} onCommit={() => onCommit()} />
        <label>Colour
          <input type="color" value={style.sub.color} onChange={(e) => set({ ...style, sub: { ...style.sub, color: e.target.value } }, true)} />
        </label>
      </section>

      <section className="panel stack">
        <h2>Logo</h2>
        {project.logoPath ? (
          <>
            <Slider label="Size" value={style.logo.w} min={0.05} max={0.6} step={0.01} show={pct(style.logo.w)} onChange={(v) => set({ ...style, logo: { ...style.logo, w: v } })} onCommit={() => onCommit()} />
            <button className="danger" onClick={() => guard(() => api.removeLogo(id))}>Remove logo</button>
          </>
        ) : (
          <p className="hint">No logo yet. A PNG with a transparent background works best.</p>
        )}
        <button onClick={() => file.current?.click()}>{project.logoPath ? 'Replace logo' : 'Upload logo'}</button>
        <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) guard(() => api.uploadLogo(id, f)); }} />
      </section>

      <section className="panel stack">
        <h2>Subtitle cover</h2>
        <p className="hint">Hides the Chinese subtitles burned into the original video.</p>
        <label className="check"><input type="checkbox" checked={c.enabled} onChange={(e) => set({ ...style, cover: { ...c, enabled: e.target.checked } }, true)} /> Cover a strip of the video</label>
        {c.enabled && (
          <>
            <div className="seg" role="radiogroup" aria-label="Cover style">
              {(['blur', 'box'] as const).map((m) => (
                <button key={m} role="radio" aria-checked={c.mode === m} className={c.mode === m ? 'on' : ''} onClick={() => set({ ...style, cover: { ...c, mode: m } }, true)}>{m === 'blur' ? 'Blur' : 'Solid box'}</button>
              ))}
            </div>
            <Slider label="Height" value={c.h} min={0.03} max={0.5} step={0.01} show={pct(c.h)} onChange={(v) => set({ ...style, cover: { ...c, h: Math.min(v, 1 - c.y) } })} onCommit={() => onCommit()} />
            <Slider label="Width" value={c.w} min={0.1} max={1} step={0.01} show={pct(c.w)} onChange={(v) => set({ ...style, cover: { ...c, w: Math.min(v, 1 - c.x) } })} onCommit={() => onCommit()} />
          </>
        )}
      </section>

      <button onClick={() => confirm('Copy this logo, cover and subtitle look to every other video in the queue?') && guard(async () => { const r = await api.applyStyle(id); setMsg(`Applied to ${r.applied} video(s).`); })}>
        Apply this look to every video in the queue
      </button>
      {msg && <p className="hint">{msg}</p>}
    </div>
  );
}
