import { Platform, StyleSheet } from 'react-native';

import { googleCast } from './google-cast';

/**
 * Android only: the Cast framework discovers devices while a Cast button is on
 * screen and offers no API to start it, so the cast sheet mounts an invisible one
 * while it lists TVs. Nothing on iOS (useChromecastDevices starts discovery there)
 * or without the native module.
 */
export function ChromecastDiscoveryAnchor() {
  const CastButton = Platform.OS === 'android' ? googleCast()?.CastButton : undefined;
  if (!CastButton) return null;
  return (
    <CastButton
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.anchor}
    />
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0 },
});
