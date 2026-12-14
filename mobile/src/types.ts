export interface HealthStatus {
  status: string;
  demo_mode: boolean;
  ytm_configured: boolean;
  gemini_configured: boolean;
  ytm_auth_path: string;
  auth_required?: boolean;
}

export interface TrackSummary {
  video_id: string;
  title: string;
  artist: string;
  album: string;
  thumbnail_url: string;
  play_count: number;
  last_played_at: string;
}

export interface ArtistSummary {
  artist: string;
  play_count: number;
}

export interface HistorySummary {
  total_plays: number;
  unique_tracks: number;
  window_start: string;
  window_end: string;
  top_artists: ArtistSummary[];
  tracks: TrackSummary[];
}

export interface SyncHistoryResponse {
  fetched_count: number;
  inserted_count: number;
  demo_mode: boolean;
  summary: HistorySummary;
}

export interface PreviewTrack {
  video_id: string;
  title: string;
  artist: string;
  album: string;
  thumbnail_url: string;
  reason: string;
  resolved: boolean;
}

export interface GeneratePreviewResponse {
  playlist_title: string;
  vibe_analysis: string;
  seed_track: string;
  mood_prompt: string;
  tracks: PreviewTrack[];
  unresolved_count: number;
}

export interface CustomPlaylistPayload {
  vibe_description: string;
  genres: string[];
  artists: string[];
  track_count: number;
  include_history_context: boolean;
}

export interface SearchTrackResult {
  video_id: string;
  title: string;
  artist: string;
  album: string;
  thumbnail_url: string;
  duration: string;
}

export type PrivacyStatus = 'PRIVATE' | 'UNLISTED' | 'PUBLIC';

export interface PushPlaylistResponse {
  playlist_id: string;
  playlist_url: string;
  privacy_status: PrivacyStatus;
  track_count: number;
  demo_mode: boolean;
}

export interface GeminiTestResponse {
  connected: boolean;
  model: string;
  message: string;
}

export interface YtmAuthUpdateResponse {
  saved: boolean;
  ytm_configured: boolean;
  auth_path: string;
}

export interface GeneratedTrackRecord {
  video_id: string;
  title: string;
  artist: string;
  reason: string;
}

export interface SavedPlaylistSummary {
  id: number;
  title: string;
  vibe_analysis: string;
  seed_track: string;
  mood_prompt: string;
  ytm_playlist_id: string;
  ytm_url: string;
  privacy_status: PrivacyStatus | '';
  created_at: string;
  track_count: number;
  tracks: GeneratedTrackRecord[];
}

export interface ActiveTrack {
  video_id: string;
  title: string;
  artist: string;
  album?: string;
  thumbnail_url?: string;
  reason?: string;
}
