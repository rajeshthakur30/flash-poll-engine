// PollCard – displays a single poll with voting UI and live percentage bars
import { useState } from 'react'
import { Trash2, CheckCircle2, Clock } from 'lucide-react'
import { CATEGORY_LABELS, CATEGORY_COLORS } from '../types/index'

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  })
}

function totalVotes(options) {
  return options.reduce((s, o) => s + o.vote_count, 0)
}

export default function PollCard({ poll, votingId, deletingId, onVote, onDelete }) {
  const [votedOptionId, setVotedOptionId] = useState(null)
  const [hoveredOption, setHoveredOption] = useState(null)

  const total = totalVotes(poll.options)
  const isDeleting = deletingId === poll.id

  const handleVote = async (optionId) => {
    if (votedOptionId || votingId) return
    setVotedOptionId(optionId)
    try {
      await onVote(poll.id, optionId)
    } catch {
      setVotedOptionId(null)
    }
  }

  const catColor = CATEGORY_COLORS[poll.category] || '#B5B5B5'
  const catLabel = CATEGORY_LABELS[poll.category] || poll.category

  return (
    <article className={`poll-card ${isDeleting ? 'poll-card--deleting' : ''}`}
             style={{ '--cat-color': catColor }}>
      {/* Header */}
      <div className="poll-card__header">
        <span className="poll-badge" style={{ color: catColor, borderColor: catColor }}>
          {catLabel}
        </span>
        <button
          className="delete-btn"
          onClick={() => onDelete(poll.id)}
          disabled={isDeleting}
          title="Delete poll"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {/* Question */}
      <h2 className="poll-question">{poll.question}</h2>

      {/* Meta */}
      <div className="poll-meta">
        <span className="poll-meta__item">
          <Clock size={12} />
          {formatDate(poll.created_at)}
        </span>
        <span className="poll-meta__item">
          {total} {total === 1 ? 'vote' : 'votes'}
        </span>
      </div>

      {/* Options */}
      <div className="poll-options">
        {poll.options.map((opt) => {
          const pct = opt.percentage ?? 0
          const isVoted = votedOptionId === opt.id
          const isHovered = hoveredOption === opt.id
          const hasVoted = votedOptionId !== null

          return (
            <button
              key={opt.id}
              className={`option-btn ${isVoted ? 'option-btn--voted' : ''} ${hasVoted ? 'option-btn--frozen' : ''}`}
              onClick={() => handleVote(opt.id)}
              onMouseEnter={() => setHoveredOption(opt.id)}
              onMouseLeave={() => setHoveredOption(null)}
              disabled={!!votedOptionId}
            >
              {/* Progress fill */}
              <span
                className="option-fill"
                style={{ width: `${pct}%`, background: catColor + '33' }}
              />

              {/* Content */}
              <span className="option-content">
                <span className="option-text">{opt.option_text}</span>
                <span className="option-stats">
                  {isVoted && <CheckCircle2 size={13} style={{ color: catColor }} />}
                  <span className="option-pct" style={{ color: hasVoted ? catColor : undefined }}>
                    {pct.toFixed(1)}%
                  </span>
                  <span className="option-count">({opt.vote_count})</span>
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {votedOptionId && (
        <p className="voted-msg" style={{ color: catColor }}>
          ✓ Your vote has been recorded
        </p>
      )}
    </article>
  )
}
