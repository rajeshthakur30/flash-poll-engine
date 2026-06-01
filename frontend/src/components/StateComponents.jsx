// Shared UI state components
import { Zap, AlertCircle, BarChart2 } from 'lucide-react'

export function LoadingSpinner() {
  return (
    <div className="state-container">
      <div className="spinner">
        <Zap size={28} className="spinner-icon" />
      </div>
      <p className="state-text">Loading polls…</p>
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-container">
      <div className="state-icon-wrap state-icon-wrap--error">
        <AlertCircle size={32} />
      </div>
      <p className="state-title">Something went wrong</p>
      <p className="state-text">{message}</p>
      {onRetry && (
        <button className="btn btn-primary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({ onCreate }) {
  return (
    <div className="state-container">
      <div className="state-icon-wrap">
        <BarChart2 size={32} />
      </div>
      <p className="state-title">No polls yet</p>
      <p className="state-text">Be the first to launch a flash poll!</p>
      <button className="btn btn-primary" onClick={onCreate}>
        Create Poll ⚡
      </button>
    </div>
  )
}

export function ErrorToast({ message, onClose }) {
  if (!message) return null
  return (
    <div className="toast toast--error" role="status">
      <div className="toast-body">
        <strong>Action failed</strong>
        <div className="toast-message">{message}</div>
      </div>
      <button className="toast-close" onClick={onClose}>×</button>
    </div>
  )
}
