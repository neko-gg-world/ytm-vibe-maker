import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { CustomPlaylistPayload } from '../types';

interface CustomPlaylistControlsProps {
  generating: boolean;
  onGenerateCustom: (payload: CustomPlaylistPayload) => void;
}

const GENRE_OPTIONS = [
  'Synthwave',
  'Indie Electronic',
  'Lo-Fi Beats',
  'Alt-R&B',
  'Dream Pop',
  'House',
  'Hip-Hop',
  'Chillwave',
  'Ambient',
  'Indie Rock',
];

export function CustomPlaylistControls({
  generating,
  onGenerateCustom,
}: CustomPlaylistControlsProps) {
  const [vibeDescription, setVibeDescription] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [customGenre, setCustomGenre] = useState('');
  const [artists, setArtists] = useState<string[]>([]);
  const [artistInput, setArtistInput] = useState('');
  const [trackCount, setTrackCount] = useState(20);
  const [includeHistory, setIncludeHistory] = useState(false);

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  };

  const addCustomGenre = () => {
    const trimmed = customGenre.trim();
    if (!trimmed) return;
    if (!selectedGenres.includes(trimmed)) {
      setSelectedGenres((prev) => [...prev, trimmed]);
    }
    setCustomGenre('');
  };

  const addArtist = () => {
    const trimmed = artistInput.trim();
    if (!trimmed) return;
    if (!artists.includes(trimmed)) {
      setArtists((prev) => [...prev, trimmed]);
    }
    setArtistInput('');
  };

  const canGenerate =
    vibeDescription.trim().length > 0 || selectedGenres.length > 0 || artists.length > 0;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#1C1C1E] p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[#FA243C]" />
        <h2 className="text-base font-bold text-white">Custom AI Playlist Creator</h2>
      </div>
      <p className="mt-1 text-xs text-[#8E8E93]">
        Describe your vibe, pick music types, and list artists you want Gemini to weave together.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="custom-vibe" className="block text-xs font-medium text-white">
            Describe Your Vibe
          </label>
          <textarea
            id="custom-vibe"
            rows={3}
            value={vibeDescription}
            onChange={(e) => setVibeDescription(e.target.value)}
            placeholder="e.g. Rainy midnight Tokyo drive with moody synths and crisp drums"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#2C2C2E] px-3.5 py-2.5 text-sm text-white placeholder-[#636366] outline-none transition focus:border-[#FA243C]"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-white">Music Types / Genres</span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {GENRE_OPTIONS.map((genre) => {
              const active = selectedGenres.includes(genre);
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleGenre(genre)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[#FA243C] text-white'
                      : 'bg-[#2C2C2E] text-[#8E8E93] hover:text-white'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
            {selectedGenres
              .filter((g) => !GENRE_OPTIONS.includes(g))
              .map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleGenre(genre)}
                  className="cursor-pointer rounded-full bg-[#FA243C] px-3 py-1 text-[11px] font-medium text-white"
                >
                  {genre} ×
                </button>
              ))}
          </div>

          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={customGenre}
              onChange={(e) => setCustomGenre(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addCustomGenre();
              }}
              placeholder="Add custom genre..."
              className="flex-1 rounded-xl border border-white/10 bg-[#2C2C2E] px-3 py-1.5 text-xs text-white placeholder-[#636366] outline-none focus:border-[#FA243C]"
            />
            <button
              type="button"
              onClick={addCustomGenre}
              className="cursor-pointer rounded-xl bg-[#2C2C2E] px-3 py-1.5 text-xs font-bold text-[#FA243C] hover:bg-[#3A3A3C]"
            >
              Add
            </button>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-white">Artists You Want in the Mix</span>
          <div className="mt-1.5 flex gap-2">
            <input
              type="text"
              value={artistInput}
              onChange={(e) => setArtistInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addArtist();
              }}
              placeholder="e.g. The Midnight, ODESZA, Kavinsky"
              className="flex-1 rounded-xl border border-white/10 bg-[#2C2C2E] px-3.5 py-2 text-xs text-white placeholder-[#636366] outline-none focus:border-[#FA243C]"
            />
            <button
              type="button"
              onClick={addArtist}
              className="cursor-pointer rounded-xl bg-[#2C2C2E] px-3.5 py-2 text-xs font-bold text-[#FA243C] hover:bg-[#3A3A3C]"
            >
              Add
            </button>
          </div>
          {artists.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {artists.map((artist) => (
                <button
                  key={artist}
                  type="button"
                  onClick={() => setArtists((prev) => prev.filter((a) => a !== artist))}
                  className="cursor-pointer rounded-full bg-[#FA243C] px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  {artist} ×
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex rounded-lg bg-[#2C2C2E] p-0.5">
            {[15, 20, 25].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setTrackCount(count)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  trackCount === count ? 'bg-[#FA243C] text-white' : 'text-[#8E8E93]'
                }`}
              >
                {count} tracks
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#8E8E93]">
            <input
              type="checkbox"
              checked={includeHistory}
              onChange={(e) => setIncludeHistory(e.target.checked)}
              className="accent-[#FA243C]"
            />
            <span>Blend 7d history</span>
          </label>
        </div>

        <button
          type="button"
          disabled={!canGenerate || generating}
          onClick={() =>
            onGenerateCustom({
              vibe_description: vibeDescription,
              genres: selectedGenres,
              artists,
              track_count: trackCount,
              include_history_context: includeHistory,
            })
          }
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FA243C] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#FF375F] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles className={`h-4 w-4 ${generating ? 'animate-pulse' : ''}`} />
          <span>{generating ? 'Curating Custom Mix...' : 'Create with Gemini'}</span>
        </button>
      </div>
    </section>
  );
}
