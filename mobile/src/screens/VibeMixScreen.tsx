import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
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

interface VibeMixScreenProps {
  seedTrack: string;
  moodPrompt: string;
  preview: GeneratePreviewResponse | null;
  pushResult: PushPlaylistResponse | null;
  generating: boolean;
  pushing: boolean;
  geminiLive: boolean;
  onOpenSettings: () => void;
  onSeedChange: (value: string) => void;
  onMoodChange: (value: string) => void;
  onGenerate: () => void;
  onQuickVibe: (mood: string) => void;
  onTitleChange: (title: string) => void;
  onRemoveTrack: (videoId: string) => void;
  onSwapTrack: (oldVideoId: string, query: string) => Promise<void>;
  onPushPlaylist: (privacy: PrivacyStatus) => void;
  onShuffleTracks: () => void;
  onSelectTrack: (track: ActiveTrack) => void;
}

const EDITORIAL_PICKS = [
  {
    eyebrow: 'MADE FOR YOU',
    title: 'Midnight Synthwave',
    subtitle: 'Analog pulse · 108 BPM',
    mood: 'midnight synthwave drive',
    bg: '#2D1B4E',
    accent: '#D8B4FE',
  },
  {
    eyebrow: 'DEEP FOCUS',
    title: 'Late-Night Coding',
    subtitle: 'Ambient & downtempo flow',
    mood: 'late-night coding',
    bg: '#102A43',
    accent: '#7DD3FC',
  },
  {
    eyebrow: 'GOLDEN HOUR',
    title: 'Sunset Indie Drive',
    subtitle: 'Dream-pop & warm guitars',
    mood: 'chill sunset indie drive',
    bg: '#4A192C',
    accent: '#FDA4AF',
  },
  {
    eyebrow: 'LOUNGE',
    title: 'Rainy Sunday Chill',
    subtitle: 'Soft keys & lo-fi textures',
    mood: 'rainy Sunday coffee',
    bg: '#1B3A2D',
    accent: '#6EE7B7',
  },
];

export function VibeMixScreen({
  seedTrack,
  moodPrompt,
  preview,
  pushResult,
  generating,
  pushing,
  geminiLive,
  onOpenSettings,
  onSeedChange,
  onMoodChange,
  onGenerate,
  onQuickVibe,
  onTitleChange,
  onRemoveTrack,
  onSwapTrack,
  onPushPlaylist,
  onShuffleTracks,
  onSelectTrack,
}: VibeMixScreenProps) {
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
        <Text style={styles.largeTitle}>Listen Now</Text>
        <TouchableOpacity style={styles.avatarBtn} onPress={onOpenSettings}>
          <Ionicons
            name={geminiLive ? 'sparkles' : 'person'}
            size={18}
            color={geminiLive ? colors.primary : colors.text}
          />
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Top Picks for You</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.carousel}
      >
        {EDITORIAL_PICKS.map((pick) => (
          <TouchableOpacity
            key={pick.title}
            activeOpacity={0.85}
            style={[styles.editorialCard, { backgroundColor: pick.bg }]}
            disabled={generating}
            onPress={() => onQuickVibe(pick.mood)}
          >
            <View>
              <Text style={[styles.cardEyebrow, { color: pick.accent }]}>
                {pick.eyebrow}
              </Text>
              <Text style={styles.editorialTitle}>{pick.title}</Text>
            </View>
            <View style={styles.editorialFooter}>
              <Text style={styles.editorialSub}>{pick.subtitle}</Text>
              <View style={styles.playBadge}>
                <Ionicons name="play" size={14} color="#FFFFFF" />
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.sectionTitle}>7-Day Vibe Mixer</Text>
      <View style={styles.groupedCard}>
        <View style={styles.inputRow}>
          <Text style={styles.inputLabel}>Seed Track</Text>
          <TextInput
            value={seedTrack}
            onChangeText={onSeedChange}
            placeholder="e.g. Resonance - HOME"
            placeholderTextColor={colors.textDim}
            style={styles.rowInput}
          />
        </View>
        <View style={[styles.inputRow, styles.rowBorderTop]}>
          <Text style={styles.inputLabel}>Mood</Text>
          <TextInput
            value={moodPrompt}
            onChangeText={onMoodChange}
            placeholder="e.g. late-night coding"
            placeholderTextColor={colors.textDim}
            style={styles.rowInput}
          />
        </View>
      </View>

      <TouchableOpacity
        style={[styles.generateBtn, generating && styles.disabledBtn]}
        disabled={generating}
        onPress={onGenerate}
      >
        {generating ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
        )}
        <Text style={styles.generateBtnText}>
          {generating ? 'Curating with Gemini...' : 'Generate 7-Day Mix'}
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
    marginBottom: 14,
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
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 10,
    marginTop: 6,
  },
  carousel: { gap: 12, paddingBottom: 14 },
  editorialCard: {
    width: 210,
    height: 235,
    borderRadius: 14,
    padding: 16,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  cardEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  editorialTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 6,
  },
  editorialFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  editorialSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
    flex: 1,
  },
  playBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupedCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: 'hidden',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rowBorderTop: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  inputLabel: {
    width: 86,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  rowInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 0,
  },
  generateBtn: {
    marginTop: 14,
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
