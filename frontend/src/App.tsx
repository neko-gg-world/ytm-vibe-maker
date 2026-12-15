import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AudioWaveform,
  Library,
  Play,
  PlayCircle,
  Settings,
  Sparkles,
} from 'lucide-react';
import { api } from './api';
import { CustomPlaylistControls } from './components/CustomPlaylistControls';
import { HistoryPanel } from './components/HistoryPanel';
import { PlaylistPreview } from './components/PlaylistPreview';
import { SetupBanner } from './components/SetupBanner';
import { VibeControls } from './components/VibeControls';
import type {
  CustomPlaylistPayload,
  GeminiTestResponse,
  GeneratePreviewResponse,
  HealthStatus,
  HistorySummary,
  PrivacyStatus,
  PushPlaylistResponse,
  SavedPlaylistSummary,
} from './types';

type NavTab = 'listen' | 'create' | 'library' | 'settings';

const EDITORIAL_PICKS = [
  {
    eyebrow: 'MADE FOR YOU',
    title: 'Midnight Synthwave',
    subtitle: 'Analog pulse · 108 BPM',
    mood: 'midnight synthwave drive',
    bg: 'from-[#2D1B4E] to-[#170D29]',
  },
  {
    eyebrow: 'DEEP FOCUS',
    title: 'Late-Night Coding',
    subtitle: 'Ambient & downtempo flow',
    mood: 'late-night coding',
    bg: 'from-[#102A43] to-[#081523]',
  },
  {
    eyebrow: 'GOLDEN HOUR',
    title: 'Sunset Indie Drive',
    subtitle: 'Dream-pop & warm guitars',
    mood: 'chill sunset indie drive',
    bg: 'from-[#4A192C] to-[#240B15]',
  },
];

export function App() {
  const [activeNav, setActiveNav] = useState<NavTab>('listen');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [apiAuthToken, setApiAuthToken] = useState('');
  const [geminiTest, setGeminiTest] = useState<GeminiTestResponse | null>(null);
  const [testingGemini, setTestingGemini] = useState(false);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [history, setHistory] = useState<HistorySummary | null>(null);
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistSummary[]>([]);
  const [seedTrack, setSeedTrack] = useState('');
  const [moodPrompt, setMoodPrompt] = useState('');
  const [preview, setPreview] = useState<GeneratePreviewResponse | null>(null);
  const [pushResult, setPushResult] = useState<PushPlaylistResponse | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [healthData, historyData, playlistsData] = await Promise.all([
          api.getHealth(),
          api.get7dHistory(),
          api.getPlaylists(),
        ]);
        setHealth(healthData);
        setHistory(historyData);
        setSavedPlaylists(playlistsData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to connect to VibeSync backend.');
      }
    })();
  }, []);

  const handleSync = async () => {
    setError(null);
    setSyncing(true);
    try {
      const res = await api.syncHistory(apiAuthToken);
      setHistory(res.summary);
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
      const res = await api.generatePreview(seed, mood, geminiApiKey, apiAuthToken);
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Playlist generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateCustom = async (payload: CustomPlaylistPayload) => {
    setError(null);
    setPushResult(null);
    setGenerating(true);
    try {
      const res = await api.generateCustomPlaylist(payload, geminiApiKey, apiAuthToken);
      setPreview(res);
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

  const handleSwapTrack = async (oldVideoId: string, replacementQuery: string) => {
    setError(null);
    try {
      const match = await api.searchTrack(replacementQuery, apiAuthToken);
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
      const res = await api.pushPlaylist(
        {
          playlist_title: preview.playlist_title,
          vibe_analysis: preview.vibe_analysis,
          seed_track: preview.seed_track,
          mood_prompt: preview.mood_prompt,
          tracks: preview.tracks,
          privacy_status: privacy,
        },
        apiAuthToken,
      );
      setPushResult(res);
      const updated = await api.getPlaylists(apiAuthToken);
      setSavedPlaylists(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save playlist to YouTube Music.');
    } finally {
      setPushing(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiTest(null);
    try {
      const [res, nextHealth] = await Promise.all([
        api.testGemini(geminiApiKey, apiAuthToken),
        api.getHealth(geminiApiKey, apiAuthToken),
      ]);
      setGeminiTest(res);
      setHealth(nextHealth);
    } catch (err) {
      setGeminiTest({
        connected: false,
        model: 'gemini-3.5-flash-lite',
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const navItems: { key: NavTab; label: string; icon: typeof PlayCircle }[] = [
    { key: 'listen', label: 'Listen Now', icon: PlayCircle },
    { key: 'create', label: 'Create Custom AI', icon: Sparkles },
    { key: 'library', label: 'Library & History', icon: Library },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-black text-white lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-white/10 bg-[#1C1C1E]/95 p-4 lg:w-64 lg:border-r lg:border-b-0">
        <div>
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FA243C] shadow-lg shadow-[#FA243C]/25">
              <AudioWaveform className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">VibeSync</h1>
              <p className="text-[11px] text-[#8E8E93]">Apple Music Edition</p>
            </div>
          </div>

          <nav className="mt-5 flex gap-1 overflow-x-auto lg:flex-col">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveNav(item.key)}
                  className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#2C2C2E] text-[#FA243C]'
                      : 'text-[#8E8E93] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {health && (
          <div className="mt-4 hidden rounded-xl border border-white/10 bg-black/40 p-3 text-xs lg:block">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  health.gemini_configured ? 'bg-[#30D158]' : 'bg-[#FF9F0A]'
                }`}
              />
              <span className="font-semibold text-white">
                {health.gemini_configured ? 'Gemini Connected' : 'Demo Mode'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#8E8E93]">
              {health.ytm_configured ? 'YT Music Authenticated' : 'YT Music in Demo Mode'}
            </p>
          </div>
        )}
      </aside>

      <main className="flex-1 space-y-6 p-5 lg:p-8">
        <SetupBanner health={health} />

        {error && (
          <div className="flex items-center gap-2.5 rounded-xl bg-[#FA243C]/15 px-4 py-3 text-xs text-white">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FA243C]" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-5">
            {activeNav === 'listen' && (
              <>
                <section>
                  <h2 className="mb-3 text-xl font-bold text-white">Top Picks for You</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {EDITORIAL_PICKS.map((pick) => (
                      <button
                        key={pick.title}
                        type="button"
                        disabled={generating}
                        onClick={() => {
                          setMoodPrompt(pick.mood);
                          void runVibeGenerate(seedTrack, pick.mood);
                        }}
                        className={`flex cursor-pointer flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-br ${pick.bg} p-4 text-left transition hover:brightness-110 disabled:opacity-50`}
                      >
                        <div>
                          <p className="text-[10px] font-bold tracking-wider text-white/70">
                            {pick.eyebrow}
                          </p>
                          <p className="mt-1 text-sm font-bold text-white">{pick.title}</p>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-white/75">{pick.subtitle}</span>
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20">
                            <Play className="h-3 w-3 fill-white text-white" />
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <VibeControls
                  seedTrack={seedTrack}
                  moodPrompt={moodPrompt}
                  generating={generating}
                  onSeedChange={setSeedTrack}
                  onMoodChange={setMoodPrompt}
                  onGenerate={() => void runVibeGenerate(seedTrack, moodPrompt)}
                />
              </>
            )}

            {activeNav === 'create' && (
              <CustomPlaylistControls
                generating={generating}
                onGenerateCustom={(p) => void handleGenerateCustom(p)}
              />
            )}

            {activeNav === 'library' && (
              <HistoryPanel
                history={history}
                savedPlaylists={savedPlaylists}
                syncing={syncing}
                onSync={() => void handleSync()}
                onSelectSeed={(seed) => {
                  setSeedTrack(seed);
                  setActiveNav('listen');
                }}
              />
            )}

            {activeNav === 'settings' && (
              <section className="space-y-4 rounded-2xl border border-white/10 bg-[#1C1C1E] p-5">
                <div>
                  <h2 className="text-base font-bold text-white">Gemini &amp; Backend Connection</h2>
                  <p className="mt-1 text-xs text-[#8E8E93]">
                    Enter a Gemini API key (and Backend Auth Token if <code className="text-white">API_AUTH_TOKEN</code>{' '}
                    is enabled on your server).
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                    Gemini API Key
                  </label>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder="AIza..."
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#2C2C2E] px-3.5 py-2.5 text-sm text-white placeholder-[#636366] outline-none focus:border-[#FA243C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                    Backend Auth Token {health?.auth_required ? '(Required)' : '(Optional)'}
                  </label>
                  <input
                    type="password"
                    value={apiAuthToken}
                    onChange={(e) => setApiAuthToken(e.target.value)}
                    placeholder="API_AUTH_TOKEN from server"
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#2C2C2E] px-3.5 py-2.5 text-sm text-white placeholder-[#636366] outline-none focus:border-[#FA243C]"
                  />
                </div>
                <button
                  type="button"
                  disabled={testingGemini}
                  onClick={() => void handleTestGemini()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FA243C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#FF375F] disabled:opacity-50"
                >
                  <span>{testingGemini ? 'Testing...' : 'Test Gemini Connection'}</span>
                </button>
                {geminiTest && (
                  <p
                    className={`text-xs font-medium ${
                      geminiTest.connected ? 'text-[#30D158]' : 'text-[#FF9F0A]'
                    }`}
                  >
                    {geminiTest.message}
                  </p>
                )}
              </section>
            )}
          </div>

          <div className="xl:col-span-7">
            <PlaylistPreview
              preview={preview}
              pushResult={pushResult}
              pushing={pushing}
              onTitleChange={(title) =>
                setPreview((prev) => (prev ? { ...prev, playlist_title: title } : null))
              }
              onRemoveTrack={handleRemoveTrack}
              onSwapTrack={handleSwapTrack}
              onPushPlaylist={(privacy) => void handlePushPlaylist(privacy)}
              onShuffleTracks={handleShuffleTracks}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
