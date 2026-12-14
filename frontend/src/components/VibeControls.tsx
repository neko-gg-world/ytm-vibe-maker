import { Sparkles, Wand2 } from 'lucide-react';

interface VibeControlsProps {
  seedTrack: string;
  moodPrompt: string;
  generating: boolean;
  onSeedChange: (value: string) => void;
  onMoodChange: (value: string) => void;
  onGenerate: () => void;
}

const MOOD_PRESETS = [
  'late-night coding',
  'chill midnight drive',
  'high energy focus',
  'rainy Sunday coffee',
  'neon synthwave workout',
];

export function VibeControls({
  seedTrack,
  moodPrompt,
  generating,
  onSeedChange,
  onMoodChange,
  onGenerate,
}: VibeControlsProps) {
  return (
    <section className="rounded-2xl border border-white/10 bg-[#1C1C1E] p-5">
      <div className="flex items-center gap-2">
        <Wand2 className="h-4 w-4 text-[#FA243C]" />
        <h2 className="text-base font-bold text-white">7-Day Vibe Mixer</h2>
      </div>
      <p className="mt-1 text-xs text-[#8E8E93]">
        Blend your 7-day rotation with an optional seed track and mood modifier.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="seed-track" className="block text-xs font-medium text-white">
            Current Song / Vibe Seed <span className="text-[#636366]">(optional)</span>
          </label>
          <input
            id="seed-track"
            type="text"
            value={seedTrack}
            onChange={(e) => onSeedChange(e.target.value)}
            placeholder="e.g. Resonance - HOME"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#2C2C2E] px-3.5 py-2.5 text-sm text-white placeholder-[#636366] outline-none transition focus:border-[#FA243C]"
          />
        </div>

        <div>
          <label htmlFor="mood-prompt" className="block text-xs font-medium text-white">
            Mood Prompt <span className="text-[#636366]">(optional)</span>
          </label>
          <input
            id="mood-prompt"
            type="text"
            value={moodPrompt}
            onChange={(e) => onMoodChange(e.target.value)}
            placeholder="e.g. late-night coding, chill drive, euphoric indie"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#2C2C2E] px-3.5 py-2.5 text-sm text-white placeholder-[#636366] outline-none transition focus:border-[#FA243C]"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MOOD_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onMoodChange(preset)}
                className="cursor-pointer rounded-full bg-[#2C2C2E] px-2.5 py-1 text-[11px] text-[#8E8E93] transition hover:text-white"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={generating}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FA243C] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#FF375F] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Sparkles className={`h-4 w-4 ${generating ? 'animate-pulse' : ''}`} />
          <span>{generating ? 'Curating with Gemini...' : 'Generate Vibe Playlist'}</span>
        </button>
      </div>
    </section>
  );
}
