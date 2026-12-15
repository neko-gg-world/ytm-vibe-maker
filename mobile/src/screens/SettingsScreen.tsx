import { useEffect, useState } from 'react';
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
import { colors } from '../theme';
import type {
  GeminiTestResponse,
  HealthStatus,
  YtmAuthUpdateResponse,
} from '../types';

interface SettingsScreenProps {
  backendUrl: string;
  geminiApiKey: string;
  apiAuthToken: string;
  health: HealthStatus | null;
  onSaveConfig: (
    backendUrl: string,
    geminiApiKey: string,
    apiAuthToken: string,
  ) => Promise<void>;
  onTestGemini: (override?: {
    backendUrl: string;
    geminiApiKey: string;
    apiAuthToken: string;
  }) => Promise<GeminiTestResponse>;
  onUploadYtmAuth: (
    authJson: string,
    override?: { backendUrl: string; geminiApiKey: string; apiAuthToken: string },
  ) => Promise<YtmAuthUpdateResponse>;
}

export function SettingsScreen({
  backendUrl,
  geminiApiKey,
  apiAuthToken,
  health,
  onSaveConfig,
  onTestGemini,
  onUploadYtmAuth,
}: SettingsScreenProps) {
  const [urlInput, setUrlInput] = useState(backendUrl);
  const [keyInput, setKeyInput] = useState(geminiApiKey);
  const [tokenInput, setTokenInput] = useState(apiAuthToken);
  const [ytmJsonInput, setYtmJsonInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [uploadingYtm, setUploadingYtm] = useState(false);
  const [testResult, setTestResult] = useState<GeminiTestResponse | null>(null);
  const [ytmNotice, setYtmNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setUrlInput(backendUrl);
  }, [backendUrl]);

  useEffect(() => {
    setKeyInput(geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    setTokenInput(apiAuthToken);
  }, [apiAuthToken]);

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveConfig(urlInput, keyInput, tokenInput);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const nextCfg = {
      backendUrl: urlInput.trim().replace(/\/+$/, ''),
      geminiApiKey: keyInput.trim(),
      apiAuthToken: tokenInput.trim(),
    };
    try {
      await onSaveConfig(nextCfg.backendUrl, nextCfg.geminiApiKey, nextCfg.apiAuthToken);
      const res = await onTestGemini(nextCfg);
      setTestResult(res);
    } catch (err) {
      setTestResult({
        connected: false,
        model: 'gemini-3.5-flash-lite',
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleUploadYtm = async () => {
    if (!ytmJsonInput.trim()) return;
    setUploadingYtm(true);
    setYtmNotice(null);
    const nextCfg = {
      backendUrl: urlInput.trim().replace(/\/+$/, ''),
      geminiApiKey: keyInput.trim(),
      apiAuthToken: tokenInput.trim(),
    };
    try {
      await onSaveConfig(nextCfg.backendUrl, nextCfg.geminiApiKey, nextCfg.apiAuthToken);
      await onUploadYtmAuth(ytmJsonInput.trim(), nextCfg);
      setYtmJsonInput('');
      setYtmNotice({ ok: true, text: 'YouTube Music credentials saved to server.' });
    } catch (err) {
      setYtmNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to upload YouTube Music auth.',
      });
    } finally {
      setUploadingYtm(false);
    }
  };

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
        <Text style={styles.largeTitle}>Settings</Text>

        <Text style={styles.eyebrow}>BACKEND SERVER</Text>
        <View style={styles.groupedCard}>
          <View style={styles.fieldRow}>
            <View style={[styles.iconSquare, { backgroundColor: '#0A84FF' }]}>
              <Ionicons name="server-outline" size={16} color="#FFFFFF" />
            </View>
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://your-vibesync-api.onrender.com"
              placeholderTextColor={colors.textDim}
              style={styles.rowInput}
            />
          </View>
          <View style={[styles.fieldRow, styles.rowBorderTop]}>
            <View style={[styles.iconSquare, { backgroundColor: '#5E5CE6' }]}>
              <Ionicons name="lock-closed-outline" size={16} color="#FFFFFF" />
            </View>
            <TextInput
              value={tokenInput}
              onChangeText={setTokenInput}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              placeholder={
                health?.auth_required
                  ? 'Backend Auth Token (Required)'
                  : 'Backend Auth Token (Optional)'
              }
              placeholderTextColor={colors.textDim}
              style={styles.rowInput}
            />
          </View>
        </View>
        <Text style={styles.footerNote}>
          Point to your deployed HTTPS backend (Render / Railway / Fly.io) or local dev URL. Auth
          token matches API_AUTH_TOKEN on the server.
        </Text>

        <Text style={styles.eyebrow}>GEMINI AI</Text>
        <View style={styles.groupedCard}>
          <View style={styles.fieldRow}>
            <View style={[styles.iconSquare, { backgroundColor: colors.primary }]}>
              <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            </View>
            <TextInput
              value={keyInput}
              onChangeText={setKeyInput}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              placeholder="Gemini API Key (AIza...)"
              placeholderTextColor={colors.textDim}
              style={styles.rowInput}
            />
          </View>
        </View>
        <Text style={styles.footerNote}>
          Stored securely on-device via iOS Keychain / Android Keystore. Leave blank to use your
          hosted server&apos;s GEMINI_API_KEY.
        </Text>

        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.primaryBtn, saving && styles.disabledBtn]}
            disabled={saving}
            onPress={() => void handleSave()}
          >
            <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save Settings'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, testing && styles.disabledBtn]}
            disabled={testing}
            onPress={() => void handleTest()}
          >
            {testing ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <Ionicons name="pulse-outline" size={16} color={colors.primary} />
            )}
            <Text style={styles.secondaryBtnText}>
              {testing ? 'Testing...' : 'Test Gemini'}
            </Text>
          </TouchableOpacity>
        </View>

        {savedNotice && <Text style={styles.savedText}>Settings saved and applied.</Text>}

        {testResult && (
          <View
            style={[
              styles.resultBanner,
              testResult.connected ? styles.resultOk : styles.resultWarn,
            ]}
          >
            <Ionicons
              name={testResult.connected ? 'checkmark-circle' : 'alert-circle'}
              size={18}
              color={testResult.connected ? colors.emerald : colors.amber}
            />
            <Text style={styles.resultText}>{testResult.message}</Text>
          </View>
        )}

        <Text style={styles.eyebrow}>REFRESH YOUTUBE MUSIC AUTH</Text>
        <View style={styles.groupedCard}>
          <TextInput
            value={ytmJsonInput}
            onChangeText={setYtmJsonInput}
            multiline
            numberOfLines={3}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Paste browser.json contents here to update cookies without redeploying..."
            placeholderTextColor={colors.textDim}
            style={styles.jsonInput}
          />
        </View>
        <TouchableOpacity
          style={[
            styles.uploadBtn,
            (!ytmJsonInput.trim() || uploadingYtm) && styles.disabledBtn,
          ]}
          disabled={!ytmJsonInput.trim() || uploadingYtm}
          onPress={() => void handleUploadYtm()}
        >
          {uploadingYtm ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <Ionicons name="cloud-upload-outline" size={16} color={colors.primary} />
          )}
          <Text style={styles.secondaryBtnText}>
            {uploadingYtm ? 'Uploading...' : 'Upload YT Music Auth'}
          </Text>
        </TouchableOpacity>

        {ytmNotice && (
          <View
            style={[
              styles.resultBanner,
              ytmNotice.ok ? styles.resultOk : styles.resultWarn,
            ]}
          >
            <Ionicons
              name={ytmNotice.ok ? 'checkmark-circle' : 'alert-circle'}
              size={18}
              color={ytmNotice.ok ? colors.emerald : colors.amber}
            />
            <Text style={styles.resultText}>{ytmNotice.text}</Text>
          </View>
        )}

        <Text style={styles.eyebrow}>LIVE STATUS</Text>
        <View style={styles.groupedCard}>
          {!health ? (
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Not connected to backend yet.</Text>
            </View>
          ) : (
            <>
              <StatusRow label="Backend API" ok={health.status === 'ok'} value="Online" />
              <StatusRow
                label="API Protection"
                ok={Boolean(health.auth_required)}
                value={health.auth_required ? 'Token Enabled' : 'Open (Dev)'}
                bordered
              />
              <StatusRow
                label="Gemini AI"
                ok={health.gemini_configured}
                value={health.gemini_configured ? 'Connected' : 'Demo Mode'}
                bordered
              />
              <StatusRow
                label="YouTube Music"
                ok={health.ytm_configured}
                value={health.ytm_configured ? 'Authenticated' : 'Demo Mode'}
                bordered
              />
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function StatusRow({
  label,
  ok,
  value,
  bordered,
}: {
  label: string;
  ok: boolean;
  value: string;
  bordered?: boolean;
}) {
  return (
    <View style={[styles.statusRow, bordered && styles.rowBorderTop]}>
      <Text style={styles.statusLabel}>{label}</Text>
      <View style={styles.statusBadge}>
        <View style={[styles.dot, { backgroundColor: ok ? colors.emerald : colors.amber }]} />
        <Text style={styles.statusValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  largeTitle: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    letterSpacing: 0.6,
    marginTop: 16,
    marginBottom: 6,
    marginLeft: 4,
  },
  groupedCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: 'hidden',
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
  },
  iconSquare: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 0,
  },
  jsonInput: {
    padding: 12,
    minHeight: 72,
    textAlignVertical: 'top',
    fontSize: 13,
    color: colors.text,
  },
  footerNote: {
    fontSize: 12,
    color: colors.textDim,
    marginTop: 6,
    marginHorizontal: 6,
    lineHeight: 16,
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  uploadBtn: {
    marginTop: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  disabledBtn: { opacity: 0.5 },
  savedText: { color: colors.emerald, fontSize: 13, marginTop: 10, fontWeight: '600' },
  resultBanner: {
    marginTop: 12,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultOk: { backgroundColor: colors.emeraldSoft },
  resultWarn: { backgroundColor: colors.amberSoft },
  resultText: { color: colors.text, fontSize: 13, flex: 1 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowBorderTop: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  statusLabel: { fontSize: 15, color: colors.text },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusValue: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
});
