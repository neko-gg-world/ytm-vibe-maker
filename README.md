# VibeSync — AI YouTube Music Playlist Maker

VibeSync analyzes your rolling 7-day YouTube Music listening history, blends it with an optional **Current Vibe Seed Track** and **Mood Prompt**, and uses **Google Gemini (`gemini-3.5-flash-lite`)** to curate a fresh 20–25 track playlist that you can preview, tweak, and save directly to YouTube Music.

## Features

- **YouTube Music Integration (`ytmusicapi`)**: Syncs your recent listening history, resolves AI-curated recommendations to real YouTube Music `videoId`s, and creates playlists directly in your account.
- **Instant Demo Mode (`DEMO_MODE=true`)**: Test the entire end-to-end workflow immediately with realistic sample tracks—no `browser.json` or `GEMINI_API_KEY` required.
- **7-Day Rolling History & Deduplication (`SQLite`)**: Stores history snapshots in SQLite, caps overplayed tracks so single songs don't dominate your profile, and tracks previously generated playlists to avoid repeats.
- **Gemini AI Vibe Engine (`google-genai`)**: Uses strict Pydantic structured outputs to generate a creative playlist title, sonic vibe breakdown, and 20–25 curated tracks with per-track reasoning.
- **Apple Music Dark-Mode UI (`mobile/` + `frontend/`)**: True OLED dark mode (`#000000` / `#1C1C1E` / `#FA243C`) with **Listen Now** editorial vibe cards, **Create** Custom AI playlist studio, **Library** saved playlists & 7-day history, **Settings** with secure on-device Gemini key storage, and a floating **Mini-Player** + **Now Playing** sheet on iOS & Android.

---

## Quick Start

### 1. Backend Setup

```powershell
# Create and activate virtual environment (if not already created)
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install Python dependencies
pip install -r requirements.txt

# Copy environment template
Copy-Item .env.example .env
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
cd ..
```

### 3. Launch Backend + Web Dashboard

From the project root in PowerShell:

```powershell
Start-Process -NoNewWindow .\.venv\Scripts\python.exe -ArgumentList "-m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000"; npm --prefix frontend run dev
```

- **Web Dashboard:** http://localhost:5173
- **FastAPI Docs (Swagger):** http://localhost:8000/docs

### 4. Launch iOS & Android Mobile App (`mobile/`)

The `mobile/` app is built with **React Native + Expo** and runs on both **iOS** and **Android** (via Expo Go, iOS Simulator, Android Emulator, or EAS native builds):

```powershell
cd mobile
npm install
npx expo start
```

- Press `i` to open in **iOS Simulator** (macOS) or scan the QR code with **Expo Go** on iPhone.
- Press `a` to open in **Android Emulator** or scan the QR code with **Expo Go** on Android.
- Open the **Settings** tab in the app to:
  - Set your FastAPI Backend URL (`http://localhost:8000` on iOS Simulator, `http://10.0.2.2:8000` on Android Emulator, or `http://<YOUR_LAN_IP>:8000` on a physical phone).
  - Enter your **Gemini API Key** (stored securely via `expo-secure-store`) and tap **Test Gemini** to verify live connectivity.
- Open the **Create** tab to describe any vibe, select music genres/types, and list target artists to generate a custom Gemini AI playlist, or tap an editorial card in **Listen Now**.
- Saved playlists are persisted in SQLite and exposed via `GET /api/playlists` (each includes its `ytm_url` and `privacy_status`).
- `POST /api/push-playlist` accepts an optional `privacy_status` (`PRIVATE` / `UNLISTED` / `PUBLIC`, default `UNLISTED` so shared links work) and returns `playlist_id`, `playlist_url`, `privacy_status`, and `track_count`. The web dashboard's **Add to YT Music Library** bar then offers **Copy Link** and **Open in YT Music**.

---

## Connecting Your Live Accounts

By default, `.env.example` sets `DEMO_MODE=true` so everything works out of the box. To use your real YouTube Music account and Gemini API:

### Step 1: Generate `browser.json` with `ytmusicapi`

1. Open [YouTube Music](https://music.youtube.com) in your browser and sign in.
2. Open DevTools (`F12`) -> **Network** tab -> filter by `/browse` (or any authenticated POST request to `music.youtube.com`).
3. Right-click the request -> **Copy** -> **Copy request headers**.
4. In the project root, run:
   ```powershell
   .\.venv\Scripts\ytmusicapi.exe browser
   ```
5. Paste the copied headers when prompted and press `Enter` (then `Ctrl+Z` + `Enter` on Windows if needed). This creates `browser.json` in the project root.

### Step 2: Add Your Gemini API Key

1. Get an API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Edit `.env`:
   ```env
   DEMO_MODE=false
   GEMINI_API_KEY=your_actual_gemini_api_key_here
   YTM_AUTH_PATH=browser.json
   ```
3. Restart the FastAPI server and refresh http://localhost:5173.

---

## Production Deployment & Standalone Mobile App (Option A)

To run VibeSync independently on your iPhone or Android phone (no PC running locally):

### 1. Deploy the Backend Over HTTPS

**Option 1 — One-Click Render Blueprint (`render.yaml`):**
1. Push this repo to GitHub and create a new **Blueprint** on [Render](https://render.com) pointing to [render.yaml](render.yaml).
2. Render automatically provisions the Docker container, a persistent `/data` disk (for `vibesync.db` and `browser.json`), HTTPS, and a generated `API_AUTH_TOKEN`.
3. Add your `GEMINI_API_KEY` (and optionally paste your `browser.json` into `YTM_AUTH_JSON`) in Render's Environment tab.

**Option 2 — Any Docker Host (Railway, Fly.io, VPS):**
```bash
docker build -t vibesync-api .
docker run -d -p 8000:8000 \
  -v vibesync-data:/data \
  -e DEMO_MODE=false \
  -e API_AUTH_TOKEN="your-long-random-secret" \
  -e GEMINI_API_KEY="your-gemini-api-key" \
  vibesync-api
```

### 2. Build the Standalone iOS & Android App with Expo EAS

1. Update `EXPO_PUBLIC_BACKEND_URL` in `mobile/eas.json` to your deployed `https://...` backend URL.
2. Install EAS CLI and build:
   ```powershell
   npm install -g eas-cli
   cd mobile
   eas login
   eas init

   # Build standalone Android APK (install directly on any Android phone)
   eas build --platform android --profile preview

   # Build iOS app (requires Apple Developer account for TestFlight/device install)
   eas build --platform ios --profile production
   ```
3. Open VibeSync on your phone -> **Settings** tab -> enter your **Backend Auth Token** (`API_AUTH_TOKEN`) and (whenever cookies need refreshing) paste your `browser.json` into **Refresh YouTube Music Auth** and tap **Upload YT Music Auth**.

---

## Development & Verification

```powershell
# Run pytest with coverage
.\.venv\Scripts\python.exe -m pytest --cov=backend --cov-report=term-missing

# Lint & type-check Python code
.\.venv\Scripts\ruff.exe check backend tests
.\.venv\Scripts\pyright.exe backend tests

# Type-check & build web frontend
npm --prefix frontend run typecheck
npm --prefix frontend run build

# Type-check & test production bundle export for mobile app
npm --prefix mobile run typecheck
npx --prefix mobile expo export --platform android --output-dir .expo-verify-dist
```
