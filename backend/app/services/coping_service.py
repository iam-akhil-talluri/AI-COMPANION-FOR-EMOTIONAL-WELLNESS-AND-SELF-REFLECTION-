"""Guided coping exercises (Coping Tools > Mindful Breathing and Grounding).

    start     -> the tool's unfinished activity if there is one (resume), otherwise a new one
    progress  -> saves full breathing cycles / grounding steps, so it survives sign-out and restarts
    complete  -> counted in My Insights and the admin Coping Tool Activity card
    discard   -> deletes an unfinished activity (e.g. breathing stopped before a full cycle)

No AI is involved and no text is stored: only the tool, progress and times. Activities belong to
their user (others get 404), are included in the export and are removed by the retention job.
Events are logged with the tool name only.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import CopingActivity, JournalDraft, User
from app.db.types import utc_now
from app.errors import AppError
from app.services.event_log import log_event
from app.services.journal_service import count_entries
from app.services.rate_limiter import limiter

# A breathing exercise counts as completed after this many full box-breathing cycles (16 seconds each).
MIN_BREATHING_CYCLES = 1
# Start, progress, complete and discard requests per user per hour (progress is saved once per cycle).
COPING_UPDATES_PER_HOUR = 600

_RATE_LIMITED = "You're updating coping exercises very quickly. Please try again in a little while."


def _check_rate(db: Session, user_id: int) -> None:
    if not limiter.allow(f"coping:user:{user_id}", COPING_UPDATES_PER_HOUR, 3600):
        log_event(db, "rate_limit_triggered", level="warning", detail="coping")
        db.commit()
        raise AppError("rate_limited", 429, _RATE_LIMITED, headers={"Retry-After": "3600"})


def _unfinished(activity: CopingActivity) -> None:
    if activity.status != "in_progress":
        raise AppError("activity_finished", 409, "This exercise is already completed.")


def in_progress(db: Session, user_id: int) -> list[CopingActivity]:
    stmt = (select(CopingActivity)
            .where(CopingActivity.user_id == user_id, CopingActivity.status == "in_progress")
            .order_by(CopingActivity.updated_at.desc(), CopingActivity.id.desc()))
    return list(db.scalars(stmt))


def completed_counts(db: Session, user_id: int) -> dict[str, int]:
    rows = db.execute(select(CopingActivity.tool, func.count(CopingActivity.id))
                      .where(CopingActivity.user_id == user_id, CopingActivity.status == "completed")
                      .group_by(CopingActivity.tool)).all()
    counts = {"breathing": 0, "grounding": 0, **dict(rows)}
    return {**counts, "journaling": count_entries(db, user_id)}


def overview(db: Session, user_id: int) -> dict:
    draft = db.scalar(select(JournalDraft).where(JournalDraft.user_id == user_id))
    return {"in_progress": in_progress(db, user_id), "completed": completed_counts(db, user_id),
            "journal_draft_updated_at": draft.updated_at if draft else None}


def get_activity(db: Session, user_id: int, activity_id: int) -> CopingActivity:
    """The user's activity. Unknown and other users' activities are both 404."""
    activity = db.get(CopingActivity, activity_id)
    if activity is None or activity.user_id != user_id:
        raise AppError("not_found", 404, "Coping exercise not found.")
    return activity


def start(db: Session, user: User, tool: str) -> tuple[CopingActivity, bool]:
    """Resume the tool's unfinished activity, or start one. Returns (activity, created)."""
    _check_rate(db, user.id)
    existing = db.scalar(select(CopingActivity)
                         .where(CopingActivity.user_id == user.id, CopingActivity.tool == tool,
                                CopingActivity.status == "in_progress")
                         .order_by(CopingActivity.id.desc()).limit(1))
    if existing is not None:
        return existing, False
    activity = CopingActivity(user_id=user.id, tool=tool)
    db.add(activity)
    log_event(db, "coping_started", detail=f"tool={tool}")
    db.commit()
    db.refresh(activity)
    return activity, True


def save_progress(db: Session, user_id: int, activity_id: int, progress: int) -> CopingActivity:
    activity = get_activity(db, user_id, activity_id)
    _unfinished(activity)
    _check_rate(db, user_id)
    activity.progress = progress
    activity.updated_at = utc_now()
    db.commit()
    return activity


def complete(db: Session, user_id: int, activity_id: int, progress: int | None = None) -> CopingActivity:
    activity = get_activity(db, user_id, activity_id)
    _unfinished(activity)
    _check_rate(db, user_id)
    if progress is not None:
        activity.progress = progress
    if activity.tool == "breathing" and activity.progress < MIN_BREATHING_CYCLES:
        raise AppError("activity_not_ready", 409,
                       "Complete at least one full breathing cycle before finishing the exercise.")
    now = utc_now()
    activity.status, activity.updated_at, activity.completed_at = "completed", now, now
    log_event(db, "coping_completed", detail=f"tool={activity.tool} progress={activity.progress}")
    db.commit()
    return activity


def discard(db: Session, user_id: int, activity_id: int) -> None:
    """Delete an unfinished activity. Completed ones stay counted."""
    activity = get_activity(db, user_id, activity_id)
    _unfinished(activity)
    _check_rate(db, user_id)
    tool = activity.tool
    db.delete(activity)
    log_event(db, "coping_discarded", detail=f"tool={tool}")
    db.commit()


def export_activities(db: Session, user_id: int) -> list[CopingActivity]:
    stmt = (select(CopingActivity).where(CopingActivity.user_id == user_id)
            .order_by(CopingActivity.started_at.desc(), CopingActivity.id.desc()))
    return list(db.scalars(stmt))
