import type {
  CustomPlaylistPayload,
  GeminiTestResponse,
  GeneratePreviewResponse,
  HealthStatus,
  HistorySummary,
  PreviewTrack,
  PrivacyStatus,
  PushPlaylistResponse,
  SavedPlaylistSummary,
  SearchTrackResult,
  SyncHistoryResponse,
  YtmAuthUpdateResponse,
} from './types';

export interface ApiConfig {
  backendUrl: string;
  geminiApiKey: string;
  apiAuthToken: string;
}

async function requestJson<T>(
  config: ApiConfig,
  path: string,
  options?: RequestInit,
): Promise<T> {
  const base = config.backendUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.geminiApiKey.trim()) {
    headers['X-Gemini-Api-Key'] = config.geminiApiKey.trim();
  }
  if (config.apiAuthToken.trim()) {
    headers.Authorization = `Bearer ${config.apiAuthToken.trim()}`;
  }

  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      ...headers,
      ...(options?.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // Ignore parse failures on non-JSON error responses
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export const mobileApi = {
  getHealth: (cfg: ApiConfig) => requestJson<HealthStatus>(cfg, '/api/health'),

  testGemini: (cfg: ApiConfig) =>
    requestJson<GeminiTestResponse>(cfg, '/api/gemini/test', { method: 'POST' }),

  updateYtmAuth: (cfg: ApiConfig, authJson: string) =>
    requestJson<YtmAuthUpdateResponse>(cfg, '/api/ytm/auth', {
      method: 'POST',
      body: JSON.stringify({ auth_json: authJson }),
    }),

  syncHistory: (cfg: ApiConfig) =>
    requestJson<SyncHistoryResponse>(cfg, '/api/sync-history', { method: 'POST' }),

  get7dHistory: (cfg: ApiConfig) => requestJson<HistorySummary>(cfg, '/api/history/7d'),

  getPlaylists: (cfg: ApiConfig) =>
    requestJson<SavedPlaylistSummary[]>(cfg, '/api/playlists'),

  generatePreview: (cfg: ApiConfig, seedTrack: string, moodPrompt: string) =>
    requestJson<GeneratePreviewResponse>(cfg, '/api/generate-preview', {
      method: 'POST',
      body: JSON.stringify({ seed_track: seedTrack, mood_prompt: moodPrompt }),
    }),

  generateCustomPlaylist: (cfg: ApiConfig, payload: CustomPlaylistPayload) =>
    requestJson<GeneratePreviewResponse>(cfg, '/api/custom-playlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  searchTrack: (cfg: ApiConfig, query: string) =>
    requestJson<SearchTrackResult>(cfg, '/api/search-track', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  pushPlaylist: (
    cfg: ApiConfig,
    payload: {
      playlist_title: string;
      vibe_analysis: string;
      seed_track: string;
      mood_prompt: string;
      tracks: PreviewTrack[];
      privacy_status: PrivacyStatus;
    },
  ) =>
    requestJson<PushPlaylistResponse>(cfg, '/api/push-playlist', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        tracks: payload.tracks.map((t) => ({
          video_id: t.video_id,
          title: t.title,
          artist: t.artist,
          reason: t.reason,
        })),
      }),
    }),
};
