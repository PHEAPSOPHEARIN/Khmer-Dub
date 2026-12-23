export type Stage =
  | 'CREATED' | 'DOWNLOADING' | 'TRANSCRIBING' | 'READY' | 'TRANSLATING'
  | 'TRANSLATED' | 'DUBBING' | 'DUBBED' | 'RENDERING' | 'DONE' | 'FAILED';

export type QueueStatus = 'WAITING' | 'WORKING' | 'DONE' | 'FAILED' | 'SKIPPED';

/** Positions are fractions (0..1) of the video frame. */
export interface StyleSettings {
  sub: { size: number; marginV: number; color: string };
  logo: { x: number; y: number; w: number };
  cover: { enabled: boolean; mode: 'blur' | 'box'; x: number; y: number; w: number; h: number };
}

export const DEFAULT_STYLE: StyleSettings = {
  sub: { size: 18, marginV: 28, color: '#ffffff' },
  logo: { x: 0.78, y: 0.04, w: 0.18 },
  cover: { enabled: false, mode: 'blur', x: 0.1, y: 0.82, w: 0.8, h: 0.14 },
};

export function mergeStyle(s?: Partial<StyleSettings> | null): StyleSettings {
  return {
    sub: { ...DEFAULT_STYLE.sub, ...s?.sub },
    logo: { ...DEFAULT_STYLE.logo, ...s?.logo },
    cover: { ...DEFAULT_STYLE.cover, ...s?.cover },
  };
}

export interface DubIssue { lineId: string; index: number; start: number; type: string; message: string }

export interface Character {
  id: string; name: string; gender: string; age: string | null; role: string | null;
  tone: string | null; notes: string | null; voice: string | null;
}

export interface Line {
  id: string; index: number; start: number; end: number; zh: string; km: string;
  characterId: string | null; ttsPath: string | null; ttsDur: number | null; speed: number | null;
}

export interface Project {
  id: string; title: string; sourceUrl: string | null; context: string;
  stage: Stage; progress: number; error: string | null;
  videoPath: string | null; dubPath: string | null; outputPath: string | null; dubRev: number;
  khmerSrtPath: string | null;
  style: Partial<StyleSettings>; logoPath: string | null; mediaReady: boolean; duration: number | null;
  characters: Character[]; lines: Line[];
}

export interface QueueItem {
  id: string; title: string; sourceUrl: string | null; stage: Stage; progress: number;
  error: string | null; queueStatus: QueueStatus; outputPath: string | null;
}

export interface Settings {
  skipExisting: boolean; useExistingSrt: boolean; burnSubtitles: boolean;
  originalVolume: number; khmerVolume: number; batchRunning: boolean;
}

export interface QueueData {
  items: QueueItem[];
  settings: Settings;
  counts: { total: number; done: number; waiting: number; failed: number };
}

export interface LogEntry { id: number; level: string; message: string; createdAt: string }

export const BUSY: Stage[] = ['DOWNLOADING', 'TRANSCRIBING', 'TRANSLATING', 'DUBBING', 'RENDERING'];

export const STAGE_LABEL: Record<Stage, string> = {
  CREATED: 'Not started',
  DOWNLOADING: 'Downloading video',
  TRANSCRIBING: 'Listening to Chinese speech',
  READY: 'Chinese transcript ready',
  TRANSLATING: 'Translating to Khmer',
  TRANSLATED: 'Khmer text ready',
  DUBBING: 'Generating Khmer voice',
  DUBBED: 'Khmer voice ready',
  RENDERING: 'Rendering video',
  DONE: 'Dubbed video ready',
  FAILED: 'Failed',
};

export type Platform = 'youtube' | 'bilibili' | 'facebook' | 'tiktok';

export interface DownloadItem {
  id: string; url: string; platform: Platform; title: string;
  status: 'WAITING' | 'DOWNLOADING' | 'DONE' | 'FAILED';
  progress: number; filePath: string | null; thumbPath: string | null; error: string | null;
}
