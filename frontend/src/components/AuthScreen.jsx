import { useState } from 'react'
import { Lock, UserPlus, LogIn, Mail } from 'lucide-react'

export default function AuthScreen({ onAuth, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const switchMode = (nextMode) => {
    setError(null)
    setMode(nextMode)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError(null)

    if (!email.trim() || !password.trim()) {
      setError('Email and password are required.')
      return
    }

    if (mode === 'register' && !name.trim()) {
      setError('Please enter your name.')
      return
    }

    setSubmitting(true)
    try {
      await onAuth({ mode, email: email.trim(), password: password.trim(), name: name.trim() })
    } catch (err) {
      setError(err.message || 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo"><Lock size={20} /></div>
          <div>
            <h1>Flash-Poll Engine</h1>
            <p>Secure community polling with login and registration.</p>
          </div>
        </div>

        <div className="auth-nav">
          <button className={`auth-tab ${mode === 'login' ? 'auth-tab--active' : ''}`} onClick={() => switchMode('login')}>
            <LogIn size={14} /> Login
          </button>
          <button className={`auth-tab ${mode === 'register' ? 'auth-tab--active' : ''}`} onClick={() => switchMode('register')}>
            <UserPlus size={14} /> Register
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="field">
              <span className="field-label">Your name</span>
              <input
                className="field-input"
                type="text"
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}

          <label className="field">
            <span className="field-label">Email address</span>
            <div className="field-with-icon">
              <Mail size={14} />
              <input
                className="field-input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </label>

          <label className="field">
            <span className="field-label">Password</span>
            <input
              className="field-input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="btn btn-primary auth-submit" disabled={submitting}>
            {submitting ? 'Working…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="auth-note">
          {mode === 'login'
            ? 'New here?'
            : 'Already have an account?'}
          <button className="link-button" type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
      </div>
    </div>
  )
}
