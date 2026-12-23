'use client';
import { useCallback, useEffect, useState } from 'react';
import { API, api } from './api';
import type { Project, Stage } from './types';

/** Loads the selected project and keeps it fresh through server-sent events. */
export function useProject(id: string | null) {
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      setProject(await api.getProject(id));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    setProject(null);
    if (!id) return;
    refresh();
    const es = new EventSource(`${API}/projects/${id}/events`);
    let lastStage = '';
    let lastProgress = -1;
    es.onmessage = (e) => {
      const d = JSON.parse(e.data) as { stage: Stage; progress: number; error: string | null };
      if (!d.stage) return;
      setProject((p) => (p ? { ...p, stage: d.stage, progress: d.progress, error: d.error } : p));
      const progressing = (d.stage === 'TRANSLATING' || d.stage === 'DUBBING') && d.progress !== lastProgress;
      if (d.stage !== lastStage || progressing) refresh(); // pulls new lines and file paths
      lastStage = d.stage;
      lastProgress = d.progress;
    };
    return () => es.close();
  }, [id, refresh]);

  return { project, error, refresh };
}
