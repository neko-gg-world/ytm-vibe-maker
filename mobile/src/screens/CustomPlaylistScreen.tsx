import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PlaylistView } from '../components/PlaylistView';
import { colors } from '../theme';
import type {
  ActiveTrack,
  GeneratePreviewResponse,
  PrivacyStatus,
  PushPlaylistResponse,
} from '../types';

interface CustomPlaylistScreenProps {
  preview: GeneratePreviewResponse | null;
  pushResult: PushPlaylistResponse | null;
  generating: boolean;
  pushing: boolean;
  geminiLive: boolean;
  onOpenSettings: () => void;
  onGenerateCustom: (payload: {
    vibe_description: string;
    genres: string[];
    artists: string[];
    track_count: number;
    include_history_context: boolean;
  }) => void;
  onTitleChange: (title: string) => void;
  onRemoveTrack: (videoId: string) => void;
  onSwapTrack: (oldVideoId: string, query: string) => Promise<void>;
  onPushPlaylist: (privacy: PrivacyStatus) => void;
  onShuffleTracks: () => void;
  onSelectTrack: (track: ActiveTrack) => void;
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

const VIBE_STARTERS = [
  'Rainy neon midnight drive',
  'Deep focus late-night coding',
  'Sunlit rooftop chill session',
  'High-energy gym & sprint mix',
];

export function CustomPlaylistScreen({
  preview,
  pushResult,
  generating,
  pushing,
  geminiLive,
  onOpenSettings,
  onGenerateCustom,
  onTitleChange,
  onRemoveTrack,
  onSwapTrack,
  onPushPlaylist,
  onShuffleTracks,
  onSelectTrack,
}: CustomPlaylistScreenProps) {
  const [vibeDescription, setVibeDescription] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [customGenre, setCustomGenre] = useState('');
  const [artists, setArtists] = useState<string[]>([]);
  const [artistInput, setArtistInput] = useState('');
  const [trackCount, setTrackCount] = useState<number>(20);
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
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
      <View style={styles.largeTitleRow}>
        <Text style={styles.largeTitle}>Create</Text>
        <TouchableOpacity style={styles.avatarBtn} onPress={onOpenSettings}>
          <Ionicons
            name={geminiLive ? 'sparkles' : 'person'}
            size={18}
            color={geminiLive ? colors.primary : colors.text}
          />
        </TouchableOpacity>
      </View>

      <Text style={styles.eyebrow}>DESCRIBE YOUR VIBE</Text>
      <View style={styles.groupedCard}>
        <TextInput
          value={vibeDescription}
          onChangeText={setVibeDescription}
          placeholder="Moody Tokyo night drive with crisp drums and warm analog synths..."
          placeholderTextColor={colors.textDim}
          multiline
          numberOfLines={3}
          style={styles.textArea}
        />
        <View style={styles.starterRow}>
          {VIBE_STARTERS.map((starter) => (
            <TouchableOpacity
              key={starter}
              style={styles.presetChip}
              onPress={() => setVibeDescription(starter)}
            >
              <Text style={styles.presetChipText}>{starter}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <Text style={styles.eyebrow}>MUSIC TYPES & GENRES</Text>
      <View style={styles.groupedCard}>
        <View style={styles.chipWrap}>
          {GENRE_OPTIONS.map((genre) => {
            const active = selectedGenres.includes(genre);
            return (
              <TouchableOpacity
                key={genre}
                style={[styles.selectChip, active && styles.selectChipActive]}
                onPress={() => toggleGenre(genre)}
              >
                <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                  {genre}
                </Text>
              </TouchableOpacity>
            );
          })}
          {selectedGenres
            .filter((g) => !GENRE_OPTIONS.includes(g))
            .map((genre) => (
              <TouchableOpacity
                key={genre}
                style={[styles.selectChip, styles.selectChipActive]}
                onPress={() => toggleGenre(genre)}
              >
                <Text style={[styles.selectChipText, styles.selectChipTextActive]}>
                  {genre} ×
                </Text>
              </TouchableOpacity>
            ))}
        </View>

        <View style={styles.inlineAddRow}>
          <TextInput
            value={customGenre}
            onChangeText={setCustomGenre}
            placeholder="Add custom genre (e.g. UK Garage)"
            placeholderTextColor={colors.textDim}
            style={styles.inlineInput}
            onSubmitEditing={addCustomGenre}
          />
          <TouchableOpacity style={styles.addPill} onPress={addCustomGenre}>
            <Text style={styles.addPillText}>Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.eyebrow}>ARTISTS IN THE MIX</Text>
      <View style={styles.groupedCard}>
        <View style={styles.inlineAddRowNoTop}>
          <TextInput
            value={artistInput}
            onChangeText={setArtistInput}
            placeholder="The Midnight, Fred again.., ODESZA"
            placeholderTextColor={colors.textDim}
            style={styles.inlineInput}
            onSubmitEditing={addArtist}
          />
          <TouchableOpacity style={styles.addPill} onPress={addArtist}>
            <Text style={styles.addPillText}>Add</Text>
          </TouchableOpacity>
        </View>

        {artists.length > 0 && (
          <View style={styles.artistChipWrap}>
            {artists.map((artist) => (
              <TouchableOpacity
                key={artist}
                style={[styles.selectChip, styles.selectChipActive]}
                onPress={() => setArtists((prev) => prev.filter((a) => a !== artist))}
              >
                <Text style={styles.selectChipTextActive}>{artist} ×</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <Text style={styles.eyebrow}>OPTIONS</Text>
      <View style={styles.groupedCard}>
        <View style={styles.optionRow}>
          <Text style={styles.optionLabel}>Playlist Length</Text>
          <View style={styles.segmented}>
            {[15, 20, 25].map((count) => {
              const active = trackCount === count;
              return (
                <TouchableOpacity
                  key={count}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                  onPress={() => setTrackCount(count)}
                >
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {count}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.optionRow, styles.rowBorderTop]}>
          <Text style={styles.optionLabel}>Blend 7-Day Listening Taste</Text>
          <Switch
            value={includeHistory}
            onValueChange={setIncludeHistory}
            trackColor={{ false: colors.surfaceElevated, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <TouchableOpacity
        style={[styles.generateBtn, (!canGenerate || generating) && styles.disabledBtn]}
        disabled={!canGenerate || generating}
        onPress={() =>
          onGenerateCustom({
            vibe_description: vibeDescription,
            genres: selectedGenres,
            artists,
            track_count: trackCount,
            include_history_context: includeHistory,
          })
        }
      >
        {generating ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
        )}
        <Text style={styles.generateBtnText}>
          {generating ? 'Gemini is Curating...' : 'Create with Gemini'}
        </Text>
      </TouchableOpacity>

      <PlaylistView
        preview={preview}
        pushResult={pushResult}
        pushing={pushing}
        onTitleChange={onTitleChange}
        onRemoveTrack={onRemoveTrack}
        onSwapTrack={onSwapTrack}
        onPushPlaylist={onPushPlaylist}
        onShuffleTracks={onShuffleTracks}
        onSelectTrack={onSelectTrack}
      />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 36 },
  largeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  largeTitle: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    letterSpacing: 0.6,
    marginTop: 14,
    marginBottom: 6,
    marginLeft: 4,
  },
  groupedCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
  },
  textArea: {
    fontSize: 15,
    color: colors.text,
    minHeight: 68,
    textAlignVertical: 'top',
  },
  starterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  presetChip: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipText: { fontSize: 11, color: colors.textMuted },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  artistChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  selectChip: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  selectChipActive: { backgroundColor: colors.primary },
  selectChipText: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  selectChipTextActive: { fontSize: 12, color: '#FFFFFF', fontWeight: '600' },
  inlineAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  inlineAddRowNoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    paddingVertical: 4,
  },
  addPill: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addPillText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  rowBorderTop: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  optionLabel: { fontSize: 14, color: colors.text, fontWeight: '500' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 9,
    padding: 2,
  },
  segBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7,
  },
  segBtnActive: { backgroundColor: colors.primary },
  segText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  segTextActive: { color: '#FFFFFF' },
  generateBtn: {
    marginTop: 18,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabledBtn: { opacity: 0.5 },
  generateBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
