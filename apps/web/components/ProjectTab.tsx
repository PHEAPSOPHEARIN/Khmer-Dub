'use client';
import { useEffect, useState } from 'react';
import { API, api, fileUrl } from '@/lib/api';
import { BUSY, type Project, type Settings } from '@/lib/types';
import { Pipeline } from './Pipeline';
import { Characters } from './Characters';

interface Props {
  project: Project | null;
  settings?: Settings;
  mix: { original: number; khmer: number };
  onMix: (m: { original: number; khmer: number }) => void;
  onCommitMix: () => void;
  onChange: () => void;
}

export function ProjectTab({ project, settings, mix, onMix, onCommitMix, onChange }: Props) {
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (project) { setTitle(project.title); setContext(project.context); } }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return <p className="empty">Pick a video in the Queue tab.</p>;

  const id = project.id;
  const busy = BUSY.includes(project.stage);
  const hasLines = project.lines.length > 0;
  const hasKhmer = project.lines.some((l) => l.km.trim());
  const burn = settings?.burnSubtitles ?? true;

  const act = (fn: () => Promise<unknown>) => async () => {
    setError('');
    try { await fn(); onChange(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <div className="stack">
      <Pipeline project={project} />

      <label>Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== project.title && api.updateProject(id, { title }).then(onChange)} />
      </label>
      <label>Story background <span className="hint">Helps the translator choose tone and wording.</span>
        <textarea rows={3} value={context} disabled={busy} placeholder="A family drama in Shanghai. Mei is a young lawyer; her father is strict and old-fashioned."
          onChange={(e) => setContext(e.target.value)} onBlur={() => context !== project.context && api.updateProject(id, { context })} />
      </label>

      <ol className="steps">
        <li>
          <button disabled={busy || (!project.videoPath && !project.sourceUrl)} onClick={act(() => api.prepare(id))}>
            Prepare: {project.sourceUrl && !project.videoPath ? 'download, then ' : ''}transcribe Chinese
          </button>
          <span className="hint">{hasLines ? `${project.lines.length} lines found` : 'Not done yet'}</span>
        </li>
        <li>
          <button disabled={busy || !hasLines} onClick={act(() => api.translate(id, false))}>Translate all to Khmer</button>
          <button disabled={busy || !hasLines} onClick={act(() => api.translate(id, true))}>Empty lines only</button>
        </li>
        <li>
          <button className="primary" disabled={busy || !hasKhmer} onClick={act(() => api.dub(id))}>Generate voice</button>
          <span className="hint">{project.dubPath ? 'Voice ready. Press play to hear it.' : 'Records every Khmer line'}</span>
        </li>
        <li>
          <button className="primary" disabled={busy || !project.videoPath} onClick={act(() => api.render(id, { burnSubtitles: burn, originalVolume: mix.original, khmerVolume: mix.khmer }))}>Render final video</button>
          <span className="hint">Uses the sound levels and subtitle setting below</span>
        </li>
      </ol>

      <div className="opts">
        <label className="check"><input type="checkbox" checked={burn} onChange={(e) => api.updateSettings({ burnSubtitles: e.target.checked }).then(onChange)} /> Burn Khmer subtitles into the video</label>
        <label>Original sound: {Math.round(mix.original * 100)}%
          <input type="range" min={0} max={1} step={0.01} value={mix.original} onChange={(e) => onMix({ ...mix, original: Number(e.target.value) })} onPointerUp={onCommitMix} onKeyUp={onCommitMix} />
        </label>
        <label>Khmer voice: {Math.round(mix.khmer * 100)}%
          <input type="range" min={0} max={1} step={0.01} value={mix.khmer} onChange={(e) => onMix({ ...mix, khmer: Number(e.target.value) })} onPointerUp={onCommitMix} onKeyUp={onCommitMix} />
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      <div className="downloads">
        {project.outputPath && <a className="button" href={fileUrl(project.outputPath)} download>Download dubbed video</a>}
        {hasKhmer && <a className="button" href={`${API}/projects/${id}/subtitles.srt`}>Download Khmer .srt</a>}
      </div>

      <Characters project={project} onChange={onChange} />
    </div>
  );
}
