import { useState } from 'react';
import { ArrowLeftRight, ListMusic, Search, Shuffle, Trash2 } from 'lucide-react';
import type {
  GeneratePreviewResponse,
  PreviewTrack,
  PrivacyStatus,
  PushPlaylistResponse,
} from '../types';
import { SaveShareBar } from './SaveShareBar';

interface PlaylistPreviewProps {
  preview: GeneratePreviewResponse | null;
  pushResult: PushPlaylistResponse | null;
  pushing: boolean;
  onTitleChange: (title: string) => void;
  onRemoveTrack: (videoId: string) => void;
  onSwapTrack: (oldVideoId: string, replacementQuery: string) => Promise<void>;
  onPushPlaylist: (privacy: PrivacyStatus) => void;
  onShuffleTracks: () => void;
}

function CollageArtwork({ tracks }: { tracks: PreviewTrack[] }) {
  const thumbs = tracks
    .map((t) => t.thumbnail_url)
    .filter(Boolean)
    .slice(0, 4);

  if (thumbs.length === 0) {
    return (
      <div className="flex h-40 w-40 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#1C1C1E] text-[#FA243C] shadow-2xl">
        <ListMusic className="h-12 w-12" />
      </div>
    );
  }

  if (thumbs.length < 4) {
    return (
      <img
        src={thumbs[0]}
        alt="Playlist artwork"
        className="h-40 w-40 shrink-0 rounded-xl object-cover shadow-2xl"
      />
    );
  }

  return (
    <div className="grid h-40 w-40 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-xl bg-[#1C1C1E] shadow-2xl">
      {thumbs.map((url, idx) => (
        <img key={idx} src={url} alt="" className="h-full w-full object-cover" />
      ))}
    </div>
  );
}

export function PlaylistPreview({
  preview,
  pushResult,
  pushing,
  onTitleChange,
  onRemoveTrack,
  onSwapTrack,
  onPushPlaylist,
  onShuffleTracks,
}: PlaylistPreviewProps) {
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [swapQuery, setSwapQuery] = useState('');
  const [swapLoading, setSwapLoading] = useState(false);

  const handleSwapSubmit = async (oldVideoId: string) => {
    if (!swapQuery.trim()) return;
    setSwapLoading(true);
    try {
      await onSwapTrack(oldVideoId, swapQuery.trim());
      setSwappingId(null);
      setSwapQuery('');
    } finally {
      setSwapLoading(false);
    }
  };

  if (!preview) {
    return (
      <section className="flex min-h-[460px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#1C1C1E] p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2C2C2E] text-[#FA243C]">
          <ListMusic className="h-8 w-8" />
        </div>
        <h3 className="mt-4 text-lg font-bold text-white">Your AI Vibe Playlist Appears Here</h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#8E8E93]">
          Pick an editorial mood card, blend your 7-day YouTube Music history, or craft a custom
          prompt with your favorite artists to preview Gemini&apos;s curated tracklist.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#1C1C1E] p-6">
      <div className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <CollageArtwork tracks={preview.tracks} />

        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FA243C]">
            VibeSync AI · Gemini 3.5 Flash Lite · {preview.tracks.length} Songs
          </p>
          <input
            id="playlist-title"
            type="text"
            value={preview.playlist_title}
            onChange={(e) => onTitleChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-2xl font-bold text-white outline-none transition hover:border-white/10 focus:border-[#FA243C] focus:bg-black"
          />
          <p className="mt-2 text-xs leading-relaxed text-[#8E8E93]">{preview.vibe_analysis}</p>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onShuffleTracks}
              disabled={preview.tracks.length < 2}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2C2C2E] px-4 py-2.5 text-xs font-bold text-[#FA243C] transition hover:bg-[#3A3A3C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Shuffle className="h-4 w-4" />
              <span>Shuffle</span>
            </button>
          </div>
        </div>
      </div>

      <SaveShareBar
        trackCount={preview.tracks.length}
        pushing={pushing}
        pushResult={pushResult}
        onSave={onPushPlaylist}
      />

      <div className="mt-4 divide-y divide-white/10 rounded-xl bg-black/40">
        {preview.tracks.map((track: PreviewTrack, idx: number) => (
          <div key={track.video_id} className="p-3 transition hover:bg-white/[0.03]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="w-5 shrink-0 text-center text-xs font-medium text-[#636366]">
                  {idx + 1}
                </span>
                {track.thumbnail_url ? (
                  <img
                    src={track.thumbnail_url}
                    alt={track.title}
                    className="h-11 w-11 shrink-0 rounded-md bg-[#2C2C2E] object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[#2C2C2E] text-[#8E8E93]">
                    <ListMusic className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{track.title}</p>
                  <p className="truncate text-xs text-[#8E8E93]">
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ''}
                  </p>
                  {track.reason && (
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-[#636366]">{track.reason}</p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (swappingId === track.video_id) {
                      setSwappingId(null);
                    } else {
                      setSwappingId(track.video_id);
                      setSwapQuery('');
                    }
                  }}
                  className="cursor-pointer rounded-lg p-2 text-[#8E8E93] transition hover:bg-[#2C2C2E] hover:text-white"
                  title="Swap track"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveTrack(track.video_id)}
                  className="cursor-pointer rounded-lg p-2 text-[#8E8E93] transition hover:bg-[#2C2C2E] hover:text-[#FF453A]"
                  title="Remove track"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {swappingId === track.video_id && (
              <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#636366]" />
                  <input
                    type="text"
                    value={swapQuery}
                    onChange={(e) => setSwapQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSwapSubmit(track.video_id);
                    }}
                    placeholder="Search replacement song (e.g. Starboy - The Weeknd)"
                    className="w-full rounded-lg border border-white/10 bg-[#1C1C1E] py-1.5 pl-8 pr-3 text-xs text-white placeholder-[#636366] outline-none focus:border-[#FA243C]"
                  />
                </div>
                <button
                  type="button"
                  disabled={swapLoading || !swapQuery.trim()}
                  onClick={() => void handleSwapSubmit(track.video_id)}
                  className="cursor-pointer rounded-lg bg-[#FA243C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#FF375F] disabled:opacity-50"
                >
                  {swapLoading ? 'Searching...' : 'Replace'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
