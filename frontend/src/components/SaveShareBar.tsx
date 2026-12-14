import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  Lock,
  Plus,
} from 'lucide-react';
import { useCopyFeedback } from '../hooks/useCopyFeedback';
import type { PrivacyStatus, PushPlaylistResponse } from '../types';

interface SaveShareBarProps {
  trackCount: number;
  pushing: boolean;
  pushResult: PushPlaylistResponse | null;
  onSave: (privacy: PrivacyStatus) => void;
}

const PRIVACY_OPTIONS: {
  value: PrivacyStatus;
  label: string;
  icon: typeof Lock;
  hint: string;
}[] = [
  { value: 'PRIVATE', label: 'Private', icon: Lock, hint: 'Only you can open it. Shared links won’t work.' },
  { value: 'UNLISTED', label: 'Unlisted', icon: Link2, hint: 'Anyone with the link can listen.' },
  { value: 'PUBLIC', label: 'Public', icon: Globe, hint: 'Visible on your channel and in search.' },
];

const PRIVACY_LABEL: Record<PrivacyStatus, string> = {
  PRIVATE: 'Private',
  UNLISTED: 'Unlisted',
  PUBLIC: 'Public',
};

export function SaveShareBar({ trackCount, pushing, pushResult, onSave }: SaveShareBarProps) {
  const [privacy, setPrivacy] = useState<PrivacyStatus>('UNLISTED');
  const { copy, statusFor } = useCopyFeedback();

  if (pushResult) {
    const copyStatus = statusFor(pushResult.playlist_id);
    return (
      <div className="mt-5 flex flex-col gap-3 rounded-xl bg-[#30D158]/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#30D158]" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white">
              {pushResult.demo_mode ? 'Saved (Demo Mode simulation)' : 'Added to your YT Music library'}
            </p>
            <p className="truncate text-[11px] text-[#8E8E93]">
              {PRIVACY_LABEL[pushResult.privacy_status]} · {pushResult.track_count} tracks ·{' '}
              <span className="text-[#636366]">{pushResult.playlist_url}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void copy(pushResult.playlist_id, pushResult.playlist_url)}
            className={`inline-flex min-w-[112px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              copyStatus === 'copied'
                ? 'bg-[#30D158] text-black'
                : copyStatus === 'failed'
                  ? 'bg-[#FF453A]/20 text-[#FF453A]'
                  : 'bg-[#2C2C2E] text-white hover:bg-[#3A3A3C]'
            }`}
          >
            {copyStatus === 'copied' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span aria-live="polite">
              {copyStatus === 'copied' ? 'Copied!' : copyStatus === 'failed' ? 'Copy failed' : 'Copy Link'}
            </span>
          </button>
          <a
            href={pushResult.playlist_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FA243C] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#FF375F]"
          >
            <span>Open in YT Music</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  const activeHint = PRIVACY_OPTIONS.find((o) => o.value === privacy)?.hint ?? '';

  return (
    <div className="mt-5 rounded-xl bg-black/40 p-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="radiogroup"
          aria-label="Playlist privacy"
          className="inline-flex self-start rounded-lg bg-[#2C2C2E] p-0.5"
        >
          {PRIVACY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = privacy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={pushing}
                onClick={() => setPrivacy(opt.value)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed ${
                  active ? 'bg-[#636366] text-white shadow-sm' : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onSave(privacy)}
          disabled={pushing || trackCount === 0}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FA243C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF375F] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pushing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span>{pushing ? 'Adding to Library…' : 'Add to YT Music Library'}</span>
        </button>
      </div>
      <p className="mt-2 text-[11px] text-[#636366]">{activeHint}</p>
    </div>
  );
}
