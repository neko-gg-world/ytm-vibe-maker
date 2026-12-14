import { CheckCircle2, KeyRound, Music2, Sparkles } from 'lucide-react';
import type { HealthStatus } from '../types';

interface SetupBannerProps {
  health: HealthStatus | null;
}

export function SetupBanner({ health }: SetupBannerProps) {
  if (!health) return null;
  if (health.ytm_configured && health.gemini_configured) return null;

  return (
    <section className="rounded-2xl border border-[#FF9F0A]/30 bg-[#1C1C1E] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF9F0A]/15 text-[#FF9F0A]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-white">
              {health.demo_mode
                ? 'Running in Demo Mode — Connect Your Live Accounts in 3 Steps'
                : 'Setup Incomplete — Complete These 3 Steps to Go Live'}
            </h2>
            <p className="text-xs text-[#8E8E93]">
              Test the full workflow right now with realistic sample tracks, or connect your live
              credentials below.
            </p>
          </div>
        </div>
        {health.demo_mode && (
          <span className="rounded-full bg-[#FF9F0A]/15 px-3 py-1 text-xs font-semibold text-[#FF9F0A]">
            DEMO_MODE=true
          </span>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-black/40 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            {health.ytm_configured ? (
              <CheckCircle2 className="h-4 w-4 text-[#30D158]" />
            ) : (
              <Music2 className="h-4 w-4 text-[#FA243C]" />
            )}
            <span>1. YouTube Music Auth</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#8E8E93]">
            Run <code className="rounded bg-[#2C2C2E] px-1.5 py-0.5 text-white">ytmusicapi browser</code>{' '}
            in the project root to create <code className="text-white">{health.ytm_auth_path}</code>.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/40 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            {health.gemini_configured ? (
              <CheckCircle2 className="h-4 w-4 text-[#30D158]" />
            ) : (
              <KeyRound className="h-4 w-4 text-[#FA243C]" />
            )}
            <span>2. Add Gemini API Key</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#8E8E93]">
            Enter your key in Settings or copy{' '}
            <code className="rounded bg-[#2C2C2E] px-1.5 py-0.5 text-white">.env.example</code> to{' '}
            <code className="text-white">.env</code> and set <code className="text-white">GEMINI_API_KEY</code>.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/40 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Sparkles className="h-4 w-4 text-[#FF9F0A]" />
            <span>3. Switch Off Demo Mode</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#8E8E93]">
            Set <code className="rounded bg-[#2C2C2E] px-1.5 py-0.5 text-white">DEMO_MODE=false</code> in{' '}
            <code className="text-white">.env</code> and restart the FastAPI backend.
          </p>
        </div>
      </div>
    </section>
  );
}
