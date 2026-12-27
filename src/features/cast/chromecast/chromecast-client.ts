import { useEffect, useSyncExternalStore } from 'react';
import type { Device, MediaStatus, RemoteMediaClient } from 'react-native-google-cast';

import { chromecastContentType } from './chromecast-rules';
import { googleCast, type GoogleCast } from './google-cast';

/**
 * Chromecast / Google TV through react-native-google-cast (S2): discovery, one
 * session per chosen device on Google's Default Media Receiver (CC1AD845, set by
 * the config plugin) and the media commands of the remote. Every failure is an
 * `Error` whose message reuses the wording castErrorMessage and the remote
 * already translate ("no respondió", "falló").
 */

const NO_DEVICES: readonly Device[] = [];
/** How long starting a session on the TV may take before the sheet gives up. */
const SESSION_TIMEOUT_MS = 20_000;
const NO_ANSWER = 'la TV no respondió';

function api(): GoogleCast {
  const library = googleCast();
  if (!library) throw new Error('Esta versión de la app no puede usar Chromecast.');
  return library;
}

const asError = (cause: unknown, message: string) =>
  cause instanceof Error ? cause : new Error(message);

/** True when Google Cast can work on this phone (Android: Play Services present). */
export function chromecastReady(): boolean {
  try {
    return googleCast()?.CastContext.isSupported() ?? false;
  } catch {
    return false;
  }
}

function subscribeDevices(listener: () => void): () => void {
  const library = googleCast();
  if (!library) return () => undefined;
  const subscription = library.CastContext.getDiscoveryManager().onDevicesUpdated(() => listener());
  return () => subscription.remove();
}

const devicesSnapshot = (): readonly Device[] =>
  googleCast()?.CastContext.getDiscoveryManager().getDevices() ?? NO_DEVICES;

/**
 * The Cast devices on the Wi-Fi. While `active`, discovery runs on iOS (the first
 * start asks for the local-network permission); on Android the framework runs it
 * while a Cast button is on screen (ChromecastDiscoveryAnchor).
 */
export function useChromecastDevices(active: boolean): readonly Device[] {
  const devices = useSyncExternalStore(subscribeDevices, devicesSnapshot);
  useEffect(() => {
    const library = googleCast();
    if (!active || !library) return;
    const discovery = library.CastContext.getDiscoveryManager();
    try {
      discovery.startDiscovery();
    } catch {
      return;
    }
    return () => {
      try {
        discovery.stopDiscovery();
      } catch {
        // Discovery already stopped with the session or the app state.
      }
    };
  }, [active]);
  return devices;
}

/** The media client of the live session on `deviceId`, or null. */
function clientOn(deviceId: string): RemoteMediaClient | null {
  try {
    const session = api().CastContext.getSessionManager().getCurrentCastSession();
    if (!session?.isActive || session.device.deviceId !== deviceId) return null;
    return session.getClient();
  } catch {
    return null;
  }
}

/** Reuses the session on `deviceId` or starts one, waiting until the TV accepted it. */
function connect(deviceId: string): Promise<RemoteMediaClient> {
  const existing = clientOn(deviceId);
  if (existing) return Promise.resolve(existing);
  const manager = api().CastContext.getSessionManager();
  return new Promise((resolve, reject) => {
    let done = false;
    const subscriptions: { remove(): void }[] = [];
    const finish = (failure?: Error) => {
      if (done) return;
      const client = failure ? null : clientOn(deviceId);
      if (!failure && !client) return; // Started, but not (yet) on this device.
      done = true;
      clearTimeout(timer);
      subscriptions.forEach((subscription) => subscription.remove());
      if (client) resolve(client);
      else reject(failure);
    };
    const timer = setTimeout(() => finish(new Error(NO_ANSWER)), SESSION_TIMEOUT_MS);
    subscriptions.push(manager.onSessionStarted(() => finish()));
    subscriptions.push(manager.onSessionStartFailed(() => finish(new Error(NO_ANSWER))));
    manager.startSession(deviceId).then(
      () => finish(),
      () => finish(new Error(NO_ANSWER)),
    );
  });
}

/** Loads the URL on the Default Media Receiver and starts playing it; the TV fetches it itself. */
export async function castToChromecast(
  deviceId: string,
  media: { url: string; title: string; startTime?: number | null },
): Promise<void> {
  const client = await connect(deviceId);
  try {
    await client.loadMedia({
      mediaInfo: {
        contentUrl: media.url,
        contentType: chromecastContentType(media.url),
        metadata: { type: 'generic', title: media.title },
      },
      autoplay: true,
      ...(media.startTime ? { startTime: media.startTime } : {}),
    });
  } catch (cause) {
    const detail = cause && typeof cause === 'object' && 'code' in cause ? `: ${String(cause.code)}` : '';
    throw new Error(`LOAD falló${detail}`);
  }
}

/** The live media client on `deviceId`; rejects like a DLNA timeout when the session is gone. */
function requireClient(deviceId: string): RemoteMediaClient {
  const client = clientOn(deviceId);
  if (!client) throw new Error(NO_ANSWER);
  return client;
}

/** The last media status of the session on `deviceId` (null: nothing loaded); throws without a session. */
export function chromecastMediaStatus(deviceId: string): MediaStatus | null {
  return requireClient(deviceId).getMediaStatus();
}

async function command(deviceId: string, action: (client: RemoteMediaClient) => Promise<void>): Promise<void> {
  const client = requireClient(deviceId);
  try {
    await action(client);
  } catch (cause) {
    throw asError(cause, 'el Chromecast no hizo caso');
  }
}

export const chromecastPlay = (deviceId: string) => command(deviceId, (client) => client.play());
export const chromecastPause = (deviceId: string) => command(deviceId, (client) => client.pause());
export const chromecastSeek = (deviceId: string, seconds: number) =>
  command(deviceId, (client) => client.seek({ position: seconds }));
/** Stream volume, 0-100 like the other TVs. */
export const chromecastSetVolume = (deviceId: string, level: number) =>
  command(deviceId, (client) => client.setStreamVolume(Math.min(100, Math.max(0, level)) / 100));
export const chromecastSetMute = (deviceId: string, muted: boolean) =>
  command(deviceId, (client) => client.setStreamMuted(muted));

/** Stops the video and closes the receiver app on the TV (ends the Cast session). */
export async function chromecastStop(deviceId: string): Promise<void> {
  await clientOn(deviceId)
    ?.stop()
    .catch(() => undefined);
  const session = api().CastContext.getSessionManager().getCurrentCastSession();
  if (!session || session.device.deviceId !== deviceId) return;
  try {
    await api().CastContext.getSessionManager().endCurrentSession(true);
  } catch (cause) {
    throw asError(cause, NO_ANSWER);
  }
}
