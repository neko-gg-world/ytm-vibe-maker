"""Gemini AI Vibe Engine using google-genai structured outputs."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from backend.db import HistorySummary

logger = logging.getLogger(__name__)

FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
    "gemini-4-hydrogen",
)
RETRY_BACKOFF_SECONDS: tuple[float, ...] = (1.0, 2.0)


def _extract_status_code(exc: Exception) -> int | None:
    """Extract an HTTP status code from google-genai APIError or similar exceptions."""
    for attr in ("code", "status_code"):
        val = getattr(exc, attr, None)
        if isinstance(val, int):
            return val
    msg = str(exc).upper()
    if "503" in msg or "UNAVAILABLE" in msg or "OVERLOADED" in msg:
        return 503
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "TOO MANY REQUESTS" in msg:
        return 429
    if "404" in msg or "NOT_FOUND" in msg:
        return 404
    return None


def _is_retryable_error(exc: Exception) -> bool:
    """Return True for transient 503/429 Gemini errors worth retrying with backoff."""
    return _extract_status_code(exc) in (429, 503)


def _should_fallback_model(exc: Exception) -> bool:
    """Return True when Gemini should fall back to the next candidate model."""
    return _extract_status_code(exc) in (404, 429, 503)


class VibeEngineError(RuntimeError):
    """Raised when Gemini AI playlist generation fails."""


class RecommendedTrack(BaseModel):
    """Single AI-recommended track."""

    title: str = Field(..., description="Exact song title")
    artist: str = Field(..., description="Primary artist name")
    reason: str = Field(..., description="Brief 1-sentence reason why it fits the vibe")


class VibePlaylistSchema(BaseModel):
    """Structured output schema returned by Gemini."""

    playlist_title: str = Field(..., description="Creative, evocative playlist title")
    vibe_analysis: str = Field(
        ...,
        description="Concise 2-3 sentence analysis of the sonic mood, tempo, and genre blend",
    )
    tracks: list[RecommendedTrack] = Field(
        ...,
        min_length=15,
        max_length=25,
        description="Curated list of 20-25 recommended tracks matching the vibe",
    )


_DEMO_PLAYLIST_TRACKS: list[dict[str, str]] = [
    {
        "title": "Sunset Lover",
        "artist": "Petit Biscuit",
        "reason": "Warm downtempo electronica that bridges chillwave and indie synth textures.",
    },
    {
        "title": "A Walk",
        "artist": "Tycho",
        "reason": "Expansive analog synth arpeggios ideal for deep focus and late-night flow.",
    },
    {
        "title": "Kusanagi",
        "artist": "ODESZA",
        "reason": "Crisp percussive textures and melancholic guitar plucks.",
    },
    {
        "title": "Chamber of Reflection",
        "artist": "Mac DeMarco",
        "reason": "Hazy, chorus-drenched keys that match a nostalgic nocturnal mood.",
    },
    {
        "title": "Tech Noir",
        "artist": "GUNSHIP",
        "reason": "Cinematic retro-synthwave pulse with lush atmospheric pads.",
    },
    {
        "title": "Wait",
        "artist": "M83",
        "reason": "Slow-building shoegaze-electronic crescendo with emotional depth.",
    },
    {
        "title": "Days",
        "artist": "No Vacation",
        "reason": "Dreamy indie guitar shimmer that keeps the tempo relaxed.",
    },
    {
        "title": "Oblivion",
        "artist": "Grimes",
        "reason": "Hypnotic synth bassline paired with airy, ethereal vocals.",
    },
    {
        "title": "Taro",
        "artist": "alt-J",
        "reason": "Intricate rhythmic layering that adds organic texture to the mix.",
    },
    {
        "title": "Feel It All Around",
        "artist": "Washed Out",
        "reason": "Classic chillwave warmth with sun-faded tape saturation.",
    },
    {
        "title": "L'Amour Looks Something Like You",
        "artist": "Kate Bush",
        "reason": "Art-pop elegance that complements atmospheric electronic cuts.",
    },
    {
        "title": "Intro",
        "artist": "The xx",
        "reason": "Minimalist nocturnal guitar and sub-bass groove for seamless transitions.",
    },
    {
        "title": "Space Song",
        "artist": "Beach House",
        "reason": "Lush dream-pop organ swells that anchor the emotional core.",
    },
    {
        "title": "After Dark",
        "artist": "Mr.Kitty",
        "reason": "Driving darkwave synth pulse tailored for late-night momentum.",
    },
    {
        "title": "Breathe",
        "artist": "Télépopmusik",
        "reason": "Silky trip-hop electronics with a hypnotic, weightless vocal hook.",
    },
    {
        "title": "Gooey",
        "artist": "Glass Animals",
        "reason": "Trippy, low-slung percussive groove with warm psychedelic synths.",
    },
    {
        "title": "Teardrop",
        "artist": "Massive Attack",
        "reason": "Deep trip-hop heartbeat that grounds the playlist in moody sophistication.",
    },
    {
        "title": "Pacific Theme",
        "artist": "Broken Social Scene",
        "reason": "Instrumental post-rock build that adds cinematic lift.",
    },
    {
        "title": "Youth",
        "artist": "Daughter",
        "reason": "Reverb-soaked indie introspection with subtle dynamic swells.",
    },
    {
        "title": "Daftendirekt",
        "artist": "Daft Punk",
        "reason": "Filtered French-house pulse to keep energy subtly moving forward.",
    },
    {
        "title": "Porcelain",
        "artist": "Moby",
        "reason": "Iconic downtempo strings and breakbeats for late-hour reflection.",
    },
    {
        "title": "Something About Us",
        "artist": "Daft Punk",
        "reason": "Velvety electric piano and vocoder warmth for a smooth closing arc.",
    },
]


def _build_prompt(
    history: HistorySummary,
    seed_track: str,
    mood_prompt: str,
    previously_recommended: list[dict[str, str]],
) -> str:
    top_artists_str = ", ".join(
        f"{a.artist} ({a.play_count} plays)" for a in history.top_artists[:8]
    ) or "No recent artists"
    recent_tracks_str = "\n".join(
        f"- {t.title} — {t.artist} (played {t.play_count}x)" for t in history.tracks[:25]
    ) or "- None"

    avoid_items = previously_recommended[:40]
    avoid_str = (
        "\n".join(f"- {t['title']} — {t['artist']}" for t in avoid_items)
        if avoid_items
        else "None"
    )

    return f"""You are VibeSync, an expert music curator and sonic tastemaker.
Analyze the listener's 7-day YouTube Music history, optional current seed track,
and optional mood modifier.
Curate a cohesive playlist of 20 to 25 tracks that extends and elevates their current sonic vibe.

RULES:
1. Do NOT simply copy overplayed tracks from the 7-day history below.
2. Do NOT repeat any tracks from the previously recommended list.
3. Return between 20 and 25 distinct, real, well-known or indie-searchable tracks.
4. Keep `playlist_title` creative and concise (3-6 words).
5. Keep `vibe_analysis` to 2-3 crisp sentences covering mood, tempo, and genre blend.

7-DAY LISTENING SUMMARY:
Top Artists: {top_artists_str}
Recent Tracks (avoid repeating these directly):
{recent_tracks_str}

CURRENT VIBE SEED TRACK: {seed_track.strip() or "None specified"}
MOOD MODIFIER: {mood_prompt.strip() or "Match natural 7-day listening trajectory"}

PREVIOUSLY RECOMMENDED TRACKS TO AVOID:
{avoid_str}
"""


def _build_custom_prompt(
    vibe_description: str,
    genres: list[str],
    artists: list[str],
    track_count: int,
    history: HistorySummary | None,
    previously_recommended: list[dict[str, str]],
) -> str:
    genres_str = ", ".join(g.strip() for g in genres if g.strip()) or "Open / match the vibe"
    artists_str = (
        ", ".join(a.strip() for a in artists if a.strip()) or "Open / discover fitting artists"
    )

    history_block = ""
    if history and history.tracks:
        top_artists_str = ", ".join(a.artist for a in history.top_artists[:6])
        history_block = (
            f"\nOPTIONAL LISTENER TASTE CONTEXT (7-day top artists): {top_artists_str}\n"
        )

    avoid_items = previously_recommended[:40]
    avoid_str = (
        "\n".join(f"- {t['title']} — {t['artist']}" for t in avoid_items)
        if avoid_items
        else "None"
    )

    return f"""You are VibeSync, an expert music curator and sonic tastemaker.
Create a custom playlist tailored to the user's exact vibe description, requested genres,
and preferred or inspirational artists.

USER REQUEST:
- Vibe & Scenario Description: {vibe_description.strip() or "Balanced curated mix"}
- Requested Music Types / Genres: {genres_str}
- Requested / Inspirational Artists: {artists_str}
- Target Track Count: {track_count} (return between 15 and 25 tracks)
{history_block}
RULES:
1. Prioritize tracks by the requested artists AND closely matching sonic peers in those genres.
2. Do NOT repeat any tracks from the previously recommended list.
3. Return distinct, real, searchable YouTube Music songs.
4. Keep `playlist_title` creative and concise (3-6 words).
5. Keep `vibe_analysis` to 2-3 crisp sentences explaining the sonic mood, tempo, and artist blend.

PREVIOUSLY RECOMMENDED TRACKS TO AVOID:
{avoid_str}
"""


class VibeEngine:
    """Gemini-powered playlist recommendation engine."""

    def __init__(
        self,
        api_key: str = "",
        model: str = "gemini-3.5-flash-lite",
        demo_mode: bool = False,
        genai_client: Any | None = None,
        fallback_models: tuple[str, ...] = FALLBACK_MODELS,
        retry_backoffs: tuple[float, ...] = RETRY_BACKOFF_SECONDS,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.demo_mode = demo_mode
        self._client = genai_client
        self._fallback_models = fallback_models
        self._retry_backoffs = retry_backoffs
        self._sleep = sleep_fn

    def _candidate_models(self) -> list[str]:
        """Return deduplicated ordered model list: primary followed by fallbacks."""
        candidates = [self.model]
        for fallback in self._fallback_models:
            if fallback not in candidates:
                candidates.append(fallback)
        return candidates

    def is_configured(self) -> bool:
        """Return True if a Gemini API key or injected client is available."""
        return bool(self._client is not None or self.api_key.strip())

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        if not self.api_key.strip():
            raise VibeEngineError(
                "GEMINI_API_KEY is not configured. Add it in Settings or .env."
            )
        self._client = genai.Client(api_key=self.api_key.strip())
        return self._client

    def _generate_with_retry_and_fallback(
        self,
        contents: str,
        config: types.GenerateContentConfig,
    ) -> tuple[Any, str]:
        """Call Gemini with 1s/2s exponential backoff on 503/429 and model fallback."""
        client = self._get_client()
        last_exc: Exception | None = None

        for model_name in self._candidate_models():
            for attempt in range(len(self._retry_backoffs) + 1):
                try:
                    response = client.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=config,
                    )
                    return response, model_name
                except Exception as exc:
                    last_exc = exc
                    if _is_retryable_error(exc) and attempt < len(self._retry_backoffs):
                        delay = self._retry_backoffs[attempt]
                        logger.warning(
                            "Gemini model %s returned transient error (%s); "
                            "retrying in %.1fs (attempt %d/%d).",
                            model_name,
                            exc,
                            delay,
                            attempt + 1,
                            len(self._retry_backoffs),
                        )
                        self._sleep(delay)
                        continue
                    if _should_fallback_model(exc):
                        logger.warning(
                            "Gemini model %s unavailable (%s); trying next fallback model.",
                            model_name,
                            exc,
                        )
                        break
                    raise VibeEngineError(f"Gemini generation failed: {exc}") from exc

        raise VibeEngineError(f"Gemini generation failed: {last_exc}") from last_exc

    def test_connection(self) -> tuple[bool, str]:
        """Verify live connectivity to Gemini API (with retry and model fallback)."""
        if not self.is_configured():
            return False, "No Gemini API key configured. Add your key in Settings or .env."
        try:
            response, used_model = self._generate_with_retry_and_fallback(
                contents="Reply with OK.",
                config=types.GenerateContentConfig(max_output_tokens=10, temperature=0.0),
            )
            text = (getattr(response, "text", None) or "").strip()
            return True, f"Connected to {used_model}" + (f" ({text})" if text else "")
        except Exception as exc:
            return False, f"Gemini connection failed: {exc}"

    def _call_gemini_structured(self, prompt: str) -> VibePlaylistSchema:
        response, _used_model = self._generate_with_retry_and_fallback(
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=VibePlaylistSchema,
                temperature=0.8,
            ),
        )

        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, VibePlaylistSchema):
            return parsed

        text = getattr(response, "text", None)
        if text:
            try:
                return VibePlaylistSchema.model_validate_json(text)
            except Exception as exc:
                raise VibeEngineError(f"Invalid structured output from Gemini: {exc}") from exc

        raise VibeEngineError("Gemini returned an empty response.")

    def generate_playlist(
        self,
        history: HistorySummary,
        seed_track: str = "",
        mood_prompt: str = "",
        previously_recommended: list[dict[str, str]] | None = None,
    ) -> VibePlaylistSchema:
        """Generate a structured 20-25 track playlist matching the user's vibe."""
        avoid_list = previously_recommended or []

        if self.demo_mode and not self.is_configured():
            return self._generate_demo_playlist(history, seed_track, mood_prompt, avoid_list)

        prompt = _build_prompt(history, seed_track, mood_prompt, avoid_list)
        return self._call_gemini_structured(prompt)

    def generate_custom_playlist(
        self,
        vibe_description: str,
        genres: list[str] | None = None,
        artists: list[str] | None = None,
        track_count: int = 20,
        history: HistorySummary | None = None,
        previously_recommended: list[dict[str, str]] | None = None,
    ) -> VibePlaylistSchema:
        """Generate a custom playlist from free-text vibe, genres, and target artists."""
        clean_genres = [g.strip() for g in (genres or []) if g.strip()]
        clean_artists = [a.strip() for a in (artists or []) if a.strip()]
        avoid_list = previously_recommended or []
        clamped_count = max(15, min(25, track_count))

        if self.demo_mode and not self.is_configured():
            return self._generate_demo_custom_playlist(
                vibe_description=vibe_description,
                genres=clean_genres,
                artists=clean_artists,
                track_count=clamped_count,
                avoid_list=avoid_list,
            )

        prompt = _build_custom_prompt(
            vibe_description=vibe_description,
            genres=clean_genres,
            artists=clean_artists,
            track_count=clamped_count,
            history=history,
            previously_recommended=avoid_list,
        )
        return self._call_gemini_structured(prompt)

    def _generate_demo_custom_playlist(
        self,
        vibe_description: str,
        genres: list[str],
        artists: list[str],
        track_count: int,
        avoid_list: list[dict[str, str]],
    ) -> VibePlaylistSchema:
        avoid_keys = {
            f"{t.get('title', '').lower()}::{t.get('artist', '').lower()}" for t in avoid_list
        }
        custom_tracks: list[RecommendedTrack] = []
        for idx, artist_name in enumerate(artists[:5]):
            custom_tracks.append(
                RecommendedTrack(
                    title=f"{artist_name} Signature Cut #{idx + 1}",
                    artist=artist_name,
                    reason=f"Selected directly from your requested artist '{artist_name}'.",
                )
            )

        for item in _DEMO_PLAYLIST_TRACKS:
            if len(custom_tracks) >= track_count:
                break
            key = f"{item['title'].lower()}::{item['artist'].lower()}"
            if key in avoid_keys:
                continue
            custom_tracks.append(RecommendedTrack(**item))

        while len(custom_tracks) < 15:
            item = _DEMO_PLAYLIST_TRACKS[len(custom_tracks) % len(_DEMO_PLAYLIST_TRACKS)]
            custom_tracks.append(RecommendedTrack(**item))

        genre_label = ", ".join(genres) if genres else "eclectic electronic & indie"
        artist_label = ", ".join(artists) if artists else "curated sonic peers"
        vibe_label = vibe_description.strip() or "Custom AI Vibe"
        short_title = (
            " ".join(vibe_label.split()[:3]).title()
            if vibe_description.strip()
            else (f"{artists[0]} & Friends" if artists else "Custom Vibe Mix")
        )

        return VibePlaylistSchema(
            playlist_title=f"{short_title} Mix",
            vibe_analysis=(
                f"Custom-built around '{vibe_label}' blending {genre_label} "
                f"with textures inspired by {artist_label}."
            ),
            tracks=custom_tracks[:track_count],
        )

    def _generate_demo_playlist(
        self,
        history: HistorySummary,
        seed_track: str,
        mood_prompt: str,
        avoid_list: list[dict[str, str]],
    ) -> VibePlaylistSchema:
        mood_label = mood_prompt.strip() or "Nocturnal Synth & Indie Drift"
        seed_note = f" Anchored around '{seed_track.strip()}'." if seed_track.strip() else ""
        top_artist = history.top_artists[0].artist if history.top_artists else "ambient synth"

        avoid_keys = {
            f"{t.get('title', '').lower()}::{t.get('artist', '').lower()}" for t in avoid_list
        }
        history_keys = {f"{t.title.lower()}::{t.artist.lower()}" for t in history.tracks}

        filtered = [
            RecommendedTrack(**item)
            for item in _DEMO_PLAYLIST_TRACKS
            if f"{item['title'].lower()}::{item['artist'].lower()}" not in avoid_keys
            and f"{item['title'].lower()}::{item['artist'].lower()}" not in history_keys
        ]
        # Ensure at least 20 tracks even if history overlapped heavily
        if len(filtered) < 20:
            filtered = [RecommendedTrack(**item) for item in _DEMO_PLAYLIST_TRACKS]

        title_prefix = mood_prompt.strip().title() if mood_prompt.strip() else "Midnight Neon"
        return VibePlaylistSchema(
            playlist_title=f"{title_prefix} Echoes",
            vibe_analysis=(
                f"Blending atmospheric synthwave, downtempo electronica, and dream-pop inspired "
                f"by your recent {top_artist} rotation.{seed_note} Expect steady 95-115 BPM "
                f"grooves with warm analog textures tailored for '{mood_label}'."
            ),
            tracks=filtered[:22],
        )
