"""Tests for coping-tool activities: start/resume, progress, complete, discard, privacy, analytics and retention."""

from datetime import timedelta

from sqlalchemy import select

from app.db.models import CopingActivity, EventLog
from app.db.types import utc_now
from app.services import coping_service
from app.services.retention import purge_expired
from tests.helpers import login, new_session, register, send


def start(client, headers, tool):
    return client.post(f"/api/coping/{tool}/start", headers=headers)


def progress(client, headers, activity_id, value):
    return client.patch(f"/api/coping/activities/{activity_id}", json={"progress": value}, headers=headers)


def complete(client, headers, activity_id, value=None):
    body = {} if value is None else {"progress": value}
    return client.post(f"/api/coping/activities/{activity_id}/complete", json=body, headers=headers)


def overview(client, headers):
    response = client.get("/api/coping", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_empty_overview(client, auth):
    assert overview(client, auth) == {"in_progress": [], "journal_draft_updated_at": None,
                                      "completed": {"breathing": 0, "grounding": 0, "journaling": 0}}


def test_coping_needs_sign_in(client):
    assert client.get("/api/coping").status_code == 401
    assert client.post("/api/coping/breathing/start").status_code == 401


def test_unknown_tool_is_rejected(client, auth):
    assert start(client, auth, "meditation").status_code == 422


def test_start_then_resume_the_same_activity(client, auth):
    first = start(client, auth, "grounding")
    assert first.status_code == 201
    body = first.json()
    assert body["tool"] == "grounding" and body["status"] == "in_progress" and body["progress"] == 0
    assert body["started_at"].endswith("Z") and body["completed_at"] is None

    again = start(client, auth, "grounding")
    assert again.status_code == 200 and again.json()["id"] == body["id"]
    assert [a["id"] for a in overview(client, auth)["in_progress"]] == [body["id"]]


def test_progress_survives_sign_out_and_sign_in(client, auth):
    activity_id = start(client, auth, "breathing").json()["id"]
    assert progress(client, auth, activity_id, 2).json()["progress"] == 2
    assert client.post("/api/auth/logout", headers=auth).status_code == 204

    token = login(client, "calm-river").json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    unfinished = overview(client, headers)["in_progress"]
    assert [(a["id"], a["tool"], a["progress"]) for a in unfinished] == [(activity_id, "breathing", 2)]
    # Starting again continues the same exercise with its progress.
    resumed = start(client, headers, "breathing").json()
    assert (resumed["id"], resumed["progress"]) == (activity_id, 2)


def test_breathing_needs_one_full_cycle(client, auth):
    activity_id = start(client, auth, "breathing").json()["id"]
    early = complete(client, auth, activity_id)
    assert early.status_code == 409 and early.json()["code"] == "activity_not_ready"
    assert overview(client, auth)["in_progress"][0]["progress"] == 0  # nothing saved by the refused request

    done = complete(client, auth, activity_id, 1)
    assert done.status_code == 200
    body = done.json()
    assert body["status"] == "completed" and body["progress"] == 1 and body["completed_at"].endswith("Z")
    assert overview(client, auth)["completed"]["breathing"] == 1


def test_grounding_can_be_completed_any_time(client, auth):
    activity_id = start(client, auth, "grounding").json()["id"]
    assert complete(client, auth, activity_id).status_code == 200
    data = overview(client, auth)
    assert data["in_progress"] == [] and data["completed"]["grounding"] == 1
    # A new start after completion is a new exercise.
    assert start(client, auth, "grounding").status_code == 201


def test_completed_activities_cannot_change(client, auth):
    activity_id = start(client, auth, "grounding").json()["id"]
    complete(client, auth, activity_id)
    for response in (progress(client, auth, activity_id, 3), complete(client, auth, activity_id),
                     client.delete(f"/api/coping/activities/{activity_id}", headers=auth)):
        assert response.status_code == 409 and response.json()["code"] == "activity_finished"
    assert overview(client, auth)["completed"]["grounding"] == 1


def test_discard_unfinished_activity(client, db_session, auth):
    activity_id = start(client, auth, "breathing").json()["id"]
    assert client.delete(f"/api/coping/activities/{activity_id}", headers=auth).status_code == 204
    assert overview(client, auth)["in_progress"] == []
    assert client.delete(f"/api/coping/activities/{activity_id}", headers=auth).status_code == 404
    events = [e.event_type for e in db_session.scalars(select(EventLog).order_by(EventLog.id))]
    assert events[-2:] == ["coping_started", "coping_discarded"]


def test_activities_are_private(client, auth):
    activity_id = start(client, auth, "breathing").json()["id"]
    other = register(client, "other-user")
    assert overview(client, other)["in_progress"] == []
    assert progress(client, other, activity_id, 5).status_code == 404
    assert complete(client, other, activity_id, 5).status_code == 404
    assert client.delete(f"/api/coping/activities/{activity_id}", headers=other).status_code == 404
    assert overview(client, auth)["in_progress"][0]["progress"] == 0


def test_journaling_count_comes_from_saved_entries(client, auth):
    client.post("/api/journal", json={"content": "Today felt lighter."}, headers=auth)
    assert overview(client, auth)["completed"]["journaling"] == 1


def test_events_name_the_tool_only(client, db_session, auth):
    activity_id = start(client, auth, "breathing").json()["id"]
    complete(client, auth, activity_id, 3)
    details = {e.event_type: e.detail for e in db_session.scalars(select(EventLog))}
    assert details["coping_started"] == "tool=breathing"
    assert details["coping_completed"] == "tool=breathing progress=3"


def test_coping_is_rate_limited(client, auth, monkeypatch):
    monkeypatch.setattr(coping_service, "COPING_UPDATES_PER_HOUR", 3)
    activity_id = start(client, auth, "breathing").json()["id"]
    assert progress(client, auth, activity_id, 1).status_code == 200
    assert progress(client, auth, activity_id, 2).status_code == 200
    response = progress(client, auth, activity_id, 3)
    assert response.status_code == 429 and response.json()["code"] == "rate_limited"


def test_admin_coping_tool_activity(client, auth, admin_auth, fake_replies):
    breathing = start(client, auth, "breathing").json()["id"]
    complete(client, auth, breathing, 2)
    other = register(client, "other-user")
    complete(client, other, start(client, other, "breathing").json()["id"], 1)
    complete(client, other, start(client, other, "grounding").json()["id"])
    start(client, auth, "grounding")  # unfinished: not counted
    client.post("/api/journal", json={"content": "A calm evening."}, headers=auth)
    send(client, auth, new_session(client, auth, type="reflection", prompt="What went well?"), "My walk.")
    new_session(client, other, type="reflection", prompt="What went well?")  # no message: not counted

    response = client.get("/api/admin/analytics", headers=admin_auth)
    assert response.status_code == 200
    assert response.json()["coping_tools"] == [
        {"tool": "breathing", "name": "Mindful Breathing", "completed": 2},
        {"tool": "grounding", "name": "Grounding Exercise", "completed": 1},
        {"tool": "reflection", "name": "Reflection Prompt", "completed": 1},
        {"tool": "journaling", "name": "Journaling", "completed": 1},
    ]
    assert "calm-river" not in response.text and "other-user" not in response.text


def test_retention_removes_old_activities(client, db_session, auth):
    old_done = start(client, auth, "grounding").json()["id"]
    complete(client, auth, old_done)
    old_unfinished = start(client, auth, "breathing").json()["id"]
    recent = start(client, auth, "grounding").json()["id"]
    long_ago = utc_now() - timedelta(days=40)
    db_session.get(CopingActivity, old_done).completed_at = long_ago
    db_session.get(CopingActivity, old_unfinished).updated_at = long_ago
    db_session.commit()

    assert purge_expired(db_session, retention_days=30) == 2
    db_session.expire_all()
    assert [a.id for a in db_session.scalars(select(CopingActivity))] == [recent]


def test_export_includes_own_activities_and_draft(client, auth):
    complete(client, auth, start(client, auth, "grounding").json()["id"])
    client.put("/api/journal/draft", json={"content": "Half a thought"}, headers=auth)
    other = register(client, "other-user")
    start(client, other, "breathing")

    exported = client.get("/api/sessions/export", headers=auth).json()
    assert [(a["tool"], a["status"]) for a in exported["coping_activities"]] == [("grounding", "completed")]
    assert exported["journal_draft"]["content"] == "Half a thought"
