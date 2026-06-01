// usePolls – custom hook encapsulating all poll state and operations
import { useState, useEffect, useCallback } from 'react'
import * as api from '../services/api'

export function usePolls() {
  const [polls, setPolls] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [votingId, setVotingId] = useState(null)   // option ID currently being voted
  const [deletingId, setDeletingId] = useState(null)
  const [actionError, setActionError] = useState(null)

  const fetchPolls = useCallback(async () => {
    try {
      setError(null)
      const res = await api.getPolls()
      setPolls(res.data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchPolls() }, [fetchPolls])

  // Real-time updates via Server-Sent Events
  useEffect(() => {
    let es
    try {
      es = new EventSource('/api/stream')
    } catch (e) {
      return
    }

    es.onmessage = (evt) => {
      try {
        const updated = JSON.parse(evt.data)
        setPolls(prev => prev.map(p => p.id === updated.id ? updated : p))
      } catch (err) {
        // ignore malformed messages
      }
    }
    es.onerror = () => {
      // Close on error to let client retry later
      try { es.close() } catch (e) {}
    }

    return () => { try { es.close() } catch (e) {} }
  }, [])
  const handleCreate = useCallback(async (payload) => {
    const actionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString() + Math.random().toString(36).slice(2)
    try {
      const res = await api.createPoll(payload, actionId)
      setPolls(prev => [res.data, ...prev])
      return res.data
    } catch (err) {
      setActionError(err.message || 'Create failed')
      throw err
    }
  }, [])

  const handleVote = useCallback(async (pollId, optionId) => {
    setVotingId(optionId)
    // Optimistic update: snapshot current state to allow rollback
    const snapshot = await (async () => JSON.parse(JSON.stringify(polls)))()

    function applyOptimistic(pollsState) {
      return pollsState.map(p => {
        if (p.id !== pollId) return p
        const newOptions = p.options.map(o => o.id === optionId ? { ...o, vote_count: (o.vote_count || 0) + 1 } : o)
        const total = newOptions.reduce((s, o) => s + (o.vote_count || 0), 0)
        newOptions.forEach(o => { o.percentage = total === 0 ? 0 : (o.vote_count / total) * 100 })
        return { ...p, options: newOptions }
      })
    }

    setPolls(prev => applyOptimistic(prev))

    const actionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString() + Math.random().toString(36).slice(2)

    // Retry with exponential backoff
    const maxAttempts = 3
    let attempt = 0
    let lastErr = null
    while (attempt < maxAttempts) {
      try {
        const res = await api.votePoll(pollId, optionId, actionId)
        // Replace only the updated poll with authoritative server state
        setPolls(prev => prev.map(p => p.id === pollId ? res.data : p))
        lastErr = null
        break
      } catch (err) {
        lastErr = err
        attempt += 1
        const waitMs = 200 * Math.pow(2, attempt) // 400,800,1600
        await new Promise(r => setTimeout(r, waitMs))
      }
    }

    if (lastErr) {
      // rollback optimistic change
      setPolls(snapshot)
      setVotingId(null)
      setActionError(lastErr.message || 'Action failed')
      throw lastErr
    }

    setVotingId(null)
  }, [])

  const handleDelete = useCallback(async (pollId) => {
    setDeletingId(pollId)
    // optimistic delete
    const snapshot = JSON.parse(JSON.stringify(polls))
    setPolls(prev => prev.filter(p => p.id !== pollId))
    const actionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString() + Math.random().toString(36).slice(2)
    try {
      await api.deletePoll(pollId, actionId)
    } catch (err) {
      // rollback
      setPolls(snapshot)
      setActionError(err.message || 'Delete failed')
      throw err
    } finally {
      setDeletingId(null)
    }
  }, [])

  return {
    polls,
    loading,
    error,
    actionError,
    votingId,
    deletingId,
    fetchPolls,
    handleCreate,
    handleVote,
    handleDelete,
    clearActionError: () => setActionError(null),
  }
}
