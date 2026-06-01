// CreatePollModal – slide-in panel for creating a new poll
import { useState } from 'react'
import { X, Plus, Trash2, Zap } from 'lucide-react'
import { CATEGORIES, CATEGORY_LABELS } from '../types/index'

const INITIAL_OPTIONS = ['', '']

export default function CreatePollModal({ onClose, onCreate }) {
  const [question, setQuestion] = useState('')
  const [category, setCategory] = useState('other')
  const [options, setOptions] = useState(INITIAL_OPTIONS)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const addOption = () => {
    if (options.length < 10) setOptions(o => [...o, ''])
  }

  const removeOption = (i) => {
    if (options.length <= 2) return
    setOptions(o => o.filter((_, idx) => idx !== i))
  }

  const updateOption = (i, val) => {
    setOptions(o => o.map((v, idx) => idx === i ? val : v))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)

    const filtered = options.map(o => o.trim()).filter(Boolean)
    if (filtered.length < 2) {
      setError('Please provide at least 2 non-empty options.')
      return
    }
    if (!question.trim()) {
      setError('Question cannot be empty.')
      return
    }

    setSubmitting(true)
    try {
      await onCreate({ question: question.trim(), category, options: filtered })
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Zap size={20} className="modal-icon" />
            <span className="modal-title">New Flash Poll</span>
          </div>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="field">
            <label className="field-label">Question</label>
            <textarea
              className="field-input field-textarea"
              placeholder="What do you want to know?"
              value={question}
              onChange={e => setQuestion(e.target.value)}
              maxLength={500}
              required
            />
            <span className="char-count">{question.length}/500</span>
          </div>

          <div className="field">
            <label className="field-label">Category</label>
            <select
              className="field-input field-select"
              value={category}
              onChange={e => setCategory(e.target.value)}
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <div className="options-header">
              <label className="field-label">Options ({options.length}/10)</label>
              {options.length < 10 && (
                <button type="button" className="add-option-btn" onClick={addOption}>
                  <Plus size={14} /> Add option
                </button>
              )}
            </div>
            <div className="options-list">
              {options.map((opt, i) => (
                <div key={i} className="option-row">
                  <span className="option-bullet">{String.fromCharCode(65 + i)}</span>
                  <input
                    className="field-input option-input"
                    placeholder={`Option ${String.fromCharCode(65 + i)}`}
                    value={opt}
                    onChange={e => updateOption(i, e.target.value)}
                    maxLength={255}
                  />
                  <button
                    type="button"
                    className="icon-btn remove-btn"
                    onClick={() => removeOption(i)}
                    disabled={options.length <= 2}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating…' : 'Launch Poll ⚡'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
