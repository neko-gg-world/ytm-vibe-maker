"""Unit tests for backend/vibe_engine.py."""

from unittest.mock import MagicMock

import pytest

from backend.db import ArtistSummary, HistorySummary, TrackSummary
from backend.vibe_engine import RecommendedTrack, VibeEngine, VibeEngineError, VibePlaylistSchema


def _sample_history() -> HistorySummary:
    return HistorySummary(
        total_plays=4,
        unique_tracks=2,
        window_start="2026-12-04T00:00:00+00:00",
        window_end="2026-12-11T00:00:00+00:00",
        top_artists=[ArtistSummary(artist="M83", play_count=3)],
        tracks=[
            TrackSummary(
                video_id="v1",
                title="Midnight City",
                artist="M83",
                play_count=3,
                last_played_at="2026-12-10T10:00:00+00:00",
            )
        ],
    )


def test_demo_mode_generates_20_plus_tracks() -> None:
    engine = VibeEngine(api_key="", demo_mode=True)
    result = engine.generate_playlist(
        history=_sample_history(),
        seed_track="Resonance - HOME",
        mood_prompt="late-night coding",
        previously_recommended=[
            {"video_id": "x", "title": "Sunset Lover", "artist": "Petit Biscuit"}
        ],
    )
    assert result.playlist_title
    assert "late-night coding" in result.vibe_analysis
    assert 20 <= len(result.tracks) <= 25
    assert all(t.title != "Sunset Lover" for t in result.tracks)


def test_missing_api_key_in_live_mode_raises() -> None:
    engine = VibeEngine(api_key="", demo_mode=False)
    with pytest.raises(VibeEngineError):
        engine.generate_playlist(history=_sample_history())


def test_live_mode_with_mocked_gemini_client() -> None:
    fake_tracks = [
        RecommendedTrack(title=f"Track {i}", artist=f"Artist {i}", reason="Fits vibe")
        for i in range(20)
    ]
    fake_schema = VibePlaylistSchema(
        playlist_title="Neon Horizon",
        vibe_analysis="Crisp analog synthwave and warm basslines.",
        tracks=fake_tracks,
    )
    mock_response = MagicMock()
    mock_response.parsed = fake_schema

    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = mock_response

    engine = VibeEngine(api_key="fake-key", demo_mode=False, genai_client=mock_client)
    result = engine.generate_playlist(
        history=_sample_history(),
        seed_track="Nightcall - Kavinsky",
        mood_prompt="chill drive",
    )

    assert result.playlist_title == "Neon Horizon"
    assert len(result.tracks) == 20
    mock_client.models.generate_content.assert_called_once()


def test_custom_playlist_demo_mode_uses_artists_and_vibe() -> None:
    engine = VibeEngine(api_key="", demo_mode=True)
    result = engine.generate_custom_playlist(
        vibe_description="rainy midnight neon drive",
        genres=["Synthwave", "Chillwave"],
        artists=["The Midnight", "Kavinsky"],
        track_count=20,
    )
    assert result.playlist_title
    assert "Synthwave" in result.vibe_analysis
    assert "The Midnight" in result.vibe_analysis
    assert len(result.tracks) == 20
    assert any(t.artist == "The Midnight" for t in result.tracks)


def test_custom_playlist_live_mode_with_mocked_gemini() -> None:
    fake_tracks = [
        RecommendedTrack(title=f"Custom {i}", artist="The Midnight", reason="Synthwave match")
        for i in range(20)
    ]
    fake_schema = VibePlaylistSchema(
        playlist_title="Tokyo Neon Cruising",
        vibe_analysis="Lush sax-infused synthwave with crisp nocturnal drums.",
        tracks=fake_tracks,
    )
    mock_response = MagicMock()
    mock_response.parsed = fake_schema
    mock_response.text = "OK"

    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = mock_response

    engine = VibeEngine(api_key="fake-key", demo_mode=False, genai_client=mock_client)
    connected, msg = engine.test_connection()
    assert connected is True
    assert "Connected" in msg

    result = engine.generate_custom_playlist(
        vibe_description="Tokyo midnight drive",
        genres=["Synthwave"],
        artists=["The Midnight"],
        track_count=20,
    )
    assert result.playlist_title == "Tokyo Neon Cruising"
    assert len(result.tracks) == 20
