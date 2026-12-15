"""Integration tests for FastAPI endpoints in backend/main.py."""

from collections.abc import Iterator
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from backend.config import Settings, get_settings
from backend.main import create_app, get_ytm_client
from backend.ytm_client import YTMClient

_TRACKS = [
    {"video_id": "vid_a", "title": "A Walk", "artist": "Tycho", "reason": "Focus"},
    {"video_id": "vid_b", "title": "Kusanagi", "artist": "ODESZA", "reason": "Texture"},
    {"video_id": "vid_c", "title": "Teardrop", "artist": "Massive Attack", "reason": ""},
]


@pytest.fixture()
def api_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    db_file = tmp_path / "api_test.db"
    monkeypatch.setenv("DEMO_MODE", "true")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("YTM_AUTH_PATH", str(tmp_path / "missing_browser.json"))
    monkeypatch.setenv("DATABASE_PATH", str(db_file))

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        demo_mode=True,
        gemini_api_key="",
        ytm_auth_path=str(tmp_path / "missing_browser.json"),
        database_path=str(db_file),
    )
    with TestClient(app) as client:
        yield client


@pytest.fixture()
def live_api(tmp_path: Path) -> Iterator[tuple[TestClient, MagicMock]]:
    """API in live mode (DEMO_MODE=false) backed by a mocked ytmusicapi client."""
    db_file = tmp_path / "live_api_test.db"
    mock_ytm = MagicMock()
    mock_ytm.create_playlist.return_value = "PLlive1234567890"
    mock_ytm.add_playlist_items.return_value = {"status": "STATUS_SUCCEEDED"}

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        demo_mode=False,
        gemini_api_key="",
        ytm_auth_path=str(tmp_path / "missing_browser.json"),
        database_path=str(db_file),
    )
    app.dependency_overrides[get_ytm_client] = lambda: YTMClient(
        demo_mode=False, ytm_instance=mock_ytm
    )
    with TestClient(app) as client:
        yield client, mock_ytm


def test_health_endpoint(api_client: TestClient) -> None:
    resp = api_client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["demo_mode"] is True
    assert data["ytm_configured"] is False
    assert data["gemini_configured"] is False


def test_full_end_to_end_demo_flow(api_client: TestClient) -> None:
    # 1. Sync 7-day history
    sync_resp = api_client.post("/api/sync-history")
    assert sync_resp.status_code == 200
    sync_data = sync_resp.json()
    assert sync_data["fetched_count"] >= 10
    assert sync_data["inserted_count"] >= 10

    # 2. Fetch 7-day history summary
    hist_resp = api_client.get("/api/history/7d")
    assert hist_resp.status_code == 200
    hist_data = hist_resp.json()
    assert hist_data["total_plays"] >= 10
    assert len(hist_data["top_artists"]) > 0

    # 3. Generate AI vibe preview
    gen_resp = api_client.post(
        "/api/generate-preview",
        json={"seed_track": "Resonance - HOME", "mood_prompt": "late-night coding"},
    )
    assert gen_resp.status_code == 200
    gen_data = gen_resp.json()
    assert gen_data["playlist_title"]
    assert gen_data["vibe_analysis"]
    assert 15 <= len(gen_data["tracks"]) <= 25
    assert all(t["video_id"] for t in gen_data["tracks"])

    # 4. Search replacement track
    search_resp = api_client.post(
        "/api/search-track",
        json={"query": "Veridis Quo - Daft Punk"},
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["video_id"].startswith("dm_")

    # 5. Push playlist to YouTube Music (demo)
    push_resp = api_client.post(
        "/api/push-playlist",
        json={
            "playlist_title": gen_data["playlist_title"],
            "vibe_analysis": gen_data["vibe_analysis"],
            "seed_track": "Resonance - HOME",
            "mood_prompt": "late-night coding",
            "tracks": [
                {
                    "video_id": t["video_id"],
                    "title": t["title"],
                    "artist": t["artist"],
                    "reason": t["reason"],
                }
                for t in gen_data["tracks"][:5]
            ],
        },
    )
    assert push_resp.status_code == 200
    push_data = push_resp.json()
    assert push_data["playlist_id"].startswith("PLdemo_")
    assert push_data["track_count"] == 5
    assert push_data["privacy_status"] == "UNLISTED"
    assert "music.youtube.com/playlist?list=" in push_data["playlist_url"]

    # 6. List saved playlists from SQLite
    playlists_resp = api_client.get("/api/playlists")
    assert playlists_resp.status_code == 200
    playlists = playlists_resp.json()
    assert len(playlists) >= 1
    assert playlists[0]["title"] == gen_data["playlist_title"]
    assert playlists[0]["ytm_url"] == push_data["playlist_url"]
    assert playlists[0]["privacy_status"] == "UNLISTED"
    assert playlists[0]["track_count"] == 5


def test_custom_playlist_and_gemini_test_endpoints(api_client: TestClient) -> None:
    # Empty custom request -> 400
    bad_resp = api_client.post(
        "/api/custom-playlist",
        json={"vibe_description": "", "genres": [], "artists": []},
    )
    assert bad_resp.status_code == 400

    # Valid custom request in demo mode
    custom_resp = api_client.post(
        "/api/custom-playlist",
        json={
            "vibe_description": "late night synth focus",
            "genres": ["Synthwave", "Ambient"],
            "artists": ["Tycho", "HOME"],
            "track_count": 20,
            "include_history_context": True,
        },
    )
    assert custom_resp.status_code == 200
    data = custom_resp.json()
    assert data["playlist_title"]
    assert "Synthwave" in data["vibe_analysis"]
    assert len(data["tracks"]) >= 15

    # Gemini test endpoint without key reports disconnected cleanly
    gem_resp = api_client.post("/api/gemini/test")
    assert gem_resp.status_code == 200
    gem_data = gem_resp.json()
    assert gem_data["connected"] is False
    assert "No Gemini API key" in gem_data["message"]


# --- Save to YouTube Music & Share Link -------------------------------------------------


def _push_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "playlist_title": "Neon Focus",
        "vibe_analysis": "Analog synths for deep work.",
        "seed_track": "Resonance - HOME",
        "mood_prompt": "late-night coding",
        "tracks": _TRACKS,
    }
    payload.update(overrides)
    return payload


def test_push_playlist_demo_mode_defaults_to_unlisted_and_persists(
    api_client: TestClient,
) -> None:
    resp = api_client.post("/api/push-playlist", json=_push_payload())
    assert resp.status_code == 200
    data = resp.json()
    assert set(data) >= {"playlist_id", "playlist_url", "privacy_status", "track_count"}
    assert data["playlist_id"].startswith("PLdemo_")
    assert data["playlist_url"] == (
        f"https://music.youtube.com/playlist?list={data['playlist_id']}"
    )
    assert data["privacy_status"] == "UNLISTED"
    assert data["track_count"] == 3
    assert data["demo_mode"] is True

    saved = api_client.get("/api/playlists").json()
    assert saved[0]["ytm_playlist_id"] == data["playlist_id"]
    assert saved[0]["ytm_url"] == data["playlist_url"]
    assert saved[0]["privacy_status"] == "UNLISTED"
    assert saved[0]["track_count"] == 3


@pytest.mark.parametrize(
    ("sent", "expected"),
    [("PRIVATE", "PRIVATE"), ("public", "PUBLIC"), (" Unlisted ", "UNLISTED")],
)
def test_push_playlist_accepts_privacy_status_case_insensitively(
    api_client: TestClient, sent: str, expected: str
) -> None:
    resp = api_client.post("/api/push-playlist", json=_push_payload(privacy_status=sent))
    assert resp.status_code == 200
    assert resp.json()["privacy_status"] == expected
    assert api_client.get("/api/playlists").json()[0]["privacy_status"] == expected


@pytest.mark.parametrize("bad", ["SECRET", "", 1, None])
def test_push_playlist_rejects_invalid_privacy_status(api_client: TestClient, bad: object) -> None:
    resp = api_client.post("/api/push-playlist", json=_push_payload(privacy_status=bad))
    assert resp.status_code == 422
    assert api_client.get("/api/playlists").json() == []


def test_push_playlist_live_mode_creates_in_library_and_persists(
    live_api: tuple[TestClient, MagicMock],
) -> None:
    client, mock_ytm = live_api
    resp = client.post("/api/push-playlist", json=_push_payload(privacy_status="PUBLIC"))
    assert resp.status_code == 200
    data = resp.json()
    assert data == {
        "playlist_id": "PLlive1234567890",
        "playlist_url": "https://music.youtube.com/playlist?list=PLlive1234567890",
        "privacy_status": "PUBLIC",
        "track_count": 3,
        "demo_mode": False,
    }

    mock_ytm.create_playlist.assert_called_once()
    create_kwargs = mock_ytm.create_playlist.call_args.kwargs
    assert create_kwargs["title"] == "Neon Focus"
    assert create_kwargs["privacy_status"] == "PUBLIC"
    assert create_kwargs["description"].startswith("Curated by VibeSync AI.")
    mock_ytm.add_playlist_items.assert_called_once_with(
        "PLlive1234567890", ["vid_a", "vid_b", "vid_c"], duplicates=False
    )

    saved = client.get("/api/playlists").json()
    assert len(saved) == 1
    assert saved[0]["ytm_playlist_id"] == "PLlive1234567890"
    assert saved[0]["ytm_url"] == data["playlist_url"]
    assert saved[0]["privacy_status"] == "PUBLIC"
    assert [t["video_id"] for t in saved[0]["tracks"]] == ["vid_a", "vid_b", "vid_c"]


def test_push_playlist_live_mode_failure_returns_502_and_skips_persist(
    live_api: tuple[TestClient, MagicMock],
) -> None:
    client, mock_ytm = live_api
    mock_ytm.create_playlist.return_value = {"error": "quota exceeded"}

    resp = client.post("/api/push-playlist", json=_push_payload())
    assert resp.status_code == 502
    assert "did not return a playlist ID" in resp.json()["detail"]
    mock_ytm.add_playlist_items.assert_not_called()
    assert client.get("/api/playlists").json() == []


# --- Cloud Auth Protection & Runtime YTM Auth Refresh -----------------------------------


def test_api_auth_token_protects_endpoints_except_health(tmp_path: Path) -> None:
    db_file = tmp_path / "protected.db"
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        demo_mode=True,
        gemini_api_key="",
        ytm_auth_path=str(tmp_path / "missing_browser.json"),
        database_path=str(db_file),
        api_auth_token="super-secret-token",
    )

    with TestClient(app) as client:
        # Health stays open for cloud probes and advertises auth_required=True
        health_resp = client.get("/api/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["auth_required"] is True

        # Missing or wrong token rejected
        assert client.get("/api/playlists").status_code == 401
        assert (
            client.get("/api/playlists", headers={"Authorization": "Bearer wrong"}).status_code
            == 401
        )

        # Valid Bearer token or X-Api-Token accepted
        ok_bearer = client.get(
            "/api/playlists",
            headers={"Authorization": "Bearer super-secret-token"},
        )
        assert ok_bearer.status_code == 200
        ok_header = client.get(
            "/api/history/7d",
            headers={"X-Api-Token": "super-secret-token"},
        )
        assert ok_header.status_code == 200


def test_update_ytm_auth_validates_and_persists_browser_json(tmp_path: Path) -> None:
    db_file = tmp_path / "ytm_auth.db"
    auth_file = tmp_path / "nested" / "browser.json"
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        demo_mode=True,
        gemini_api_key="",
        ytm_auth_path=str(auth_file),
        database_path=str(db_file),
    )

    with TestClient(app) as client:
        assert client.get("/api/health").json()["ytm_configured"] is False

        # Reject invalid JSON and non-object JSON
        assert client.post("/api/ytm/auth", json={"auth_json": "not-json"}).status_code == 400
        assert client.post("/api/ytm/auth", json={"auth_json": '["list"]'}).status_code == 400
        assert client.post("/api/ytm/auth", json={"auth_json": "{}"}).status_code == 400

        # Valid JSON dict is persisted and reflected in /api/health
        valid_payload = '{"Cookie": "SAPISID=test", "Authorization": "SAPISIDHASH 123"}'
        resp = client.post("/api/ytm/auth", json={"auth_json": valid_payload})
        assert resp.status_code == 200
        assert resp.json()["saved"] is True
        assert auth_file.is_file()
        assert client.get("/api/health").json()["ytm_configured"] is True


def test_health_recognizes_ytm_authorization_and_cookie_env_fallback(tmp_path: Path) -> None:
    db_file = tmp_path / "hdr_auth.db"
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        demo_mode=False,
        gemini_api_key="",
        ytm_auth_path=str(tmp_path / "missing_browser.json"),
        ytm_authorization="SAPISIDHASH 123_abc",
        ytm_cookie="SAPISID=xyz",
        database_path=str(db_file),
    )

    with TestClient(app) as client:
        health = client.get("/api/health").json()
        assert health["ytm_configured"] is True
