"""Unit tests for backend/ytm_client.py."""

from unittest.mock import MagicMock

import pytest

from backend.ytm_client import YTMAuthError, YTMClient, YTMPlaylistError


def test_demo_mode_returns_history_search_and_playlist() -> None:
    client = YTMClient(auth_path=None, demo_mode=True)
    assert client.is_authenticated() is False

    history = client.get_history()
    assert len(history) >= 10
    assert all(item.video_id and item.title and item.artist for item in history)

    found = client.search_song("Sunset Lover - Petit Biscuit")
    assert found is not None
    assert found.video_id.startswith("dm_")
    assert found.title == "Sunset Lover"
    assert found.artist == "Petit Biscuit"

    created = client.create_playlist("Demo Mix", "Test desc", ["dm_1", "dm_2", "dm_1"])
    assert created.playlist_id.startswith("PLdemo_")
    assert created.track_count == 2  # duplicate dm_1 collapsed
    assert created.privacy_status == "UNLISTED"
    assert created.playlist_url == (
        f"https://music.youtube.com/playlist?list={created.playlist_id}"
    )

    again = client.create_playlist("Demo Mix", "Test desc", ["dm_1"], privacy_status="PUBLIC")
    assert again.playlist_id != created.playlist_id
    assert again.privacy_status == "PUBLIC"


def test_live_mode_without_auth_raises() -> None:
    client = YTMClient(auth_path="nonexistent_browser.json", demo_mode=False)
    with pytest.raises(YTMAuthError):
        client.get_history()


def test_live_mode_with_mocked_ytmusic() -> None:
    mock_ytm = MagicMock()
    mock_ytm.get_history.return_value = [
        {
            "videoId": "abc123",
            "title": "Veridis Quo",
            "artists": [{"name": "Daft Punk"}],
            "album": {"name": "Discovery"},
            "thumbnails": [{"url": "https://img.example/1.jpg"}],
            "played": "Today",
        }
    ]
    mock_ytm.search.return_value = [
        {
            "videoId": "xyz789",
            "title": "A Walk",
            "artists": [{"name": "Tycho"}],
            "album": {"name": "Dive"},
            "thumbnails": [{"url": "https://img.example/2.jpg"}],
            "duration": "5:16",
        }
    ]
    mock_ytm.create_playlist.return_value = "PL_REAL_999"

    client = YTMClient(demo_mode=False, ytm_instance=mock_ytm)
    assert client.is_authenticated() is True

    history = client.get_history()
    assert len(history) == 1
    assert history[0].video_id == "abc123"
    assert history[0].artist == "Daft Punk"

    result = client.search_song("A Walk - Tycho")
    assert result is not None
    assert result.video_id == "xyz789"
    mock_ytm.search.assert_called_once_with("A Walk - Tycho", filter="songs", limit=3)

    created = client.create_playlist(
        "My Vibe", "AI mix", ["xyz789", "abc123"], privacy_status="PRIVATE"
    )
    assert created.playlist_id == "PL_REAL_999"
    assert created.track_count == 2
    assert created.privacy_status == "PRIVATE"
    assert created.playlist_url == "https://music.youtube.com/playlist?list=PL_REAL_999"
    mock_ytm.create_playlist.assert_called_once_with(
        title="My Vibe", description="AI mix", privacy_status="PRIVATE"
    )
    mock_ytm.add_playlist_items.assert_called_once_with(
        "PL_REAL_999", ["xyz789", "abc123"], duplicates=False
    )


def test_live_create_playlist_surfaces_ytmusic_error_responses() -> None:
    """ytmusicapi returns raw dicts instead of raising; those must become errors."""
    mock_ytm = MagicMock()
    mock_ytm.create_playlist.return_value = {"error": {"code": 400}}
    client = YTMClient(demo_mode=False, ytm_instance=mock_ytm)
    with pytest.raises(YTMPlaylistError, match="did not return a playlist ID"):
        client.create_playlist("Bad", "desc", ["v1"])
    mock_ytm.add_playlist_items.assert_not_called()

    mock_ytm = MagicMock()
    mock_ytm.create_playlist.return_value = "PL_PARTIAL"
    mock_ytm.add_playlist_items.return_value = {"status": "STATUS_FAILED"}
    client = YTMClient(demo_mode=False, ytm_instance=mock_ytm)
    with pytest.raises(YTMPlaylistError, match="PL_PARTIAL was created but adding tracks"):
        client.create_playlist("Partial", "desc", ["v1"])

    mock_ytm.add_playlist_items.return_value = {"status": "STATUS_SUCCEEDED"}
    ok = client.create_playlist("Partial", "desc", ["v1"])
    assert ok.playlist_id == "PL_PARTIAL"


def test_auth_json_env_config_and_validation(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, object] = {}

    class DummyYTMusic:
        def __init__(self, auth: object) -> None:
            captured["auth"] = auth

        def get_history(self) -> list[dict[str, object]]:
            return []

    monkeypatch.setattr("backend.ytm_client.YTMusic", DummyYTMusic)

    client = YTMClient(
        auth_path="missing.json",
        demo_mode=False,
        auth_json='{"Cookie": "SAPISID=abc"}',
    )
    assert client.is_authenticated() is True
    assert client.get_history() == []
    assert captured["auth"] == {"Cookie": "SAPISID=abc"}

    bad_client = YTMClient(auth_path="missing.json", demo_mode=False, auth_json="not-json")
    with pytest.raises(YTMAuthError, match="Invalid YTM_AUTH_JSON"):
        bad_client.get_history()


def test_authorization_and_cookie_fallback_builds_clean_browser_auth(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}

    class DummyYTMusic:
        def __init__(self, auth: object) -> None:
            captured["auth"] = auth

        def get_history(self) -> list[dict[str, object]]:
            return []

    monkeypatch.setattr("backend.ytm_client.YTMusic", DummyYTMusic)

    client = YTMClient(
        auth_path="missing.json",
        demo_mode=False,
        auth_json='{"Cookie": "broken unterminated',
        auth_authorization="  SAPISIDHASH 1700000000_abcdef\r\n",
        auth_cookie="  SAPISID=xyz123;\n__Secure-3PAPISID=abc456  \r\n",
    )
    assert client.is_authenticated() is True
    assert client.get_history() == []
    assert captured["auth"] == {
        "Accept": "*/*",
        "Authorization": "SAPISIDHASH 1700000000_abcdef",
        "Content-Type": "application/json",
        "Cookie": "SAPISID=xyz123;__Secure-3PAPISID=abc456",
        "X-Goog-AuthUser": "0",
        "x-origin": "https://music.youtube.com",
    }


def test_auth_json_tolerates_raw_newlines_inside_string_values(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}

    class DummyYTMusic:
        def __init__(self, auth: object) -> None:
            captured["auth"] = auth

        def get_history(self) -> list[dict[str, object]]:
            return []

    monkeypatch.setattr("backend.ytm_client.YTMusic", DummyYTMusic)

    multiline_cookie_json = (
        '{\n  "Authorization": "SAPISIDHASH 123_abc",\n'
        '  "Cookie": "SAPISID=part1;\npart2=val\r\n"\n}'
    )
    client = YTMClient(
        auth_path="missing.json",
        demo_mode=False,
        auth_json=multiline_cookie_json,
    )
    assert client.is_authenticated() is True
    assert client.get_history() == []
    assert captured["auth"] == {
        "Authorization": "SAPISIDHASH 123_abc",
        "Cookie": "SAPISID=part1;part2=val",
    }


def test_built_browser_auth_dict_is_accepted_by_real_ytmusic() -> None:
    from ytmusicapi import YTMusic
    from ytmusicapi.auth.types import AuthType

    from backend.ytm_client import build_browser_auth_dict

    headers = build_browser_auth_dict(
        "  SAPISIDHASH 1700000000_deadbeef\n",
        "__Secure-3PAPISID=fake_sapisid;\nVISITOR_INFO1_LIVE=abc  ",
    )
    ytm = YTMusic(headers)
    assert ytm.auth_type == AuthType.BROWSER
    assert ytm.sapisid == "fake_sapisid"
    assert ytm.origin == "https://music.youtube.com"
