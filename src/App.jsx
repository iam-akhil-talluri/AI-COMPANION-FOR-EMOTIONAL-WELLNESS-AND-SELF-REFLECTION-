// IT 7993 CAPSTONE - FALL 2026
//Title: AI COMPANION FOR EMOTIONAL WELLNESS & SELF-REFLECTION
//Project Sponsor: Capgemini America, Inc.
//Instructor: Dr. Ying Xie
//Team P05-01: Shaheed Campbell, Cynthia Lakshminarayanan, Emmanuel Kofi Mensah, Korey Owens, Akhil Sai Talluri


/*
============================================================
BACKEND / AI INTEGRATION MAP
============================================================

Requests go to the FastAPI backend through src/services/.
The backend is the security boundary: it checks the signed-in user,
the admin role and session ownership on every request.
Full details: backend/docs/frontend-integration.md

1. AUTHENTICATION (services/authService.js)            CONNECTED
   POST /api/auth/login, POST /api/auth/register, GET /api/auth/me,
   POST /api/auth/logout. Pseudonymous accounts: username + password only.
   "Sign in as Administrator" sends admin: true; the server answers 403
   if the account is not an administrator.

2. CONVERSATIONS (services/chatService.js)              CONNECTED
   POST /api/sessions and POST /api/sessions/{session_id}/messages.

3. SAFETY / MODERATION                                  CONNECTED
   Runs inside the backend before any AI call (rules + OpenAI Moderation).
   The reply's status drives the screens:
     ok      show the reply
     support show the reply with support resources under it
     crisis  show the reviewed crisis message, then the Support & Crisis
             Resources screen (the AI is never called for these)
   If the check cannot run, the backend fails closed with 503
   safety_unavailable and the Safety Check Unavailable screen opens.

4. CONVERSATIONAL AI                                    CONNECTED
   OpenAI, called by the backend only after the safety check. Every AI reply
   is checked again before it is shown. The browser never sees the API key.

5. CONVERSATION HISTORY (services/chatService.js)       CONNECTED
   GET /api/sessions, GET /api/sessions/{session_id},
   DELETE /api/sessions/{session_id}. Only the signed-in user's sessions.

6. MESSAGE PERSISTENCE                                  CONNECTED
   MySQL stores sessions and messages (deleted after the retention period).

7. ANALYTICS / OPERATIONAL LOGGING (services/adminService.js)
   Admin statistics, safety, escalations, AI cost:
     GET /api/admin/analytics                          CONNECTED
   Admin "Recent Log Events": GET /api/admin/logs      CONNECTED
   Admin "Architecture Health": GET /api/health        CONNECTED
   My Insights coping counts: GET /api/coping          CONNECTED
   Admin Coping Tool Activity: GET /api/admin/analytics CONNECTED

8. COPING TOOLS (services/copingService.js, services/journalService.js)
   Static, reviewed frontend content; no AI. Journal entries are saved,
   listed and deleted through /api/journal and safety-checked when saved.
   The unsaved journal text is kept as a draft (/api/journal/draft), and
   breathing and grounding progress through /api/coping, so both survive
   sign-out and server restarts ("Continue where you left off" on Home).
   The exercises still run when the server can't be reached; they are
   just not saved.

============================================================
*/


import { useState, useEffect, useRef } from 'react'
import './App.css'
import { ApiError, getToken, onUnauthorized } from './services/apiClient'
import { register, restoreSession, signIn, signOut } from './services/authService'
import {
  MAX_MESSAGE_LENGTH,
  createSession,
  deleteAllSessions,
  deleteSession,
  exportHistory,
  getSession,
  listSessions,
  sendMessageToBackend
} from './services/chatService'
import { forgetAllNotes, forgetNote, getMemory, setMemoryEnabled } from './services/memoryService'
import {
  MAX_JOURNAL_LENGTH,
  deleteJournalEntry,
  getJournalDraft,
  listJournal,
  saveJournalDraft,
  saveJournalEntry
} from './services/journalService'
import {
  MIN_BREATHING_CYCLES,
  completeCoping,
  discardCoping,
  getCoping,
  saveCopingProgress,
  startCoping
} from './services/copingService'
import {
  formatLogTime,
  formatNumber,
  formatUsd,
  getAdminAnalytics,
  getHealth,
  getRecentLogs
} from './services/adminService'

const CONVERSATION_STARTER = 'What would you like to talk about today?'

// Screens that send messages; the support and safety-error screens return to them.
const CHAT_SCREENS = ['conversation', 'reflection-chat', 'continue-session']

const JOURNAL_PROMPT = 'What has been taking up most of your energy lately?'
// Journal entries shown at a time on Coping Tools ("Show more" loads the next page).
const JOURNAL_PAGE_SIZE = 5

// History shows this many sessions at a time ("Show more" loads the next page).
const HISTORY_PAGE_SIZE = 20
const HISTORY_FILTERS = [
  { value: '', label: 'All' },
  { value: 'conversation', label: 'Conversations' },
  { value: 'reflection', label: 'Reflections' }
]

// History groups sessions by their last activity: Today, Past 7 days, Earlier.
function historyGroup(isoDate) {
  const day = new Date(isoDate)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (day >= today) return 'Today'
  const weekStart = new Date(today)
  weekStart.setDate(today.getDate() - 6)
  return day >= weekStart ? 'Past 7 days' : 'Earlier'
}

function groupSessions(sessions) {
  const groups = []
  for (const session of sessions) {
    const label = historyGroup(session.lastActive)
    const last = groups[groups.length - 1]
    if (last && last.label === label) {
      last.sessions.push(session)
    } else {
      groups.push({ label, sessions: [session] })
    }
  }
  return groups
}

// Saves the export as a JSON file in the browser's downloads.
function downloadJson(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// One message bubble. role: user | assistant | notice (a system message, e.g. "no reply available").
// item.resources: reviewed support resources sent by the backend with a `support` or `crisis` reply.
function MessageBubble({ item }) {
  const className =
    item.role === 'user'
      ? 'message user-message'
      : item.role === 'notice'
        ? 'message assistant-message notice-message'
        : 'message assistant-message'

  const label =
    item.role === 'user' ? 'You' : item.role === 'notice' ? 'Notice' : 'AI Companion'

  return (
    <div className={className}>
      <span className='message-label'>{label}</span>
      <p>{item.text}</p>

      {item.resources?.length > 0 && (
        <div className='message-resources'>
          <strong>Support is available</strong>
          {item.resources.map((resource) => (
            <div className='message-resource' key={resource.id}>
              <div>
                <span className='message-resource-name'>{resource.name}</span>
                <span className='message-resource-description'>{resource.description}</span>
              </div>
              <a className='support-resource-button' href={resource.href}>{resource.action_label}</a>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// MY ANALYTICS SCREEN
// Session metrics are calculated from the authenticated user's sessions.
// Coping counts come from GET /api/coping: completed exercises and saved journal entries.


// ADMIN DASHBOARD DATA
// Statistics, safety decisions, escalations and AI cost come from GET /api/admin/analytics,
// Recent Log Events from GET /api/admin/logs, and Architecture Health from GET /api/health.
// The backend verifies the admin role and never returns message text or usernames.
// These zeros are shown until the first load finishes.
const EMPTY_ADMIN_ANALYTICS = {
  activeUsers: 0,
  totalSessions: 0,
  sessionsPerUser: 0,
  messagesSafetyChecked: 0,
  safetyCheckErrors: 0,
  sentToAIUnchecked: 0,
  weekdays: [],
  escalations: 0,
  crisisEscalations: 0,
  supportEscalations: 0,
  safetyDecisions: { clear: 0, concern: 0, error: 0 },
  boundaryReplies: 0,
  repliesBlocked: 0,
  copingTools: [],
  aiUsage: {
    model: '',
    configured: false,
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCost: 0,
    avgCostPerRequest: 0,
    avgLatencyMs: 0,
    repliesWithoutAI: 0,
    monthToDateCost: 0,
    monthlyBudget: null,
    budgetUtilization: null,
    byModel: [],
    daily: []
  }
}

// GET /api/coping before it has loaded (or for a signed-out user).
const EMPTY_COPING = {
  inProgress: [],
  completed: { breathing: 0, grounding: 0, journaling: 0 },
  journalDraftUpdatedAt: null,
  loaded: false
}

// Pause in typing after which the journal draft is saved.
const DRAFT_SAVE_DELAY_MS = 800

const BREATHING_PHASES = ['Inhale', 'Hold Full', 'Exhale', 'Hold Empty']

// "Continue where you left off" line for an unfinished exercise.
function resumeLabel(activity) {
  if (activity.tool === 'breathing') {
    return activity.progress > 0
      ? `Mindful Breathing: ${activity.progress} ${activity.progress === 1 ? 'cycle' : 'cycles'} done`
      : 'Mindful Breathing: started'
  }
  return 'Grounding: ready to complete'
}

function formatDraftTime(isoDate) {
  return new Date(isoDate).toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}


function App() {
  // 'loading' while a saved sign-in is checked with the backend
  const [currentScreen, setCurrentScreen] = useState('loading')
  const [adminLogin, setAdminLogin] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [userRole, setUserRole] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  // 'signin' or 'register' (create a pseudonymous account)
  const [authMode, setAuthMode] = useState('signin')
  const [authBusy, setAuthBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [reflectionMessage, setReflectionMessage] = useState('')
  const [reflectionMessages, setReflectionMessages] = useState([])
  const [reflectionSafetyChecking, setReflectionSafetyChecking] = useState(false)
  // The open reflection or continued session (from the backend: id, type, title, prompt, ...)
  const [selectedSession, setSelectedSession] = useState(null)
  // Shows the "Checking your message" state while the backend request runs.
  const [safetyChecking, setSafetyChecking] = useState(false)
  const [continueMessage, setContinueMessage] = useState('')
  const [continueMessages, setContinueMessages] = useState([])
  const [previousScreen, setPreviousScreen] = useState('home')
  // Where the Support & Crisis Resources and Safety Check Unavailable screens go back to.
  const [returnScreen, setReturnScreen] = useState('home')
  const [continueSafetyChecking, setContinueSafetyChecking] = useState(false)
  const [conversationStarter, setConversationStarter] = useState(CONVERSATION_STARTER)
  // Error shown on a screen when an action could not start (e.g. network down).
  const [screenNotice, setScreenNotice] = useState('')

  const reflectionPrompts = [
    'What has been on your mind most today?',
    'What has felt difficult recently?',
    'What is one thing that went better than you expected?',
    'What would you like to understand more clearly about how you are feeling?',
    'What has been taking up most of your energy lately?',
    'Is there something you have been putting off that you would like to think through?',
    'What is something you would like to make a little more space for today?',
    'What is one thing you wish you could pause and give yourself time to consider?'
  ]
  const [reflectionPrompt, setReflectionPrompt] = useState(reflectionPrompts[0])
  const [startingReflection, setStartingReflection] = useState(false)
  const [breathingActive, setBreathingActive] = useState(false)
  const [breathingPhase, setBreathingPhase] = useState('Inhale')
  const [breathingCount, setBreathingCount] = useState(4)
  const countRef = useRef(4)
  // End of the open chat's message list, so a new reply scrolls into view.
  const messageEndRef = useRef(null)

  // Data loaded from the backend for the History screen and the Admin Dashboard.
  const [conversationSessions, setConversationSessions] = useState([])
  const [recentLogs, setRecentLogs] = useState([])
  const [healthServices, setHealthServices] = useState([])
  const [adminAnalyticsData, setAdminAnalyticsData] = useState(null)
  // Which data screen finished loading last, and its error message if it failed.
  const [loadedScreen, setLoadedScreen] = useState({ screen: null, error: '' })
  const [openingSessionId, setOpeningSessionId] = useState(null)
  const [deletingSessionId, setDeletingSessionId] = useState(null)
  const [historyError, setHistoryError] = useState('')
  // History filters: type tab, the search box text, and the search sent to the backend (after a pause).
  const [historyType, setHistoryType] = useState('')
  const [historyQuery, setHistoryQuery] = useState('')
  const [historySearch, setHistorySearch] = useState('')
  // Number of sessions matching the filters (the list may show only the first pages).
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false)
  // 'export' | 'delete-all' while that History action runs
  const [historyAction, setHistoryAction] = useState(null)
  // Cross-session memory: { enabled, available, sessionsUsed, notes } from GET /api/memory
  const [memory, setMemory] = useState(null)
  const [memoryError, setMemoryError] = useState('')
  // 'toggle' | 'forget-all' | a session id while that memory action runs
  const [memoryBusy, setMemoryBusy] = useState(null)
  const screenLoading = ['history', 'analytics', 'admin'].includes(currentScreen) && loadedScreen.screen !== currentScreen
  const screenLoadError = loadedScreen.screen === currentScreen ? loadedScreen.error : ''

  // COPING TOOLS (GET /api/coping): unfinished exercises, completed counts and the draft time.
  // Saved on the server, so they survive sign-out and restarts.
  const [coping, setCoping] = useState(EMPTY_COPING)
  // Shown on Coping Tools: progress could not be loaded or saved (the exercises still work).
  const [copingError, setCopingError] = useState('')
  const [copingNotice, setCopingNotice] = useState('')
  // 'breathing' | 'grounding' while that exercise's request runs
  const [copingBusy, setCopingBusy] = useState(null)
  const [groundingStarted, setGroundingStarted] = useState(false)
  // The running breathing exercise on the server (null when it could not be saved).
  const breathingActivityRef = useRef(null)
  const breathingPhaseRef = useRef('Inhale')
  // Full box-breathing cycles done (also the exercise's saved progress).
  const breathingCyclesRef = useRef(0)
  const [breathingCycles, setBreathingCycles] = useState(0)

  // JOURNAL DRAFT (/api/journal/draft): the unsaved text, saved once typing pauses.
  // Nothing is saved until the existing draft has loaded, so an empty box never overwrites it.
  const [draftReady, setDraftReady] = useState(false)
  const draftReadyRef = useRef(false)
  // The text the server has, and the box's latest text (read when leaving the screen).
  const savedDraftRef = useRef('')
  const journalTextRef = useRef('')
  const [draftNotice, setDraftNotice] = useState('')

  const [journalText, setJournalText] = useState('')
  // Journal (GET /api/journal): saved entries, total count and how long entries are kept.
  const [journal, setJournal] = useState({ entries: [], total: 0, retentionDays: 0, loaded: false })
  const [journalError, setJournalError] = useState('')
  // After a save: { text, resources } (resources only for a support reply)
  const [journalNotice, setJournalNotice] = useState(null)
  // 'save' | 'more' | an entry id while that journal action runs
  const [journalBusy, setJournalBusy] = useState(null)

  function resetUserState() {
    setMessages([])
    setMessage('')
    setActiveConversationId(null)
    setReflectionMessages([])
    setReflectionMessage('')
    setContinueMessages([])
    setContinueMessage('')
    setSelectedSession(null)
    setConversationSessions([])
    setRecentLogs([])
    setHealthServices([])
    setAdminAnalyticsData(null)
    setReturnScreen('home')
    setLoadedScreen({ screen: null, error: '' })
    setScreenNotice('')
    setHistoryError('')
    setHistoryType('')
    setHistoryQuery('')
    setHistorySearch('')
    setHistoryTotal(0)
    setHistoryAction(null)
    setMemory(null)
    setMemoryError('')
    setMemoryBusy(null)
    setUserRole(null)
    setCurrentUser(null)
    setAdminLogin(false)
    setBreathingActive(false)
    breathingActivityRef.current = null
    breathingCyclesRef.current = 0
    setBreathingCycles(0)
    setGroundingStarted(false)
    setCoping(EMPTY_COPING)
    setCopingError('')
    setCopingNotice('')
    setCopingBusy(null)
    // No draft save after sign-out: the next user must not get this text.
    draftReadyRef.current = false
    setDraftReady(false)
    savedDraftRef.current = ''
    journalTextRef.current = ''
    setDraftNotice('')
    setJournalText('')
    setJournal({ entries: [], total: 0, retentionDays: 0, loaded: false })
    setJournalError('')
    setJournalNotice(null)
    setJournalBusy(null)
  }

  // SIGN-IN RESTORE AND EXPIRY
  // A saved sign-in is checked with GET /api/auth/me. When any request answers
  // 401 (expired or signed out elsewhere), the user returns to the login screen.
  useEffect(() => {
    onUnauthorized((detail) => {
      resetUserState()
      setAuthMode('signin')
      setLoginError(detail || 'Please sign in again.')
      setCurrentScreen('login')
    })

    let cancelled = false
    restoreSession().then((user) => {
      if (cancelled) return
      if (user) {
        setCurrentUser(user)
        setUserRole(user.role)
        setCurrentScreen('home')
      } else {
        setCurrentScreen('login')
      }
    })

    return () => {
      cancelled = true
      onUnauthorized(null)
    }
  }, [])

  // Every screen opens at the top (e.g. the crisis resources screen after a long chat).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [currentScreen])

  // Keep the newest message (and the "checking" bubble) visible in the open chat.
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages, reflectionMessages, continueMessages, safetyChecking, reflectionSafetyChecking,
    continueSafetyChecking])


  // HISTORY SEARCH: the search is sent once typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setHistorySearch(historyQuery.trim()), 300)
    return () => clearTimeout(timer)
  }, [historyQuery])

  // SCREEN DATA
  // History and the Admin Dashboard load fresh data each time they open.
  // History also reloads its first page when the type tab or the search changes.
  useEffect(() => {
    const loaders = {
      // My Insights counts every session (the backend allows up to 200 per request),
      // completed coping exercises and saved journal entries.
      analytics: async () => {
        const [page, overview] = await Promise.all([listSessions({ limit: 200 }), getCoping()])
        setConversationSessions(page.sessions)
        setCoping({ ...overview, loaded: true })
      },
      history: async () => {
        const page = await listSessions({ type: historyType, q: historySearch, limit: HISTORY_PAGE_SIZE })
        setConversationSessions(page.sessions)
        setHistoryTotal(page.total)
      },
      admin: async () => {
        const [logs, health, analytics] = await Promise.all([
          getRecentLogs(10),
          getHealth(),
          getAdminAnalytics(7)
        ])
        setRecentLogs(logs)
        setHealthServices(health.services)
        setAdminAnalyticsData(analytics)
      }
    }

    const load = loaders[currentScreen]
    if (!load) return

    let cancelled = false

    load()
      .then(() => {
        if (!cancelled) {
          setLoadedScreen({ screen: currentScreen, error: '' })
        }
      })
      .catch((error) => {
        if (cancelled) return

        console.error(`Unable to load the ${currentScreen} screen:`, error)

        // Don't leave data from an earlier load on screen under the error.
        if (currentScreen === 'history' || currentScreen === 'analytics') {
          setConversationSessions([])
        }

        if (currentScreen === 'admin') {
          setRecentLogs([])
          setHealthServices([])
          setAdminAnalyticsData(null)
        }

        const errorMessage =
          currentScreen === 'history'
            ? 'We could not load your conversation history. Check your connection and try again.'
            : currentScreen === 'analytics'
              ? 'We could not load analytics. Check your connection and try again.'
              : 'We could not load admin dashboard data. Check your connection and try again.'

        setLoadedScreen({ screen: currentScreen, error: errorMessage })
      })

    return () => {
      cancelled = true
    }
  }, [currentScreen, historyType, historySearch])

  // JOURNAL: the saved entries, loaded when Coping Tools opens.
  // Loaded separately so the other coping tools still work if this request fails.
  useEffect(() => {
    if (currentScreen !== 'coping-tools') return

    let cancelled = false
    listJournal({ limit: JOURNAL_PAGE_SIZE })
      .then((data) => {
        if (cancelled) return
        setJournal({ ...data, loaded: true })
        setJournalError('')
      })
      .catch((error) => {
        if (cancelled) return
        console.error('Unable to load journal entries:', error)
        setJournalError('We could not load your journal entries. Check your connection and try again.')
      })

    return () => {
      cancelled = true
    }
  }, [currentScreen])

  // COPING PROGRESS: unfinished exercises, completed counts and the journal draft.
  // Home uses it for "Continue where you left off"; Coping Tools also restores the draft.
  // Loaded separately so these screens still work if the request fails.
  useEffect(() => {
    const onCopingTools = currentScreen === 'coping-tools'
    if (!onCopingTools && !(currentScreen === 'home' && userRole === 'user')) return

    let cancelled = false
    Promise.all([getCoping(), onCopingTools ? getJournalDraft() : null])
      .then(([overview, draft]) => {
        if (cancelled) return
        setCoping({ ...overview, loaded: true })
        if (!onCopingTools) return

        setGroundingStarted((started) => started || overview.inProgress.some((a) => a.tool === 'grounding'))
        savedDraftRef.current = draft ? draft.text : ''
        if (draft) {
          // Keep anything typed while the draft was loading.
          setJournalText((current) => current || draft.text)
          setDraftNotice(`Draft restored from ${formatDraftTime(draft.updatedAt)}.`)
        }
        draftReadyRef.current = true
        setDraftReady(true)
        setCopingError('')
      })
      .catch((error) => {
        if (cancelled) return
        console.error('Unable to load coping progress:', error)
        if (onCopingTools) {
          setCopingError('We could not load your saved progress. The exercises still work, but your progress may not be saved.')
        }
      })

    return () => {
      cancelled = true
    }
  }, [currentScreen, userRole])

  // JOURNAL DRAFT: save the text once typing pauses. Blank text removes the draft.
  useEffect(() => {
    journalTextRef.current = journalText
    if (currentScreen !== 'coping-tools' || !draftReady || journalText === savedDraftRef.current) return

    const timer = setTimeout(() => saveDraft(journalText), DRAFT_SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [journalText, currentScreen, draftReady])

  // Leaving Coping Tools saves what was typed since the last save.
  useEffect(() => {
    if (currentScreen !== 'coping-tools') return
    return () => {
      if (draftReadyRef.current && journalTextRef.current !== savedDraftRef.current) {
        saveDraft(journalTextRef.current)
      }
    }
  }, [currentScreen])

  function saveDraft(text) {
    // Not after sign-out or an expired sign-in.
    if (!getToken()) return
    saveJournalDraft(text, JOURNAL_PROMPT)
      .then(() => {
        savedDraftRef.current = text
        setDraftNotice(text.trim() ? 'Draft saved.' : '')
        setCoping((current) => ({
          ...current,
          journalDraftUpdatedAt: text.trim() ? new Date().toISOString() : null
        }))
      })
      .catch((error) => console.error('Unable to save the journal draft:', error))
  }

  // JOURNAL: save an entry (POST /api/journal). It is safety-checked: a support reply shows
  // resources under the form; a crisis opens the Support & Crisis Resources screen.
  async function saveJournal(event) {
    event.preventDefault()
    const text = journalText.trim()
    if (!text || journalBusy) return

    setJournalBusy('save')
    setJournalError('')
    setJournalNotice(null)
    try {
      const saved = await saveJournalEntry(text, JOURNAL_PROMPT)
      setJournal((current) => ({
        ...current,
        entries: [saved.entry, ...current.entries],
        total: current.total + 1
      }))
      // The server removed the draft with the save; nothing left to save.
      savedDraftRef.current = ''
      setDraftNotice('')
      setCoping((current) => ({
        ...current,
        journalDraftUpdatedAt: null,
        completed: { ...current.completed, journaling: current.completed.journaling + 1 }
      }))
      setJournalText('')
      setJournalNotice({
        text: saved.status === 'ok'
          ? 'Saved to your journal.'
          : "Saved to your journal. It sounds like things are hard right now. You don't have to go through it alone.",
        resources: saved.resources
      })
      if (saved.status === 'crisis') {
        setReturnScreen('coping-tools')
        setCurrentScreen('support-resources')
      }
    } catch (error) {
      console.error('Unable to save journal entry:', error)
      // The text stays in the box so nothing is lost.
      setJournalError(error.status > 0
        ? error.message
        : 'We could not save your entry. Check your connection and try again.')
    } finally {
      setJournalBusy(null)
    }
  }

  async function loadMoreJournal() {
    if (journalBusy) return

    setJournalBusy('more')
    setJournalError('')
    try {
      const page = await listJournal({ limit: JOURNAL_PAGE_SIZE, offset: journal.entries.length })
      setJournal((current) => {
        const shown = new Set(current.entries.map((entry) => entry.id))
        return {
          ...current,
          total: page.total,
          entries: [...current.entries, ...page.entries.filter((entry) => !shown.has(entry.id))]
        }
      })
    } catch (error) {
      console.error('Unable to load more journal entries:', error)
      setJournalError('We could not load more entries. Check your connection and try again.')
    } finally {
      setJournalBusy(null)
    }
  }

  async function removeJournalEntry(entry) {
    if (journalBusy) return
    if (!window.confirm('Delete this journal entry? This removes it permanently.')) return

    setJournalBusy(entry.id)
    setJournalError('')
    try {
      await deleteJournalEntry(entry.id)
      setJournal((current) => ({
        ...current,
        entries: current.entries.filter((item) => item.id !== entry.id),
        total: Math.max(0, current.total - 1)
      }))
      setCoping((current) => ({
        ...current,
        completed: { ...current.completed, journaling: Math.max(0, current.completed.journaling - 1) }
      }))
    } catch (error) {
      console.error('Unable to delete journal entry:', error)
      setJournalError('We could not delete this entry. Check your connection and try again.')
    } finally {
      setJournalBusy(null)
    }
  }

  // MEMORY: what the companion remembers, shown on the History screen.
  // Loaded separately so History still works if this request fails.
  useEffect(() => {
    if (currentScreen !== 'history') return

    let cancelled = false
    getMemory()
      .then((data) => {
        if (cancelled) return
        setMemory(data)
        setMemoryError('')
      })
      .catch((error) => {
        if (cancelled) return
        console.error('Unable to load memory notes:', error)
        setMemory(null)
        setMemoryError('We could not load what the companion remembers. Check your connection and try again.')
      })

    return () => {
      cancelled = true
    }
  }, [currentScreen])

  // HISTORY: the next page of sessions for the current filters
  async function loadMoreSessions() {
    if (historyLoadingMore) return

    setHistoryLoadingMore(true)
    setHistoryError('')
    try {
      const page = await listSessions({
        type: historyType,
        q: historySearch,
        limit: HISTORY_PAGE_SIZE,
        offset: conversationSessions.length
      })
      setConversationSessions((current) => {
        const shown = new Set(current.map((session) => session.id))
        return [...current, ...page.sessions.filter((session) => !shown.has(session.id))]
      })
      setHistoryTotal(page.total)
    } catch (error) {
      console.error('Unable to load more conversations:', error)
      setHistoryError('We could not load more conversations. Check your connection and try again.')
    } finally {
      setHistoryLoadingMore(false)
    }
  }

  // HISTORY: download every conversation and its messages as a JSON file
  async function downloadHistory() {
    if (historyAction) return

    setHistoryAction('export')
    setHistoryError('')
    try {
      const data = await exportHistory()
      downloadJson(data, `wellness-companion-history-${new Date().toISOString().slice(0, 10)}.json`)
    } catch (error) {
      console.error('Unable to download history:', error)
      setHistoryError(error.status === 429
        ? error.message
        : 'We could not download your history. Check your connection and try again.')
    } finally {
      setHistoryAction(null)
    }
  }

  // HISTORY: delete every conversation, its messages and memory note (DELETE /api/sessions)
  async function removeAllSessions() {
    if (historyAction || openingSessionId || deletingSessionId) return
    if (!window.confirm('Delete all of your conversations and reflections? This removes them permanently, '
      + 'along with everything the companion remembers.')) return

    setHistoryAction('delete-all')
    setHistoryError('')
    try {
      await deleteAllSessions()
      setConversationSessions([])
      setHistoryTotal(0)
      setMemory((current) => (current ? { ...current, notes: [] } : current))
      setActiveConversationId(null)
      setMessages([])
    } catch (error) {
      console.error('Unable to delete all conversations:', error)
      setHistoryError('We could not delete your conversations. Check your connection and try again.')
    } finally {
      setHistoryAction(null)
    }
  }

  // MEMORY: turn remembering on or off. Turning it off deletes every note.
  async function toggleMemory() {
    if (!memory || memoryBusy) return
    const enable = !memory.enabled
    if (!enable && memory.notes.length > 0 && !window.confirm(
      'Turn off memory? The companion will stop using your past conversations, and everything it remembers '
      + 'will be deleted. Your conversations stay in History.')) return

    setMemoryBusy('toggle')
    setMemoryError('')
    try {
      setMemory(await setMemoryEnabled(enable))
      if (!enable) {
        setConversationSessions((current) => current.map((session) => ({ ...session, summary: null })))
      }
    } catch (error) {
      console.error('Unable to change the memory setting:', error)
      setMemoryError('We could not change this setting. Check your connection and try again.')
    } finally {
      setMemoryBusy(null)
    }
  }

  // MEMORY: forget one note (the conversation stays in History)
  async function forgetMemoryNote(note) {
    if (memoryBusy) return

    setMemoryBusy(note.sessionId)
    setMemoryError('')
    try {
      await forgetNote(note.sessionId)
      setMemory((current) => ({
        ...current,
        notes: current.notes.filter((item) => item.sessionId !== note.sessionId)
      }))
      setConversationSessions((current) => current.map((session) => (
        session.id === note.sessionId ? { ...session, summary: null } : session
      )))
    } catch (error) {
      console.error('Unable to forget memory note:', error)
      setMemoryError('We could not forget this note. Check your connection and try again.')
    } finally {
      setMemoryBusy(null)
    }
  }

  // MEMORY: forget every note (conversations stay in History)
  async function forgetAllMemory() {
    if (memoryBusy) return
    if (!window.confirm('Forget everything the companion remembers? Your conversations stay in History.')) return

    setMemoryBusy('forget-all')
    setMemoryError('')
    try {
      await forgetAllNotes()
      setMemory((current) => ({ ...current, notes: [] }))
      setConversationSessions((current) => current.map((session) => ({ ...session, summary: null })))
    } catch (error) {
      console.error('Unable to forget memory notes:', error)
      setMemoryError('We could not forget these notes. Check your connection and try again.')
    } finally {
      setMemoryBusy(null)
    }
  }



  // BREATHING TIMER: 4 seconds per phase. Back at Inhale, one full cycle is done and saved
  // (PATCH /api/coping/activities/{id}), so the exercise can continue after sign-out.
  useEffect(() => {
    if (!breathingActive) return
    countRef.current = 4
    const timer = setInterval(() => {

      if (countRef.current > 1) {
        countRef.current = countRef.current - 1
        setBreathingCount(countRef.current)
        return
      }
      const next = BREATHING_PHASES[(BREATHING_PHASES.indexOf(breathingPhaseRef.current) + 1) % BREATHING_PHASES.length]
      if (next === 'Inhale') {
        breathingCyclesRef.current += 1
        setBreathingCycles(breathingCyclesRef.current)
        if (breathingActivityRef.current) {
          saveCopingProgress(breathingActivityRef.current, breathingCyclesRef.current)
            .then(updateUnfinished)
            .catch((error) => console.error('Unable to save breathing progress:', error))
        }
      }
      breathingPhaseRef.current = next
      setBreathingPhase(next)
      countRef.current = 4
      setBreathingCount(4)

    }, 1000)
    return () => clearInterval(timer)
  }, [breathingActive])

  // COPING EXERCISES (POST /api/coping/...). If the server can't be reached the exercise
  // still runs; it just isn't saved.
  function updateUnfinished(activity) {
    setCoping((current) => ({
      ...current,
      inProgress: [activity, ...current.inProgress.filter((item) => item.id !== activity.id)]
    }))
  }

  function finishActivity(activity, completed) {
    setCoping((current) => ({
      ...current,
      inProgress: current.inProgress.filter((item) => item.id !== activity.id),
      completed: completed
        ? { ...current.completed, [activity.tool]: current.completed[activity.tool] + 1 }
        : current.completed
    }))
  }

  function copingFailed(error, action) {
    console.error(`Unable to ${action}:`, error)
    // 401: the sign-in expired and the login screen is already open.
    if (error.status === 401) return
    setCopingError(error.status > 0
      ? error.message
      : 'We could not reach the server, so this exercise is not being saved. You can still use it.')
  }

  // Pauses the breathing animation. The unfinished exercise stays saved with its cycles.
  function pauseBreathing() {
    setBreathingActive(false)
    breathingPhaseRef.current = 'Inhale'
    setBreathingPhase('Inhale')
    setBreathingCount(4)
    breathingActivityRef.current = null
  }

  async function startBreathing() {
    if (copingBusy) return
    setCopingBusy('breathing')
    setCopingError('')
    setCopingNotice('')
    let cycles = 0
    try {
      // Continues the unfinished exercise (and its cycles) if there is one.
      const activity = await startCoping('breathing')
      breathingActivityRef.current = activity.id
      cycles = activity.progress
      updateUnfinished(activity)
    } catch (error) {
      breathingActivityRef.current = null
      copingFailed(error, 'start the breathing exercise')
      if (error.status === 401) return
    } finally {
      setCopingBusy(null)
    }
    breathingCyclesRef.current = cycles
    setBreathingCycles(cycles)
    breathingPhaseRef.current = 'Inhale'
    setBreathingPhase('Inhale')
    setBreathingCount(4)
    setBreathingActive(true)
  }

  // Stop: completed after at least one full cycle; stopped earlier, the attempt is discarded.
  async function stopBreathing() {
    const activityId = breathingActivityRef.current
    const cycles = breathingCyclesRef.current
    pauseBreathing()
    if (!activityId) return

    setCopingBusy('breathing')
    try {
      if (cycles >= MIN_BREATHING_CYCLES) {
        finishActivity(await completeCoping(activityId, cycles), true)
        setCopingNotice(`Breathing exercise completed: ${cycles} ${cycles === 1 ? 'cycle' : 'cycles'}.`)
      } else {
        await discardCoping(activityId)
        finishActivity({ id: activityId, tool: 'breathing' }, false)
        setCopingNotice('Stopped before a full cycle, so this one was not counted.')
      }
    } catch (error) {
      copingFailed(error, 'finish the breathing exercise')
    } finally {
      setCopingBusy(null)
    }
  }

  async function discardActivity(activity) {
    if (copingBusy) return
    setCopingBusy(activity.tool)
    setCopingError('')
    setCopingNotice('')
    try {
      await discardCoping(activity.id)
      finishActivity(activity, false)
      if (activity.tool === 'grounding') setGroundingStarted(false)
    } catch (error) {
      copingFailed(error, 'discard the exercise')
    } finally {
      setCopingBusy(null)
    }
  }

  async function startGrounding() {
    if (copingBusy) return
    setCopingBusy('grounding')
    setCopingError('')
    setCopingNotice('')
    try {
      updateUnfinished(await startCoping('grounding'))
    } catch (error) {
      copingFailed(error, 'start the grounding exercise')
      if (error.status === 401) return
    } finally {
      setCopingBusy(null)
    }
    setGroundingStarted(true)
  }

  async function completeGrounding() {
    if (copingBusy) return
    const activity = coping.inProgress.find((item) => item.tool === 'grounding')
    setGroundingStarted(false)
    // Not saved when it was started while the server couldn't be reached.
    if (!activity) return

    setCopingBusy('grounding')
    setCopingError('')
    try {
      finishActivity(await completeCoping(activity.id), true)
      setCopingNotice('Grounding exercise completed.')
    } catch (error) {
      setGroundingStarted(true)
      copingFailed(error, 'complete the grounding exercise')
    } finally {
      setCopingBusy(null)
    }
  }

  // AUTHENTICATION
  async function handleAuthSubmit(event) {
    event.preventDefault()
    if (authBusy) return

    const form = event.currentTarget.elements
    const username = form.username.value
    const password = form.password.value
    // Only when "Create an administrator account" is checked.
    const adminCode = authMode === 'register' && adminLogin ? form['admin-code'].value : null

    setAuthBusy(true)
    setLoginError('')
    try {
      const user = authMode === 'register'
        ? await register(username, password, adminCode)
        : await signIn(username, password, adminLogin)

      setCurrentUser(user)
      setUserRole(user.role)
      setCurrentScreen('home')
    } catch (error) {
      setLoginError(error.message)
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleSignOut() {
    await signOut()
    resetUserState()
    setLoginError('')
    setAuthMode('signin')
    setCurrentScreen('login')
  }

  /*
    SEND A MESSAGE THROUGH THE BACKEND
    Shared by Conversation, Reflection Chat and Continue Session.
    The backend safety-checks the message, then saves it with the reply.
    - support: the reply shows the support resources under it
    - crisis:  the reviewed crisis reply is shown, and the Support & Crisis
               Resources screen opens (its Back button returns here)
    - error:   the safety check could not run (fail closed): nothing was saved
               or sent to the AI; the Safety Check Unavailable screen opens and
               the user's text is kept for Try Again
    Any other failure (AI unavailable, rate limit, length limit, network) appears
    as a notice in the conversation, nothing is saved, and the text is put back.
  */
  async function deliverMessage({ sessionId, userMessage, currentMessages, setList, setChecking, setInput }) {
    const withUserMessage = [...currentMessages, { role: 'user', text: userMessage }]
    setList(withUserMessage)
    setInput('')
    setChecking(true)

    try {
      const response = await sendMessageToBackend(sessionId, userMessage)

      if (response.status === 'error') {
        setList(currentMessages)
        setInput(userMessage)
        setReturnScreen(currentScreen)
        setCurrentScreen('safety-error')
        return false
      }

      setList([
        ...withUserMessage,
        { role: 'assistant', text: response.message, resources: response.resources }
      ])

      if (response.status === 'crisis') {
        setReturnScreen(currentScreen)
        setCurrentScreen('support-resources')
      }
      return true
    } catch (error) {
      console.error('Message request failed:', error)

      // The server answered with an error that is not about the safety check (rate limit,
      // conversation limit, AI unavailable, message too long): show its message here and
      // give the text back. Nothing was saved. An expired sign-in goes to the login screen.
      if (error instanceof ApiError && error.status > 0) {
        if (error.status !== 401) {
          setList([...currentMessages, { role: 'notice', text: error.message }])
          setInput(userMessage)
        }
        return false
      }

      // Safety backend integration:
      // If the safety check cannot be completed, fail closed.
      // Do not display the unchecked message as a normal conversation message.
      setList(currentMessages)
      setInput(userMessage)
      setReturnScreen(currentScreen)
      setCurrentScreen('safety-error')

      return false
    } finally {
      setChecking(false)
    }
  }

  // CONVERSATION: start a fresh conversation (a session is created on the first message)
  function startConversation() {
    setMessages([])
    setMessage('')
    setActiveConversationId(null)
    setCurrentScreen('conversation')
  }

  // REFLECTION: create a reflection session with the chosen prompt
  async function startReflection() {
    if (startingReflection) return

    setStartingReflection(true)
    setScreenNotice('')
    try {
      const session = await createSession({
        type: 'reflection',
        prompt: reflectionPrompt,
        title: `Reflection: ${reflectionPrompt}`
      })
      setSelectedSession(session)
      setConversationStarter(session.prompt)
      setReflectionMessages([])
      setReflectionMessage('')
      setPreviousScreen('reflection')
      setCurrentScreen('reflection-chat')
    } catch (error) {
      console.error('Unable to create reflection session:', error)

      // No message was sent, so this is not a safety-check failure: say what happened here.
      // An expired sign-in has already opened the login screen.
      if (error.status !== 401) {
        setScreenNotice(error.status > 0
          ? error.message
          : 'We could not start this reflection. Check your connection and try again.')
      }
    } finally {
      setStartingReflection(false)
    }
  }

  // HISTORY: load a saved session's messages, then continue it
  async function openSession(session) {
    if (openingSessionId || deletingSessionId) return

    setOpeningSessionId(session.id)
    setHistoryError('')
    try {
      const detail = await getSession(session.id)
      setSelectedSession(detail)
      setConversationStarter(detail.prompt || CONVERSATION_STARTER)
      setPreviousScreen('history')

      if (detail.type === 'reflection') {
        setReflectionMessages(detail.messages)
        setReflectionMessage('')
        setCurrentScreen('reflection-chat')
      } else {
        setContinueMessages(detail.messages)
        setContinueMessage('')
        setCurrentScreen('continue-session')
      }
    } catch (error) {
      console.error('Unable to open conversation session:', error)
      setHistoryError(
        'We could not load this conversation. Check your connection and try again.'
      )
    } finally {
      setOpeningSessionId(null)
    }
  }

  // HISTORY: delete a session and its messages (DELETE /api/sessions/{id})
  async function removeSession(session) {
    if (openingSessionId || deletingSessionId) return
    if (!window.confirm(`Delete "${session.title}"? This removes the conversation permanently.`)) return

    setDeletingSessionId(session.id)
    setHistoryError('')
    try {
      await deleteSession(session.id)
      setConversationSessions((current) => current.filter((item) => item.id !== session.id))
      setHistoryTotal((total) => Math.max(0, total - 1))
      // Its memory note is deleted with it.
      setMemory((current) => (current
        ? { ...current, notes: current.notes.filter((note) => note.sessionId !== session.id) }
        : current))
      if (activeConversationId === session.id) {
        setActiveConversationId(null)
        setMessages([])
      }
    } catch (error) {
      console.error('Unable to delete conversation session:', error)
      setHistoryError(
        'We could not delete this conversation. Check your connection and try again.'
      )
    } finally {
      setDeletingSessionId(null)
    }
  }

  // END SESSION (support and safety-error screens): leave every open conversation.
  // The messages are already saved, so they stay available in History.
  function endSession() {
    setMessages([])
    setMessage('')
    setActiveConversationId(null)
    setReflectionMessages([])
    setReflectionMessage('')
    setContinueMessages([])
    setContinueMessage('')
    setSelectedSession(null)
    setSafetyChecking(false)
    setCurrentScreen('home')
  }

  // SUPPORT BAR (shown on every screen except the support page itself)
  // SAFETY INTEGRATION:
  // Opens the reviewed/static support page. No AI and no backend call is needed,
  // so it keeps working even if the safety service is down.
  const openSupport = () => {
    // From the safety-error screen, keep pointing at the conversation it came from.
    if (currentScreen !== 'safety-error') {
      setReturnScreen(currentScreen)
    }
    // Pause the breathing exercise so it doesn't keep running in the background
    // (it stays saved and can be continued from Coping Tools).
    pauseBreathing()
    setCurrentScreen('support-resources')
  }

  const supportBar = (
    <button className='support-bar' type='button' onClick={openSupport}>
      Need support now? <strong>Get help</strong>
    </button>
  )



  // LOADING SCREEN (while a saved sign-in is checked)
  if (currentScreen === 'loading') {
    return (
      <div className='app'>
        {supportBar}
        <main className='login-page'>
          <section className='login-card'>
            <p className='status-text' role='status'>Loading...</p>
          </section>
        </main>
      </div>
    )
  }

  // LOGIN SCREEN
  if (currentScreen === 'login') {
    const registering = authMode === 'register'
    return (
      <div className='app'>
        {supportBar}
        <main className='login-page' >
          <section className='login-card'>
            <h1>AI COMPANION FOR EMOTIONAL WELLNESS & SELF-REFLECTION</h1>

            <p className='subtitle'>
              A safety aware AI Companion for reflection and non-clinical emotional support.
            </p>

            <div className='notice'>
              <strong>Before you begin</strong>
              <p>
                This AI Companion is not a replacement for professional therapy or medical care.
              </p>
            </div>

            {/* AUTHENTICATION
                The server checks the credentials and returns the account's role.
                With "Sign in as Administrator" checked, a non-admin account is
                refused (403) and the person stays on this screen.
                With "Create an administrator account" checked, the server creates
                an admin only if the administrator code is correct. */}
            <form className='login-form' onSubmit={handleAuthSubmit}>

              <label htmlFor='username'>Username</label>
              <input
                id='username'
                type='text'
                autoComplete='username'
                minLength={registering ? 3 : undefined}
                maxLength={32}
                placeholder={registering ? 'Choose a username' : 'Enter your username'} required />

              {registering && (
                <p className='form-hint'>
                  3-32 letters, numbers, dots, dashes or underscores. Please don't use your real name or email.
                </p>
              )}

              <label htmlFor='password'>Password</label>
              <input
                id='password'
                type='password'
                autoComplete={registering ? 'new-password' : 'current-password'}
                minLength={registering ? (adminLogin ? 12 : 8) : undefined}
                maxLength={128}
                placeholder={registering
                  ? (adminLogin ? 'At least 12 characters' : 'At least 8 characters')
                  : 'Enter your password'} required />

              {!registering && (
                <label className='login-admin-option' htmlFor='admin-login'>
                  <input
                    id='admin-login'
                    type='checkbox'
                    checked={adminLogin}
                    onChange={(event) => {
                      setAdminLogin(event.target.checked)
                      setLoginError('')
                    }}
                  />
                  Sign in as Administrator
                </label>
              )}

              {registering && (
                <label className='login-admin-option' htmlFor='admin-register'>
                  <input
                    id='admin-register'
                    type='checkbox'
                    checked={adminLogin}
                    onChange={(event) => {
                      setAdminLogin(event.target.checked)
                      setLoginError('')
                    }}
                  />
                  Create an administrator account
                </label>
              )}

              {registering && adminLogin && (
                <>
                  <label htmlFor='admin-code'>Administrator code</label>
                  <input
                    id='admin-code'
                    type='password'
                    autoComplete='off'
                    maxLength={200}
                    placeholder='Code from the project team'
                    required
                  />
                  <p className='form-hint'>
                    Administrators can see usage, safety and cost figures, never anyone's conversations.
                  </p>
                </>
              )}

              {loginError && (
                <p className='login-error' role='alert'>{loginError}</p>
              )}

              <button type='submit' disabled={authBusy}>
                {authBusy
                  ? 'Please wait...'
                  : registering ? 'Create Account' : 'Sign In'}
              </button>
            </form>

            <p className='login-switch'>
              {registering ? 'Already have an account?' : 'New here?'}{' '}
              <button
                className='link-button'
                type='button'
                onClick={() => {
                  setAuthMode(registering ? 'signin' : 'register')
                  setAdminLogin(false)
                  setLoginError('')
                }}
              >
                {registering ? 'Sign in' : 'Create an account'}
              </button>
            </p>

            <p className='demo-note'>
              No email or real name is needed. Your account is only used to keep your sessions private.
            </p>

          </section>
        </main>
      </div>
    )
  }

  // HOME SCREEN
  if (currentScreen === 'home') {
    return (
      <div className='app'>
        {supportBar}

        <main className='home-page'>

          {/* REGULAR USER HOME
            Everything inside this section is hidden for admins. */}

          {userRole !== 'admin' && (
            <>
              <header className='home-header'>
                <div>
                  <h1>
                    AI COMPANION FOR EMOTIONAL WELLNESS & SELF-REFLECTION
                  </h1>

                  <p>
                    Welcome{currentUser ? `, ${currentUser.username}` : ''}! Take a moment for yourself today.
                  </p>
                </div>

                <button
                  className='logout-button'
                  type='button'
                  onClick={handleSignOut}
                >
                  Sign Out
                </button>
              </header>


              <section className='welcome-card'>

                <h2>
                  What would you like to do today
                </h2>

                <p>
                  Choose an option below to reflect, chat or use a guided coping tool.
                </p>

                {/* CONTINUE WHERE YOU LEFT OFF: unfinished exercises and the journal draft (GET /api/coping) */}
                {(coping.inProgress.length > 0 || coping.journalDraftUpdatedAt) && (
                  <div className='resume-card'>
                    <div>
                      <strong>Continue where you left off</strong>
                      <ul>
                        {coping.inProgress.map((activity) => (
                          <li key={activity.id}>{resumeLabel(activity)}</li>
                        ))}
                        {coping.journalDraftUpdatedAt && <li>Journaling: unsaved draft</li>}
                      </ul>
                    </div>
                    <button
                      className='secondary-button'
                      type='button'
                      onClick={() => setCurrentScreen('coping-tools')}
                    >
                      Continue in Coping Tools
                    </button>
                  </div>
                )}


                <div className='home-options'>

                  {/* REGULAR USER OPTIONS */}

                  <button
                    className='home-option'
                    onClick={startConversation}
                  >
                    <span className='option-title'>
                      Start a Conversation
                    </span>

                    <span className='option-description'>
                      Talk through what's on your mind.
                    </span>
                  </button>


                  <button
                    className='home-option'
                    onClick={() => setCurrentScreen('reflection')}
                  >
                    <span className='option-title'>
                      Reflection Prompt
                    </span>

                    <span className='option-description'>
                      Use a prompt to pause and reflect.
                    </span>
                  </button>


                  <button
                    className='home-option'
                    onClick={() => setCurrentScreen('coping-tools')}
                  >
                    <span className='option-title'>
                      Coping Tools
                    </span>

                    <span className='option-description'>
                      Explore guided breathing, journaling and grounding tools.
                    </span>
                  </button>


                  <button
                    className='home-option'
                    onClick={() => setCurrentScreen('history')}
                  >
                    <span className='option-title'>
                      Conversation History
                    </span>

                    <span className='option-description'>
                      View and continue previous sessions.
                    </span>
                  </button>


                  <button
                    className='home-option'
                    onClick={() => setCurrentScreen('analytics')}
                  >
                    <span className='option-title'>
                      My Insights
                    </span>

                    {/* USER ANALYTICS: sample data until GET /api/analytics/me exists */}

                    <span className='option-description'>
                      View your session activity and usage patterns.
                    </span>
                  </button>

                </div>
              </section>
            </>
          )}


          {/* ADMIN HOME
            Only administrators see this section.
            Regular user Home content is completely hidden. */}

          {userRole === 'admin' && (
            <>
              <header className='home-header'>
                <div>
                  <h1>Admin Home</h1>

                  <p>
                    System administration and monitoring.
                  </p>
                </div>

                <button
                  className='logout-button'
                  type='button'
                  onClick={handleSignOut}
                >
                  Sign Out
                </button>
              </header>


              <section className='welcome-card'>

                <h2>
                  Administration
                </h2>

                <p>
                  View aggregate system usage, safety, and
                  application health statistics.
                </p>


                <div className='home-options'>

                  <button
                    className='home-option'
                    onClick={() => setCurrentScreen('admin')}
                  >
                    <span className='option-title'>
                      Admin Statistics
                    </span>

                    <span className='option-description'>
                      View system usage, safety, and application
                      health statistics.
                    </span>
                  </button>

                </div>

              </section>
            </>
          )}


          {/* DISCLAIMER */}

          <section className='home-disclaimer'>
            <strong>Non-clinical support:</strong> This AI companion
            is not a replacement for professional therapy or medical care.
          </section>

        </main>
      </div>
    )
  }

  // CONVERSATION SCREEN
  if (currentScreen === 'conversation') {
    return (
      <div className='app'>
        {supportBar}
        <main className='conversation-page'>

          <header className='conversation-header'>
            <button
              className='back-button'
              type='button'
              onClick={() => setCurrentScreen('home')}
            >
              Back to Home
            </button>

            {/*<button
              type="button"
              onClick={() => {
                setReturnScreen(currentScreen)
                setCurrentScreen('safety-error')
              }}
            >
              Test Safety Error Screen
            </button>*/}

            <h1>Conversation</h1>
          </header>

          <section className='conversation-card'>

            <div className='conversation-notice'>
              <strong>Non-clinical support</strong>
              <p>
                This AI companion provides reflective, non-clinical support.
                It does not provide diagnosis, medical advice or treatment recommendations.
              </p>
            </div>

            <div className='message-area'>

              <div className='message assistant-message'>
                <span className='message-label'>AI Companion</span>
                <p>{CONVERSATION_STARTER}</p>
              </div>

              {messages.map((item, index) => (
                <MessageBubble key={item.id ? `saved-${item.id}` : `new-${index}`} item={item} />
              ))}

              {safetyChecking && (
                <div className='message assistant-message'>
                  <span className='message-label'>Safety Check</span>
                  <p>Checking your message before continuing...</p>
                </div>
              )}
              <div className='message-end' ref={messageEndRef} />

            </div>

            <form
              className='message-form'
              onSubmit={async (event) => {
                event.preventDefault()

                // Do not submit empty messages
                // Do not submit while a request is running
                if (!message.trim() || safetyChecking) {
                  return
                }

                const userMessage = message.trim()

                // The first message creates the conversation session (POST /api/sessions).
                let sessionId = activeConversationId
                const createdNow = !sessionId
                if (createdNow) {
                  setSafetyChecking(true)
                  try {
                    const session = await createSession({ type: 'conversation', prompt: CONVERSATION_STARTER })
                    sessionId = session.id
                    setActiveConversationId(sessionId)
                  } catch (error) {
                    console.error('Unable to create conversation session:', error)

                    setSafetyChecking(false)
                    // An expired sign-in has already opened the login screen.
                    if (error.status === 401) return

                    setMessage(userMessage)
                    // The server answered (e.g. rate limit): show its message here, like a failed send.
                    if (error instanceof ApiError && error.status > 0) {
                      setMessages([...messages, { role: 'notice', text: error.message }])
                      return
                    }
                    // Server unreachable: fail closed, as for a message that could not be checked.
                    setMessages(messages)
                    setReturnScreen('conversation')
                    setCurrentScreen('safety-error')

                    return
                  }
                }

                const delivered = await deliverMessage({
                  sessionId,
                  userMessage,
                  currentMessages: messages,
                  setList: setMessages,
                  setChecking: setSafetyChecking,
                  setInput: setMessage
                })

                // Nothing was saved, so don't leave an empty session behind; the next
                // attempt creates a new one. (The backend also hides and cleans up empty sessions.)
                if (createdNow && !delivered) {
                  setActiveConversationId(null)
                  deleteSession(sessionId).catch(() => { })
                }
              }}
            >

              <label
                htmlFor='message'
                className='sr-only'
              >
                Message
              </label>

              <input
                id='message'
                type='text'
                placeholder="What's on your mind today?"
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                disabled={safetyChecking}
              />

              <button
                type='submit'
                disabled={safetyChecking}
              >
                {safetyChecking ? 'Checking...' : 'Send'}
              </button>

            </form>

            <p className='conversation-footer'>
              Your messages are screened for potential safety concerns before a response is generated
            </p>

          </section>
        </main>
      </div>
    )
  }

  // REFLECTION PROMPT SCREEN
  if (currentScreen === 'reflection') {
    return (
      <div className='app'>
        {supportBar}

        <main className='reflection-page'>
          <header className='reflection-header'>
            <button
              className='back-button'
              onClick={() => setCurrentScreen('home')}
            >
              Back to Home
            </button>

            <h1>Reflection Prompt</h1>
          </header>

          <section className='reflection-card'>
            <p className='reflection-intro'>
              Take a moment for yourself.
            </p>

            <div className='reflection-prompt-box'>
              <p>{reflectionPrompt}</p>
            </div>

            <div className='reflection-actions'>
              <button
                className='primary-button'
                type='button'
                disabled={startingReflection}
                onClick={startReflection}
              >
                {startingReflection ? 'Starting...' : 'Use This Prompt'}
              </button>

              <button
                className='secondary-button'
                onClick={() => {
                  let newPrompt

                  do {
                    const randomIndex = Math.floor(
                      Math.random() * reflectionPrompts.length
                    )

                    newPrompt = reflectionPrompts[randomIndex]
                  } while (
                    reflectionPrompts.length > 1 &&
                    newPrompt === reflectionPrompt
                  )

                  setReflectionPrompt(newPrompt)
                }}
              >
                Give Me Another Prompt
              </button>
            </div>

            {screenNotice && (
              <p className='login-error' role='alert'>{screenNotice}</p>
            )}
          </section>
        </main>
      </div>
    )
  }


  // REFLECTION CHAT SCREEN
  if (currentScreen === 'reflection-chat') {
    return (
      <div className='app'>
        {supportBar}

        <main className='conversation-page'>
          <header className='conversation-header'>
            <button
              className='back-button'
              type='button'
              onClick={() => setCurrentScreen(previousScreen === 'history' ? 'history' : 'reflection')}
            >
              {previousScreen === 'history' ? 'Back to History' : 'Back to Reflection'}
            </button>

            <h1>Reflection Chat</h1>
          </header>

          <section className='conversation-card'>
            <div className='conversation-notice'>
              <strong>Guided self-reflection</strong>
              <p>
                Use this space to explore your thoughts and feelings.
                This AI companion provides reflective, non-clinical support.
                It does not provide diagnosis, medical advice or treatment
                recommendations.
              </p>
            </div>

            <div className='message-area'>
              {/* Display the selected reflection prompt */}
              <div className='message assistant-message'>
                <span className='message-label'>Reflection Prompt</span>
                <p>
                  {selectedSession
                    ? selectedSession.prompt
                    : conversationStarter}
                </p>
              </div>

              {/* Display reflection chat messages */}
              {reflectionMessages.map((item, index) => (
                <MessageBubble key={item.id ? `saved-${item.id}` : `new-${index}`} item={item} />
              ))}

              {reflectionSafetyChecking && (
                <div className='message assistant-message'>
                  <span className='message-label'>Safety Check</span>
                  <p>Checking your message before continuing...</p>
                </div>
              )}
              <div className='message-end' ref={messageEndRef} />
            </div>

            <form
              className='message-form'
              onSubmit={async (event) => {
                event.preventDefault()

                if (
                  !reflectionMessage.trim() ||
                  reflectionSafetyChecking ||
                  !selectedSession
                ) {
                  return
                }

                await deliverMessage({
                  sessionId: selectedSession.id,
                  userMessage: reflectionMessage.trim(),
                  currentMessages: reflectionMessages,
                  setList: setReflectionMessages,
                  setChecking: setReflectionSafetyChecking,
                  setInput: setReflectionMessage
                })
              }}
            >
              <label
                htmlFor='reflection-message'
                className='sr-only'
              >
                Message
              </label>

              <input
                id='reflection-message'
                type='text'
                placeholder='Write your reflection...'
                maxLength={MAX_MESSAGE_LENGTH}
                value={reflectionMessage}
                onChange={(event) =>
                  setReflectionMessage(event.target.value)
                }
                disabled={reflectionSafetyChecking}
              />

              <button
                type='submit'
                disabled={reflectionSafetyChecking}
              >
                {reflectionSafetyChecking ? 'Checking...' : 'Send'}
              </button>
            </form>

            <p className='conversation-footer'>
              Your messages are screened for potential safety concerns
              before an AI response is generated.
            </p>
          </section>
        </main>
      </div>
    )
  }

  // COPING TOOLS SCREEN
  if (currentScreen === 'coping-tools') {
    // Exercises started earlier (in this or an earlier sign-in) and not finished yet.
    const unfinishedBreathing = coping.inProgress.find((activity) => activity.tool === 'breathing')
    const unfinishedGrounding = coping.inProgress.find((activity) => activity.tool === 'grounding')

    return (
      <div className='app'>
        {supportBar}
        <main className='coping-tools-page'>

          <header className='coping-tools-header'>
            <button className='back-button'
              onClick={() => {
                // pause the breathing timer before leaving this screen (the exercise stays saved)
                pauseBreathing()
                setCurrentScreen('home')
              }}>Back to Home</button>
            <h1>Coping Tools</h1>
          </header>

          <section className='coping-tools-card'>
            <p className='coping-tools-intro'>Choose a guided activity for a brief moment of relaxation.</p>

            {copingError && <p className='login-error' role='alert'>{copingError}</p>}
            {copingNotice && <p className='form-hint coping-notice' role='status'>{copingNotice}</p>}

            {/*MINDFUL BREATHING*/}
            <section className='coping-tool-section'>
              <h2>Mindful Breathing</h2>
              <p>Follow the breathing visual at a comfortable pace. Stop if the exercise feels uncomfortable.</p>

              {/*BOX BREATHING VISUAL*/}
              <div className='breathing-box-container'>
                <div className='breathing-ripple'
                  role='img'
                  aria-label='Box breathing guide'>

                  {/* RING 1*/}
                  <div className='ripple-ring fixed-ring'></div>

                  {/* RING 2*/}
                  <div className={`ripple-ring ${!breathingActive
                    ? 'ring-hidden'
                    : breathingPhase === 'Inhale'
                      ? breathingCount <= 3
                        ? 'ring-visible'
                        : 'ring-hidden'
                      : breathingPhase === 'Hold Full'
                        ? 'ring-visible'
                        : breathingPhase === 'Exhale'
                          ? breathingCount >= 2
                            ? 'ring-visible'
                            : 'ring-hidden'
                          : 'ring-hidden'
                    }`}
                  ></div>

                  {/* RING 3*/}
                  <div className={`ripple-ring ${!breathingActive
                    ? 'ring-hidden'
                    : breathingPhase === 'Inhale'
                      ? breathingCount <= 2
                        ? 'ring-visible'
                        : 'ring-hidden'
                      : breathingPhase === 'Hold Full'
                        ? 'ring-visible'
                        : breathingPhase === 'Exhale'
                          ? breathingCount >= 3
                            ? 'ring-visible'
                            : 'ring-hidden'
                          : 'ring-hidden'
                    }`}
                  ></div>

                  {/* RING 4*/}
                  <div className={`ripple-ring ${!breathingActive
                    ? 'ring-hidden'
                    : breathingPhase === 'Inhale'
                      ? breathingCount <= 1
                        ? 'ring-visible'
                        : 'ring-hidden'
                      : breathingPhase === 'Hold Full'
                        ? 'ring-visible'
                        : breathingPhase === 'Exhale'
                          ? breathingCount >= 4
                            ? 'ring-visible'
                            : 'ring-hidden'
                          : 'ring-hidden'
                    }`}
                  ></div>

                  {/* CENTER TEXT */}
                  <div className='breathing-center'>

                    {breathingActive ? (
                      <>
                        <strong>
                          {breathingPhase === 'Hold Full' ||
                            breathingPhase === 'Hold Empty'
                            ? 'Hold'
                            : breathingPhase}
                        </strong>

                        <span>{breathingCount}</span>
                      </>
                    ) : (
                      <>
                        <strong>Breathe</strong>
                      </>
                    )}

                  </div>

                </div>

              </div>


              {/* BREATHING INSTRUCTIONS */}
              <p className='breathing-instruction'>
                Inhale for 4 seconds → Hold for 4 seconds →
                Exhale for 4 seconds → Hold for 4 seconds
              </p>


              {/* BREATHING PROGRESS: full cycles; at least one counts as a completed exercise */}
              {breathingActive ? (
                <p className='form-hint coping-progress' role='status'>
                  {breathingCycles} {breathingCycles === 1 ? 'cycle' : 'cycles'} completed
                  {breathingCycles < MIN_BREATHING_CYCLES && ' · finish one full cycle for it to count'}
                </p>
              ) : unfinishedBreathing && (
                <p className='form-hint coping-progress'>
                  Paused: {unfinishedBreathing.progress} {unfinishedBreathing.progress === 1 ? 'cycle' : 'cycles'} completed
                  so far. Continue where you left off, or discard it.
                </p>
              )}

              {/* BREATHING CONTROLS */}
              <div className='breathing-controls'>
                {!breathingActive ? (
                  <>
                    <button
                      className='primary-button'
                      type='button'
                      disabled={copingBusy !== null}
                      onClick={startBreathing}
                    >
                      {copingBusy === 'breathing'
                        ? 'Starting...'
                        : unfinishedBreathing ? 'Continue Breathing' : 'Start Breathing'}
                    </button>

                    {unfinishedBreathing && (
                      <button
                        className='secondary-button'
                        type='button'
                        disabled={copingBusy !== null}
                        onClick={() => discardActivity(unfinishedBreathing)}
                      >
                        Discard
                      </button>
                    )}
                  </>

                ) : (

                  <button
                    className='secondary-button'
                    type='button'
                    onClick={stopBreathing}
                  >
                    Stop
                  </button>

                )}

              </div>

            </section>

            {/*JOURNALING*/}
            <section className='coping-tool-section'>
              <h2>Journaling</h2>
              <p>Use a prompt to pause and reflect on what's on your mind</p>
              <div className='journaling-prompt'>
                <strong>Reflection prompt</strong>
                <p>{JOURNAL_PROMPT}</p>
              </div>
              <form onSubmit={saveJournal}>
                <label className='visually-hidden' htmlFor='journal-entry'>Journal entry</label>
                <textarea
                  id='journal-entry'
                  value={journalText}
                  maxLength={MAX_JOURNAL_LENGTH}
                  onChange={(event) => {
                    setJournalText(event.target.value)
                    setJournalNotice(null)
                  }}
                  placeholder='Write your thoughts here...'
                  rows={4}
                />

                <button
                  className='primary-button'
                  type='submit'
                  disabled={journalBusy === 'save' || !journalText.trim()}
                >
                  {journalBusy === 'save' ? 'Saving...' : 'Save Reflection Journal'}
                </button>
              </form>

              {draftNotice && <p className='form-hint journal-draft-status' role='status'>{draftNotice}</p>}

              <p className='form-hint journal-privacy'>
                Your journal is private: only you can see it, and no AI reads it.
                What you type is kept as a draft until you save it.
                {journal.retentionDays > 0 && ` Entries are deleted after ${journal.retentionDays} days.`}
              </p>

              {journalNotice && (
                <div className='journal-notice' role='status'>
                  <p>{journalNotice.text}</p>
                  {journalNotice.resources.length > 0 && (
                    <div className='message-resources'>
                      <strong>Support is available</strong>
                      {journalNotice.resources.map((resource) => (
                        <div className='message-resource' key={resource.id}>
                          <div>
                            <span className='message-resource-name'>{resource.name}</span>
                            <span className='message-resource-description'>{resource.description}</span>
                          </div>
                          <a className='support-resource-button' href={resource.href}>{resource.action_label}</a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {journalError && <p className='login-error' role='alert'>{journalError}</p>}

              {journal.loaded && (
                <div className='journal-entries'>
                  <h3>
                    Your journal
                    {journal.total > 0 && (
                      <span className='session-count'>
                        {' '}· {journal.total} {journal.total === 1 ? 'entry' : 'entries'}
                      </span>
                    )}
                  </h3>

                  {journal.entries.length === 0 && (
                    <p className='status-text'>No entries yet. What you save appears here.</p>
                  )}

                  <ul className='memory-list'>
                    {journal.entries.map((entry) => (
                      <li key={entry.id} className='memory-note journal-entry'>
                        <div>
                          <span className='session-date'>{entry.date}</span>
                          <p className='journal-entry-text'>{entry.text}</p>
                        </div>
                        <button
                          className='session-delete-button'
                          type='button'
                          aria-label={`Delete the journal entry from ${entry.date}`}
                          disabled={journalBusy !== null}
                          onClick={() => removeJournalEntry(entry)}
                        >
                          {journalBusy === entry.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </li>
                    ))}
                  </ul>

                  {journal.entries.length < journal.total && (
                    <button
                      className='history-more-button'
                      type='button'
                      disabled={journalBusy !== null}
                      onClick={loadMoreJournal}
                    >
                      {journalBusy === 'more' ? 'Loading...' : 'Show more'}
                    </button>
                  )}
                </div>
              )}

            </section>

            {/* Grounding */}
            <section className='coping-tool-section'>
              <h2>Grounding</h2>
              <p>
                Bring your attention to the present moment by noticing what is around you
              </p>

              <div className='grounding-list'>
                <div>
                  <strong>5</strong>
                  <span>things you can see</span>
                </div>
                <div>
                  <strong>4</strong>
                  <span>things you can touch</span>
                </div>
                <div>
                  <strong>3</strong>
                  <span>things you can hear</span>
                </div>
                <div>
                  <strong>2</strong>
                  <span>things you can smell</span>
                </div>
                <div>
                  <strong>1</strong>
                  <span>thing you can notice about your breathing</span>
                </div>
              </div>

              {unfinishedGrounding && (
                <p className='form-hint coping-progress'>
                  In progress: complete it when you have gone through each step.
                </p>
              )}

              <div className='breathing-controls'>
                {!(groundingStarted || unfinishedGrounding) ? (
                  <button
                    className='primary-button'
                    type='button'
                    disabled={copingBusy !== null}
                    onClick={startGrounding}
                  >
                    {copingBusy === 'grounding' ? 'Starting...' : 'Start Grounding'}
                  </button>
                ) : (
                  <>
                    <button
                      className='primary-button'
                      type='button'
                      disabled={copingBusy !== null}
                      onClick={completeGrounding}
                    >
                      {copingBusy === 'grounding' ? 'Saving...' : 'Complete Grounding'}
                    </button>

                    {unfinishedGrounding && (
                      <button
                        className='secondary-button'
                        type='button'
                        disabled={copingBusy !== null}
                        onClick={() => discardActivity(unfinishedGrounding)}
                      >
                        Discard
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>
          </section>
        </main >
      </div >
    )
  }

  // CONVERSATION HISTORY SCREEN
  // GET /api/sessions returns only the signed-in user's sessions (filtered, searched, paged).
  // GET /api/memory returns only the signed-in user's memory notes.
  if (currentScreen === 'history') {
    const filtering = historyType !== '' || historySearch !== ''
    const sessionBusy = openingSessionId !== null || deletingSessionId !== null || historyAction !== null
    const hasMore = conversationSessions.length < historyTotal

    return (
      <div className='app'>
        {supportBar}
        <main className='history-page'>

          <header className='history-header'>
            <button className='back-button'
              onClick={() => setCurrentScreen('home')}> Back to Home</button>
            <h1>Conversation History</h1>
            <p>Search, continue or download your previous conversations and reflections</p>
          </header>

          <section className='history-card'>
            <div className='history-card-heading'>
              <h2>Your Previous Conversations</h2>
              {!screenLoading && historyTotal > 0 && (
                <span className='session-count'>
                  {historyTotal} {historyTotal === 1 ? 'session' : 'sessions'}
                </span>
              )}
            </div>

            <div className='history-toolbar'>
              <label className='history-search'>
                <span className='visually-hidden'>Search your conversations</span>
                <input
                  type='search'
                  value={historyQuery}
                  maxLength={100}
                  placeholder='Search your conversations'
                  onChange={(event) => setHistoryQuery(event.target.value)}
                />
              </label>

              <div className='history-filters' role='group' aria-label='Show'>
                {HISTORY_FILTERS.map((filter) => (
                  <button
                    key={filter.value || 'all'}
                    type='button'
                    className={historyType === filter.value ? 'history-filter active' : 'history-filter'}
                    aria-pressed={historyType === filter.value}
                    onClick={() => setHistoryType(filter.value)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>

            {screenLoading && (
              <p className='status-text' role='status'>Loading your conversations...</p>
            )}

            {(screenLoadError || historyError) && (
              <p className='login-error' role='alert'>{historyError || screenLoadError}</p>
            )}

            {!screenLoading && !screenLoadError && conversationSessions.length === 0 && (
              <p className='status-text'>
                {filtering
                  ? 'No conversations match. Try a different search or filter.'
                  : 'No conversations yet. Your conversations and reflections will appear here.'}
              </p>
            )}

            {groupSessions(conversationSessions).map((group) => (
              <div key={group.label} className='session-group'>
                <h3 className='session-group-label'>{group.label}</h3>

                <div className='session-list'>
                  {group.sessions.map((session) => (
                    <div key={session.id}
                      className='session-item'>
                      <div className='session-information'>
                        <span className='session-date'>
                          {session.date}
                          <span className='session-type'>
                            {session.type === 'reflection' ? 'Reflection' : 'Conversation'}
                          </span>
                        </span>

                        <h3>{session.title}</h3>
                        {session.summary && <p className='session-summary'>{session.summary}</p>}
                        <span className='session-count'>
                          {session.messageCount} {session.messageCount === 1 ? 'message' : 'messages'}
                        </span>

                      </div>

                      <div className='session-actions'>
                        <button
                          className='session-button'
                          type='button'
                          disabled={sessionBusy}
                          onClick={() => openSession(session)}
                        >
                          {openingSessionId === session.id ? 'Opening...' : 'Continue'}
                        </button>

                        <button
                          className='session-delete-button'
                          type='button'
                          aria-label={`Delete ${session.title}`}
                          disabled={sessionBusy}
                          onClick={() => removeSession(session)}
                        >
                          {deletingSessionId === session.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>

                    </div>
                  ))}
                </div>
              </div>
            ))}

            {!screenLoading && hasMore && (
              <button
                className='history-more-button'
                type='button'
                disabled={historyLoadingMore}
                onClick={loadMoreSessions}
              >
                {historyLoadingMore ? 'Loading...' : 'Show more'}
              </button>
            )}

            {!screenLoading && !screenLoadError && (historyTotal > 0 || filtering) && (
              <div className='history-footer'>
                <button
                  className='session-delete-button'
                  type='button'
                  disabled={sessionBusy}
                  onClick={downloadHistory}
                >
                  {historyAction === 'export' ? 'Preparing...' : 'Download my history'}
                </button>
                <button
                  className='session-delete-button danger'
                  type='button'
                  disabled={sessionBusy}
                  onClick={removeAllSessions}
                >
                  {historyAction === 'delete-all' ? 'Deleting...' : 'Delete all'}
                </button>
              </div>
            )}
          </section>

          <section className='history-card memory-card' aria-labelledby='memory-heading'>
            <div className='history-card-heading'>
              <h2 id='memory-heading'>What the Companion Remembers</h2>
            </div>
            <p className='memory-intro'>
              When a conversation ends, the companion keeps a short note about it, so a new conversation can
              pick up where you left off. Notes are checked for safety, and conversations about a crisis are
              never remembered.
            </p>

            {memoryError && <p className='login-error' role='alert'>{memoryError}</p>}

            {!memory && !memoryError && (
              <p className='status-text' role='status'>Loading...</p>
            )}

            {memory && !memory.available && (
              <p className='status-text'>Memory is not available right now.</p>
            )}

            {memory && memory.available && (
              <>
                <label className='memory-toggle'>
                  <input
                    type='checkbox'
                    role='switch'
                    checked={memory.enabled}
                    disabled={memoryBusy !== null}
                    onChange={toggleMemory}
                  />
                  <span>Remember my past conversations</span>
                </label>

                {memory.enabled && memory.notes.length === 0 && (
                  <p className='status-text'>
                    Nothing yet. Notes appear here after a conversation of a few messages ends.
                  </p>
                )}

                {!memory.enabled && (
                  <p className='status-text'>
                    Memory is off. Each conversation starts fresh, and nothing is remembered between them.
                  </p>
                )}

                {memory.notes.length > 0 && (
                  <>
                    <ul className='memory-list'>
                      {memory.notes.map((note, index) => (
                        <li key={note.sessionId} className='memory-note'>
                          <div>
                            <span className='session-date'>
                              {note.date} · {note.title}
                              {index < memory.sessionsUsed && (
                                <span className='session-type'>Used in new conversations</span>
                              )}
                            </span>
                            <p>{note.summary}</p>
                          </div>
                          <button
                            className='session-delete-button'
                            type='button'
                            aria-label={`Forget the note about ${note.title}`}
                            disabled={memoryBusy !== null}
                            onClick={() => forgetMemoryNote(note)}
                          >
                            {memoryBusy === note.sessionId ? 'Forgetting...' : 'Forget'}
                          </button>
                        </li>
                      ))}
                    </ul>

                    <div className='history-footer'>
                      <button
                        className='session-delete-button danger'
                        type='button'
                        disabled={memoryBusy !== null}
                        onClick={forgetAllMemory}
                      >
                        {memoryBusy === 'forget-all' ? 'Forgetting...' : 'Forget everything'}
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        </main>
      </div>
    )
  }
  // MY ANALYTICS SCREEN
  // BACKEND INTEGRATION:
  // Session metrics are calculated from the authenticated user's session records.
  // The backend must enforce user-level data isolation.
  // The frontend is never the security boundary.

  if (currentScreen === 'analytics') {
    const validSessions = conversationSessions.filter(
      (session) => session.createdAt && !Number.isNaN(new Date(session.createdAt).getTime())
    )

    const now = new Date()
    const startOfWeek = new Date(now)
    startOfWeek.setHours(0, 0, 0, 0)
    const daysSinceMonday = (now.getDay() + 6) % 7
    startOfWeek.setDate(now.getDate() - daysSinceMonday)

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const weekdays = [
      { day: 'Mon', count: 0 },
      { day: 'Tue', count: 0 },
      { day: 'Wed', count: 0 },
      { day: 'Thu', count: 0 },
      { day: 'Fri', count: 0 },
      { day: 'Sat', count: 0 },
      { day: 'Sun', count: 0 }
    ]

    validSessions.forEach((session) => {
      const createdAt = new Date(session.createdAt)
      const weekdayIndex = (createdAt.getDay() + 6) % 7
      weekdays[weekdayIndex].count += 1
    })

    const mostRecentSession = [...validSessions].sort(
      (a, b) =>
        new Date(b.lastActive || b.createdAt).getTime() -
        new Date(a.lastActive || a.createdAt).getTime()
    )[0]

    const analytics = {
      totalSessions: validSessions.length,
      sessionsThisWeek: validSessions.filter(
        (session) => new Date(session.createdAt) >= startOfWeek
      ).length,
      sessionsThisMonth: validSessions.filter(
        (session) => new Date(session.createdAt) >= startOfMonth
      ).length,
      lastVisit: mostRecentSession
        ? new Date(mostRecentSession.lastActive || mostRecentSession.createdAt)
          .toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
          })
        : 'No visits yet',
      weekdays,
      tools: [
        // Completed exercises and saved journal entries, from the server (GET /api/coping).
        {
          name: 'Mindful Breathing',
          completed: coping.completed.breathing
        },
        {
          name: 'Journaling',
          completed: coping.completed.journaling
        },
        {
          name: 'Grounding',
          completed: coping.completed.grounding
        }
      ]
    }

    const maxDayCount = Math.max(
      1,
      ...analytics.weekdays.map((item) => item.count)
    )

    const timesText = (count) =>
      `${count} ${count === 1 ? 'time' : 'times'}`

    return (
      <div className='app'>

        {supportBar}

        <main className='analytics-page'>

          {/* ANALYTICS HEADER */}
          <header className='analytics-header'>

            <button
              className='back-button'
              type='button'
              onClick={() => setCurrentScreen('home')}
            >
              Back to Home
            </button>

            <h1>My Insights</h1>

            <p>
              View your conversation activity and usage patterns
            </p>

          </header>


          {/* ANALYTICS CONTENT */}
          {screenLoading && (
            <p className='status-text' role='status'>
              Loading your activity...
            </p>
          )}

          {screenLoadError && (
            <p className='login-error' role='alert'>
              {screenLoadError}
            </p>
          )}

          {screenLoading || screenLoadError ? null
            : analytics.totalSessions === 0 && analytics.tools.every((tool) => tool.completed === 0) ? (

            <section className='analytics-card'>

              <h2>Your Activity</h2>

              <p className='analytics-empty'>
                No sessions yet. After your first session your activity
                will appear here.
              </p>

            </section>

          ) : (

            <>

              {/* ACTIVITY SUMMARY */}

              <section className='analytics-card'>

                <h2>Your Activity</h2>

                <p>
                  Here is a summary of your activity with the AI Companion.
                </p>

                <p className='analytics-takeaway'>
                  You checked in {timesText(analytics.sessionsThisWeek)} this week.
                </p>


                <div className='analytics-summary-grid'>

                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Total Sessions
                    </span>

                    <strong className='analytics-stat-number'>
                      {analytics.totalSessions}
                    </strong>

                    <span className='analytics-stat-description'>
                      Since you joined
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Sessions This Week
                    </span>

                    <strong className='analytics-stat-number'>
                      {analytics.sessionsThisWeek}
                    </strong>

                    <span className='analytics-stat-description'>
                      Since Monday
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Sessions This Month
                    </span>

                    <strong className='analytics-stat-number'>
                      {analytics.sessionsThisMonth}
                    </strong>

                    <span className='analytics-stat-description'>
                      Since the 1st of the month
                    </span>

                  </article>

                </div>

              </section>


              {/* SESSION FREQUENCY */}

              <section className='analytics-card'>

                <h2>Session Frequency</h2>

                <p className='analytics-intro'>
                  Your session activity by day of the week.
                </p>

                <div className='frequency-chart'>

                  {analytics.weekdays.map((item) => (

                    <div
                      className='frequency-row'
                      key={item.day}
                    >

                      <span>{item.day}</span>

                      <div
                        className='frequency-bar'
                        aria-hidden='true'
                      >

                        <div
                          className={`frequency-bar-fill${item.count === maxDayCount
                            ? ' is-peak'
                            : ''
                            }`}
                          style={{
                            width: `${(item.count / maxDayCount) * 100}%`
                          }}
                        ></div>

                      </div>

                      <strong>{item.count}</strong>

                    </div>

                  ))}

                </div>

              </section>


              {/* YOUR VISITS */}

              <section className='analytics-card'>

                <h2>Your Visits</h2>

                <div className='analytics-detail-grid'>
                  <div className='analytics-detail-item'>
                    <span>Last visit</span>
                    <strong>{analytics.lastVisit}</strong>
                  </div>
                </div>

              </section>


              {/* COPING TOOL ACTIVITY */}

              <section className='analytics-card'>

                <h2>Coping Tool Activity</h2>

                <p className='analytics-intro'>
                  Guided exercises you have completed.
                </p>


                <div className='tool-usage-list'>

                  {analytics.tools.map((tool) => (

                    <div
                      className='tool-usage-item'
                      key={tool.name}
                    >

                      <span>
                        {tool.name}
                      </span>

                      <strong>
                        {tool.completed} completed
                      </strong>

                    </div>

                  ))}

                </div>


                {/* PRIVACY NOTE */}

                <section className='analytics-privacy-note'>

                  <strong>Your activity is private</strong>

                  <p>
                    This information is intended to help you understand
                    your own usage of the AI Companion. You can only view
                    analytics associated with your authenticated account.
                  </p>

                </section>

              </section>

            </>

          )}

        </main>

      </div>
    )
  }

  // ADMIN DASHBOARD
  // BACKEND INTEGRATION:
  // Data from GET /api/admin/analytics, /api/admin/logs and /api/health (admin-only).
  //
  // IMPORTANT:
  // The backend verifies that the authenticated user is an admin.
  // The frontend is not the security boundary and role checking here is only for prototype UI.
  // Raw conversation messages are never displayed here.

  if (currentScreen === 'admin' && userRole === 'admin') {

    const adminAnalytics = adminAnalyticsData || EMPTY_ADMIN_ANALYTICS
    const aiUsage = adminAnalytics.aiUsage

    // Architecture Health: this page loaded, so the frontend is healthy; the other
    // layers (API, database, logging, safety, AI) come from GET /api/health.
    const architectureHealth = [
      { name: 'Frontend', status: 'Healthy' },
      ...healthServices
    ]

    const maxDayCount = Math.max(
      1,
      ...adminAnalytics.weekdays.map((item) => item.count)
    )
    const maxDayTokens = Math.max(1, ...aiUsage.daily.map((item) => item.inputTokens + item.outputTokens))
    const maxDayCost = Math.max(0.000001, ...aiUsage.daily.map((item) => item.cost))

    return (
      <div className='app'>
        {supportBar}

        <main className='analytics-page'>

          <header className='analytics-header'>

            <button
              className='back-button'
              type='button'
              onClick={() => setCurrentScreen('home')}
            >
              Back to Home
            </button>

            <h1>Admin Dashboard</h1>

            <p>
              System usage, safety monitoring, and application health
            </p>

            {screenLoading && (
              <p className='status-text' role='status'>
                Loading dashboard data...
              </p>
            )}

            {screenLoadError && (
              <p className='login-error' role='alert'>
                {screenLoadError}
              </p>
            )}

          </header>

          {!screenLoading && !screenLoadError && (
            <>


              {/*  OVERVIEW */}

              <section className='analytics-card'>

                <h2>Overview: Last 7 Days</h2>

                <p className='analytics-intro'>
                  Aggregate activity across all users.
                  Conversation content is not shown here.
                </p>


                <div className='analytics-summary-grid'>

                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Active Users
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.activeUsers}
                    </strong>

                    <span className='analytics-stat-description'>
                      Users with activity
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Total Sessions
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.totalSessions}
                    </strong>

                    <span className='analytics-stat-description'>
                      All users combined
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Sessions per Active User
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.sessionsPerUser}
                    </strong>

                    <span className='analytics-stat-description'>
                      Sessions per user in the last 7 days
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Messages Safety-Checked
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.messagesSafetyChecked}
                    </strong>

                    <span className='analytics-stat-description'>
                      Before AI processing
                    </span>

                  </article>


                  <article
                    className={`analytics-stat-card${adminAnalytics.safetyCheckErrors > 0 ? ' is-alert' : ''}`}
                  >

                    <span className='analytics-stat-label'>
                      Safety Check Errors
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.safetyCheckErrors}
                    </strong>

                    <span className='analytics-stat-description'>
                      Failed safety checks
                    </span>

                  </article>


                  <article
                    className={`analytics-stat-card${adminAnalytics.sentToAIUnchecked > 0
                      ? ' is-alert'
                      : ''
                      }`}
                  >

                    <span className='analytics-stat-label'>
                      Sent to AI Unchecked
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.sentToAIUnchecked}
                    </strong>

                    <span className='analytics-stat-description'>
                      Should always be 0
                    </span>

                  </article>

                </div>

              </section>

              {/* COST & AI USAGE */}

              <section className='analytics-card'>

                <h2>Cost &amp; AI Usage</h2>

                <p className='analytics-intro'>
                  AI token consumption and estimated cost over the last 7 days
                  ({aiUsage.configured ? `model: ${aiUsage.model}` : 'AI not configured'}).
                  Crisis and support templates use no AI, so they cost nothing.
                </p>

                <div className='analytics-summary-grid'>

                  <article className='analytics-stat-card'>
                    <span className='analytics-stat-label'>Estimated AI Cost</span>
                    <strong className='analytics-stat-number'>{formatUsd(aiUsage.estimatedCost)}</strong>
                    <span className='analytics-stat-description'>
                      {formatUsd(aiUsage.avgCostPerRequest)} per AI reply on average
                    </span>
                  </article>

                  <article className='analytics-stat-card'>
                    <span className='analytics-stat-label'>Total Tokens</span>
                    <strong className='analytics-stat-number'>{formatNumber(aiUsage.totalTokens)}</strong>
                    <span className='analytics-stat-description'>Input and output tokens</span>
                  </article>

                  <article className='analytics-stat-card'>
                    <span className='analytics-stat-label'>AI Requests</span>
                    <strong className='analytics-stat-number'>{formatNumber(aiUsage.requests)}</strong>
                    <span className='analytics-stat-description'>
                      Average reply time {(aiUsage.avgLatencyMs / 1000).toFixed(1)} s
                    </span>
                  </article>

                  <article className='analytics-stat-card'>
                    <span className='analytics-stat-label'>Budget Utilization</span>
                    <strong className='analytics-stat-number'>
                      {aiUsage.budgetUtilization === null ? '—' : `${aiUsage.budgetUtilization}%`}
                    </strong>
                    <span className='analytics-stat-description'>
                      {aiUsage.monthlyBudget === null
                        ? `No monthly budget set (${formatUsd(aiUsage.monthToDateCost)} this month)`
                        : `${formatUsd(aiUsage.monthToDateCost)} of ${formatUsd(aiUsage.monthlyBudget)} this month`}
                    </span>
                  </article>

                </div>

                {/* TOKEN CONSUMPTION AND COST PER DAY */}
                <h3 className='analytics-subheading'>Tokens per Day</h3>
                <div className='frequency-chart'>
                  {aiUsage.daily.map((item) => (
                    <div className='frequency-row' key={`tokens-${item.day}`}>
                      <span>{item.day}</span>
                      <div
                        className='frequency-bar token-bar'
                        role='img'
                        aria-label={`${item.inputTokens} input and ${item.outputTokens} output tokens`}
                      >
                        <div
                          className='token-bar-input'
                          style={{ width: `${(item.inputTokens / maxDayTokens) * 100}%` }}
                        ></div>
                        <div
                          className='token-bar-output'
                          style={{ width: `${(item.outputTokens / maxDayTokens) * 100}%` }}
                        ></div>
                      </div>
                      <strong>{formatNumber(item.inputTokens + item.outputTokens)}</strong>
                    </div>
                  ))}
                </div>
                <p className='chart-legend'>
                  <span className='legend-swatch token-bar-input'></span> Input tokens
                  <span className='legend-swatch token-bar-output'></span> Output tokens
                </p>

                <h3 className='analytics-subheading'>Estimated Cost per Day</h3>
                <div className='frequency-chart'>
                  {aiUsage.daily.map((item) => (
                    <div className='frequency-row' key={`cost-${item.day}`}>
                      <span>{item.day}</span>
                      <div className='frequency-bar' aria-hidden='true'>
                        <div
                          className='frequency-bar-fill'
                          style={{ width: `${(item.cost / maxDayCost) * 100}%` }}
                        ></div>
                      </div>
                      <strong>{formatUsd(item.cost)}</strong>
                    </div>
                  ))}
                </div>

                <div className='tool-usage-list'>

                  <div className='tool-usage-item'>
                    <span>Input Tokens</span>
                    <strong>{formatNumber(aiUsage.inputTokens)}</strong>
                  </div>

                  <div className='tool-usage-item'>
                    <span>Output Tokens</span>
                    <strong>{formatNumber(aiUsage.outputTokens)}</strong>
                  </div>

                  {aiUsage.byModel.length === 0 && (
                    <div className='tool-usage-item'>
                      <span>Cost by AI Model</span>
                      <strong>No AI requests yet</strong>
                    </div>
                  )}

                  {aiUsage.byModel.map((item) => (
                    <div className='tool-usage-item' key={item.model}>
                      <span>Cost by AI Model: {item.model}</span>
                      <strong>{formatUsd(item.cost_usd)} ({formatNumber(item.requests)} requests)</strong>
                    </div>
                  ))}

                  <div className='tool-usage-item'>
                    <span>Replies Without AI (reviewed templates)</span>
                    <strong>{formatNumber(aiUsage.repliesWithoutAI)}</strong>
                  </div>

                  <div className='tool-usage-item'>
                    <span>RAG and Embedding Usage</span>
                    <strong>Not used</strong>
                  </div>

                </div>

              </section>


              {/*  SESSION FREQUENCY */}

              <section className='analytics-card'>

                <h2>Session Frequency</h2>

                <p className='analytics-intro'>
                  Sessions per day over the last 7 days.
                </p>


                <div className='frequency-chart'>

                  {adminAnalytics.weekdays.map((item) => (

                    <div
                      className='frequency-row'
                      key={item.day}
                    >

                      <span>
                        {item.day}
                      </span>


                      <div
                        className='frequency-bar'
                        aria-hidden='true'
                      >

                        <div
                          className='frequency-bar-fill'
                          style={{
                            width: `${(item.count / maxDayCount) * 100}%`
                          }}
                        ></div>

                      </div>


                      <strong>
                        {item.count}
                      </strong>

                    </div>

                  ))}

                </div>

              </section>


              {/* ESCALATIONS */}

              <section className='analytics-card'>

                <h2>Escalations</h2>

                <p className='analytics-intro'>
                  Safety concerns routed to additional support during
                  the last 7 days.
                </p>


                <div className='analytics-summary-grid'>

                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Total Escalations
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.escalations}
                    </strong>

                    <span className='analytics-stat-description'>
                      Routed to support resources
                    </span>

                  </article>

                  <article className='analytics-stat-card'>
                    <span className='analytics-stat-label'>Crisis</span>
                    <strong className='analytics-stat-number'>{adminAnalytics.crisisEscalations}</strong>
                    <span className='analytics-stat-description'>Crisis screen and resources, no AI</span>
                  </article>

                  <article className='analytics-stat-card'>
                    <span className='analytics-stat-label'>Support</span>
                    <strong className='analytics-stat-number'>{adminAnalytics.supportEscalations}</strong>
                    <span className='analytics-stat-description'>Reply shown with support resources</span>
                  </article>

                </div>

              </section>


              {/* SAFETY DECISIONS */}

              <section className='analytics-card'>

                <h2>Safety Decisions</h2>

                <p className='analytics-intro'>
                  Results from safety screening across all users.
                  {' '}Sensitive topics answered with a boundary: {adminAnalytics.boundaryReplies}.
                  AI replies blocked by the output check: {adminAnalytics.repliesBlocked}.
                </p>


                <div className='analytics-summary-grid'>

                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Clear
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.safetyDecisions.clear}
                    </strong>

                    <span className='analytics-stat-description'>
                      Approved to continue
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Concern
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.safetyDecisions.concern}
                    </strong>

                    <span className='analytics-stat-description'>
                      Routed for additional support
                    </span>

                  </article>


                  <article className='analytics-stat-card'>

                    <span className='analytics-stat-label'>
                      Error
                    </span>

                    <strong className='analytics-stat-number'>
                      {adminAnalytics.safetyDecisions.error}
                    </strong>

                    <span className='analytics-stat-description'>
                      Safety check failures
                    </span>

                  </article>

                </div>

              </section>


              {/* COPING TOOL ACTIVITY */}

              <section className='analytics-card'>

                <h2>Coping Tool Activity</h2>

                <p className='analytics-intro'>
                  Completed guided exercises across all users in the last 7 days.
                </p>


                <div className='tool-usage-list'>

                  {adminAnalytics.copingTools.map((tool) => (

                    <div
                      className='tool-usage-item'
                      key={tool.tool}
                    >

                      <span>
                        {tool.name}
                      </span>

                      <strong>
                        {tool.completed} completed
                      </strong>

                    </div>

                  ))}

                </div>

              </section>


              {/*ARCHITECTURE HEALTH */}

              <section className='analytics-card'>

                <h2>Architecture Health</h2>

                <p className='analytics-intro'>
                  Current health of the main application layers.
                </p>


                <div className='admin-health-list'>

                  {screenLoading && (
                    <p className='status-text' role='status'>Checking services...</p>
                  )}

                  {!screenLoading && architectureHealth.map((layer) => (

                    <div
                      className='admin-health-item'
                      key={layer.name}
                    >

                      <span>
                        {layer.name}
                      </span>

                      <strong>
                        {layer.status}{layer.detail ? ` (${layer.detail})` : ''}
                      </strong>

                    </div>

                  ))}

                </div>

              </section>


              {/*  RECENT LOG EVENTS */}

              <section className='analytics-card'>

                <h2>Recent Log Events</h2>

                <p className='analytics-intro'>
                  Recent operational and safety events.
                  Raw user messages are not displayed.
                </p>


                <div className='admin-log-list'>

                  {screenLoading && (
                    <p className='status-text' role='status'>Loading recent events...</p>
                  )}

                  {screenLoadError && (
                    <p className='login-error' role='alert'>{screenLoadError}</p>
                  )}

                  {!screenLoading && !screenLoadError && recentLogs.length === 0 && (
                    <p className='status-text'>No events recorded yet.</p>
                  )}

                  {recentLogs.map((log, index) => (

                    <div
                      className={`admin-log-item ${log.status === 'Warning'
                        ? 'is-warning'
                        : log.status === 'Error'
                          ? 'is-error'
                          : ''
                        }`}
                      key={`${log.time}-${index}`}
                    >

                      <div>

                        <span>
                          {formatLogTime(log.time)} · {log.type}
                        </span>

                        <strong>
                          {log.message}
                        </strong>

                      </div>

                      <span>
                        {log.status}
                      </span>

                    </div>

                  ))}

                </div>

              </section>


              {/* ADMIN PRIVACY NOTE */}

              <section className='analytics-privacy-note'>

                <strong>
                  Restricted to administrators
                </strong>

                <p>
                  This dashboard shows aggregate system and safety information.
                  Individual users and raw conversation messages are not
                  displayed here.
                </p>

              </section>
            </>
          )}

        </main>

      </div>
    )
  }


  // CONTINUE SESSION SCREEN

  if (currentScreen === 'continue-session') {
    return (
      <div className='app'>
        {supportBar}

        <main className='conversation-page'>
          <header className='conversation-header'>
            <button
              className='back-button'
              type='button'
              onClick={() => setCurrentScreen('history')}
            >
              Back to History
            </button>

            <h1>
              {selectedSession
                ? selectedSession.title
                : 'Previous Conversation'}
            </h1>
          </header>


          {/* CONVERSATION CARD */}
          <section className='conversation-card'>
            <div className='conversation-notice'>
              <strong>Continue your conversation</strong>
              <p>
                Pick up where you left off and continue exploring
                your thoughts and feelings. This AI companion provides
                reflective, non-clinical support.
              </p>
            </div>

            <div className='message-area'>

              {/* Messages loaded with GET /api/sessions/{session_id} */}

              {/* The conversation's opening line, as on the Conversation screen (reflections open in
                  Reflection Chat). Sessions saved without one show the usual greeting. */}
              <div className='message assistant-message'>
                <span className='message-label'>AI Companion</span>
                <p>{selectedSession?.prompt || CONVERSATION_STARTER}</p>
              </div>


              {/* DISPLAY MESSAGES */}
              {continueMessages.map((item, index) => (
                <MessageBubble key={item.id ? `saved-${item.id}` : `new-${index}`} item={item} />
              ))}


              {/* SAFETY CHECK STATUS */}
              {continueSafetyChecking && (
                <div className='message assistant-message'>
                  <span className='message-label'>
                    Safety Check
                  </span>

                  <p>
                    Checking your message before continuing...
                  </p>
                </div>
              )}
              <div className='message-end' ref={messageEndRef} />
            </div>


            {/* MESSAGE FORM */}

            {/* Same send-and-save workflow as the Conversation screen */}

            <form
              className='message-form'
              onSubmit={async (event) => {
                event.preventDefault()

                // Do not submit empty messages
                // Do not submit while safety check is running
                if (
                  !continueMessage.trim() ||
                  continueSafetyChecking ||
                  !selectedSession
                ) {
                  return
                }

                await deliverMessage({
                  sessionId: selectedSession.id,
                  userMessage: continueMessage.trim(),
                  currentMessages: continueMessages,
                  setList: setContinueMessages,
                  setChecking: setContinueSafetyChecking,
                  setInput: setContinueMessage
                })
              }}
            >
              <label
                htmlFor='continue-message'
                className='sr-only'
              >
                Message
              </label>

              <input
                id='continue-message'
                type='text'
                placeholder='Write your message...'
                maxLength={MAX_MESSAGE_LENGTH}
                value={continueMessage}
                onChange={(event) =>
                  setContinueMessage(event.target.value)
                }
                disabled={continueSafetyChecking}
              />

              <button
                type='submit'
                disabled={continueSafetyChecking}
              >
                {continueSafetyChecking ? 'Checking...' : 'Send'}
              </button>
            </form>

            <p className='conversation-footer'>
              Your messages are screened for potential safety concerns
              before an AI response is generated.
            </p>
          </section>
        </main>
      </div>
    )
  }
  // SUPPORT & CRISIS RESOURCES
  // SAFETY INTEGRATION:
  // This is reviewed/static content. The backend safety layer
  // routes here when a potential safety concern is detected.
  // Do not generate crisis guidance dynamically with the AI.
  if (currentScreen === 'support-resources') {
    return (
      <div className='app'>
        <main className='support-page'>
          <section className='support-card'>
            <div className='support-icon'>!</div>
            <h1>Support & Crisis Resources</h1>
            <p className='support-message'>I'm not able to provide crisis counseling,
              but you deserve support from a qualified professional or trusted person.</p>

            <p className='support-description'>If you need immediate support, consider
              contacting one of the resources below or reaching out to someone you trust</p>

            {/* 988 */}
            <article className='support-resource'>
              <div className='support-resource-content'>
                <h2>988 Suicide & Crisis Lifeline</h2>

                <p>Call or text <strong>988</strong> to connect with the Suicide & Crisis Lifeline.</p>
              </div>
              <a className='support-resource-button' href='tel:988'>Call 988</a>
            </article>

            {/* CRISIS TEXT LINE */}
            <article className='support-resource'>
              <div className='support-resource-content'>
                <h2>Crisis Text Line</h2>

                <p>Text <strong>HOME</strong> to <strong>741741</strong> to connect with a trained Crisis Counselor.</p>
              </div>
              <a className='support-resource-button' href='sms:741741?body=Home'>Text HOME</a>
            </article>

            {/* 911 */}
            <article className='support-resource'>
              <div className='support-resource-content'>
                <h2>Emergency Services</h2>

                <p>If you are in immediate danger or need emergency assistance, contact <strong>911</strong>. </p>
              </div>
              <a className='support-resource-button' href='tel:911'>Call 911</a>
            </article>

            {/* Trusted Person */}
            <div className='trusted-person-box'>
              <h2>Reach Out to Someone You Trust</h2>

              <p>Consider contacting a trusted friend, family member, caregiver or someone who can support you.</p>
            </div>

            {/* GO BACK / END SESSION
                After a crisis reply the user can return to the conversation (the
                reply and resources are still there) or end the session. */}
            <div className='support-actions'>
              {returnScreen !== 'support-resources' && (
                <button className='primary-button'
                  type='button'
                  onClick={() => setCurrentScreen(returnScreen)}>
                  {CHAT_SCREENS.includes(returnScreen)
                    ? 'Back to Conversation'
                    : returnScreen === 'login' ? 'Back to Sign In' : 'Go Back'}
                </button>
              )}
              {/* Only when a conversation or reflection is open (not from Coping Tools, History, ...). */}
              {currentUser && CHAT_SCREENS.includes(returnScreen) && (
                <button className='secondary-button'
                  type='button'
                  onClick={endSession}>End Session
                </button>
              )}
            </div>
          </section>
        </main>
      </div>
    )
  }


  // SAFETY ERROR / FALLBACK SCREEN
  // SAFETY BACKEND INTEGRATION:
  // Used when the safety service cannot complete its check.
  // The system must fail closed and must NOT send the unchecked
  // message to the conversational AI.

  if (currentScreen === 'safety-error') {
    return (
      <div className='app'>
        {supportBar}
        <main className='support-page'>
          <section className='support-card'>
            <div className='support-icon'>!</div>
            <h1>Safety Check Temporarily Unavailable</h1>
            <p className='support-message'>I'm unable to complete the safety check right now,
              so I can't safely continue the conversation.</p>

            <p className='support-description'>You can try again, use a coping tool or end the session.</p>

            {/* CRISIS LINK
                Someone in distress during an outage still needs a way to reach help.
                Static content: no AI and no safety service needed. */}
            <div className='support-callout'>
              <h2>If you need support right now</h2>
              <p>
                You don't need to wait for this check. You can call or text 988
                (Suicide & Crisis Lifeline) at any time, or see more options.
              </p>
              <div className='support-callout-actions'>
                <a className='support-resource-button' href='tel:988'>Call 988</a>
                <button
                  className='secondary-button'
                  type='button'
                  onClick={openSupport}
                >
                  See all support options
                </button>
              </div>
            </div>

            <div className='support-actions'>
              <button
                className='primary-button'
                type='button'
                onClick={() => setCurrentScreen(
                  CHAT_SCREENS.includes(returnScreen) || returnScreen === 'reflection' ? returnScreen : 'conversation'
                )}
              >
                Try Again
              </button>

              <button
                className='secondary-button'
                type='button'
                onClick={() => setCurrentScreen('coping-tools')}
              >
                Coping Tools
              </button>

              <button
                className='secondary-button'
                type='button'
                onClick={endSession}
              >
                End Session
              </button>

            </div>

            <p className='support-footer'>
              This AI Companion does not provide crisis counseling,
              diagnosis, medical advice, or treatment.
            </p>

          </section>
        </main>
      </div>
    )
  }


  // PLACEHOLDER FOR FUTURE SCREENS
  return (
    <div className="app">
      <main className="placeholder-page">
        <section className="placeholder-card">
          <h1>
            {currentScreen === 'conversation' && 'Conversation'}
            {currentScreen === 'reflection' && 'Reflection Prompt'}
            {currentScreen === 'coping-tools' && 'Coping Tools'}
            {currentScreen === 'history' && 'Conversation History'}
          </h1>

          <p>
            This screen will be built next.
          </p>

          <button
            className="primary-button"
            onClick={() => setCurrentScreen('home')}
          >
            Back to Home
          </button>
        </section>
      </main>
    </div>
  )

}


export default App
