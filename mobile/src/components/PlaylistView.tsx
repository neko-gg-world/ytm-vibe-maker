import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import type {
  ActiveTrack,
  GeneratePreviewResponse,
  PreviewTrack,
  PrivacyStatus,
  PushPlaylistResponse,
} from '../types';

interface PlaylistViewProps {
  preview: GeneratePreviewResponse | null;
  pushResult: PushPlaylistResponse | null;
  pushing: boolean;
  onTitleChange: (title: string) => void;
  onRemoveTrack: (videoId: string) => void;
  onSwapTrack: (oldVideoId: string, query: string) => Promise<void>;
  onPushPlaylist: (privacy: PrivacyStatus) => void;
  onShuffleTracks: () => void;
  onSelectTrack: (track: ActiveTrack) => void;
}

const PRIVACY_OPTIONS: {
  value: PrivacyStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  hint: string;
}[] = [
  {
    value: 'PRIVATE',
    label: 'Private',
    icon: 'lock-closed-outline',
    hint: 'Only you can open it. Shared links won’t work.',
  },
  {
    value: 'UNLISTED',
    label: 'Unlisted',
    icon: 'link-outline',
    hint: 'Anyone with the link can listen.',
  },
  {
    value: 'PUBLIC',
    label: 'Public',
    icon: 'globe-outline',
    hint: 'Visible on your channel and in search.',
  },
];

const PRIVACY_LABEL: Record<PrivacyStatus, string> = {
  PRIVATE: 'Private',
  UNLISTED: 'Unlisted',
  PUBLIC: 'Public',
};

function CollageArtwork({ tracks }: { tracks: PreviewTrack[] }) {
  const thumbs = tracks
    .map((t) => t.thumbnail_url)
    .filter((url) => Boolean(url))
    .slice(0, 4);

  if (thumbs.length === 0) {
    return (
      <View style={[styles.collage, styles.collageFallback]}>
        <Ionicons name="musical-notes" size={48} color={colors.primary} />
      </View>
    );
  }

  if (thumbs.length < 4) {
    return <Image source={{ uri: thumbs[0] }} style={styles.collage} />;
  }

  return (
    <View style={styles.collage}>
      <View style={styles.collageRow}>
        <Image source={{ uri: thumbs[0] }} style={styles.collageCell} />
        <Image source={{ uri: thumbs[1] }} style={styles.collageCell} />
      </View>
      <View style={styles.collageRow}>
        <Image source={{ uri: thumbs[2] }} style={styles.collageCell} />
        <Image source={{ uri: thumbs[3] }} style={styles.collageCell} />
      </View>
    </View>
  );
}

export function PlaylistView({
  preview,
  pushResult,
  pushing,
  onTitleChange,
  onRemoveTrack,
  onSwapTrack,
  onPushPlaylist,
  onShuffleTracks,
  onSelectTrack,
}: PlaylistViewProps) {
  const [privacy, setPrivacy] = useState<PrivacyStatus>('UNLISTED');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [swapQuery, setSwapQuery] = useState('');
  const [swapLoading, setSwapLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (!preview) {
    return null;
  }

  const handleCopyLink = async (url: string) => {
    await Clipboard.setStringAsync(url);
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const handleShareLink = async (title: string, url: string) => {
    await Share.share({
      title,
      message: `${title} — ${url}`,
      url,
    });
  };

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

  const activeHint = PRIVACY_OPTIONS.find((o) => o.value === privacy)?.hint ?? '';

  return (
    <View style={styles.container}>
      <View style={styles.heroHeader}>
        <View style={styles.collageShadow}>
          <CollageArtwork tracks={preview.tracks} />
        </View>

        <TextInput
          value={preview.playlist_title}
          onChangeText={onTitleChange}
          style={styles.titleInput}
          placeholder="Playlist Title"
          placeholderTextColor={colors.textDim}
          textAlign="center"
        />
        <Text style={styles.subtitle}>
          VibeSync AI · Gemini 3.5 Flash Lite · {preview.tracks.length} Songs
        </Text>
        <Text style={styles.vibeAnalysis}>{preview.vibe_analysis}</Text>

        {pushResult ? (
          <View style={styles.savedCard}>
            <View style={styles.savedHeaderRow}>
              <Ionicons name="checkmark-circle" size={18} color={colors.emerald} />
              <View style={styles.savedMeta}>
                <Text style={styles.savedTitle}>
                  {pushResult.demo_mode
                    ? 'Saved (Demo Mode simulation)'
                    : 'Added to your YT Music library'}
                </Text>
                <Text style={styles.savedSub} numberOfLines={1}>
                  {PRIVACY_LABEL[pushResult.privacy_status]} · {pushResult.track_count} tracks
                </Text>
              </View>
            </View>

            <View style={styles.savedActionRow}>
              <TouchableOpacity
                style={[styles.copyPill, copied && styles.copyPillDone]}
                onPress={() => void handleCopyLink(pushResult.playlist_url)}
              >
                <Ionicons
                  name={copied ? 'checkmark' : 'copy-outline'}
                  size={16}
                  color={copied ? '#000000' : colors.text}
                />
                <Text style={[styles.copyPillText, copied && styles.copyPillTextDone]}>
                  {copied ? 'Copied!' : 'Copy Link'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.shareIconPill}
                onPress={() =>
                  void handleShareLink(preview.playlist_title, pushResult.playlist_url)
                }
                accessibilityLabel="Share playlist link"
              >
                <Ionicons name="share-outline" size={18} color={colors.text} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.openYtmPill}
                onPress={() => void Linking.openURL(pushResult.playlist_url)}
              >
                <Text style={styles.openYtmText}>Open YT Music</Text>
                <Ionicons name="open-outline" size={15} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.saveBarCard}>
            <View style={styles.privacySegmented}>
              {PRIVACY_OPTIONS.map((opt) => {
                const active = privacy === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.privacyBtn, active && styles.privacyBtnActive]}
                    disabled={pushing}
                    onPress={() => setPrivacy(opt.value)}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={13}
                      color={active ? '#FFFFFF' : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.privacyBtnText,
                        active && styles.privacyBtnTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.privacyHint}>{activeHint}</Text>

            <View style={styles.pillRow}>
              <TouchableOpacity
                style={[
                  styles.primaryPill,
                  (pushing || preview.tracks.length === 0) && styles.disabledBtn,
                ]}
                disabled={pushing || preview.tracks.length === 0}
                onPress={() => onPushPlaylist(privacy)}
              >
                {pushing ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Ionicons name="add-circle" size={18} color="#FFFFFF" />
                )}
                <Text style={styles.primaryPillText}>
                  {pushing ? 'Adding...' : 'Add to YT Music'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.secondaryPill,
                  preview.tracks.length < 2 && styles.disabledBtn,
                ]}
                disabled={preview.tracks.length < 2}
                onPress={onShuffleTracks}
              >
                <Ionicons name="shuffle" size={18} color={colors.primary} />
                <Text style={styles.secondaryPillText}>Shuffle</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      <View style={styles.trackListContainer}>
        {preview.tracks.map((track, idx) => {
          const isLast = idx === preview.tracks.length - 1;
          return (
            <View
              key={track.video_id}
              style={[styles.trackItem, !isLast && styles.trackItemBorder]}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.trackRow}
                onPress={() =>
                  onSelectTrack({
                    video_id: track.video_id,
                    title: track.title,
                    artist: track.artist,
                    album: track.album,
                    thumbnail_url: track.thumbnail_url,
                    reason: track.reason,
                  })
                }
              >
                {track.thumbnail_url ? (
                  <Image source={{ uri: track.thumbnail_url }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.thumbPlaceholder]}>
                    <Ionicons name="musical-notes" size={18} color={colors.textDim} />
                  </View>
                )}

                <View style={styles.trackInfo}>
                  <Text style={styles.trackTitle} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ''}
                  </Text>
                  {track.reason ? (
                    <Text style={styles.trackReason} numberOfLines={1}>
                      {track.reason}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.trackActions}>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => {
                      if (swappingId === track.video_id) {
                        setSwappingId(null);
                      } else {
                        setSwappingId(track.video_id);
                        setSwapQuery('');
                      }
                    }}
                    accessibilityLabel="Swap track"
                  >
                    <Ionicons name="swap-horizontal" size={17} color={colors.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => onRemoveTrack(track.video_id)}
                    accessibilityLabel="Remove track"
                  >
                    <Ionicons name="trash-outline" size={17} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>

              {swappingId === track.video_id && (
                <View style={styles.swapRow}>
                  <TextInput
                    value={swapQuery}
                    onChangeText={setSwapQuery}
                    placeholder="Search replacement song..."
                    placeholderTextColor={colors.textDim}
                    style={styles.swapInput}
                    onSubmitEditing={() => void handleSwapSubmit(track.video_id)}
                  />
                  <TouchableOpacity
                    style={styles.swapBtn}
                    disabled={swapLoading || !swapQuery.trim()}
                    onPress={() => void handleSwapSubmit(track.video_id)}
                  >
                    <Text style={styles.swapBtnText}>{swapLoading ? '...' : 'Replace'}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 22 },
  heroHeader: {
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 18,
  },
  collageShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 18,
    elevation: 10,
  },
  collage: {
    width: 196,
    height: 196,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  collageFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  collageRow: { flex: 1, flexDirection: 'row' },
  collageCell: { flex: 1, height: '100%' },
  titleInput: {
    width: '100%',
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    marginTop: 16,
    paddingVertical: 2,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
    marginTop: 2,
    textAlign: 'center',
  },
  vibeAnalysis: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
  },
  saveBarCard: {
    marginTop: 16,
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
  },
  privacySegmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
    padding: 3,
    gap: 3,
  },
  privacyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 8,
  },
  privacyBtnActive: { backgroundColor: '#636366' },
  privacyBtnText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  privacyBtnTextActive: { color: '#FFFFFF' },
  privacyHint: {
    fontSize: 11,
    color: colors.textDim,
    textAlign: 'center',
    marginTop: 7,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    width: '100%',
  },
  primaryPill: {
    flex: 1.3,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryPillText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryPill: {
    flex: 0.9,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryPillText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  disabledBtn: { opacity: 0.5 },
  savedCard: {
    marginTop: 16,
    width: '100%',
    backgroundColor: colors.emeraldSoft,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  savedHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  savedMeta: { flex: 1, minWidth: 0 },
  savedTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  savedSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  savedActionRow: { flexDirection: 'row', gap: 8 },
  copyPill: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  copyPillDone: { backgroundColor: colors.emerald },
  copyPillText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  copyPillTextDone: { color: '#000000' },
  shareIconPill: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openYtmPill: {
    flex: 1.2,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  openYtmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  trackListContainer: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: 'hidden',
  },
  trackItem: { paddingHorizontal: 12, paddingVertical: 10 },
  trackItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 6,
    backgroundColor: colors.surfaceElevated,
  },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  trackInfo: { flex: 1, minWidth: 0 },
  trackTitle: { fontSize: 15, fontWeight: '500', color: colors.text },
  trackArtist: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  trackReason: { fontSize: 11, color: colors.textDim, marginTop: 2 },
  trackActions: { flexDirection: 'row', gap: 4 },
  iconBtn: { padding: 6 },
  swapRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    flexDirection: 'row',
    gap: 8,
  },
  swapInput: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    color: colors.text,
    fontSize: 13,
  },
  swapBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  swapBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
