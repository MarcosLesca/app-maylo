import { Platform, TurboModuleRegistry } from 'react-native';
import type * as GoogleCastApi from 'react-native-google-cast';

export type GoogleCast = typeof GoogleCastApi;

/**
 * True when this build has the Google Cast native module. Expo Go and APKs built
 * before it (an OTA update can reach them) have neither Nitro nor the Cast
 * transport, and importing the library there throws, so it is only required
 * after this check (same idea as `requireOptionalNativeModule` for TvCast).
 */
function hasNativeCast(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    if (TurboModuleRegistry.get('NitroModules') == null) return false;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nitro = require('react-native-nitro-modules') as typeof import('react-native-nitro-modules');
    return nitro.NitroModules.hasHybridObject('CastTransport');
  } catch {
    return false;
  }
}

/** False on Expo Go and on builds that predate react-native-google-cast. */
export const chromecastSupported = hasNativeCast();

let loaded: GoogleCast | null | undefined;

/** The library, loaded on first use; null when the native module is missing or fails to start. */
export function googleCast(): GoogleCast | null {
  if (!chromecastSupported) return null;
  if (loaded === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require('react-native-google-cast') as GoogleCast;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}
