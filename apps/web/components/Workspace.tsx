'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useProject } from '@/lib/useProject';
import { DEFAULT_STYLE, mergeStyle, type QueueData, type StyleSettings } from '@/lib/types';
import { PlayerPanel } from './PlayerPanel';
import { Timeline } from './Timeline';
import { QueueTab } from './QueueTab';
import { ProjectTab } from './ProjectTab';
import { DialogueTab } from './DialogueTab';
import { StyleTab } from './StyleTab';
import { LogTab } from './LogTab';

type Tab = 'queue' | 'dialogue' | 'style' | 'project' | 'log';
const TABS: { id: Tab; label: string }[] = [
  { id: 'queue', label: 'Queue' },
  { id: 'dialogue', label: 'Dialogue' },
  { id: 'style', label: 'Style' },
  { id: 'project', label: 'Project' },
  { id: 'log', label: 'Log' },
];

export function Workspace() {
  const [queue, setQueue] = useState<QueueData | null>(null);
  const [offline, setOffline] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('queue');
  const { project, refresh } = useProject(selectedId);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showCc, setShowCc] = useState(true);
  const [mix, setMix] = useState({ original: 0.12, khmer: 1 });
  const mixLoaded = useRef(false);

  // Subtitle look, logo and cover. Edited live (dragging on the video), saved when the gesture ends.
  const [style, setStyle] = useState<StyleSettings>(DEFAULT_STYLE);
  const styleRef = useRef(style);
  styleRef.current = style;
  const styleKey = JSON.stringify(project?.style ?? {});
  useEffect(() => { setStyle(mergeStyle(project?.style)); }, [project?.id, styleKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const commitStyle = (next?: StyleSettings) => {
    if (project) api.updateStyle(project.id, next ?? styleRef.current).catch(() => undefined);
  };

  // Timeline thumbnails and waveform are built once per video, in the background.
  const mediaAsked = useRef(new Set<string>());
  useEffect(() => {
    if (project?.videoPath && !project.mediaReady && !mediaAsked.current.has(project.id)) {
      mediaAsked.current.add(project.id);
      api.buildMedia(project.id).catch(() => undefined);
    }
  }, [project?.id, project?.videoPath, project?.mediaReady]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!project?.videoPath || project.mediaReady) return;
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [project?.videoPath, project?.mediaReady, refresh]);

  const refreshQueue = useCallback(async () => {
    try {
      setQueue(await api.queue());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refreshQueue();
    const t = setInterval(refreshQueue, 1500);
    return () => clearInterval(t);
  }, [refreshQueue]);

  // Open the first item automatically, and move on if the open one is removed.
  useEffect(() => {
    if (!queue) return;
    if (!selectedId || !queue.items.some((i) => i.id === selectedId)) setSelectedId(queue.items[0]?.id ?? null);
  }, [queue, selectedId]);

  useEffect(() => {
    if (queue && !mixLoaded.current) {
      mixLoaded.current = true;
      setMix({ original: queue.settings.originalVolume, khmer: Math.min(1, queue.settings.khmerVolume) });
    }
  }, [queue]);

  const commitMix = () => api.updateSettings({ originalVolume: mix.original, khmerVolume: mix.khmer }).catch(() => undefined);
  const seek = (t: number) => { if (videoRef.current) videoRef.current.currentTime = Math.max(0, t); setTime(Math.max(0, t)); };
  const activeLine = project?.lines.find((l) => time >= l.start && time < l.end) ?? null;
  const total = duration || project?.duration || project?.lines.at(-1)?.end || 0;

  return (
    <div className="app">
      <div className="left">
        <PlayerPanel
          project={project} videoRef={videoRef} time={time} duration={duration} activeLine={activeLine}
          showCc={showCc} onToggleCc={() => setShowCc((v) => !v)}
          onTime={setTime} onDuration={setDuration} onSeek={seek}
          mix={mix} onMix={setMix} onCommitMix={commitMix}
          style={style} onStyle={setStyle} onCommitStyle={() => commitStyle()}
        />
        <Timeline project={project} lines={project?.lines ?? []} time={time} duration={total} activeId={activeLine?.id ?? null} style={style} onSeek={seek} />
      </div>

      <div className="right">
        <div className="tabbar">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <Link className="button" href="/download">⬇ Download</Link>
        </div>
        {offline && <p className="error banner">Cannot reach the API. Is it running on port 4000?</p>}
        <div className="pane">
          {tab === 'queue' && queue && <QueueTab queue={queue} selectedId={selectedId} onSelect={setSelectedId} onChange={refreshQueue} />}
          {tab === 'project' && <ProjectTab project={project} settings={queue?.settings} mix={mix} onMix={setMix} onCommitMix={commitMix} onChange={() => { refresh(); refreshQueue(); }} />}
          {tab === 'dialogue' && <DialogueTab project={project} activeId={activeLine?.id ?? null} time={time} onSeek={(t) => { seek(t); videoRef.current?.play(); }} onChange={() => { refresh(); refreshQueue(); }} />}
          {tab === 'style' && <StyleTab project={project} style={style} onStyle={setStyle} onCommit={commitStyle} onChange={refresh} />}
          {tab === 'log' && <LogTab />}
        </div>
      </div>
    </div>
  );
}
