"""YouTube Music API wrapper with realistic demo mode."""

from __future__ import annotations

import hashlib
import json
import re
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel
from ytmusicapi import YTMusic

from backend.db import HistoryEntryInput

PrivacyStatus = Literal["PRIVATE", "UNLISTED", "PUBLIC"]
DEFAULT_PRIVACY_STATUS: PrivacyStatus = "UNLISTED"


def build_playlist_url(playlist_id: str) -> str:
    """Return the direct YouTube Music URL for a playlist ID."""
    return f"https://music.youtube.com/playlist?list={playlist_id}"


class YTMAuthError(RuntimeError):
    """Raised when YouTube Music authentication is missing or invalid."""


class YTMPlaylistError(RuntimeError):
    """Raised when YouTube Music rejects a playlist create or edit request."""


def _clean_header_value(value: str) -> str:
    """Strip accidental leading/trailing whitespace and embedded newlines from header values."""
    return re.sub(r"[\r\n]+", "", value).strip()


def build_browser_auth_dict(authorization: str, cookie: str) -> dict[str, str]:
    """Build a ytmusicapi browser auth header dict from Authorization and Cookie values."""
    return {
        "Accept": "*/*",
        "Authorization": _clean_header_value(authorization),
        "Content-Type": "application/json",
        "Cookie": _clean_header_value(cookie),
        "X-Goog-AuthUser": "0",
        "x-origin": "https://music.youtube.com",
    }


def parse_auth_json_forgiving(raw: str) -> dict[str, Any]:
    """Parse browser/oauth JSON tolerating stray newlines inside string values."""
    cleaned = raw.strip()
    try:
        parsed = json.loads(cleaned, strict=False)
    except json.JSONDecodeError as exc:
        raise YTMAuthError(f"Invalid YTM_AUTH_JSON payload: {exc}") from exc
    if not isinstance(parsed, dict) or not parsed:
        raise YTMAuthError("YTM_AUTH_JSON must be a non-empty JSON object.")
    return {
        key: _clean_header_value(val) if isinstance(val, str) else val
        for key, val in parsed.items()
    }


class SearchResult(BaseModel):
    """Resolved YouTube Music song search result."""

    video_id: str
    title: str
    artist: str
    album: str = ""
    thumbnail_url: str = ""
    duration: str = ""


class CreatedPlaylist(BaseModel):
    """Result of creating a YouTube Music playlist."""

    playlist_id: str
    playlist_url: str
    privacy_status: PrivacyStatus
    track_count: int


_DEMO_HISTORY_SEED: list[dict[str, Any]] = [
    {
        "video_id": "demo_midnight_city",
        "title": "Midnight City",
        "artist": "M83",
        "album": "Hurry Up, We're Dreaming",
        "days_ago": 0,
        "hours_ago": 2,
    },
    {
        "video_id": "demo_resonate",
        "title": "Resonance",
        "artist": "HOME",
        "album": "Odyssey",
        "days_ago": 0,
        "hours_ago": 5,
    },
    {
        "video_id": "demo_nightcall",
        "title": "Nightcall",
        "artist": "Kavinsky",
        "album": "OutRun",
        "days_ago": 1,
        "hours_ago": 1,
    },
    {
        "video_id": "demo_resonate",
        "title": "Resonance",
        "artist": "HOME",
        "album": "Odyssey",
        "days_ago": 1,
        "hours_ago": 4,
    },
    {
        "video_id": "demo_veridis_quo",
        "title": "Veridis Quo",
        "artist": "Daft Punk",
        "album": "Discovery",
        "days_ago": 1,
        "hours_ago": 9,
    },
    {
        "video_id": "demo_innerbloom",
        "title": "Innerbloom",
        "artist": "RÜFÜS DU SOL",
        "album": "Bloom",
        "days_ago": 2,
        "hours_ago": 3,
    },
    {
        "video_id": "demo_kisses",
        "title": "Kisses",
        "artist": "Slowdive",
        "album": "everything is alive",
        "days_ago": 2,
        "hours_ago": 8,
    },
    {
        "video_id": "demo_a_moment_apart",
        "title": "A Moment Apart",
        "artist": "ODESZA",
        "album": "A Moment Apart",
        "days_ago": 3,
        "hours_ago": 2,
    },
    {
        "video_id": "demo_genesis",
        "title": "Genesis",
        "artist": "Grimes",
        "album": "Visions",
        "days_ago": 3,
        "hours_ago": 7,
    },
    {
        "video_id": "demo_instant_crush",
        "title": "Instant Crush",
        "artist": "Daft Punk",
        "album": "Random Access Memories",
        "days_ago": 4,
        "hours_ago": 2,
    },
    {
        "video_id": "demo_awake",
        "title": "Awake",
        "artist": "Tycho",
        "album": "Awake",
        "days_ago": 4,
        "hours_ago": 10,
    },
    {
        "video_id": "demo_everything_in_its",
        "title": "Everything In Its Right Place",
        "artist": "Radiohead",
        "album": "Kid A",
        "days_ago": 5,
        "hours_ago": 4,
    },
    {
        "video_id": "demo_sun_models",
        "title": "Sun Models",
        "artist": "ODESZA",
        "album": "In Return",
        "days_ago": 5,
        "hours_ago": 11,
    },
    {
        "video_id": "demo_redbone",
        "title": "Redbone",
        "artist": "Childish Gambino",
        "album": "Awaken, My Love!",
        "days_ago": 6,
        "hours_ago": 3,
    },
    {
        "video_id": "demo_apocalypse",
        "title": "Apocalypse",
        "artist": "Cigarettes After Sex",
        "album": "Cigarettes After Sex",
        "days_ago": 6,
        "hours_ago": 9,
    },
]


def _demo_thumbnail(seed: str) -> str:
    """Generate a deterministic placeholder thumbnail URL for demo mode."""
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:6]
    return f"https://placehold.co/120x120/{digest}/ffffff?text=YTM"


def _parse_relative_played_at(played_label: str, index: int, now: datetime) -> datetime:
    """Convert ytmusicapi's relative 'played' bucket into an approximate UTC timestamp."""
    label = played_label.lower().strip()
    if "today" in label:
        days_ago = 0
    elif "yesterday" in label:
        days_ago = 1
    elif "this week" in label:
        days_ago = 3
    elif "last week" in label:
        days_ago = 8
    elif "month" in label:
        days_ago = 20
    else:
        days_ago = min(index // 4, 6)
    return now - timedelta(days=days_ago, minutes=index * 7)


class YTMClient:
    """Client for YouTube Music operations via ytmusicapi or demo mode."""

    def __init__(
        self,
        auth_path: str | Path | None = None,
        demo_mode: bool = False,
        ytm_instance: Any | None = None,
        auth_json: str | None = None,
        auth_authorization: str | None = None,
        auth_cookie: str | None = None,
    ) -> None:
        self.auth_path = Path(auth_path) if auth_path else None
        self.auth_json = (auth_json or "").strip() or None
        self.auth_authorization = _clean_header_value(auth_authorization or "") or None
        self.auth_cookie = _clean_header_value(auth_cookie or "") or None
        self.demo_mode = demo_mode
        self._client: Any | None = ytm_instance

    def is_authenticated(self) -> bool:
        """Return True if a live client, auth file, header pair, or inline JSON is configured."""
        if self._client is not None:
            return True
        if self.auth_path is not None and self.auth_path.is_file():
            return True
        if self.auth_authorization and self.auth_cookie:
            return True
        return bool(self.auth_json)

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        if self.auth_path is not None and self.auth_path.is_file():
            self._client = YTMusic(str(self.auth_path))
            return self._client
        if self.auth_authorization and self.auth_cookie:
            headers = build_browser_auth_dict(self.auth_authorization, self.auth_cookie)
            self._client = YTMusic(headers)
            return self._client
        if self.auth_json:
            parsed = parse_auth_json_forgiving(self.auth_json)
            self._client = YTMusic(parsed)
            return self._client
        raise YTMAuthError(
            "YouTube Music auth not configured. Set YTM_AUTHORIZATION + YTM_COOKIE, "
            "provide browser.json, or enable DEMO_MODE=true."
        )

    def get_history(self, now: datetime | None = None) -> list[HistoryEntryInput]:
        """Fetch recent listening history from YouTube Music or demo seed data."""
        ref_now = now or datetime.now(UTC)
        if ref_now.tzinfo is None:
            ref_now = ref_now.replace(tzinfo=UTC)

        if self.demo_mode and not self.is_authenticated():
            entries: list[HistoryEntryInput] = []
            for item in _DEMO_HISTORY_SEED:
                played_dt = ref_now - timedelta(
                    days=int(item["days_ago"]),
                    hours=int(item["hours_ago"]),
                )
                entries.append(
                    HistoryEntryInput(
                        played_at=played_dt.isoformat(),
                        video_id=str(item["video_id"]),
                        title=str(item["title"]),
                        artist=str(item["artist"]),
                        album=str(item["album"]),
                        thumbnail_url=_demo_thumbnail(str(item["video_id"])),
                    )
                )
            return entries

        client = self._get_client()
        raw_history = client.get_history()
        entries = []
        for idx, item in enumerate(raw_history):
            video_id = str(item.get("videoId") or "")
            title = str(item.get("title") or "").strip()
            if not video_id or not title:
                continue

            artists_list = item.get("artists") or []
            artist = (
                ", ".join(str(a.get("name", "")).strip() for a in artists_list if a.get("name"))
                or "Unknown Artist"
            )
            album_obj = item.get("album") or {}
            album = str(album_obj.get("name") or "") if isinstance(album_obj, dict) else ""
            thumbnails = item.get("thumbnails") or []
            thumbnail_url = str(thumbnails[-1].get("url") or "") if thumbnails else ""
            played_label = str(item.get("played") or "")
            played_dt = _parse_relative_played_at(played_label, idx, ref_now)

            entries.append(
                HistoryEntryInput(
                    played_at=played_dt.isoformat(),
                    video_id=video_id,
                    title=title,
                    artist=artist,
                    album=album,
                    thumbnail_url=thumbnail_url,
                )
            )
        return entries

    def search_song(self, query: str) -> SearchResult | None:
        """Search YouTube Music for a song and return the top match."""
        if self.demo_mode and not self.is_authenticated():
            digest = hashlib.sha256(query.encode("utf-8")).hexdigest()[:9]
            parts = query.split(" - ", 1)
            title = parts[0].strip() if parts else query
            artist = parts[1].strip() if len(parts) > 1 else "Demo Artist"
            vid = f"dm_{digest}"
            return SearchResult(
                video_id=vid,
                title=title,
                artist=artist,
                album="VibeSync Demo",
                thumbnail_url=_demo_thumbnail(vid),
                duration="3:42",
            )

        client = self._get_client()
        results = client.search(query, filter="songs", limit=3)
        for item in results:
            video_id = str(item.get("videoId") or "")
            title = str(item.get("title") or "").strip()
            if not video_id or not title:
                continue
            artists_list = item.get("artists") or []
            artist = (
                ", ".join(str(a.get("name", "")).strip() for a in artists_list if a.get("name"))
                or "Unknown Artist"
            )
            album_obj = item.get("album") or {}
            album = str(album_obj.get("name") or "") if isinstance(album_obj, dict) else ""
            thumbnails = item.get("thumbnails") or []
            thumbnail_url = str(thumbnails[-1].get("url") or "") if thumbnails else ""
            duration = str(item.get("duration") or "")
            return SearchResult(
                video_id=video_id,
                title=title,
                artist=artist,
                album=album,
                thumbnail_url=thumbnail_url,
                duration=duration,
            )
        return None

    def create_playlist(
        self,
        title: str,
        description: str,
        video_ids: list[str],
        privacy_status: PrivacyStatus = DEFAULT_PRIVACY_STATUS,
    ) -> CreatedPlaylist:
        """Create a playlist in the user's YouTube Music library and add video IDs.

        Video IDs are stripped and de-duplicated (first occurrence wins) so the
        returned `track_count` matches what YouTube Music actually stores.
        """
        clean_ids = list(dict.fromkeys(vid.strip() for vid in video_ids if vid and vid.strip()))

        if self.demo_mode and not self.is_authenticated():
            # Unique per save so repeated saves don't collide, shaped like a real ID.
            playlist_id = f"PLdemo_{uuid.uuid4().hex[:26]}"
            return CreatedPlaylist(
                playlist_id=playlist_id,
                playlist_url=build_playlist_url(playlist_id),
                privacy_status=privacy_status,
                track_count=len(clean_ids),
            )

        client = self._get_client()
        created = client.create_playlist(
            title=title,
            description=description,
            privacy_status=privacy_status,
        )
        # ytmusicapi returns the playlist ID on success and the raw response dict otherwise.
        if not isinstance(created, str) or not created.strip():
            raise YTMPlaylistError(f"YouTube Music did not return a playlist ID: {created!r}")
        playlist_id = created.strip()

        if clean_ids:
            try:
                result = client.add_playlist_items(playlist_id, clean_ids, duplicates=False)
            except Exception as exc:
                raise YTMPlaylistError(
                    f"Playlist {playlist_id} was created but adding tracks failed: {exc}"
                ) from exc
            if isinstance(result, dict) and "SUCCEEDED" not in str(result.get("status", "")):
                raise YTMPlaylistError(
                    f"Playlist {playlist_id} was created but adding tracks failed: {result!r}"
                )

        return CreatedPlaylist(
            playlist_id=playlist_id,
            playlist_url=build_playlist_url(playlist_id),
            privacy_status=privacy_status,
            track_count=len(clean_ids),
        )
