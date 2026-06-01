// App – root component for Flash-Poll Engine
import { useState, useEffect, useCallback } from 'react'
import { Zap, RefreshCw, Plus, LogOut } from 'lucide-react'
import { usePolls } from './hooks/usePolls'
import PollCard from './components/PollCard'
import CreatePollModal from './components/CreatePollModal'
import AuthScreen from './components/AuthScreen'
import { LoadingSpinner, ErrorState, EmptyState, ErrorToast } from './components/StateComponents'
import { CATEGORIES, CATEGORY_LABELS } from './types/index'
import * as api from './services/api'

export default function App() {
  const { polls, loading, error, actionError, clearActionError, votingId, deletingId, fetchPolls, handleCreate, handleVote, handleDelete } = usePolls()
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [activeView, setActiveView] = useState('dashboard')
  const [filterCat, setFilterCat] = useState('all')
  const [searchQ, setSearchQ] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('fp_token')
    if (!token) {
      setAuthLoading(false)
      return
    }

    api.getMe(token)
      .then(res => setUser(res.data.user))
      .catch(() => { localStorage.removeItem('fp_token') })
      .finally(() => setAuthLoading(false))
  }, [])

  const handleAuth = useCallback(async ({ mode, email, password, name }) => {
    const res = mode === 'register'
      ? await api.register({ email, password, name })
      : await api.login({ email, password })

    const { token, user: authUser } = res.data
    localStorage.setItem('fp_token', token)
    setUser(authUser)
    return authUser
  }, [])

  const handleCreatePoll = useCallback(async (payload) => {
    const enriched = {
      ...payload,
      author_id: user.id,
      author_name: user.name || user.email,
    }
    return handleCreate(enriched)
  }, [handleCreate, user])

  const handleSignOut = useCallback(() => {
    localStorage.removeItem('fp_token')
    setUser(null)
  }, [])

  const handleNewPoll = useCallback(() => {
    setShowModal(true)
    setActiveView('dashboard')
  }, [])

  const visible = polls
    .filter(p => filterCat === 'all' || p.category === filterCat)
    .filter(p => !searchQ || p.question.toLowerCase().includes(searchQ.toLowerCase()))

  const displayedPolls = activeView === 'my-polls'
    ? visible.filter(p => p.author_id === user.id)
    : visible

  if (authLoading) {
    return (
      <div className="auth-loading-page">
        <div className="state-container">
          <LoadingSpinner />
          <p className="state-text">Checking your session…</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <AuthScreen onAuth={handleAuth} initialMode="login" />
  }

  return (
    <>
      {/* ── Background decoration ── */}
      <div className="bg-grid" aria-hidden />

      <div className="app-shell">
        {/* ── Header ── */}
        <header className="app-header">
          <div className="header-brand">
            <div className="brand-icon">
              <Zap size={22} />
            </div>
            <div>
              <h1 className="brand-name">Flash-Poll Engine</h1>
              <p className="brand-tagline">Real-time community voting</p>
            </div>
          </div>

          <div className="header-actions">
            <span className="user-badge">{user.name || user.email}</span>
            <button className="btn btn-ghost icon-only" onClick={fetchPolls} title="Refresh polls">
              <RefreshCw size={16} />
            </button>
          </div>
        </header>

        <nav className="main-nav">
          <button
            className={`main-nav-item ${activeView === 'dashboard' ? 'main-nav-item--active' : ''}`}
            onClick={() => setActiveView('dashboard')}
          >
            Dashboard
          </button>
          <button
            className="main-nav-item"
            onClick={handleNewPoll}
          >
            Post Poll
          </button>
          <button
            className={`main-nav-item ${activeView === 'my-polls' ? 'main-nav-item--active' : ''}`}
            onClick={() => setActiveView('my-polls')}
          >
            My Polls
          </button>
          <button className="main-nav-item" onClick={handleSignOut}>
            Logout
          </button>
        </nav>

        {/* ── Filters ── */}
        <div className="filters-bar">
          <input
            className="search-input"
            placeholder="Search polls…"
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
          />
          <div className="category-tabs">
            <button
              className={`cat-tab ${filterCat === 'all' ? 'cat-tab--active' : ''}`}
              onClick={() => setFilterCat('all')}
            >
              All
            </button>
            {CATEGORIES.map(c => (
              <button
                key={c}
                className={`cat-tab ${filterCat === c ? 'cat-tab--active' : ''}`}
                onClick={() => setFilterCat(c)}
              >
                {CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
        </div>

        {/* ── Stats strip ── */}
        <div className="stats-strip">
          <span className="stats-item">
            <strong>{polls.length}</strong> polls total
          </span>
          <span className="stats-item">
            <strong>
              {polls.reduce((s, p) => s + p.options.reduce((vs, o) => vs + o.vote_count, 0), 0)}
            </strong> votes cast
          </span>
          {visible.length !== polls.length && (
            <span className="stats-item stats-item--muted">
              showing {visible.length}
            </span>
          )}
        </div>

        {/* ── Main content ── */}
        <main className="polls-grid">
          {loading ? (
            <div className="full-span"><LoadingSpinner /></div>
          ) : error ? (
            <div className="full-span"><ErrorState message={error} onRetry={fetchPolls} /></div>
          ) : displayedPolls.length === 0 ? (
            <div className="full-span">
              <EmptyState onCreate={handleNewPoll} />
            </div>
          ) : (
            displayedPolls.map(poll => (
              <PollCard
                key={poll.id}
                poll={poll}
                votingId={votingId}
                deletingId={deletingId}
                onVote={handleVote}
                onDelete={handleDelete}
              />
            ))
          )}
        </main>
      </div>

      {/* ── Modal ── */}
      {showModal && (
        <CreatePollModal
          onClose={() => setShowModal(false)}
          onCreate={handleCreatePoll}
        />
      )}

      {/* Action error toast */}
      {actionError && <ErrorToast message={actionError} onClose={clearActionError} />}
    </>
  )
}
