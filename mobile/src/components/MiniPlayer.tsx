import { useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import type { ActiveTrack } from '../types';

interface MiniPlayerProps {
  track: ActiveTrack | null;
  onNext: () => void;
  onPrev: () => void;
}

function openTrackInYTMusic(videoId: string) {
  if (!videoId) return;
  void Linking.openURL(`https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
}

export function MiniPlayer({ track, onNext, onPrev }: MiniPlayerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!track) return null;

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.dock}
        onPress={() => setExpanded(true)}
      >
        {track.thumbnail_url ? (
          <Image source={{ uri: track.thumbnail_url }} style={styles.miniArt} />
        ) : (
          <View style={[styles.miniArt, styles.artPlaceholder]}>
            <Ionicons name="musical-notes" size={18} color={colors.textMuted} />
          </View>
        )}

        <View style={styles.miniInfo}>
          <Text style={styles.miniTitle} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={styles.miniArtist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>

        <View style={styles.miniControls}>
          <TouchableOpacity
            style={styles.miniBtn}
            onPress={(e) => {
              e.stopPropagation();
              openTrackInYTMusic(track.video_id);
            }}
            accessibilityLabel="Play in YouTube Music"
          >
            <Ionicons name="play" size={20} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.miniBtn}
            onPress={(e) => {
              e.stopPropagation();
              onNext();
            }}
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-forward" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>

      <Modal
        visible={expanded}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setExpanded(false)}
      >
        <View style={styles.modalRoot}>
          <View style={styles.modalHeader}>
            <View style={styles.grabber} />
            <TouchableOpacity style={styles.dismissBtn} onPress={() => setExpanded(false)}>
              <Ionicons name="chevron-down" size={24} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.modalContent}>
            <View style={styles.largeArtShadow}>
              {track.thumbnail_url ? (
                <Image source={{ uri: track.thumbnail_url }} style={styles.largeArt} />
              ) : (
                <View style={[styles.largeArt, styles.artPlaceholder]}>
                  <Ionicons name="musical-notes" size={64} color={colors.textDim} />
                </View>
              )}
            </View>

            <View style={styles.metaWrap}>
              <Text style={styles.largeTitle} numberOfLines={2}>
                {track.title}
              </Text>
              <Text style={styles.largeArtist} numberOfLines={1}>
                {track.artist}
              </Text>
              {track.album ? (
                <Text style={styles.largeAlbum} numberOfLines={1}>
                  {track.album}
                </Text>
              ) : null}
            </View>

            {track.reason ? (
              <View style={styles.reasonCard}>
                <View style={styles.reasonHeader}>
                  <Ionicons name="sparkles" size={14} color={colors.primary} />
                  <Text style={styles.reasonEyebrow}>WHY GEMINI PICKED THIS</Text>
                </View>
                <Text style={styles.reasonText}>{track.reason}</Text>
              </View>
            ) : null}

            <View style={styles.scrubberWrap}>
              <View style={styles.scrubberTrack}>
                <View style={styles.scrubberFill} />
              </View>
              <View style={styles.scrubberTimes}>
                <Text style={styles.timeText}>1:12</Text>
                <Text style={styles.timeText}>-2:30</Text>
              </View>
            </View>

            <View style={styles.transportRow}>
              <TouchableOpacity style={styles.transportSideBtn} onPress={onPrev}>
                <Ionicons name="play-back" size={30} color={colors.text} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.playYtmBtn}
                onPress={() => openTrackInYTMusic(track.video_id)}
              >
                <Ionicons name="play" size={24} color="#FFFFFF" />
                <Text style={styles.playYtmText}>Open in YT Music</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.transportSideBtn} onPress={onNext}>
                <Ionicons name="play-forward" size={30} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  dock: {
    marginHorizontal: 10,
    marginBottom: 8,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  miniArt: {
    width: 42,
    height: 42,
    borderRadius: 7,
    backgroundColor: colors.surfaceElevated,
  },
  artPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniInfo: { flex: 1, minWidth: 0 },
  miniTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  miniArtist: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  miniControls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  miniBtn: { padding: 8 },
  modalRoot: {
    flex: 1,
    backgroundColor: '#0C0C0E',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 32,
  },
  modalHeader: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  grabber: {
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  dismissBtn: {
    position: 'absolute',
    right: 0,
    top: -6,
    padding: 6,
  },
  modalContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  largeArtShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.65,
    shadowRadius: 24,
    elevation: 16,
  },
  largeArt: {
    width: 280,
    height: 280,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  metaWrap: {
    width: '100%',
    marginTop: 26,
  },
  largeTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  largeArtist: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.primary,
    marginTop: 4,
  },
  largeAlbum: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  reasonCard: {
    width: '100%',
    marginTop: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 14,
  },
  reasonHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  reasonEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.primary,
  },
  reasonText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
  },
  scrubberWrap: { width: '100%', marginTop: 22 },
  scrubberTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
  scrubberFill: {
    width: '36%',
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderRadius: 2,
  },
  scrubberTimes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: { fontSize: 11, color: colors.textDim, fontWeight: '600' },
  transportRow: {
    width: '100%',
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  transportSideBtn: { padding: 12 },
  playYtmBtn: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playYtmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
