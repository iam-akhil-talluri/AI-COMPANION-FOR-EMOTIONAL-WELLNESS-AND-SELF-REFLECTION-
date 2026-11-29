/*
  COPING SERVICE

  Guided coping exercises (Coping Tools > Mindful Breathing and Grounding) through the FastAPI backend,
  so progress and completed counts survive sign-out, other devices and server restarts.
    GET    /api/coping                                  unfinished exercises, completed counts, draft time
    POST   /api/coping/{tool}/start                     start, or resume the tool's unfinished exercise
    PATCH  /api/coping/activities/{id}                  save progress (full breathing cycles)
    POST   /api/coping/activities/{id}/complete         complete (breathing needs one full cycle)
    DELETE /api/coping/activities/{id}                  discard an unfinished exercise
  No AI is involved and no text is stored. The exercises still work when the server can't be reached;
  they just aren't saved.
*/

import { apiRequest } from './apiClient'

// Full box-breathing cycles (4 x 4 seconds) needed for a breathing exercise to count as completed.
export const MIN_BREATHING_CYCLES = 1

function toUiActivity(activity) {
  return {
    id: activity.id,
    tool: activity.tool,
    status: activity.status,
    progress: activity.progress,
    startedAt: activity.started_at,
    updatedAt: activity.updated_at,
    completedAt: activity.completed_at
  }
}

// Resolves to { inProgress, completed: { breathing, grounding, journaling }, journalDraftUpdatedAt }.
export async function getCoping() {
  const data = await apiRequest('/api/coping')
  return {
    inProgress: data.in_progress.map(toUiActivity),
    completed: data.completed,
    journalDraftUpdatedAt: data.journal_draft_updated_at
  }
}

export async function startCoping(tool) {
  return toUiActivity(await apiRequest(`/api/coping/${encodeURIComponent(tool)}/start`, { method: 'POST' }))
}

export async function saveCopingProgress(activityId, progress) {
  const data = await apiRequest(`/api/coping/activities/${encodeURIComponent(activityId)}`, {
    method: 'PATCH',
    body: { progress }
  })
  return toUiActivity(data)
}

export async function completeCoping(activityId, progress = null) {
  const data = await apiRequest(`/api/coping/activities/${encodeURIComponent(activityId)}/complete`, {
    method: 'POST',
    body: progress === null ? {} : { progress }
  })
  return toUiActivity(data)
}

export async function discardCoping(activityId) {
  await apiRequest(`/api/coping/activities/${encodeURIComponent(activityId)}`, { method: 'DELETE' })
}
