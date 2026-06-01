// Clean single-file mock backend
const express = require('express')
const cors = require('cors')
const { v4: uuidv4 } = require('uuid')

const app = express()
const PORT = process.env.PORT || 5000

app.use(cors())
app.options('*', cors())
app.use(express.json())

const fs = require('fs')
const path = require('path')
const dbFile = path.join(__dirname, 'db.json')
const queueFile = path.join(__dirname, 'queue.json')
const sseClients = new Set()

function loadQueue() {
  try {
    const txt = fs.readFileSync(queueFile, 'utf8')
    return JSON.parse(txt)
  } catch (e) {
    return { queue: [], processed: {} }
  }
}

function saveQueue(qobj) {
  const tmp = queueFile + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(qobj, null, 2), 'utf8')
  fs.renameSync(tmp, queueFile)
}

let qobj = loadQueue()
let queue = qobj.queue || []
let processed = qobj.processed || {}

function enqueueAction(action) {
  if (!action || !action.id) return
  if (processed[action.id]) return
  queue.push(action)
  qobj.queue = queue
  qobj.processed = processed
  try { saveQueue(qobj) } catch (e) { /* best-effort */ }
}

function markProcessed(actionId) {
  if (!actionId) return
  processed[actionId] = true
  qobj.queue = queue
  qobj.processed = processed
  try { saveQueue(qobj) } catch (e) {}
}

function processQueue() {
  if (!queue.length) return
  let changed = false
  while (queue.length) {
    const action = queue[0]
    if (!action || !action.id) {
      queue.shift()
      continue
    }
    if (processed[action.id]) {
      // already applied
      queue.shift()
      continue
    }
    try {
      if (action.type === 'vote') {
        const poll = store.polls.find(p => p.id === action.pollId)
        if (!poll) {
          // cannot apply now; drop it to avoid infinite loop
          console.warn('queue: dropping vote - poll not found', action)
          queue.shift()
          markProcessed(action.id)
          continue
        }
        const opt = poll.options.find(o => o.id === action.optionId)
        if (!opt) {
          console.warn('queue: dropping vote - option not found', action)
          queue.shift()
          markProcessed(action.id)
          continue
        }
        opt.vote_count = (opt.vote_count || 0) + 1
        computePercentages(poll)
        saveDB(store)
        broadcast(poll)
        changed = true
        markProcessed(action.id)
        queue.shift()
      } else if (action.type === 'create') {
        // action.payload contains { question, category, options }
        const payload = action.payload || {}
        // create a new poll only if not already present with same action id
        const id = uuidv4()
        const created_at = new Date().toISOString()
        const poll = {
          id,
          question: payload.question || 'Untitled',
          category: payload.category || 'other',
          created_at,
          options: (Array.isArray(payload.options) ? payload.options : []).map(text => ({ id: uuidv4(), poll_id: id, option_text: text, vote_count: 0 }))
        }
        store.polls.unshift(poll)
        saveDB(store)
        broadcast(poll)
        changed = true
        markProcessed(action.id)
        queue.shift()
      } else if (action.type === 'delete') {
        const pid = action.pollId
        const idx = store.polls.findIndex(p => p.id === pid)
        if (idx === -1) {
          // nothing to do
          markProcessed(action.id)
          queue.shift()
          continue
        }
        store.polls.splice(idx, 1)
        saveDB(store)
        markProcessed(action.id)
        queue.shift()
        changed = true
      } else {
        console.warn('queue: unknown action type, dropping', action)
        queue.shift()
        markProcessed(action.id)
      }
    } catch (e) {
      console.error('queue: processing failed, will retry later', e)
      // stop processing to avoid spinning on persistent failure
      break
    }
  }
  qobj.queue = queue
  qobj.processed = processed
  try { saveQueue(qobj) } catch (e) {}
  return changed
}

// background queue processor
setInterval(() => {
  try { processQueue() } catch (e) { /* ignore */ }
}, 5000)

function loadDB() {
  try {
    const txt = fs.readFileSync(dbFile, 'utf8')
    return JSON.parse(txt)
  } catch (e) {
    return { polls: [], users: [] }
  }
}

function saveDB(db) {
  const tmp = dbFile + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8')
  fs.renameSync(tmp, dbFile)
}

let store = loadDB()
store.users = store.users || []

const authTokens = new Map()

function sanitizeUser(user) {
  if (!user) return null
  const { password, ...rest } = user
  return rest
}

function generateToken(userId) {
  const token = uuidv4()
  authTokens.set(token, userId)
  return token
}

function getUserFromToken(req) {
  const auth = req.headers.authorization || ''
  const [scheme, token] = auth.split(' ')
  if (scheme !== 'Bearer' || !token) return null
  const userId = authTokens.get(token)
  return store.users.find(u => u.id === userId) || null
}

function computePercentages(poll) {
  const total = poll.options.reduce((s, o) => s + (o.vote_count || 0), 0)
  poll.options.forEach(o => { o.percentage = total === 0 ? 0 : (o.vote_count / total) * 100 })
}

function broadcast(poll) {
  const data = JSON.stringify(poll)
  for (const res of sseClients) {
    try { res.write(`data: ${data}\n\n`) } catch (e) {}
  }
}

// GET /api/polls
app.get('/api/polls', (req, res) => {
  const out = JSON.parse(JSON.stringify(store.polls))
  out.forEach(p => computePercentages(p))
  res.json({ success: true, data: out })
})

// POST /api/auth/register
app.post('/api/auth/register', (req, res) => {
  const { email, password, name } = req.body || {}
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ success: false, error: 'A valid email is required.' })
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' })
  }
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ success: false, error: 'Please provide your name.' })
  }
  const normalized = email.trim().toLowerCase()
  if (store.users.some(u => u.email === normalized)) {
    return res.status(409).json({ success: false, error: 'Email is already registered.' })
  }
  const user = {
    id: uuidv4(),
    email: normalized,
    name: name.trim(),
    password: String(password)
  }
  store.users.push(user)
  saveDB(store)
  const token = generateToken(user.id)
  res.status(201).json({ success: true, data: { user: sanitizeUser(user), token } })
})

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {}
  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required.' })
  }
  const normalized = String(email).trim().toLowerCase()
  const user = store.users.find(u => u.email === normalized)
  if (!user || user.password !== String(password)) {
    return res.status(401).json({ success: false, error: 'Invalid credentials.' })
  }
  const token = generateToken(user.id)
  res.json({ success: true, data: { user: sanitizeUser(user), token } })
})

// GET /api/auth/me
app.get('/api/auth/me', (req, res) => {
  const user = getUserFromToken(req)
  if (!user) return res.status(401).json({ success: false, error: 'Invalid or missing token.' })
  res.json({ success: true, data: { user: sanitizeUser(user) } })
})

// POST /api/polls
app.post('/api/polls', (req, res) => {
  const { question, category, options, action_id, author_id, author_name } = req.body || {}
  if (action_id && processed[action_id]) {
    return res.status(200).json({ success: true, message: 'create already processed' })
  }
  if (!question || typeof question !== 'string' || question.trim().length < 5) {
    return res.status(400).json({ success: false, error: 'invalid question' })
  }
  if (!Array.isArray(options) || options.length < 2) {
    return res.status(400).json({ success: false, error: 'at least 2 options required' })
  }
  const dedup = [...new Set(options.map(o => String(o || '').trim()).filter(Boolean))]
  if (dedup.length < 2) return res.status(400).json({ success: false, error: 'at least 2 unique options required' })

  const id = uuidv4()
  const created_at = new Date().toISOString()
  const poll = {
    id,
    question: question.trim(),
    category: category || 'other',
    created_at,
    author_id: author_id || null,
    author_name: author_name || 'Anonymous',
    options: dedup.map(text => ({ id: uuidv4(), poll_id: id, option_text: text, vote_count: 0, percentage: 0 }))
  }

  store.polls.unshift(poll)
  try {
    saveDB(store)
    if (action_id) markProcessed(action_id)
    broadcast(poll)
    return res.status(201).json({ success: true, data: poll, message: 'Poll created successfully' })
  } catch (e) {
    // enqueue the create action for later retry
    if (action_id) {
      enqueueAction({ id: action_id, type: 'create', payload: { question: poll.question, category: poll.category, options: dedup }, created_at: new Date().toISOString() })
    } else {
      enqueueAction({ id: uuidv4(), type: 'create', payload: { question: poll.question, category: poll.category, options: dedup }, created_at: new Date().toISOString() })
    }
    // remove temporary in-memory insert
    store.polls = store.polls.filter(p => p.id !== id)
    res.status(500).json({ success: false, error: 'failed to persist poll; queued for retry' })
  }
})

// PATCH /api/polls/:id/vote
app.patch('/api/polls/:id/vote', (req, res) => {
  const { id } = req.params
  const { option_id, action_id } = req.body || {}
  if (action_id && processed[action_id]) {
    // idempotent: already processed
    const existing = store.polls.find(p => p.id === id)
    if (existing) return res.json({ success: true, data: existing, message: 'vote already processed' })
    return res.status(404).json({ success: false, error: 'poll not found' })
  }
  if (!option_id) return res.status(400).json({ success: false, error: 'option_id required' })
  const poll = store.polls.find(p => p.id === id)
  if (!poll) return res.status(404).json({ success: false, error: 'poll not found' })
  const opt = poll.options.find(o => o.id === option_id)
  if (!opt) return res.status(404).json({ success: false, error: 'option not found' })
  opt.vote_count = (opt.vote_count || 0) + 1
  computePercentages(poll)
  try {
    saveDB(store)
    if (action_id) markProcessed(action_id)
    broadcast(poll)
    res.json({ success: true, data: poll, message: 'Vote recorded successfully' })
  } catch (e) {
    // persist the action to queue for later retry
    const aid = action_id || uuidv4()
    enqueueAction({ id: aid, type: 'vote', pollId: id, optionId: option_id, created_at: new Date().toISOString() })
    // revert in-memory increment to keep authoritative state until replay
    opt.vote_count = (opt.vote_count || 0) - 1
    computePercentages(poll)
    res.status(500).json({ success: false, error: 'failed to persist vote; queued for retry' })
  }
})

// DELETE /api/polls/:id
app.delete('/api/polls/:id', (req, res) => {
  const { id } = req.params
  const { action_id } = req.body || {}
  if (action_id && processed[action_id]) {
    return res.json({ success: true, message: 'delete already processed' })
  }
  const idx = store.polls.findIndex(p => p.id === id)
  if (idx === -1) return res.status(404).json({ success: false, error: 'poll not found' })
  store.polls.splice(idx, 1)
  try {
    saveDB(store)
    if (action_id) markProcessed(action_id)
    res.json({ success: true, message: 'Poll deleted successfully' })
  } catch (e) {
    const aid = action_id || uuidv4()
    enqueueAction({ id: aid, type: 'delete', pollId: id, created_at: new Date().toISOString() })
    // rollback in-memory delete until replay
    // (we re-insert the poll - simplest way is to reload DB from disk)
    store = loadDB()
    res.status(500).json({ success: false, error: 'failed to persist delete; queued for retry' })
  }
})

// Admin queue endpoints
app.get('/api/queue', (req, res) => {
  res.json({ success: true, data: { queue, processedCount: Object.keys(processed).length } })
})

app.post('/api/queue/process', (req, res) => {
  try {
    const changed = processQueue()
    res.json({ success: true, processed: changed })
  } catch (e) {
    res.status(500).json({ success: false, error: e.message })
  }
})

app.post('/api/queue/flush', (req, res) => {
  const { clearProcessed } = req.body || {}
  queue = []
  if (clearProcessed) processed = {}
  qobj.queue = queue
  qobj.processed = processed
  try { saveQueue(qobj) } catch (e) { /* ignore */ }
  res.json({ success: true, message: 'queue flushed' })
})

// SSE stream
app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders && res.flushHeaders()
  res.write(': connected\n\n')
  sseClients.add(res)
  req.on('close', () => { sseClients.delete(res) })
})

// Seed if empty
if (!store.polls || store.polls.length === 0) {
  const id = uuidv4()
  const created_at = new Date().toISOString()
  store.polls = [{
    id,
    question: 'Which stack do you prefer?',
    category: 'technology',
    created_at,
    options: [
      { id: uuidv4(), poll_id: id, option_text: 'Go', vote_count: 2, percentage: 0 },
      { id: uuidv4(), poll_id: id, option_text: 'Node.js', vote_count: 1, percentage: 0 }
    ]
  }]
  store.polls.forEach(computePercentages)
  saveDB(store)
}

app.listen(PORT, () => console.log(`Mock backend (file DB) listening on http://localhost:${PORT}`))
