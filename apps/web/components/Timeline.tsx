'use client';
import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '@/lib/api';
import type { Line, Project, StyleSettings } from '@/lib/types';

const LABEL_W = 112;

interface Row { key: string; label: string; sub: string; h: number }

export function Timeline({ project, lines, time, duration, activeId, style, onSeek }: {
  project: Project | null; lines: Line[]; time: number; duration: number; activeId: string | null; style: StyleSettings; onSeek: (t: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [pps, setPps] = useState(20); // pixels per second
  const [follow, setFollow] = useState(true);

  const width = Math.max(duration * pps, 200);
  const tick = pps >= 60 ? 1 : pps >= 25 ? 5 : pps >= 12 ? 10 : 30;

  // One list drives both the labels on the left and the tracks on the right, so they always line up.
  const rows: Row[] = [
    { key: 'video', label: 'Video', sub: 'Picture and sound', h: 76 },
    { key: 'srt', label: 'Lines', sub: 'Subtitles', h: 40 },
    { key: 'tts', label: 'Voice', sub: 'Khmer TTS', h: 40 },
    ...(style.cover.enabled ? [{ key: 'cover', label: 'Layer', sub: 'Subtitle cover', h: 24 }] : []),
    ...(project?.logoPath ? [{ key: 'logo', label: 'Layer', sub: 'Logo', h: 24 }] : []),
  ];
  const template = `24px ${rows.map((r) => `${r.h}px`).join(' ')}`;

  const fit = () => {
    const w = (scroller.current?.clientWidth ?? 600) - 8;
    if (duration > 0) setPps(Math.max(2, Math.min(200, w / duration)));
  };

  useEffect(() => {
    const el = scroller.current;
    if (follow && el) el.scrollLeft = time * pps - el.clientWidth / 2;
  }, [time, pps, follow]);

  const seekFromClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onSeek((e.clientX - rect.left) / pps);
  };

  const ticks: number[] = [];
  for (let t = 0; t <= duration; t += tick) ticks.push(t);

  const block = (l: Line, kind: 'srt' | 'tts') => (
    <div
      key={`${kind}-${l.id}`}
      className={`blk ${kind} ${l.id === activeId ? 'active' : ''} ${kind === 'srt' && !l.km.trim() ? 'empty' : ''}`}
      style={{ left: l.start * pps, width: Math.max(3, (l.end - l.start) * pps) }}
      title={l.km || l.zh}
    >
      {kind === 'srt' && (l.end - l.start) * pps > 40 ? <span lang="km">{l.km || l.zh}</span> : null}
    </div>
  );

  const voiced = lines.filter((l) => l.ttsPath);

  return (
    <section className="card timeline">
      <div className="tl-head">
        <h2>Timeline <span className="dim">{lines.length} lines</span></h2>
        <div className="tl-tools">
          <button className={follow ? 'on' : ''} onClick={() => setFollow((f) => !f)} aria-pressed={follow}>Follow</button>
          <button onClick={fit}>Fit</button>
          <button onClick={() => setPps((p) => Math.max(2, p / 1.4))} aria-label="Zoom out">−</button>
          <input type="range" min={2} max={200} step={1} value={pps} onChange={(e) => setPps(Number(e.target.value))} aria-label="Zoom" />
          <button onClick={() => setPps((p) => Math.min(200, p * 1.4))} aria-label="Zoom in">+</button>
        </div>
      </div>

      <div className="tl-body">
        <div className="tl-labels" style={{ width: LABEL_W, gridTemplateRows: template }}>
          <div />
          {rows.map((r) => (
            <div key={r.key} className={`tl-label ${r.key}`}><strong>{r.label}</strong><span>{r.sub}</span></div>
          ))}
        </div>
        <div className="tl-scroll" ref={scroller}>
          <div className="tl-inner" style={{ width, gridTemplateRows: template }} onClick={seekFromClick}>
            <div className="ruler">
              {ticks.map((t) => (
                <span key={t} style={{ left: t * pps }}>{`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`}</span>
              ))}
            </div>

            <div className="track video-track">
              {project?.mediaReady && <div className="thumbs" style={{ backgroundImage: `url(${fileUrl(`${project.id}/strip.jpg`)})` }} />}
              {project?.mediaReady && <div className="wave" style={{ backgroundImage: `url(${fileUrl(`${project.id}/wave.png`)})` }} />}
              {!project?.mediaReady && project?.videoPath && <span className="track-empty">Preparing thumbnails and waveform…</span>}
            </div>

            <div className="track">{lines.map((l) => block(l, 'srt'))}</div>
            <div className="track">
              {voiced.length ? voiced.map((l) => block(l, 'tts')) : <span className="track-empty">No Khmer voice yet. Generate voice to see every spoken line here.</span>}
            </div>
            {style.cover.enabled && <div className="track layer"><div className="bar-layer" style={{ width }}>Subtitle cover</div></div>}
            {project?.logoPath && <div className="track layer"><div className="bar-layer logo" style={{ width }}>{project.logoPath.split('/').pop()}</div></div>}
            <div className="playhead" style={{ left: time * pps }} />
          </div>
        </div>
      </div>
    </section>
  );
}
