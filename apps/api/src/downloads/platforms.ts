export type Platform = 'youtube' | 'bilibili' | 'facebook' | 'tiktok';

const HOSTS: Record<Platform, string[]> = {
  youtube: ['youtube.com', 'youtu.be'],
  bilibili: ['bilibili.com', 'bilibili.tv', 'b23.tv'],
  facebook: ['facebook.com', 'fb.watch', 'fb.com'],
  tiktok: ['tiktok.com'],
};

/** Which site a link belongs to, or null when it is not one of the supported ones. */
export function platformOf(url: string): Platform | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return (Object.keys(HOSTS) as Platform[]).find((p) => HOSTS[p].some((h) => host === h || host.endsWith(`.${h}`))) ?? null;
}
