'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, fileUrl } from '@/lib/api';
import type { DownloadItem, Platform } from '@/lib/types';
import { PLATFORM_NAME, PlatformLogo } from './PlatformLogo';

const PLATFORMS = Object.keys(PLATFORM_NAME) as Platform[];

/** Starts a browser download; the server names the file. */
function save(id: string) {
  const a = document.createElement('a');
  a.href = api.downloadUrl(id);
  a.click();
}

export function Downloader() {
  const [items, setItems] = useState<DownloadItem[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [filter, setFilter] = useState<Platform | 'all'>('all');
  const [links, setLinks] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await api.downloads());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [refresh]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); await refresh(); } catch (e) { setError((e as Error).message); }
  };

  const add = async () => {
    // Share buttons often copy a sentence around the link, so pick out just the links.
    const urls = [...new Set(links.match(/https?:\/\/\S+/g) ?? [])];
    if (!urls.length) return setError('Paste at least one link that starts with https://');
    setAdding(true);
    await run(async () => { await api.addDownloads(urls); setLinks(''); setFilter('all'); });
    setAdding(false);
  };

  const all = items ?? [];
  const shown = filter === 'all' ? all : all.filter((i) => i.platform === filter);
  const ready = shown.filter((i) => i.status === 'DONE');
  const saveAll = () => ready.forEach((i, n) => setTimeout(() => save(i.id), n * 500));

  return (
    <main className="dl-page">
      <header className="dl-head">
        <h1>Download videos</h1>
        <Link className="button" href="/">← Back to dubbing</Link>
      </header>

      <section className="card dl-form">
        <label htmlFor="links">Video links from YouTube, Bilibili, Facebook or TikTok</label>
        <textarea id="links" rows={3} placeholder="One link per line" value={links} onChange={(e) => setLinks(e.target.value)} />
        <button className="primary" disabled={!links.trim() || adding} onClick={add}>⬇ Download</button>
        <p className="hint">Videos are fetched in up to 1080p, one at a time. Only download videos you own or have permission to use.</p>
      </section>

      {offline && <p className="error banner">Cannot reach the API. Is it running on port 4000?</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <nav className="dl-filters" aria-label="Filter by site">
        <button className={filter === 'all' ? 'on' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          All <span className="dl-count">{all.length}</span>
        </button>
        {PLATFORMS.map((p) => (
          <button key={p} className={filter === p ? 'on' : ''} aria-pressed={filter === p} onClick={() => setFilter(filter === p ? 'all' : p)}>
            <PlatformLogo platform={p} />
            {PLATFORM_NAME[p]}
            <span className="dl-count">{all.filter((i) => i.platform === p).length}</span>
          </button>
        ))}
      </nav>

      <div className="dl-actions">
        <span className="dim">{ready.length} of {shown.length} ready to save</span>
        {ready.length > 1 && <button onClick={saveAll}>Save all {ready.length}</button>}
      </div>

      {items && shown.length === 0 && (
        <p className="empty">{filter === 'all' ? 'No videos yet. Paste a link above.' : `No ${PLATFORM_NAME[filter]} videos yet.`}</p>
      )}

      <ul className="dl-grid">
        {shown.map((i) => (
          <li key={i.id} className="card dl-card">
            <div className="dl-media">
              <span className="dl-badge" title={PLATFORM_NAME[i.platform]}><PlatformLogo platform={i.platform} size={18} /></span>
              {i.status === 'DONE' && i.filePath ? (
                <video controls preload="none" src={fileUrl(i.filePath)} poster={i.thumbPath ? fileUrl(i.thumbPath) : undefined} />
              ) : (
                <span className="dim">
                  {i.status === 'DOWNLOADING' ? `Downloading ${i.progress}%` : i.status === 'WAITING' ? 'Waiting…' : 'Failed'}
                </span>
              )}
            </div>
            <div className="dl-body">
              <p className="dl-title" title={i.url}>{i.title}</p>
              {i.status === 'DOWNLOADING' && <div className="bar"><div style={{ width: `${i.progress}%` }} /></div>}
              {i.status === 'FAILED' && <p className="error">{i.error}</p>}
              <div className="dl-row">
                {i.status === 'DONE' && <a className="button primary" href={api.downloadUrl(i.id)}>⬇ Save</a>}
                {i.status === 'FAILED' && <button className="primary" onClick={() => run(() => api.retryDownload(i.id))}>↻ Retry</button>}
                <button
                  className="icon danger" aria-label={`Remove ${i.title}`} disabled={i.status === 'DOWNLOADING'}
                  onClick={() => confirm('Remove this video and its file from the server?') && run(() => api.removeDownload(i.id))}
                >✖</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
