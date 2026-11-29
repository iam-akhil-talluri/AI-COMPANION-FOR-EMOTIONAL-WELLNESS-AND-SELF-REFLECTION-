"""Guided coping exercises: each user's unfinished and completed breathing and grounding exercises.

Only the user's own activities are visible; admins see totals only (GET /api/admin/analytics).
"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas import ErrorResponse
from app.schemas.coping import CopingActivityOut, CopingComplete, CopingOverview, CopingProgress, CopingTool
from app.services import coping_service

router = APIRouter(prefix="/api/coping", tags=["coping"])

ACTIVITY_ERRORS = {404: {"model": ErrorResponse, "description": "Exercise not found"},
                   409: {"model": ErrorResponse, "description": "Already completed, or not ready to complete"},
                   429: {"model": ErrorResponse}}


@router.get("", response_model=CopingOverview)
def my_coping(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """Unfinished exercises (to continue where the user left off), completed counts and the journal draft time."""
    return coping_service.overview(db, user.id)


@router.post("/{tool}/start", response_model=CopingActivityOut, responses={429: {"model": ErrorResponse}})
def start_activity(tool: CopingTool, response: Response, user: User = Depends(current_user),
                   db: Session = Depends(get_db)):
    """Start the exercise, or return the unfinished one for this tool (201 when new, 200 when resumed)."""
    activity, created = coping_service.start(db, user, tool)
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return activity


@router.patch("/activities/{activity_id}", response_model=CopingActivityOut, responses=ACTIVITY_ERRORS)
def save_progress(activity_id: int, body: CopingProgress, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    return coping_service.save_progress(db, user.id, activity_id, body.progress)


@router.delete("/activities/{activity_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ACTIVITY_ERRORS)
def discard_activity(activity_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    """Discard an unfinished exercise. Completed exercises can't be discarded."""
    coping_service.discard(db, user.id, activity_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/activities/{activity_id}/complete", response_model=CopingActivityOut, responses=ACTIVITY_ERRORS)
def complete_activity(activity_id: int, body: CopingComplete | None = None, user: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    """Complete the exercise. Breathing needs at least one full cycle."""
    return coping_service.complete(db, user.id, activity_id, body.progress if body else None)
