import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import type {
  ActiveTrack,
  HistorySummary,
  SavedPlaylistSummary,
} from '../types';

interface HistoryScreenProps {
  history: HistorySummary | null;
  savedPlaylists: SavedPlaylistSummary[];
  syncing: boolean;
  onSync: () => void;
  onUseSeed: (seed: string) => void;
  onSelectTrack: (track: ActiveTrack) => void;
}

const PRIVACY_LABEL: Record<string, string> = {
  PRIVATE: 'Private',
  UNLISTED: 'Unlisted',
  PUBLIC: 'Public',
};

export function HistoryScreen({
  history,
  savedPlaylists,
  syncing,
  onSync,
  onUseSeed,
  onSelectTrack,
}: HistoryScreenProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async (id: number, url: string) => {
    await Clipboard.setStringAsync(url);
    setCopiedId(id);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={syncing}
          onRefresh={onSync}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View style={styles.largeTitleRow}>
        <Text style={styles.largeTitle}>Library</Text>
        <TouchableOpacity
          style={[styles.syncHeaderBtn, syncing && styles.disabledBtn]}
          disabled={syncing}
          onPress={onSync}
        >
          {syncing ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <Ionicons name="refresh" size={16} color={colors.primary} />
          )}
          <Text style={styles.syncHeaderText}>
            {syncing ? 'Syncing...' : 'Sync 7d'}
          </Text>
        </TouchableOpacity>
      </View>

      {savedPlaylists.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Saved AI Playlists</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.shelfRow}
          >
            {savedPlaylists.map((pl) => {
              const isCopied = copiedId === pl.id;
              return (
                <View key={pl.id} style={styles.playlistTile}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => {
                      if (pl.ytm_url) {
                        void Linking.openURL(pl.ytm_url);
                      } else if (pl.tracks[0]) {
                        onSelectTrack({
                          video_id: pl.tracks[0].video_id,
                          title: pl.tracks[0].title,
                          artist: pl.tracks[0].artist,
                          reason: pl.tracks[0].reason,
                        });
                      }
                    }}
                  >
                    <View style={styles.playlistTileArt}>
                      <Ionicons name="musical-notes" size={34} color={colors.primary} />
                    </View>
                    <Text style={styles.tileTitle} numberOfLines={1}>
                      {pl.title}
                    </Text>
                    <Text style={styles.tileSub} numberOfLines={1}>
                      {pl.track_count} songs
                      {pl.privacy_status
                        ? ` · ${PRIVACY_LABEL[pl.privacy_status] ?? pl.privacy_status}`
                        : ''}
                    </Text>
                  </TouchableOpacity>

                  {pl.ytm_url ? (
                    <View style={styles.tileActions}>
                      <TouchableOpacity
                        style={[styles.tileActionBtn, isCopied && styles.tileActionCopied]}
                        onPress={() => void handleCopy(pl.id, pl.ytm_url)}
                      >
                        <Ionicons
                          name={isCopied ? 'checkmark' : 'copy-outline'}
                          size={13}
                          color={isCopied ? '#000000' : colors.text}
                        />
                        <Text
                          style={[
                            styles.tileActionText,
                            isCopied && styles.tileActionTextCopied,
                          ]}
                        >
                          {isCopied ? 'Copied!' : 'Copy'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.tileShareBtn}
                        onPress={() =>
                          void Share.share({
                            title: pl.title,
                            message: `${pl.title} — ${pl.ytm_url}`,
                            url: pl.ytm_url,
                          })
                        }
                        accessibilityLabel={`Share ${pl.title}`}
                      >
                        <Ionicons name="share-outline" size={14} color={colors.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}

      {history && history.top_artists.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Top Artists (7 Days)</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.artistRow}
          >
            {history.top_artists.slice(0, 10).map((artist) => (
              <View key={artist.artist} style={styles.artistAvatarWrap}>
                <View style={styles.artistCircle}>
                  <Text style={styles.artistInitial}>
                    {artist.artist.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.artistName} numberOfLines={1}>
                  {artist.artist}
                </Text>
                <Text style={styles.artistPlays}>{artist.play_count} plays</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recently Played</Text>
        {!history || history.tracks.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="disc-outline" size={36} color={colors.textDim} />
            <Text style={styles.emptyTitle}>No 7-Day History Yet</Text>
            <Text style={styles.emptySubtitle}>
              Pull down or tap Sync 7d to pull your recent YouTube Music tracks.
            </Text>
          </View>
        ) : (
          <View style={styles.trackListContainer}>
            {history.tracks.map((track, idx) => {
              const isLast = idx === history.tracks.length - 1;
              return (
                <TouchableOpacity
                  key={`${track.video_id}-${track.title}`}
                  activeOpacity={0.75}
                  style={[styles.trackRow, !isLast && styles.trackRowBorder]}
                  onPress={() =>
                    onSelectTrack({
                      video_id: track.video_id,
                      title: track.title,
                      artist: track.artist,
                      album: track.album,
                      thumbnail_url: track.thumbnail_url,
                    })
                  }
                >
                  {track.thumbnail_url ? (
                    <Image source={{ uri: track.thumbnail_url }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbPlaceholder]}>
                      <Ionicons name="musical-note" size={16} color={colors.textDim} />
                    </View>
                  )}
                  <View style={styles.trackInfo}>
                    <Text style={styles.trackTitle} numberOfLines={1}>
                      {track.title}
                    </Text>
                    <Text style={styles.trackArtist} numberOfLines={1}>
                      {track.artist} · {track.play_count}x
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.seedPill}
                    onPress={() => onUseSeed(`${track.title} - ${track.artist}`)}
                  >
                    <Text style={styles.seedPillText}>Seed</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 36 },
  largeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
  },
  syncHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  disabledBtn: { opacity: 0.5 },
  syncHeaderText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 10 },
  shelfRow: { gap: 12 },
  playlistTile: { width: 148 },
  playlistTileArt: {
    width: 148,
    height: 148,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 7 },
  tileSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  tileActions: { flexDirection: 'row', gap: 6, marginTop: 7 },
  tileActionBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tileActionCopied: { backgroundColor: colors.emerald },
  tileActionText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  tileActionTextCopied: { color: '#000000' },
  tileShareBtn: {
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistRow: { gap: 14 },
  artistAvatarWrap: { width: 74, alignItems: 'center' },
  artistCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistInitial: { fontSize: 22, fontWeight: '700', color: colors.primary },
  artistName: { fontSize: 12, fontWeight: '600', color: colors.text, marginTop: 6 },
  artistPlays: { fontSize: 11, color: colors.textDim },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 10 },
  emptySubtitle: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 4 },
  trackListContainer: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: 'hidden',
  },
  trackRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trackRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  thumb: { width: 46, height: 46, borderRadius: 6, backgroundColor: colors.surfaceElevated },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  trackInfo: { flex: 1, minWidth: 0 },
  trackTitle: { fontSize: 15, fontWeight: '500', color: colors.text },
  trackArtist: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  seedPill: {
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  seedPillText: { fontSize: 12, fontWeight: '700', color: colors.primary },
});
