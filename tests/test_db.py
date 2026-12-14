"""Unit tests for backend/db.py."""

import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path

from backend.db import Database, GeneratedTrackRecord, HistoryEntryInput


def test_save_and_get_7d_history_filters_old_and_deduplicates(temp_db: Database) -> None:
    now = datetime(2026, 12, 11, 12, 0, 0, tzinfo=UTC)
    entries = [
        # 8 days ago -> should be excluded
        HistoryEntryInput(
            played_at=(now - timedelta(days=8)).isoformat(),
            video_id="old_1",
            title="Old Song",
            artist="Old Artist",
        ),
        # Played 6 times in last 7 days -> should aggregate and cap artist weight
        *[
            HistoryEntryInput(
                played_at=(now - timedelta(hours=i + 1)).isoformat(),
                video_id="vid_repeat",
                title="Resonance",
                artist="HOME",
                album="Odyssey",
            )
            for i in range(6)
        ],
        # Duplicate exact timestamp -> should be ignored by UNIQUE(video_id, played_at)
        HistoryEntryInput(
            played_at=(now - timedelta(hours=1)).isoformat(),
            video_id="vid_repeat",
            title="Resonance",
            artist="HOME",
        ),
        # Another artist played twice
        HistoryEntryInput(
            played_at=(now - timedelta(days=2)).isoformat(),
            video_id="vid_m83",
            title="Midnight City",
            artist="M83",
        ),
        HistoryEntryInput(
            played_at=(now - timedelta(days=3)).isoformat(),
            video_id="vid_m83",
            title="Midnight City",
            artist="M83",
        ),
    ]

    inserted = temp_db.save_history_entries(entries)
    assert inserted == 9  # 1 old + 6 repeat + 2 m83 (1 exact dup ignored)

    summary = temp_db.get_7d_history(now=now, max_frequency_weight=4)
    assert summary.total_plays == 8  # excludes old_1
    assert summary.unique_tracks == 2
    assert summary.tracks[0].title == "Resonance"
    assert summary.tracks[0].play_count == 6
    assert summary.tracks[1].title == "Midnight City"
    assert summary.tracks[1].play_count == 2
    # Artist frequency capped at max_frequency_weight=4
    assert summary.top_artists[0].artist == "HOME"
    assert summary.top_artists[0].play_count == 4


def test_record_and_retrieve_previously_recommended_tracks(temp_db: Database) -> None:
    playlist_id = temp_db.record_generated_playlist(
        title="Neon Drive",
        vibe_analysis="Synthwave nocturnal vibe",
        tracks=[
            GeneratedTrackRecord(
                video_id="v1",
                title="Tech Noir",
                artist="GUNSHIP",
                reason="Matches synth mood",
            ),
            GeneratedTrackRecord(
                video_id="v2",
                title="Nightcall",
                artist="Kavinsky",
                reason="Classic drive track",
            ),
        ],
        seed_track="Resonance - HOME",
        mood_prompt="late-night drive",
        ytm_playlist_id="PL123",
        ytm_url="https://music.youtube.com/playlist?list=PL123",
        privacy_status="UNLISTED",
    )
    assert playlist_id > 0

    prev = temp_db.get_previously_recommended_tracks()
    titles = {item["title"] for item in prev}
    assert titles == {"Tech Noir", "Nightcall"}

    saved = temp_db.list_generated_playlists()
    assert len(saved) == 1
    assert saved[0].title == "Neon Drive"
    assert saved[0].track_count == 2
    assert saved[0].ytm_playlist_id == "PL123"
    assert saved[0].ytm_url == "https://music.youtube.com/playlist?list=PL123"
    assert saved[0].privacy_status == "UNLISTED"
    assert [t.title for t in saved[0].tracks] == ["Tech Noir", "Nightcall"]


def test_init_db_migrates_legacy_playlist_url_column(tmp_path: Path) -> None:
    """Databases created before link/privacy persistence keep their saved links."""
    db_file = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_file)
    conn.executescript(
        """
        CREATE TABLE generated_playlists (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            vibe_analysis TEXT NOT NULL,
            seed_track TEXT NOT NULL DEFAULT '',
            mood_prompt TEXT NOT NULL DEFAULT '',
            ytm_playlist_id TEXT NOT NULL DEFAULT '',
            ytm_playlist_url TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        INSERT INTO generated_playlists
            (title, vibe_analysis, ytm_playlist_id, ytm_playlist_url, created_at)
        VALUES
            ('Old Mix', 'legacy', 'PLold', 'https://music.youtube.com/playlist?list=PLold',
             '2026-12-01T00:00:00+00:00');
        """
    )
    conn.commit()
    conn.close()

    db = Database(db_file)
    db.init_db()
    db.init_db()  # idempotent

    saved = db.list_generated_playlists()
    assert len(saved) == 1
    assert saved[0].ytm_url == "https://music.youtube.com/playlist?list=PLold"
    assert saved[0].privacy_status == ""

    check = sqlite3.connect(db_file)
    columns = {row[1] for row in check.execute("PRAGMA table_info(generated_playlists)")}
    check.close()
    assert {"ytm_url", "privacy_status"} <= columns
    assert "ytm_playlist_url" not in columns
