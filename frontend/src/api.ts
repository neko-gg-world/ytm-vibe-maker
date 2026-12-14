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
} from './types';

async function requestJson<T>(
  url: string,
  options?: RequestInit,
  geminiApiKey?: string,
  apiAuthToken?: string,
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (geminiApiKey && geminiApiKey.trim()) {
    headers['X-Gemini-Api-Key'] = geminiApiKey.trim();
  }
  if (apiAuthToken && apiAuthToken.trim()) {
    headers['Authorization'] = `Bearer ${apiAuthToken.trim()}`;
  }

  const response = await fetch(url, {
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
      // Ignore JSON parse errors on error responses
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export const api = {
  getHealth: (geminiApiKey?: string, apiAuthToken?: string) =>
    requestJson<HealthStatus>('/api/health', undefined, geminiApiKey, apiAuthToken),

  testGemini: (geminiApiKey?: string, apiAuthToken?: string) =>
    requestJson<GeminiTestResponse>(
      '/api/gemini/test',
      { method: 'POST' },
      geminiApiKey,
      apiAuthToken,
    ),

  getPlaylists: (apiAuthToken?: string) =>
    requestJson<SavedPlaylistSummary[]>('/api/playlists', undefined, undefined, apiAuthToken),

  syncHistory: (apiAuthToken?: string) =>
    requestJson<SyncHistoryResponse>(
      '/api/sync-history',
      { method: 'POST' },
      undefined,
      apiAuthToken,
    ),

  get7dHistory: (apiAuthToken?: string) =>
    requestJson<HistorySummary>('/api/history/7d', undefined, undefined, apiAuthToken),

  generatePreview: (
    seedTrack: string,
    moodPrompt: string,
    geminiApiKey?: string,
    apiAuthToken?: string,
  ) =>
    requestJson<GeneratePreviewResponse>(
      '/api/generate-preview',
      {
        method: 'POST',
        body: JSON.stringify({
          seed_track: seedTrack,
          mood_prompt: moodPrompt,
        }),
      },
      geminiApiKey,
      apiAuthToken,
    ),

  generateCustomPlaylist: (
    payload: CustomPlaylistPayload,
    geminiApiKey?: string,
    apiAuthToken?: string,
  ) =>
    requestJson<GeneratePreviewResponse>(
      '/api/custom-playlist',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      geminiApiKey,
      apiAuthToken,
    ),

  searchTrack: (query: string, apiAuthToken?: string) =>
    requestJson<SearchTrackResult>(
      '/api/search-track',
      {
        method: 'POST',
        body: JSON.stringify({ query }),
      },
      undefined,
      apiAuthToken,
    ),

  pushPlaylist: (
    payload: {
      playlist_title: string;
      vibe_analysis: string;
      seed_track: string;
      mood_prompt: string;
      tracks: PreviewTrack[];
      privacy_status: PrivacyStatus;
    },
    apiAuthToken?: string,
  ) =>
    requestJson<PushPlaylistResponse>(
      '/api/push-playlist',
      {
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
      },
      undefined,
      apiAuthToken,
    ),
};
