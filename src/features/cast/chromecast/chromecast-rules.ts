/**
 * Chromecast rules for phase 1 (S3): which videos go straight to Google's Default
 * Media Receiver, with which content type, and how its media status reads as a
 * remote poll. Pure, no imports, so it is tested in Node.
 */

/** Shown in the sheet instead of casting a video that needs the phone's proxy. */
export const CHROMECAST_PROXY_MESSAGE =
  'Este video necesita pasar por el teléfono y eso todavía no anda con Chromecast. Probá con otra tele o con otro video.';

/** Shown when the Chromecast cannot open a video (no "Duplicar la pantalla": it does not exist on iPhone). */
export const CHROMECAST_LOAD_MESSAGE = 'El Chromecast no pudo abrir este video. Probá con otro video o con otra tele.';

const YOUTUBE_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'googlevideo.com'];

function isYoutubeUrl(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return YOUTUBE_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/**
 * Why a candidate cannot be cast to a Chromecast yet, or null when it can. The
 * receiver fetches the URL itself, without the page's cookies, and YouTube streams
 * only play through the phone (S6: no Chromecast proxy in phase 1).
 */
export function chromecastBlocker(candidate: { url: string; cookie: string }): string | null {
  if (isYoutubeUrl(candidate.url) || candidate.cookie) return CHROMECAST_PROXY_MESSAGE;
  return null;
}

/** MIME type for the Default Media Receiver; MP4 when the URL does not say. */
export function chromecastContentType(url: string): string {
  const lower = url.toLowerCase();
  const path = lower.split(/[?#]/)[0];
  if (path.endsWith('.m3u8') || lower.includes('.m3u8')) return 'application/x-mpegURL';
  if (path.endsWith('.mpd')) return 'application/dash+xml';
  if (path.endsWith('.webm')) return 'video/webm';
  return 'video/mp4';
}

/** The fields of the library's MediaStatus these rules read. */
export type ChromecastStatus = {
  playerState?: string;
  idleReason?: string;
  streamPosition: number;
  playbackRate: number;
  volume: number;
  isMuted: boolean;
  mediaInfo?: { streamDuration?: number };
};

export type ChromecastPlayback = {
  position: number | null;
  duration: number | null;
  paused?: boolean;
  volume?: number;
  muted?: boolean;
  ended: boolean;
  failed?: boolean;
};

/**
 * One remote poll from the last media status. The status position is the one at
 * its last update, so while playing it advances by `elapsedMs` (time since that
 * status arrived). IDLE + FINISHED is the end of the video, IDLE + ERROR a failure;
 * any other IDLE (stopped, replaced) reports no position.
 */
export function chromecastPlayback(status: ChromecastStatus | null, elapsedMs: number): ChromecastPlayback {
  if (!status) return { position: null, duration: null, ended: false };
  const rawDuration = status.mediaInfo?.streamDuration;
  const duration = rawDuration != null && Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : null;
  const state = status.playerState;
  const idle = state === 'idle';
  const ended = idle && status.idleReason === 'finished';
  const failed = idle && status.idleReason === 'error';
  let position: number | null = status.streamPosition;
  if (state === 'playing') position += (Math.max(0, elapsedMs) / 1000) * (status.playbackRate || 1);
  if (idle && !ended) position = null;
  if (position != null) {
    position = Math.max(0, position);
    if (duration != null) position = Math.min(duration, position);
  }
  return {
    position,
    duration,
    paused: state === 'paused',
    volume: Math.round(status.volume * 100),
    muted: status.isMuted,
    ended,
    failed,
  };
}

/** Cast devices that can show video; a device that reports no capabilities is kept. */
export function isVideoDevice(capabilities: readonly string[]): boolean {
  return capabilities.length === 0 || capabilities.includes('VideoOut');
}
