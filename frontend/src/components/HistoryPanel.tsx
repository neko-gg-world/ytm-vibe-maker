import { Check, Copy, Disc3, ExternalLink, ListMusic, RefreshCw } from 'lucide-react';
import { useCopyFeedback } from '../hooks/useCopyFeedback';
import type { HistorySummary, SavedPlaylistSummary } from '../types';

const PRIVACY_LABEL: Record<string, string> = {
  PRIVATE: 'Private',
  UNLISTED: 'Unlisted',
  PUBLIC: 'Public',
};

interface HistoryPanelProps {
  history: HistorySummary | null;
  savedPlaylists?: SavedPlaylistSummary[];
  syncing: boolean;
  onSync: () => void;
  onSelectSeed: (seed: string) => void;
}

export function HistoryPanel({
  history,
  savedPlaylists = [],
  syncing,
  onSync,
  onSelectSeed,
}: HistoryPanelProps) {
  const { copy, statusFor } = useCopyFeedback();

  return (
    <div className="space-y-6">
      {savedPlaylists.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#1C1C1E] p-5">
          <h2 className="text-base font-bold text-white">Saved AI Playlists</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {savedPlaylists.map((pl) => (
              <div
                key={pl.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-black/40 p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#2C2C2E] text-[#FA243C]">
                    <ListMusic className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{pl.title}</p>
                    <p className="truncate text-xs text-[#8E8E93]">
                      {pl.track_count} songs
                      {pl.privacy_status ? ` · ${PRIVACY_LABEL[pl.privacy_status] ?? pl.privacy_status}` : ''}
                    </p>
                  </div>
                </div>
                {pl.ytm_url && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copy(String(pl.id), pl.ytm_url)}
                      title={statusFor(String(pl.id)) === 'copied' ? 'Copied!' : 'Copy link'}
                      aria-label={`Copy link to ${pl.title}`}
                      className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition ${
                        statusFor(String(pl.id)) === 'copied'
                          ? 'bg-[#30D158] text-black'
                          : statusFor(String(pl.id)) === 'failed'
                            ? 'bg-[#FF453A]/20 text-[#FF453A]'
                            : 'bg-[#2C2C2E] text-white hover:bg-[#3A3A3C]'
                      }`}
                    >
                      {statusFor(String(pl.id)) === 'copied' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <a
                      href={pl.ytm_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2C2C2E] px-2.5 py-1.5 text-xs font-semibold text-[#FA243C] hover:bg-[#3A3A3C]"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col rounded-2xl border border-white/10 bg-[#1C1C1E] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">7-Day Listening Snapshot</h2>
            <p className="text-xs text-[#8E8E93]">
              {history && history.total_plays > 0
                ? `${history.total_plays} plays across ${history.unique_tracks} unique tracks`
                : 'Sync your YouTube Music history to build your rolling 7-day vibe profile'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2C2C2E] px-3.5 py-2 text-xs font-semibold text-[#FA243C] transition hover:bg-[#3A3A3C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync 7-Day History'}</span>
          </button>
        </div>

        {history && history.top_artists.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#636366]">
              Top Artists (Past 7 Days)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {history.top_artists.slice(0, 8).map((artist) => (
                <span
                  key={artist.artist}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2C2C2E] px-3 py-1 text-xs text-white"
                >
                  <span>{artist.artist}</span>
                  <span className="text-[10px] text-[#8E8E93]">{artist.play_count}x</span>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 max-h-80 divide-y divide-white/10 overflow-y-auto rounded-xl bg-black/40 pr-1">
          {!history || history.tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Disc3 className="h-8 w-8 text-[#636366]" />
              <p className="mt-2 text-sm font-semibold text-white">No history synced yet</p>
              <p className="mt-1 text-xs text-[#8E8E93]">
                Click &ldquo;Sync 7-Day History&rdquo; above to load recent tracks.
              </p>
            </div>
          ) : (
            history.tracks.map((track) => (
              <div
                key={`${track.video_id}-${track.title}`}
                className="group flex items-center justify-between gap-3 p-2.5 transition hover:bg-white/[0.03]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {track.thumbnail_url ? (
                    <img
                      src={track.thumbnail_url}
                      alt={track.title}
                      className="h-10 w-10 shrink-0 rounded-md bg-[#2C2C2E] object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#2C2C2E] text-[#8E8E93]">
                      <Disc3 className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{track.title}</p>
                    <p className="truncate text-xs text-[#8E8E93]">
                      {track.artist}
                      {track.album ? ` · ${track.album}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-md bg-[#2C2C2E] px-2 py-0.5 text-[11px] font-medium text-[#8E8E93]">
                    {track.play_count}x
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectSeed(`${track.title} - ${track.artist}`)}
                    className="cursor-pointer rounded-full bg-[#FA243C]/15 px-2.5 py-1 text-[11px] font-semibold text-[#FA243C] opacity-0 transition group-hover:opacity-100 hover:bg-[#FA243C]/25"
                    title="Use as vibe seed"
                  >
                    Use Seed
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
