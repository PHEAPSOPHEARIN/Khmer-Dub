'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { LogEntry } from '@/lib/types';

export function LogTab() {
  const [rows, setRows] = useState<LogEntry[]>([]);
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.logs().then((r) => alive && setRows(r)).catch(() => undefined);
    load();
    const t = setInterval(load, 2000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [rows.length]);

  if (!rows.length) return <p className="empty">Nothing has happened yet.</p>;
  return (
    <ol className="log">
      {rows.map((r) => (
        <li key={r.id} className={r.level}>
          <time>{new Date(r.createdAt).toLocaleTimeString()}</time> {r.message}
        </li>
      ))}
      <li ref={end} aria-hidden />
    </ol>
  );
}
