"""
Pydantic models shared across the LoadBlast backend.

These define:
  - TestConfig: what the user submits to start a load test
  - MetricSnapshot / StatusMessage: what gets streamed over the WebSocket

Keeping these in one file means the WebSocket message shapes are the
single source of truth that the frontend TypeScript types should mirror
(see frontend/types/loadtest.ts).
"""

from __future__ import annotations

import ipaddress
import re
from enum import Enum
from typing import Literal, Optional
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator

# ---------------------------------------------------------------------------
# Safety: block obviously dangerous targets.
# This is intentionally a basic guard, not a comprehensive SSRF defense —
# documented as a scope decision in the PRD (Section 5, Safety).
# ---------------------------------------------------------------------------
BLOCKED_HOSTS = {
    "169.254.169.254",  # cloud metadata endpoint (AWS/GCP/Azure)
    "metadata.google.internal",
}
BLOCKED_HOST_PATTERNS = [
    re.compile(r"^localhost$", re.IGNORECASE),
    re.compile(r"^127\."),
    re.compile(r"^0\.0\.0\.0$"),
    re.compile(r"^::1$"),
]


def is_blocked_target(url: str) -> bool:
    """Return True if the target URL points at a disallowed host."""
    try:
        host = urlparse(url).hostname or ""
    except Exception:
        return True

    if host in BLOCKED_HOSTS:
        return True
    if any(p.match(host) for p in BLOCKED_HOST_PATTERNS):
        return True

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local:
            return True
    except ValueError:
        pass  # not a raw IP — that's fine, it's a hostname

    return False


class HttpMethod(str, Enum):
    GET = "GET"
    POST = "POST"
    PUT = "PUT"
    DELETE = "DELETE"


class TestConfig(BaseModel):
    """User-submitted configuration for a load test run."""

    target_url: str = Field(..., description="Full URL to send requests to")
    method: HttpMethod = Field(default=HttpMethod.GET)
    concurrency: int = Field(..., ge=1, le=500, description="Max in-flight requests")
    duration_seconds: int = Field(..., ge=1, le=120, description="How long the test runs")
    ramp_up_seconds: int = Field(
        default=0,
        ge=0,
        le=60,
        description="If >0, concurrency ramps linearly from 1 to `concurrency` over this many seconds",
    )
    request_timeout_seconds: float = Field(default=10.0, ge=1.0, le=30.0)

    @field_validator("target_url")
    @classmethod
    def validate_target_url(cls, v: str) -> str:
        parsed = urlparse(v)
        if parsed.scheme not in ("http", "https"):
            raise ValueError("target_url must start with http:// or https://")
        if not parsed.hostname:
            raise ValueError("target_url must include a hostname")
        if is_blocked_target(v):
            raise ValueError(
                "target_url points at a disallowed host (localhost, private IP, "
                "or cloud metadata endpoint)"
            )
        return v

    @field_validator("ramp_up_seconds")
    @classmethod
    def ramp_up_must_fit_in_duration(cls, v: int, info) -> int:
        duration = info.data.get("duration_seconds")
        if duration is not None and v > duration:
            raise ValueError("ramp_up_seconds cannot exceed duration_seconds")
        return v


class TestState(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    STOPPED = "stopped"
    ERROR = "error"


class MetricSnapshot(BaseModel):
    """Broadcast over the WebSocket roughly every 500ms while a test runs."""

    type: Literal["snapshot"] = "snapshot"
    test_id: str
    elapsed_s: float
    rps: float
    p50_ms: float
    p90_ms: float
    p99_ms: float
    error_rate: float
    total_requests: int
    active_requests: int


class StatusMessage(BaseModel):
    """Broadcast on state transitions (running -> completed/stopped/error)."""

    type: Literal["status"] = "status"
    test_id: str
    state: TestState
    detail: Optional[str] = None


class TestSummary(BaseModel):
    """Returned by GET /tests/{id} and as the final WebSocket payload."""

    test_id: str
    state: TestState
    config: TestConfig
    elapsed_s: float
    total_requests: int
    total_errors: int
    rps: float
    p50_ms: float
    p90_ms: float
    p99_ms: float
    error_rate: float
