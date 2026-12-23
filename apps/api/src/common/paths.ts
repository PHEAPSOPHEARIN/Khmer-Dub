import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const STORAGE_DIR = resolve(process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'));
mkdirSync(STORAGE_DIR, { recursive: true });

/** Absolute folder for one project; created on demand. */
export function projectDir(id: string) {
  const dir = join(STORAGE_DIR, id);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Turn a stored relative path (e.g. "abc/source.mp4") into an absolute one. */
export const abs = (rel: string) => join(STORAGE_DIR, rel);

/** Temporary landing folder for uploads before they are moved into a project. */
export const INCOMING_DIR = join(STORAGE_DIR, '_incoming');
mkdirSync(INCOMING_DIR, { recursive: true });
