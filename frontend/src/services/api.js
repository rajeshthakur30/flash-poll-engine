// API service – all HTTP calls to the Flash-Poll Engine backend

const rawBase = import.meta.env.VITE_API_BASE_URL
const BASE = rawBase ? rawBase.replace(/\/+$|$/, '') : '/api'
const API_BASE = BASE.startsWith('http')
  ? BASE.endsWith('/api') ? BASE : `${BASE}/api`
  : '/api'

function buildUrl(path) {
  if (API_BASE.startsWith('http')) {
    return `${API_BASE.replace(/\/$/, '')}${path}`
  }
  return `${API_BASE}${path}`
}

async function request(method, path, body, timeout = 10000, extraHeaders = {}) {
  const controller = new AbortController()
  const id = setTimeout(() => controller.abort(), timeout)
  let res
  try {
    res = await fetch(buildUrl(path), {
      method,
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out')
    throw new Error(err.message || 'Network error')
  } finally {
    clearTimeout(id)
  }

  let json
  try {
    json = await res.json()
  } catch (e) {
    throw new Error(`Invalid JSON response (HTTP ${res.status})`)
  }

  if (!res.ok || !json.success) {
    throw new Error(json.error || `HTTP ${res.status}`)
  }
  return json
}

/** GET /api/polls – returns array of polls with options */
export const getPolls = () => request('GET', '/polls')

/** POST /api/polls – create a poll; optional action_id for idempotency */
export const createPoll = (payload, actionId) => request('POST', '/polls', { ...payload, action_id: actionId })

/** PATCH /api/polls/:id/vote – record a vote; supports optional action_id for idempotency */
export const votePoll = (pollId, optionId, actionId) =>
  request('PATCH', `/polls/${pollId}/vote`, { option_id: optionId, action_id: actionId })

/** DELETE /api/polls/:id – supports optional action_id for idempotency */
export const deletePoll = (pollId, actionId) => request('DELETE', `/polls/${pollId}`, { action_id: actionId })

/** POST /api/auth/login */
export const login = (payload) => request('POST', '/auth/login', payload)

/** POST /api/auth/register */
export const register = (payload) => request('POST', '/auth/register', payload)

/** GET /api/auth/me */
export const getMe = (token) => request('GET', '/auth/me', null, 10000, { Authorization: `Bearer ${token}` })
