import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/providers/language-provider';

const DEFAULT_EXPLORER_URL = 'https://nexusarchitect.online';

/**
 * Explorer origin the WebView stays inside. Overridable for local/preview
 * testing via `EXPO_PUBLIC_EXPLORER_URL`; the production default is the live
 * Nexus Architect explorer. Metro only inlines static `process.env.X` reads.
 */
function resolveExplorerUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_EXPLORER_URL;
  const candidate =
    fromEnv !== undefined && fromEnv.trim().length > 0 ? fromEnv.trim() : DEFAULT_EXPLORER_URL;
  return candidate.replace(/\/+$/, '');
}

const EXPLORER_URL = resolveExplorerUrl();

export default function ExplorerScreen() {
  const { t, lang } = useTranslation();
  const theme = useTheme();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const webViewRef = useRef<any>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [loading, setLoading] = useState(true);

  const explorerUrl = `${EXPLORER_URL}/${lang}`;

  const isAllowedUrl = (url: string): boolean =>
    url === 'about:blank' || url === EXPLORER_URL || url.startsWith(`${EXPLORER_URL}/`);

  const onShouldStartLoadWithRequest = (request: { url: string }): boolean => {
    if (isAllowedUrl(request.url)) {
      return true;
    }
    // Anything outside the explorer belongs to the system browser, not the
    // in-app WebView (dApps, block explorers, links inside problem texts…).
    void Linking.openURL(request.url).catch(() => undefined);
    return false;
  };

  const onNavigationStateChange = (navState: { canGoBack: boolean; canGoForward: boolean }) => {
    setCanGoBack(navState.canGoBack);
    setCanGoForward(navState.canGoForward);
  };

  const onLoadStart = () => setLoading(true);
  const onLoadEnd = () => setLoading(false);
  const onLoadError = () => setLoading(false);

  const goBack = () => {
    if (webViewRef.current && canGoBack) {
      webViewRef.current.goBack();
    }
  };

  const goForward = () => {
    if (webViewRef.current && canGoForward) {
      webViewRef.current.goForward();
    }
  };

  const reload = () => {
    if (webViewRef.current) {
      webViewRef.current.reload();
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.toolbar, { borderBottomColor: theme.border }]}>
        <ThemedText type="smallBold" style={styles.title}>
          {t('nav.explorer')}
        </ThemedText>
        <View style={styles.toolbarActions}>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.url}
            numberOfLines={1}
          >
            {explorerUrl}
          </ThemedText>
          <View style={styles.buttonGroup}>
            <ThemedText
              type="small"
              onPress={goBack}
              disabled={!canGoBack}
              style={[
                styles.toolbarButton,
                !canGoBack && styles.toolbarButtonDisabled,
              ]}
            >
              {'←'}
            </ThemedText>
            <ThemedText
              type="small"
              onPress={goForward}
              disabled={!canGoForward}
              style={[
                styles.toolbarButton,
                !canGoForward && styles.toolbarButtonDisabled,
              ]}
            >
              {'→'}
            </ThemedText>
            <ThemedText
              type="small"
              onPress={reload}
              style={styles.toolbarButton}
            >
              {'↻'}
            </ThemedText>
          </View>
        </View>
      </View>
      {loading && <View style={[styles.loadingBar, { backgroundColor: theme.accentSolid }]} />}
      <View style={styles.webViewContainer}>
        <WebView
          ref={webViewRef}
          source={{ uri: explorerUrl }}
          style={styles.webView}
          onNavigationStateChange={onNavigationStateChange}
          onLoadStart={onLoadStart}
          onLoadEnd={onLoadEnd}
          onLoadError={onLoadError}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          mixedContentMode="never"
          originWhitelist={['https://*']}
          onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
          scalesPageToFit={true}
          allowsFullscreenVideo={true}
          mediaPlaybackRequiresUserAction={false}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toolbar: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
  },
  title: {
    marginBottom: Spacing.one,
  },
  toolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  url: {
    flex: 1,
    marginRight: Spacing.two,
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  toolbarButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Spacing.one,
    borderWidth: 1,
    textAlign: 'center',
    minWidth: 32,
  },
  toolbarButtonDisabled: {
    opacity: 0.3,
  },
  loadingBar: {
    height: 2,
  },
  webViewContainer: {
    flex: 1,
  },
  webView: {
    flex: 1,
  },
});