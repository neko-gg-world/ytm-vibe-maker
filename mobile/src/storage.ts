import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY_BACKEND_URL = 'vibesync_backend_url';
const KEY_GEMINI_API = 'vibesync_gemini_api_key';
const KEY_API_AUTH_TOKEN = 'vibesync_api_auth_token';

export function getDefaultBackendUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://localhost:8000';
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

export async function loadAppConfig(): Promise<{
  backendUrl: string;
  geminiApiKey: string;
  apiAuthToken: string;
}> {
  const [savedUrl, savedKey, savedToken] = await Promise.all([
    getItem(KEY_BACKEND_URL),
    getItem(KEY_GEMINI_API),
    getItem(KEY_API_AUTH_TOKEN),
  ]);
  return {
    backendUrl: savedUrl || getDefaultBackendUrl(),
    geminiApiKey: savedKey || '',
    apiAuthToken: savedToken || '',
  };
}

export async function saveAppConfig(
  backendUrl: string,
  geminiApiKey: string,
  apiAuthToken: string,
): Promise<void> {
  await Promise.all([
    setItem(KEY_BACKEND_URL, backendUrl.trim().replace(/\/+$/, '')),
    setItem(KEY_GEMINI_API, geminiApiKey.trim()),
    setItem(KEY_API_AUTH_TOKEN, apiAuthToken.trim()),
  ]);
}
