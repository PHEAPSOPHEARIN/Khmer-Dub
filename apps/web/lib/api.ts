import type { Character, DownloadItem, DubIssue, Line, LogEntry, Project, QueueData, Settings, StyleSettings } from './types';

export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export const fileUrl = (path: string, rev?: number) => `${API}/files/${path.split('/').map(encodeURIComponent).join('/')}${rev ? `?v=${rev}` : ''}`;

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg ?? res.statusText);
  }
  return res.json();
}

const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? '{}' : JSON.stringify(body) });

/** Uploads videos (and .srt files) with progress, since fetch cannot report upload progress. */
function upload(files: File[], onProgress: (pct: number) => void): Promise<{ added: number }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f, f.name));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/queue/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else reject(new Error(Array.isArray(body.message) ? body.message.join(', ') : body.message ?? 'Upload failed'));
      } catch { reject(new Error('Upload failed')); }
    };
    xhr.onerror = () => reject(new Error('Could not reach the server'));
    xhr.send(form);
  });
}

export const api = {
  // queue
  queue: () => req<QueueData>('/queue'),
  addLinks: (urls: string[], context = '') => req('/queue/links', send('POST', { urls, context })),
  upload,
  move: (id: string, direction: 'up' | 'down') => req('/queue/move', send('POST', { id, direction })),
  remove: (ids: string[]) => req('/queue/remove', send('POST', { ids })),
  clear: () => req('/queue/clear', send('POST')),
  retry: (ids?: string[]) => req('/queue/retry', send('POST', { ids })),
  start: () => req('/queue/start', send('POST')),
  stop: () => req('/queue/stop', send('POST')),
  updateSettings: (data: Partial<Settings>) => req<Settings>('/settings', send('PUT', data)),
  logs: () => req<LogEntry[]>('/logs?limit=300'),

  // download page
  downloads: () => req<DownloadItem[]>('/downloads'),
  addDownloads: (urls: string[]) => req<{ added: number }>('/downloads', send('POST', { urls })),
  retryDownload: (id: string) => req(`/downloads/${id}/retry`, send('POST')),
  removeDownload: (id: string) => req(`/downloads/${id}`, send('DELETE')),
  downloadUrl: (id: string) => `${API}/downloads/${id}/file`,

  // one project
  getProject: (id: string) => req<Project>(`/projects/${id}`),
  updateProject: (id: string, data: Partial<Pick<Project, 'title' | 'context'>>) => req<Project>(`/projects/${id}`, send('PATCH', data)),
  prepare: (id: string) => req(`/projects/${id}/prepare`, send('POST')),
  translate: (id: string, onlyEmpty: boolean, ids?: string[]) => req(`/projects/${id}/translate`, send('POST', { onlyEmpty, ids })),
  dub: (id: string, mode: 'missing' | 'all' | 'lines' = 'missing', ids?: string[]) => req(`/projects/${id}/dub`, send('POST', { mode, ids })),
  check: (id: string) => req<{ total: number; issues: DubIssue[] }>(`/projects/${id}/check`),
  buildMedia: (id: string) => req(`/projects/${id}/media`, send('POST')),
  updateStyle: (id: string, style: StyleSettings) => req(`/projects/${id}/style`, send('PATCH', style)),
  applyStyle: (fromId: string) => req<{ applied: number }>('/queue/apply-style', send('POST', { fromId })),
  uploadLogo: async (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API}/projects/${id}/logo`, { method: 'POST', body: form });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Upload failed');
  },
  removeLogo: (id: string) => req(`/projects/${id}/logo`, send('DELETE')),
  addLine: (id: string, data: { start: number; end?: number; zh?: string; km?: string }) => req<Line>(`/projects/${id}/lines`, send('POST', data)),
  bulkLines: (id: string, body: { ids: string[]; action?: 'delete' | 'patch'; characterId?: string | null; speed?: number | null }) =>
    req(`/projects/${id}/lines/bulk`, send('POST', body)),
  render: (id: string, opts: { burnSubtitles: boolean; originalVolume: number; khmerVolume: number }) =>
    req(`/projects/${id}/render`, send('POST', opts)),
  addCharacter: (id: string, data: Partial<Character>) => req<Character>(`/projects/${id}/characters`, send('POST', data)),
  updateCharacter: (id: string, data: Partial<Character>) => req<Character>(`/characters/${id}`, send('PATCH', data)),
  removeCharacter: (id: string) => req(`/characters/${id}`, send('DELETE')),
  updateLine: (id: string, data: Partial<Line>) => req<Line>(`/lines/${id}`, send('PATCH', data)),
};
