'use client';
import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '@/lib/api';
import type { Line, Project, StyleSettings } from '@/lib/types';

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const short = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Props {
  project: Project | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  time: number;
  duration: number;
  activeLine: Line | null;
  showCc: boolean;
  onToggleCc: () => void;
  onTime: (t: number) => void;
  onDuration: (d: number) => void;
  onSeek: (t: number) => void;
  mix: { original: number; khmer: number };
  onMix: (m: { original: number; khmer: number }) => void;
  onCommitMix: () => void;
  style: StyleSettings;
  onStyle: (s: StyleSettings) => void;
  onCommitStyle: () => void;
}

type Drag = { kind: 'logo' | 'cover'; mode: 'move' | 'resize'; sx: number; sy: number; start: StyleSettings };

export function PlayerPanel(p: Props) {
  const { project, videoRef, time, duration, activeLine, showCc, style } = p;
  const audioRef = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState({ w: 0, h: 0 }); // displayed size of the video picture, in px
  const [natural, setNatural] = useState({ w: 16, h: 9 });
  const drag = useRef<Drag | null>(null);
  const dubUrl = project?.dubPath ? fileUrl(project.dubPath, project.dubRev) : undefined;

  // Size the picture to fit the stage, so overlays can be placed in video coordinates.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => {
      const k = Math.min(el.clientWidth / natural.w, el.clientHeight / natural.h);
      setFrame({ w: Math.floor(natural.w * k), h: Math.floor(natural.h * k) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [natural, project?.videoPath]);

  // Keep the Khmer voice track in step with the video.
  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (!v || !a || !dubUrl) return;
    const play = () => { a.currentTime = v.currentTime; a.play().catch(() => undefined); };
    const pause = () => a.pause();
    const sync = () => { a.currentTime = v.currentTime; };
    v.addEventListener('play', play);
    v.addEventListener('pause', pause);
    v.addEventListener('seeked', sync);
    v.addEventListener('ended', pause);
    return () => {
      v.removeEventListener('play', play);
      v.removeEventListener('pause', pause);
      v.removeEventListener('seeked', sync);
      v.removeEventListener('ended', pause);
    };
  }, [dubUrl, videoRef]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = p.mix.original;
    if (audioRef.current) audioRef.current.volume = p.mix.khmer;
  }, [p.mix, dubUrl, project?.videoPath, videoRef]);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => undefined); else v.pause();
  };

  const step = (dir: -1 | 1) => {
    const lines = project?.lines ?? [];
    const target = dir > 0 ? lines.find((l) => l.start > time + 0.05) : [...lines].reverse().find((l) => l.start < time - 0.5);
    p.onSeek(target ? target.start : dir > 0 ? duration : 0);
  };

  // ----- dragging the logo and the subtitle cover -----
  const begin = (kind: 'logo' | 'cover', mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, mode, sx: e.clientX, sy: e.clientY, start: style };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !frame.w) return;
    const dx = (e.clientX - d.sx) / frame.w;
    const dy = (e.clientY - d.sy) / frame.h;
    const s = d.start;
    if (d.kind === 'logo') {
      p.onStyle(d.mode === 'move'
        ? { ...s, logo: { ...s.logo, x: clamp(s.logo.x + dx, 0, 1 - s.logo.w), y: clamp(s.logo.y + dy, 0, 0.95) } }
        : { ...s, logo: { ...s.logo, w: clamp(s.logo.w + dx, 0.03, 1 - s.logo.x) } });
    } else {
      p.onStyle(d.mode === 'move'
        ? { ...s, cover: { ...s.cover, x: clamp(s.cover.x + dx, 0, 1 - s.cover.w), y: clamp(s.cover.y + dy, 0, 1 - s.cover.h) } }
        : { ...s, cover: { ...s.cover, w: clamp(s.cover.w + dx, 0.02, 1 - s.cover.x), h: clamp(s.cover.h + dy, 0.02, 1 - s.cover.y) } });
    }
  };
  const end = () => { if (drag.current) { drag.current = null; p.onCommitStyle(); } };

  const hasVideo = !!project?.videoPath;
  const pct = (f: number, of: number) => f * of;
  const c = style.cover;

  return (
    <section className="card player-card">
      <div className="stage" ref={stageRef}>
        {hasVideo ? (
          <div className="frame" style={{ width: frame.w, height: frame.h }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            <video
              ref={videoRef}
              src={fileUrl(project!.videoPath!)}
              playsInline
              onClick={toggle}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => {
                p.onTime(e.currentTarget.currentTime);
                const a = audioRef.current;
                if (a && !a.paused && Math.abs(a.currentTime - e.currentTarget.currentTime) > 0.35) a.currentTime = e.currentTarget.currentTime;
              }}
              onLoadedMetadata={(e) => {
                p.onDuration(e.currentTarget.duration);
                if (e.currentTarget.videoWidth) setNatural({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight });
              }}
            />

            {c.enabled && (
              <div
                className={`cover ${c.mode}`}
                style={{ left: pct(c.x, frame.w), top: pct(c.y, frame.h), width: pct(c.w, frame.w), height: pct(c.h, frame.h) }}
                onPointerDown={begin('cover', 'move')}
                title="Subtitle cover: drag to move"
              >
                <span className="grip" onPointerDown={begin('cover', 'resize')} aria-label="Resize cover" />
              </div>
            )}

            {showCc && activeLine?.km && (
              <div
                className="overlay"
                lang="km"
                style={{ bottom: (style.sub.marginV / 288) * frame.h, fontSize: (style.sub.size / 288) * frame.h, color: style.sub.color }}
              >
                {activeLine.km}
              </div>
            )}

            {project?.logoPath && (
              <div className="logo" style={{ left: pct(style.logo.x, frame.w), top: pct(style.logo.y, frame.h), width: pct(style.logo.w, frame.w) }} onPointerDown={begin('logo', 'move')} title="Logo: drag to move">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(project.logoPath)} alt="Logo" draggable={false} />
                <span className="grip" onPointerDown={begin('logo', 'resize')} aria-label="Resize logo" />
              </div>
            )}
          </div>
        ) : (
          <p className="stage-empty">
            {project ? 'This video is not ready to play yet. Open the Project tab and press Prepare.' : 'Add videos in the Queue tab to start.'}
          </p>
        )}
        {dubUrl && <audio ref={audioRef} src={dubUrl} preload="auto" />}
      </div>

      <div className="controls">
        <button className="icon" onClick={() => step(-1)} aria-label="Previous line" disabled={!hasVideo}>⏮</button>
        <button className="play" onClick={toggle} aria-label="Play or pause" disabled={!hasVideo}>{playing ? '❚❚' : '▶'}</button>
        <button className="icon" onClick={() => step(1)} aria-label="Next line" disabled={!hasVideo}>⏭</button>
        <span className="clock">{clock(time)}</span>
        <input className="seek" type="range" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)} onChange={(e) => p.onSeek(Number(e.target.value))} aria-label="Seek" disabled={!hasVideo} />
        <span className="clock dim">{short(duration)}</span>
        <button className={`cc ${showCc ? 'on' : ''}`} onClick={p.onToggleCc} aria-pressed={showCc}>Khmer</button>
      </div>

      <div className="mixer">
        <label>Original
          <input type="range" min={0} max={1} step={0.01} value={p.mix.original} onChange={(e) => p.onMix({ ...p.mix, original: Number(e.target.value) })} onPointerUp={p.onCommitMix} onKeyUp={p.onCommitMix} />
        </label>
        <label>Khmer voice
          <input type="range" min={0} max={1} step={0.01} value={p.mix.khmer} onChange={(e) => p.onMix({ ...p.mix, khmer: Number(e.target.value) })} onPointerUp={p.onCommitMix} onKeyUp={p.onCommitMix} />
        </label>
        <span className="dim voice-note">
          {!dubUrl ? 'No Khmer voice yet.' : ''}
          {project && project.lines.filter((l) => l.km.trim() && !l.ttsPath).length > 0
            ? ` ${project.lines.filter((l) => l.km.trim() && !l.ttsPath).length} line(s) have no voice yet`
            : dubUrl ? 'Khmer voice is playing with the video.' : ''}
        </span>
      </div>
    </section>
  );
}
