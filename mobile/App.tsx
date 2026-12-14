import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { mobileApi, type ApiConfig } from './src/api';
import { MiniPlayer } from './src/components/MiniPlayer';
import { CustomPlaylistScreen } from './src/screens/CustomPlaylistScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { VibeMixScreen } from './src/screens/VibeMixScreen';
import { getDefaultBackendUrl, loadAppConfig, saveAppConfig } from './src/storage';
import { colors } from './src/theme';
import type {
  ActiveTrack,
  CustomPlaylistPayload,
  GeneratePreviewResponse,
  HealthStatus,
  HistorySummary,
  PrivacyStatus,
  PushPlaylistResponse,
  SavedPlaylistSummary,
} from './src/types';

type TabKey = 'listen' | 'create' | 'library' | 'settings';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('listen');
  const [config, setConfig] = useState<ApiConfig>({
    backendUrl: getDefaultBackendUrl(),
    geminiApiKey: '',
    apiAuthToken: '',
  });
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [history, setHistory] = useState<HistorySummary | null>(null);
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistSummary[]>([]);

  const [seedTrack, setSeedTrack] = useState('');
  const [moodPrompt, setMoodPrompt] = useState('');
  const [preview, setPreview] = useState<GeneratePreviewResponse | null>(null);
  const [pushResult, setPushResult] = useState<PushPlaylistResponse | null>(null);
  const [activeTrack, setActiveTrack] = useState<ActiveTrack | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async (cfg: ApiConfig) => {
    try {
      const [healthData, historyData, playlistsData] = await Promise.all([
        mobileApi.getHealth(cfg),
        mobileApi.get7dHistory(cfg),
        mobileApi.getPlaylists(cfg),
      ]);
      setHealth(healthData);
      setHistory(historyData);
      setSavedPlaylists(playlistsData);
      if (historyData.tracks[0]) {
        const first = historyData.tracks[0];
        setActiveTrack((prev) =>
          prev ?? {
            video_id: first.video_id,
            title: first.title,
            artist: first.artist,
            album: first.album,
            thumbnail_url: first.thumbnail_url,
          },
        );
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach VibeSync backend.');
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const loaded = await loadAppConfig();
      setConfig(loaded);
      await refreshStatus(loaded);
    })();
  }, [refreshStatus]);

  const handleSaveConfig = async (
    backendUrl: string,
    geminiApiKey: string,
    apiAuthToken: string,
  ) => {
    const next: ApiConfig = {
      backendUrl: backendUrl.trim().replace(/\/+$/, ''),
      geminiApiKey: geminiApiKey.trim(),
      apiAuthToken: apiAuthToken.trim(),
    };
    await saveAppConfig(next.backendUrl, next.geminiApiKey, next.apiAuthToken);
    setConfig(next);
    await refreshStatus(next);
  };

  const handleUploadYtmAuth = async (authJson: string, override?: ApiConfig) => {
    const activeCfg = override ?? config;
    const res = await mobileApi.updateYtmAuth(activeCfg, authJson);
    await refreshStatus(activeCfg);
    return res;
  };

  const handleSync = async () => {
    setError(null);
    setSyncing(true);
    try {
      const res = await mobileApi.syncHistory(config);
      setHistory(res.summary);
      if (res.summary.tracks[0]) {
        const first = res.summary.tracks[0];
        setActiveTrack({
          video_id: first.video_id,
          title: first.title,
          artist: first.artist,
          album: first.album,
          thumbnail_url: first.thumbnail_url,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'History sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const runVibeGenerate = async (seed: string, mood: string) => {
    setError(null);
    setPushResult(null);
    setGenerating(true);
    try {
      const res = await mobileApi.generatePreview(config, seed, mood);
      setPreview(res);
      if (res.tracks[0]) {
        setActiveTrack(res.tracks[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Playlist generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleQuickVibe = (mood: string) => {
    setMoodPrompt(mood);
    void runVibeGenerate(seedTrack, mood);
  };

  const handleGenerateCustom = async (payload: CustomPlaylistPayload) => {
    setError(null);
    setPushResult(null);
    setGenerating(true);
    try {
      const res = await mobileApi.generateCustomPlaylist(config, payload);
      setPreview(res);
      if (res.tracks[0]) {
        setActiveTrack(res.tracks[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Custom playlist generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleShuffleTracks = () => {
    setPreview((prev) => {
      if (!prev || prev.tracks.length < 2) return prev;
      const copy = [...prev.tracks];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return { ...prev, tracks: copy };
    });
  };

  const handleRemoveTrack = (videoId: string) => {
    setPreview((prev) =>
      prev ? { ...prev, tracks: prev.tracks.filter((t) => t.video_id !== videoId) } : null,
    );
  };

  const handleSwapTrack = async (oldVideoId: string, query: string) => {
    setError(null);
    try {
      const match = await mobileApi.searchTrack(config, query);
      setPreview((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.video_id === oldVideoId
              ? {
                  video_id: match.video_id,
                  title: match.title,
                  artist: match.artist,
                  album: match.album,
                  thumbnail_url: match.thumbnail_url,
                  reason: 'Manually swapped by user',
                  resolved: true,
                }
              : t,
          ),
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find replacement track.');
    }
  };

  const handlePushPlaylist = async (privacy: PrivacyStatus) => {
    if (!preview || preview.tracks.length === 0) return;
    setError(null);
    setPushing(true);
    try {
      const res = await mobileApi.pushPlaylist(config, {
        playlist_title: preview.playlist_title,
        vibe_analysis: preview.vibe_analysis,
        seed_track: preview.seed_track,
        mood_prompt: preview.mood_prompt,
        tracks: preview.tracks,
        privacy_status: privacy,
      });
      setPushResult(res);
      const updatedPlaylists = await mobileApi.getPlaylists(config);
      setSavedPlaylists(updatedPlaylists);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save playlist to YouTube Music.');
    } finally {
      setPushing(false);
    }
  };

  const stepActiveTrack = (delta: number) => {
    const queue: ActiveTrack[] =
      preview && preview.tracks.length > 0
        ? preview.tracks
        : (history?.tracks ?? []).map((t) => ({
            video_id: t.video_id,
            title: t.title,
            artist: t.artist,
            album: t.album,
            thumbnail_url: t.thumbnail_url,
          }));
    if (queue.length === 0) return;
    const idx = activeTrack
      ? queue.findIndex((t) => t.video_id === activeTrack.video_id)
      : -1;
    const nextIdx =
      idx === -1 ? 0 : (idx + delta + queue.length) % queue.length;
    setActiveTrack(queue[nextIdx]);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {error && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.body}>
          {activeTab === 'listen' && (
            <VibeMixScreen
              seedTrack={seedTrack}
              moodPrompt={moodPrompt}
              preview={preview}
              pushResult={pushResult}
              generating={generating}
              pushing={pushing}
              geminiLive={Boolean(health?.gemini_configured)}
              onOpenSettings={() => setActiveTab('settings')}
              onSeedChange={setSeedTrack}
              onMoodChange={setMoodPrompt}
              onGenerate={() => void runVibeGenerate(seedTrack, moodPrompt)}
              onQuickVibe={handleQuickVibe}
              onTitleChange={(title) =>
                setPreview((prev) => (prev ? { ...prev, playlist_title: title } : null))
              }
              onRemoveTrack={handleRemoveTrack}
              onSwapTrack={handleSwapTrack}
              onPushPlaylist={(privacy) => void handlePushPlaylist(privacy)}
              onShuffleTracks={handleShuffleTracks}
              onSelectTrack={setActiveTrack}
            />
          )}

          {activeTab === 'create' && (
            <CustomPlaylistScreen
              preview={preview}
              pushResult={pushResult}
              generating={generating}
              pushing={pushing}
              geminiLive={Boolean(health?.gemini_configured)}
              onOpenSettings={() => setActiveTab('settings')}
              onGenerateCustom={(p) => void handleGenerateCustom(p)}
              onTitleChange={(title) =>
                setPreview((prev) => (prev ? { ...prev, playlist_title: title } : null))
              }
              onRemoveTrack={handleRemoveTrack}
              onSwapTrack={handleSwapTrack}
              onPushPlaylist={(privacy) => void handlePushPlaylist(privacy)}
              onShuffleTracks={handleShuffleTracks}
              onSelectTrack={setActiveTrack}
            />
          )}

          {activeTab === 'library' && (
            <HistoryScreen
              history={history}
              savedPlaylists={savedPlaylists}
              syncing={syncing}
              onSync={() => void handleSync()}
              onUseSeed={(seed) => {
                setSeedTrack(seed);
                setActiveTab('listen');
              }}
              onSelectTrack={setActiveTrack}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsScreen
              backendUrl={config.backendUrl}
              geminiApiKey={config.geminiApiKey}
              apiAuthToken={config.apiAuthToken}
              health={health}
              onSaveConfig={handleSaveConfig}
              onTestGemini={(override) => mobileApi.testGemini(override ?? config)}
              onUploadYtmAuth={handleUploadYtmAuth}
            />
          )}
        </View>

        <MiniPlayer
          track={activeTrack}
          onNext={() => stepActiveTrack(1)}
          onPrev={() => stepActiveTrack(-1)}
        />

        <View style={styles.tabBar}>
          <TabButton
            icon="play-circle"
            label="Listen Now"
            active={activeTab === 'listen'}
            onPress={() => setActiveTab('listen')}
          />
          <TabButton
            icon="sparkles"
            label="Create"
            active={activeTab === 'create'}
            onPress={() => setActiveTab('create')}
          />
          <TabButton
            icon="library"
            label="Library"
            active={activeTab === 'library'}
            onPress={() => setActiveTab('library')}
          />
          <TabButton
            icon="settings"
            label="Settings"
            active={activeTab === 'settings'}
            onPress={() => setActiveTab('settings')}
          />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function TabButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.tabBtn} onPress={onPress}>
      <Ionicons
        name={icon}
        size={22}
        color={active ? colors.primary : colors.textMuted}
      />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  errorBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: { color: colors.text, fontSize: 12, flex: 1 },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    backgroundColor: colors.tabBarBg,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  tabLabelActive: { color: colors.primary },
});
