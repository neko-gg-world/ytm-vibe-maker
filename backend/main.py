"""FastAPI application and REST API for VibeSync."""

from __future__ import annotations

import json
import os
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from backend.config import Settings, get_settings
from backend.db import Database, GeneratedTrackRecord, HistorySummary, SavedPlaylistSummary
from backend.vibe_engine import VibeEngine, VibeEngineError, VibePlaylistSchema
from backend.ytm_client import (
    DEFAULT_PRIVACY_STATUS,
    CreatedPlaylist,
    PrivacyStatus,
    SearchResult,
    YTMAuthError,
    YTMClient,
    YTMPlaylistError,
)


class HealthResponse(BaseModel):
    """System health and configuration status."""

    status: str = "ok"
    demo_mode: bool
    ytm_configured: bool
    gemini_configured: bool
    ytm_auth_path: str
    auth_required: bool = False


class SyncHistoryResponse(BaseModel):
    """Result of syncing listening history."""

    fetched_count: int
    inserted_count: int
    demo_mode: bool
    summary: HistorySummary


class GeneratePreviewRequest(BaseModel):
    """Request payload for generating an AI playlist preview."""

    seed_track: str = Field(default="", max_length=200)
    mood_prompt: str = Field(default="", max_length=300)


class PreviewTrack(BaseModel):
    """Resolved track in the generated playlist preview."""

    video_id: str
    title: str
    artist: str
    album: str = ""
    thumbnail_url: str = ""
    reason: str = ""
    resolved: bool = True


class GeneratePreviewResponse(BaseModel):
    """Generated playlist preview with resolved YouTube Music metadata."""

    playlist_title: str
    vibe_analysis: str
    seed_track: str = ""
    mood_prompt: str = ""
    tracks: list[PreviewTrack]
    unresolved_count: int = 0


class PushTrackInput(BaseModel):
    """Track included when pushing a playlist to YouTube Music."""

    video_id: str
    title: str
    artist: str
    reason: str = ""


class PushPlaylistRequest(BaseModel):
    """Request payload for saving a playlist to YouTube Music."""

    playlist_title: str = Field(..., min_length=1, max_length=150)
    vibe_analysis: str = Field(default="", max_length=1000)
    seed_track: str = Field(default="", max_length=200)
    mood_prompt: str = Field(default="", max_length=300)
    tracks: list[PushTrackInput] = Field(..., min_length=1)
    privacy_status: PrivacyStatus = Field(
        default=DEFAULT_PRIVACY_STATUS,
        description="YouTube Music visibility. UNLISTED (default) keeps shared links working.",
    )

    @field_validator("privacy_status", mode="before")
    @classmethod
    def _normalize_privacy_status(cls, value: object) -> object:
        """Accept case-insensitive values such as 'unlisted'."""
        return value.strip().upper() if isinstance(value, str) else value


class PushPlaylistResponse(BaseModel):
    """Response after creating a playlist in the user's YouTube Music library."""

    playlist_id: str
    playlist_url: str
    privacy_status: PrivacyStatus
    track_count: int
    demo_mode: bool


class SearchTrackRequest(BaseModel):
    """Request to search for a single replacement track."""

    query: str = Field(..., min_length=1, max_length=200)


class CustomPlaylistRequest(BaseModel):
    """Request payload for creating a custom AI playlist from vibe, genres, and artists."""

    vibe_description: str = Field(default="", max_length=500)
    genres: list[str] = Field(default_factory=list, max_length=15)
    artists: list[str] = Field(default_factory=list, max_length=15)
    track_count: int = Field(default=20, ge=15, le=25)
    include_history_context: bool = Field(default=False)


class GeminiTestResponse(BaseModel):
    """Result of testing connectivity to Gemini."""

    connected: bool
    model: str
    message: str


class YTMAuthUpdateRequest(BaseModel):
    """Request to upload or refresh YouTube Music browser.json credentials."""

    auth_json: str = Field(..., min_length=2, max_length=50000)


class YTMAuthUpdateResponse(BaseModel):
    """Result of updating YouTube Music auth credentials."""

    saved: bool
    ytm_configured: bool
    auth_path: str


def verify_api_token(
    settings: Settings = Depends(get_settings),
    authorization: str | None = Header(default=None),
    x_api_token: str | None = Header(default=None),
) -> None:
    """Enforce API_AUTH_TOKEN via Bearer or X-Api-Token header when configured."""
    expected = settings.api_auth_token.strip()
    if not expected:
        return

    provided = ""
    if authorization and authorization.lower().startswith("bearer "):
        provided = authorization[7:].strip()
    elif x_api_token:
        provided = x_api_token.strip()

    if not provided or not secrets.compare_digest(provided, expected):
        raise HTTPException(
            status_code=401,
            detail="Invalid or missing API auth token. Set your Backend Auth Token in Settings.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_db(settings: Settings = Depends(get_settings)) -> Database:
    """Provide an initialized Database instance."""
    db = Database(settings.database_path)
    db.init_db()
    return db


def get_ytm_client(settings: Settings = Depends(get_settings)) -> YTMClient:
    """Provide a YTMClient configured from settings."""
    auth_path = settings.resolve_ytm_auth_path()
    return YTMClient(
        auth_path=auth_path,
        demo_mode=settings.demo_mode,
        auth_json=settings.ytm_auth_json,
    )


def get_vibe_engine(
    settings: Settings = Depends(get_settings),
    x_gemini_api_key: str | None = Header(default=None),
) -> VibeEngine:
    """Provide a VibeEngine configured from header override or settings."""
    effective_key = (x_gemini_api_key or "").strip() or settings.gemini_api_key
    return VibeEngine(
        api_key=effective_key,
        model=settings.gemini_model,
        demo_mode=settings.demo_mode,
    )


def _resolve_plan_tracks(
    plan: VibePlaylistSchema,
    ytm: YTMClient,
) -> tuple[list[PreviewTrack], int]:
    """Resolve AI-recommended tracks to YouTube Music video IDs and thumbnails."""
    preview_tracks: list[PreviewTrack] = []
    unresolved_count = 0
    seen_video_ids: set[str] = set()

    for rec in plan.tracks:
        query = f"{rec.title} - {rec.artist}"
        try:
            match = ytm.search_song(query)
        except YTMAuthError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc

        if match is None:
            unresolved_count += 1
            continue
        if match.video_id in seen_video_ids:
            continue
        seen_video_ids.add(match.video_id)

        preview_tracks.append(
            PreviewTrack(
                video_id=match.video_id,
                title=match.title or rec.title,
                artist=match.artist or rec.artist,
                album=match.album,
                thumbnail_url=match.thumbnail_url,
                reason=rec.reason,
                resolved=True,
            )
        )
    return preview_tracks, unresolved_count


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite database on startup."""
    settings = get_settings()
    Database(settings.database_path).init_db()
    yield


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title="VibeSync API",
        description="AI YouTube Music Playlist Maker powered by Gemini and ytmusicapi",
        version="0.1.0",
        lifespan=lifespan,
    )

    origins = settings.cors_origin_list()
    allow_all = "*" in origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if allow_all else origins,
        allow_credentials=not allow_all,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health", response_model=HealthResponse)
    def health(
        cfg: Settings = Depends(get_settings),
        ytm: YTMClient = Depends(get_ytm_client),
        engine: VibeEngine = Depends(get_vibe_engine),
    ) -> HealthResponse:
        return HealthResponse(
            status="ok",
            demo_mode=cfg.demo_mode,
            ytm_configured=ytm.is_authenticated(),
            gemini_configured=engine.is_configured(),
            ytm_auth_path=cfg.ytm_auth_path,
            auth_required=bool(cfg.api_auth_token.strip()),
        )

    @app.post(
        "/api/ytm/auth",
        response_model=YTMAuthUpdateResponse,
        dependencies=[Depends(verify_api_token)],
    )
    def update_ytm_auth(
        payload: YTMAuthUpdateRequest,
        cfg: Settings = Depends(get_settings),
    ) -> YTMAuthUpdateResponse:
        try:
            parsed = json.loads(payload.auth_json)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON: {exc}") from exc
        if not isinstance(parsed, dict) or not parsed:
            raise HTTPException(
                status_code=400,
                detail="Auth payload must be a non-empty JSON object (browser.json / oauth.json).",
            )

        target = Path(cfg.ytm_auth_path)
        if str(target.parent) not in ("", "."):
            target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(parsed, indent=2), encoding="utf-8")
        if os.name != "nt":
            os.chmod(target, 0o600)

        return YTMAuthUpdateResponse(
            saved=True,
            ytm_configured=True,
            auth_path=str(target),
        )

    @app.post(
        "/api/sync-history",
        response_model=SyncHistoryResponse,
        dependencies=[Depends(verify_api_token)],
    )
    def sync_history(
        cfg: Settings = Depends(get_settings),
        db: Database = Depends(get_db),
        ytm: YTMClient = Depends(get_ytm_client),
    ) -> SyncHistoryResponse:
        try:
            entries = ytm.get_history()
        except YTMAuthError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"YT Music sync failed: {exc}") from exc

        inserted = db.save_history_entries(entries)
        summary = db.get_7d_history()
        return SyncHistoryResponse(
            fetched_count=len(entries),
            inserted_count=inserted,
            demo_mode=cfg.demo_mode and not ytm.is_authenticated(),
            summary=summary,
        )

    @app.get(
        "/api/history/7d",
        response_model=HistorySummary,
        dependencies=[Depends(verify_api_token)],
    )
    def get_7d_history(db: Database = Depends(get_db)) -> HistorySummary:
        return db.get_7d_history()

    @app.post(
        "/api/generate-preview",
        response_model=GeneratePreviewResponse,
        dependencies=[Depends(verify_api_token)],
    )
    def generate_preview(
        payload: GeneratePreviewRequest,
        db: Database = Depends(get_db),
        ytm: YTMClient = Depends(get_ytm_client),
        engine: VibeEngine = Depends(get_vibe_engine),
    ) -> GeneratePreviewResponse:
        history = db.get_7d_history()
        previously_recommended = db.get_previously_recommended_tracks()

        try:
            plan = engine.generate_playlist(
                history=history,
                seed_track=payload.seed_track,
                mood_prompt=payload.mood_prompt,
                previously_recommended=previously_recommended,
            )
        except VibeEngineError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        preview_tracks, unresolved_count = _resolve_plan_tracks(plan, ytm)

        return GeneratePreviewResponse(
            playlist_title=plan.playlist_title,
            vibe_analysis=plan.vibe_analysis,
            seed_track=payload.seed_track,
            mood_prompt=payload.mood_prompt,
            tracks=preview_tracks,
            unresolved_count=unresolved_count,
        )

    @app.post(
        "/api/custom-playlist",
        response_model=GeneratePreviewResponse,
        dependencies=[Depends(verify_api_token)],
    )
    def generate_custom_playlist(
        payload: CustomPlaylistRequest,
        db: Database = Depends(get_db),
        ytm: YTMClient = Depends(get_ytm_client),
        engine: VibeEngine = Depends(get_vibe_engine),
    ) -> GeneratePreviewResponse:
        if (
            not payload.vibe_description.strip()
            and not any(g.strip() for g in payload.genres)
            and not any(a.strip() for a in payload.artists)
        ):
            raise HTTPException(
                status_code=400,
                detail="Provide a vibe description, at least one genre, or at least one artist.",
            )

        history = db.get_7d_history() if payload.include_history_context else None
        previously_recommended = db.get_previously_recommended_tracks()

        try:
            plan = engine.generate_custom_playlist(
                vibe_description=payload.vibe_description,
                genres=payload.genres,
                artists=payload.artists,
                track_count=payload.track_count,
                history=history,
                previously_recommended=previously_recommended,
            )
        except VibeEngineError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        preview_tracks, unresolved_count = _resolve_plan_tracks(plan, ytm)
        return GeneratePreviewResponse(
            playlist_title=plan.playlist_title,
            vibe_analysis=plan.vibe_analysis,
            seed_track=", ".join(payload.artists),
            mood_prompt=payload.vibe_description or ", ".join(payload.genres),
            tracks=preview_tracks,
            unresolved_count=unresolved_count,
        )

    @app.post(
        "/api/gemini/test",
        response_model=GeminiTestResponse,
        dependencies=[Depends(verify_api_token)],
    )
    def test_gemini_connection(
        engine: VibeEngine = Depends(get_vibe_engine),
    ) -> GeminiTestResponse:
        connected, message = engine.test_connection()
        return GeminiTestResponse(
            connected=connected,
            model=engine.model,
            message=message,
        )

    @app.post(
        "/api/search-track",
        response_model=SearchResult,
        dependencies=[Depends(verify_api_token)],
    )
    def search_track(
        payload: SearchTrackRequest,
        ytm: YTMClient = Depends(get_ytm_client),
    ) -> SearchResult:
        try:
            result = ytm.search_song(payload.query)
        except YTMAuthError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc

        if result is None:
            raise HTTPException(status_code=404, detail="No matching track found on YouTube Music.")
        return result

    @app.post(
        "/api/push-playlist",
        response_model=PushPlaylistResponse,
        dependencies=[Depends(verify_api_token)],
    )
    def push_playlist(
        payload: PushPlaylistRequest,
        cfg: Settings = Depends(get_settings),
        db: Database = Depends(get_db),
        ytm: YTMClient = Depends(get_ytm_client),
    ) -> PushPlaylistResponse:
        video_ids = [t.video_id for t in payload.tracks if t.video_id.strip()]
        if not video_ids:
            raise HTTPException(status_code=400, detail="No valid video IDs to add.")

        description = (
            f"Curated by VibeSync AI. {payload.vibe_analysis}".strip()
            if payload.vibe_analysis
            else "Curated by VibeSync AI."
        )

        try:
            created: CreatedPlaylist = ytm.create_playlist(
                title=payload.playlist_title,
                description=description[:500],
                video_ids=video_ids,
                privacy_status=payload.privacy_status,
            )
        except YTMAuthError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        except YTMPlaylistError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail=f"Failed to create YouTube Music playlist: {exc}"
            ) from exc

        db.record_generated_playlist(
            title=payload.playlist_title,
            vibe_analysis=payload.vibe_analysis,
            tracks=[
                GeneratedTrackRecord(
                    video_id=t.video_id,
                    title=t.title,
                    artist=t.artist,
                    reason=t.reason,
                )
                for t in payload.tracks
            ],
            seed_track=payload.seed_track,
            mood_prompt=payload.mood_prompt,
            ytm_playlist_id=created.playlist_id,
            ytm_url=created.playlist_url,
            privacy_status=created.privacy_status,
        )

        return PushPlaylistResponse(
            playlist_id=created.playlist_id,
            playlist_url=created.playlist_url,
            privacy_status=created.privacy_status,
            track_count=created.track_count,
            demo_mode=cfg.demo_mode and not ytm.is_authenticated(),
        )

    @app.get(
        "/api/playlists",
        response_model=list[SavedPlaylistSummary],
        dependencies=[Depends(verify_api_token)],
    )
    def list_playlists(db: Database = Depends(get_db)) -> list[SavedPlaylistSummary]:
        return db.list_generated_playlists()

    return app


app = create_app()
