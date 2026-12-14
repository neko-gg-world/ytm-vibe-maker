"""SQLite database layer for 7-day rolling listening history and generated playlists."""

from __future__ import annotations

import sqlite3
from collections import Counter
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path

from pydantic import BaseModel, Field


class HistoryEntryInput(BaseModel):
    """Input record for a listening history item."""

    played_at: str
    video_id: str
    title: str
    artist: str
    album: str = ""
    thumbnail_url: str = ""


class TrackSummary(BaseModel):
    """Aggregated track in the 7-day listening summary."""

    video_id: str
    title: str
    artist: str
    album: str = ""
    thumbnail_url: str = ""
    play_count: int = 1
    last_played_at: str


class ArtistSummary(BaseModel):
    """Aggregated artist in the 7-day listening summary."""

    artist: str
    play_count: int


class HistorySummary(BaseModel):
    """7-day rolling listening history summary."""

    total_plays: int = 0
    unique_tracks: int = 0
    window_start: str
    window_end: str
    top_artists: list[ArtistSummary] = Field(default_factory=list)
    tracks: list[TrackSummary] = Field(default_factory=list)


class GeneratedTrackRecord(BaseModel):
    """Track saved as part of a generated playlist."""

    video_id: str
    title: str
    artist: str
    reason: str = ""


class SavedPlaylistSummary(BaseModel):
    """Saved AI playlist persisted in SQLite."""

    id: int
    title: str
    vibe_analysis: str
    seed_track: str = ""
    mood_prompt: str = ""
    ytm_playlist_id: str = ""
    ytm_url: str = ""
    privacy_status: str = ""
    created_at: str
    track_count: int
    tracks: list[GeneratedTrackRecord] = Field(default_factory=list)


class Database:
    """SQLite persistence manager for VibeSync."""

    def __init__(self, db_path: str | Path = "vibesync.db") -> None:
        self.db_path = str(db_path)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        if self.db_path != ":memory:":
            parent = Path(self.db_path).parent
            if str(parent) not in ("", "."):
                parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_db(self) -> None:
        """Create database tables and indexes if they do not exist."""
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS listening_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    played_at TEXT NOT NULL,
                    video_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    artist TEXT NOT NULL,
                    album TEXT NOT NULL DEFAULT '',
                    thumbnail_url TEXT NOT NULL DEFAULT '',
                    UNIQUE(video_id, played_at)
                );

                CREATE INDEX IF NOT EXISTS idx_history_played_at
                    ON listening_history (played_at);

                CREATE TABLE IF NOT EXISTS generated_playlists (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    vibe_analysis TEXT NOT NULL,
                    seed_track TEXT NOT NULL DEFAULT '',
                    mood_prompt TEXT NOT NULL DEFAULT '',
                    ytm_playlist_id TEXT NOT NULL DEFAULT '',
                    ytm_url TEXT NOT NULL DEFAULT '',
                    privacy_status TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS generated_playlist_tracks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    playlist_id INTEGER NOT NULL
                        REFERENCES generated_playlists(id) ON DELETE CASCADE,
                    video_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    artist TEXT NOT NULL,
                    reason TEXT NOT NULL DEFAULT ''
                );

                CREATE INDEX IF NOT EXISTS idx_gen_tracks_playlist
                    ON generated_playlist_tracks (playlist_id);
                """
            )
            self._migrate_generated_playlists(conn)

    @staticmethod
    def _migrate_generated_playlists(conn: sqlite3.Connection) -> None:
        """Upgrade databases created before playlist links and privacy were persisted."""
        columns = {
            str(row["name"])
            for row in conn.execute("PRAGMA table_info(generated_playlists)").fetchall()
        }
        if "ytm_url" not in columns:
            if "ytm_playlist_url" in columns:
                conn.execute(
                    "ALTER TABLE generated_playlists RENAME COLUMN ytm_playlist_url TO ytm_url"
                )
            else:
                conn.execute(
                    "ALTER TABLE generated_playlists "
                    "ADD COLUMN ytm_url TEXT NOT NULL DEFAULT ''"
                )
        if "privacy_status" not in columns:
            conn.execute(
                "ALTER TABLE generated_playlists "
                "ADD COLUMN privacy_status TEXT NOT NULL DEFAULT ''"
            )

    def save_history_entries(self, entries: list[HistoryEntryInput]) -> int:
        """Insert history entries, ignoring exact (video_id, played_at) duplicates.

        Returns the number of newly inserted rows.
        """
        if not entries:
            return 0

        inserted = 0
        with self._connect() as conn:
            for entry in entries:
                cur = conn.execute(
                    """
                    INSERT OR IGNORE INTO listening_history
                        (played_at, video_id, title, artist, album, thumbnail_url)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        entry.played_at,
                        entry.video_id,
                        entry.title,
                        entry.artist,
                        entry.album,
                        entry.thumbnail_url,
                    ),
                )
                inserted += cur.rowcount
        return inserted

    def get_7d_history(
        self,
        now: datetime | None = None,
        max_frequency_weight: int = 5,
    ) -> HistorySummary:
        """Retrieve tracks from the past 7 days, deduplicating excessive plays.

        Preserves top frequency while capping single-track dominance at `max_frequency_weight`.
        """
        ref_now = now or datetime.now(UTC)
        if ref_now.tzinfo is None:
            ref_now = ref_now.replace(tzinfo=UTC)
        window_start_dt = ref_now - timedelta(days=7)
        window_start_iso = window_start_dt.isoformat()
        window_end_iso = ref_now.isoformat()

        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT played_at, video_id, title, artist, album, thumbnail_url
                FROM listening_history
                WHERE played_at >= ? AND played_at <= ?
                ORDER BY played_at DESC
                """,
                (window_start_iso, window_end_iso),
            ).fetchall()

        if not rows:
            return HistorySummary(
                total_plays=0,
                unique_tracks=0,
                window_start=window_start_iso,
                window_end=window_end_iso,
            )

        track_map: dict[str, dict[str, object]] = {}
        artist_counts: Counter[str] = Counter()

        for row in rows:
            vid = str(row["video_id"])
            title = str(row["title"])
            artist = str(row["artist"])
            played_at = str(row["played_at"])
            album = str(row["album"] or "")
            thumbnail_url = str(row["thumbnail_url"] or "")

            key = vid if vid else f"{title.lower()}::{artist.lower()}"
            if key not in track_map:
                track_map[key] = {
                    "video_id": vid,
                    "title": title,
                    "artist": artist,
                    "album": album,
                    "thumbnail_url": thumbnail_url,
                    "raw_count": 0,
                    "last_played_at": played_at,
                }
            entry = track_map[key]
            raw_count = int(entry["raw_count"]) + 1  # type: ignore[arg-type]
            entry["raw_count"] = raw_count
            if played_at > str(entry["last_played_at"]):
                entry["last_played_at"] = played_at
            if not entry["thumbnail_url"] and thumbnail_url:
                entry["thumbnail_url"] = thumbnail_url
            if not entry["album"] and album:
                entry["album"] = album

        tracks: list[TrackSummary] = []
        for item in track_map.values():
            capped_count = min(int(item["raw_count"]), max_frequency_weight)  # type: ignore[arg-type]
            artist_name = str(item["artist"])
            artist_counts[artist_name] += capped_count
            tracks.append(
                TrackSummary(
                    video_id=str(item["video_id"]),
                    title=str(item["title"]),
                    artist=artist_name,
                    album=str(item["album"]),
                    thumbnail_url=str(item["thumbnail_url"]),
                    play_count=int(item["raw_count"]),  # type: ignore[arg-type]
                    last_played_at=str(item["last_played_at"]),
                )
            )

        tracks.sort(key=lambda t: (t.play_count, t.last_played_at), reverse=True)
        top_artists = [
            ArtistSummary(artist=name, play_count=count)
            for name, count in artist_counts.most_common(10)
        ]

        return HistorySummary(
            total_plays=len(rows),
            unique_tracks=len(tracks),
            window_start=window_start_iso,
            window_end=window_end_iso,
            top_artists=top_artists,
            tracks=tracks,
        )

    def record_generated_playlist(
        self,
        title: str,
        vibe_analysis: str,
        tracks: list[GeneratedTrackRecord],
        seed_track: str = "",
        mood_prompt: str = "",
        ytm_playlist_id: str = "",
        ytm_url: str = "",
        privacy_status: str = "",
        created_at: str | None = None,
    ) -> int:
        """Persist a generated playlist and its tracks to prevent future repetition."""
        ts = created_at or datetime.now(UTC).isoformat()
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO generated_playlists
                    (title, vibe_analysis, seed_track, mood_prompt,
                     ytm_playlist_id, ytm_url, privacy_status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    title,
                    vibe_analysis,
                    seed_track,
                    mood_prompt,
                    ytm_playlist_id,
                    ytm_url,
                    privacy_status,
                    ts,
                ),
            )
            playlist_id = int(cur.lastrowid or 0)
            for track in tracks:
                conn.execute(
                    """
                    INSERT INTO generated_playlist_tracks
                        (playlist_id, video_id, title, artist, reason)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (playlist_id, track.video_id, track.title, track.artist, track.reason),
                )
            return playlist_id

    def get_previously_recommended_tracks(self, limit: int = 100) -> list[dict[str, str]]:
        """Return recently generated tracks so new playlists avoid repeating them."""
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT DISTINCT gpt.video_id, gpt.title, gpt.artist
                FROM generated_playlist_tracks gpt
                JOIN generated_playlists gp ON gp.id = gpt.playlist_id
                ORDER BY gp.created_at DESC, gpt.id DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return [
            {
                "video_id": str(r["video_id"]),
                "title": str(r["title"]),
                "artist": str(r["artist"]),
            }
            for r in rows
        ]

    def list_generated_playlists(self, limit: int = 20) -> list[SavedPlaylistSummary]:
        """Return recently generated playlists along with their tracks."""
        with self._connect() as conn:
            playlist_rows = conn.execute(
                """
                SELECT id, title, vibe_analysis, seed_track, mood_prompt,
                       ytm_playlist_id, ytm_url, privacy_status, created_at
                FROM generated_playlists
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

            results: list[SavedPlaylistSummary] = []
            for p_row in playlist_rows:
                playlist_id = int(p_row["id"])
                track_rows = conn.execute(
                    """
                    SELECT video_id, title, artist, reason
                    FROM generated_playlist_tracks
                    WHERE playlist_id = ?
                    ORDER BY id ASC
                    """,
                    (playlist_id,),
                ).fetchall()
                tracks = [
                    GeneratedTrackRecord(
                        video_id=str(t["video_id"]),
                        title=str(t["title"]),
                        artist=str(t["artist"]),
                        reason=str(t["reason"] or ""),
                    )
                    for t in track_rows
                ]
                results.append(
                    SavedPlaylistSummary(
                        id=playlist_id,
                        title=str(p_row["title"]),
                        vibe_analysis=str(p_row["vibe_analysis"]),
                        seed_track=str(p_row["seed_track"] or ""),
                        mood_prompt=str(p_row["mood_prompt"] or ""),
                        ytm_playlist_id=str(p_row["ytm_playlist_id"] or ""),
                        ytm_url=str(p_row["ytm_url"] or ""),
                        privacy_status=str(p_row["privacy_status"] or ""),
                        created_at=str(p_row["created_at"]),
                        track_count=len(tracks),
                        tracks=tracks,
                    )
                )
            return results
