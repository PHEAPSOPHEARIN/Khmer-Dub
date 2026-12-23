import { spawn } from 'node:child_process';

interface RunOptions {
  cwd?: string;
  /** Called for every line printed to stdout or stderr (progress parsing). */
  onLine?: (line: string) => void;
}

/** Runs a command without a shell (no injection) and resolves with stdout. */
export function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd });
    let out = '';
    let err = '';
    const handle = (chunk: Buffer, isErr: boolean) => {
      const text = chunk.toString();
      if (isErr) err = (err + text).slice(-4000);
      else out += text;
      if (opts.onLine) text.split(/\r\n|\n|\r/).filter(Boolean).forEach(opts.onLine);
    };
    child.stdout.on('data', (c) => handle(c, false));
    child.stderr.on('data', (c) => handle(c, true));
    child.on('error', (e) => reject(new Error(`${cmd} failed to start: ${e.message}`)));
    child.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} exited with ${code}: ${err.slice(-600)}`)),
    );
  });
}

export async function probeDuration(file: string): Promise<number> {
  const out = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return parseFloat(out.trim()) || 0;
}

export async function hasAudio(file: string): Promise<boolean> {
  const out = await run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]);
  return out.trim().length > 0;
}

export async function probeSize(file: string): Promise<{ width: number; height: number }> {
  const out = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file]);
  const [w, h] = out.trim().split(',').map(Number);
  return { width: w || 1280, height: h || 720 };
}
