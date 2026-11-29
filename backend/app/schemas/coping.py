from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

CopingTool = Literal["breathing", "grounding"]


class CopingActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tool: CopingTool
    status: Literal["in_progress", "completed"]
    # breathing: full cycles done. grounding: steps done (0-5).
    progress: int
    started_at: datetime
    updated_at: datetime
    completed_at: datetime | None


class CopingProgress(BaseModel):
    progress: int = Field(ge=0, le=10000)


class CopingComplete(BaseModel):
    # Optional final progress, saved with the completion.
    progress: int | None = Field(default=None, ge=0, le=10000)


class CopingCounts(BaseModel):
    """The user's completed exercises (within the retention period) and saved journal entries."""

    breathing: int
    grounding: int
    journaling: int


class CopingOverview(BaseModel):
    # Exercises started but not finished, newest first (at most one per tool).
    in_progress: list[CopingActivityOut]
    completed: CopingCounts
    # When the unsaved journal draft was last saved; null when there is none.
    journal_draft_updated_at: datetime | None = None


class CopingToolCount(BaseModel):
    """Admin analytics: completions of one tool across all users in the period. No user data."""

    tool: Literal["breathing", "grounding", "reflection", "journaling"]
    name: str
    completed: int
