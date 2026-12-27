import { Image } from 'expo-image';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SITE = 'https://lymdesarrolloweb.com.ar/';

/** "Desarrollado por LyM Desarrollo Web" with its logo, linking to the developer's site. */
export function DeveloperCredit() {
  const theme = useTheme();
  return (
    <View style={styles.credit}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Desarrollado por LyM Desarrollo Web"
        accessibilityHint="Abre lymdesarrolloweb.com.ar"
        onPress={() => Linking.openURL(SITE).catch(() => {})}
        hitSlop={8}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
        <Text style={[styles.text, { color: theme.textSecondary }]}>Desarrollado por</Text>
        <Image source={require('@/assets/images/lym-logo.png')} style={styles.logo} contentFit="contain" />
        <Text style={[styles.text, styles.name, { color: theme.text }]}>LyM Desarrollo Web</Text>
      </Pressable>
      <Text style={[styles.small, { color: theme.textSecondary }]}>
        © {new Date().getFullYear()} LyM Desarrollo Web. Todos los derechos reservados.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  credit: { alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 32 },
  text: { fontSize: 13 },
  name: { fontWeight: '600' },
  logo: { width: 20, height: 20, borderRadius: 10 },
  small: { fontSize: 12, textAlign: 'center' },
});
