from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class SessionCreate(BaseModel):
    type: Literal["conversation", "reflection"] = "conversation"
    prompt: str | None = Field(default=None, max_length=300)
    title: str | None = Field(default=None, max_length=160)


class SessionSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    type: str
    title: str | None
    prompt: str | None
    created_at: datetime
    last_active: datetime
    message_count: int
    # The session's safety-checked memory note, used as the History preview (null until written).
    summary: str | None = None


class SupportResource(BaseModel):
    """A reviewed support resource (helpline or emergency service)."""

    id: str
    name: str
    description: str
    action_label: str
    href: str


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime
    # Support resources that were shown with this reply (support and crisis replies), else [].
    resources: list[SupportResource] = Field(default_factory=list)


class SessionDetail(SessionSummary):
    messages: list[MessageOut]


class ExportedJournalEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    prompt: str | None
    content: str
    created_at: datetime


class ExportedJournalDraft(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    prompt: str | None
    content: str
    updated_at: datetime


class ExportedCopingActivity(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tool: str
    status: str
    progress: int
    started_at: datetime
    completed_at: datetime | None


class HistoryExport(BaseModel):
    """Everything in the user's History, journal and coping tools, for download."""

    exported_at: datetime
    username: str
    sessions: list[SessionDetail]
    journal: list[ExportedJournalEntry] = Field(default_factory=list)
    journal_draft: ExportedJournalDraft | None = None
    coping_activities: list[ExportedCopingActivity] = Field(default_factory=list)


class MessageCreate(BaseModel):
    # Hard upper bound; MAX_MESSAGE_CHARS is enforced in the chat service.
    content: str = Field(min_length=1, max_length=20000)


class ChatResponse(BaseModel):
    session_id: str
    # ok: normal reply. support: also show `resources`. crisis: open the crisis resources screen.
    status: Literal["ok", "support", "crisis"] = "ok"
    response: str
    # Risk level from the safety check (low | moderate | elevated | high); null if not checked.
    risk_level: Literal["low", "moderate", "elevated", "high"] | None = None
    resources: list[SupportResource] = Field(default_factory=list)
    created_at: datetime
