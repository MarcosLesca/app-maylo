import {
  getMute,
  getVolume,
  pause,
  play,
  positionInfo,
  seek,
  setMute,
  setVolume,
  stop,
  transportState,
  type Renderer,
} from '../dlna-client';
import { dlnaPlayback } from '../dlna';
import {
  chromecastMediaStatus,
  chromecastPause,
  chromecastPlay,
  chromecastSeek,
  chromecastSetMute,
  chromecastSetVolume,
  chromecastStop,
} from '../chromecast/chromecast-client';
import { chromecastPlayback } from '../chromecast/chromecast-rules';
import { readState, sendCommand } from '../receiver/receiver-client';
import { receiverFlags, receiverLabel, type ReceiverErrorDetail } from '../receiver/receiver-state';

/**
 * Where a video can play: a DLNA TV found on the Wi-Fi, the TV's own browser
 * with the receiver page open (S5), or a Chromecast / Google TV (Default Media
 * Receiver, ios-chromecast S2). All share the sheet and the remote.
 */
export type CastTarget =
  | { kind: 'dlna'; id: string; name: string; renderer: Renderer }
  | { kind: 'receiver'; id: string; name: string; address: string }
  | { kind: 'chromecast'; id: string; name: string; deviceId: string };

export const dlnaTarget = (renderer: Renderer): CastTarget => ({
  kind: 'dlna',
  id: renderer.controlUrl,
  name: renderer.name,
  renderer,
});

export const chromecastTarget = (device: { deviceId: string; friendlyName: string }): CastTarget => ({
  kind: 'chromecast',
  id: `chromecast:${device.deviceId}`,
  name: device.friendlyName || 'Chromecast',
  deviceId: device.deviceId,
});

export const receiverTarget = (address: string): CastTarget => ({
  kind: 'receiver',
  id: 'tv-browser-receiver',
  name: receiverLabel(address),
  address,
});

/** One poll of the remote. Fields left undefined are not reported by that kind of TV. */
export type Playback = {
  position: number | null;
  duration: number | null;
  paused?: boolean;
  volume?: number | null;
  muted?: boolean;
  /** The TV could not play the video. */
  failed?: boolean;
  /**
   * The video played to its end (D1). Receiver: page status `ended`. DLNA: STOPPED or
   * NO_MEDIA_PRESENT after having played, or within 2 s of the end.
   */
  ended: boolean;
  /** Receiver only: the title it shows and who sent it (S8), so a phone that did not cast sees them too. */
  title?: string;
  from?: string;
  /** Receiver only: the TV's last hls.js error (S6), shown with the failure text. */
  errorDetail?: ReceiverErrorDetail;
};

/** The remote's view of a target: every call rejects when the TV fails. */
export type TargetControl = {
  hasVolume: boolean;
  /** Keep polling while paused (the receiver is local and cheap; DLNA TVs are not). */
  pollWhilePaused: boolean;
  /**
   * After a command, polls taken within this window may still show the old play
   * state (the TV page runs commands on its next long-poll answer).
   */
  settleMs: number;
  poll(): Promise<Playback>;
  /** DLNA only: volume and mute read once; the receiver and Chromecast report them on every poll. */
  readVolume?: () => Promise<{ volume: number | null; muted: boolean | null }>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seek(seconds: number): Promise<void>;
  setVolume(level: number): Promise<void>;
  setMute(muted: boolean): Promise<void>;
};

/** Each control remembers whether its video already played, so a later STOPPED means it ended. */
function dlnaControl(renderer: Renderer): TargetControl {
  let played = false;
  return {
    hasVolume: renderer.renderingControlUrl != null,
    pollWhilePaused: false,
    settleMs: 0,
    poll: async () => {
      const [info, state] = await Promise.all([
        positionInfo(renderer),
        transportState(renderer).catch(() => 'DESCONOCIDO'),
      ]);
      const result = dlnaPlayback({ state, position: info.position, duration: info.duration, played });
      played = result.played;
      return { ...info, ended: result.ended, ...(result.paused != null ? { paused: result.paused } : {}) };
    },
    readVolume: async () => {
      const [volume, muted] = await Promise.all([
        getVolume(renderer).catch(() => null),
        getMute(renderer).catch(() => null),
      ]);
      return { volume, muted };
    },
    play: () => play(renderer),
    pause: () => pause(renderer),
    stop: () => stop(renderer),
    seek: (seconds) => seek(renderer, seconds),
    setVolume: (level) => setVolume(renderer, level),
    setMute: (muted) => setMute(renderer, muted),
  };
}

const receiverControl: TargetControl = {
  hasVolume: true,
  pollWhilePaused: true,
  settleMs: 2000,
  poll: async () => {
    const report = await readState();
    // Same wording as a DLNA timeout, so the remote shows its usual "no contesta" text.
    if (!report.connected) throw new Error('la TV no respondió');
    const playback = report.playback;
    if (!playback) return { position: null, duration: null, ended: false };
    return {
      position: playback.position,
      duration: playback.duration,
      ...receiverFlags(playback.status),
      volume: playback.volume,
      muted: playback.muted,
      title: playback.title,
      from: playback.from,
      ...(playback.detail ? { errorDetail: playback.detail } : {}),
    };
  },
  play: () => sendCommand({ type: 'play' }),
  pause: () => sendCommand({ type: 'pause' }),
  stop: () => sendCommand({ type: 'stop' }),
  seek: (seconds) => sendCommand({ type: 'seek', seconds }),
  setVolume: (level) => sendCommand({ type: 'volume', level }),
  setMute: (muted) => sendCommand({ type: 'mute', muted }),
};

/**
 * Polls read the session's last media status (local, cheap); the position advances
 * from the moment that status arrived, since the library only updates it on changes.
 */
function chromecastControl(deviceId: string): TargetControl {
  let seen: unknown = undefined;
  let seenAt = 0;
  return {
    hasVolume: true,
    pollWhilePaused: true,
    // A load or command answers before the next status arrives (and it may still be the previous video's).
    settleMs: 2000,
    poll: async () => {
      const status = chromecastMediaStatus(deviceId);
      const now = Date.now();
      if (status !== seen) {
        seen = status;
        seenAt = now;
      }
      return chromecastPlayback(status, now - seenAt);
    },
    play: () => chromecastPlay(deviceId),
    pause: () => chromecastPause(deviceId),
    stop: () => chromecastStop(deviceId),
    seek: (seconds) => chromecastSeek(deviceId, seconds),
    setVolume: (level) => chromecastSetVolume(deviceId, level),
    setMute: (muted) => chromecastSetMute(deviceId, muted),
  };
}

export function controlFor(target: CastTarget): TargetControl {
  switch (target.kind) {
    case 'dlna':
      return dlnaControl(target.renderer);
    case 'chromecast':
      return chromecastControl(target.deviceId);
    default:
      return receiverControl;
  }
}
