import { chromecastSupported } from './chromecast/google-cast';
import { dlnaSupported } from './dlna-client';

export { chromecastSupported, dlnaSupported };

/**
 * Whether the app can send videos to a TV at all: DLNA / TV browser receiver
 * (Android TvCast module) or Chromecast (react-native-google-cast). False on
 * Expo Go and on old APKs reached by an OTA update, so the cast UI stays hidden.
 */
export const castSupported = dlnaSupported || chromecastSupported;
