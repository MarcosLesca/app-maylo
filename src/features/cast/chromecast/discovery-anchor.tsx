import { Component, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { googleCast } from './google-cast';

/**
 * Keeps a failing Cast button from taking the whole cast screen down: a render
 * error in the native button (react-native-google-cast 5.0.0-beta.0 rejects a
 * missing tintColor on Android) only turns discovery off.
 */
class AnchorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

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
    <AnchorBoundary>
      <CastButton
        // Required: without a color the library sends null and the native button throws.
        tintColor="transparent"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.anchor}
      />
    </AnchorBoundary>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0 },
});
