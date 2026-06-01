// Package models defines the core domain entities for Flash-Poll Engine.
package models

import (
	"time"

	"github.com/google/uuid"
)

// PollCategory is an enumeration of valid poll categories.
type PollCategory string

const (
	CategoryTechnology    PollCategory = "technology"
	CategorySports        PollCategory = "sports"
	CategoryPolitics      PollCategory = "politics"
	CategoryEntertainment PollCategory = "entertainment"
	CategoryScience       PollCategory = "science"
	CategoryEducation     PollCategory = "education"
	CategoryHealth        PollCategory = "health"
	CategoryBusiness      PollCategory = "business"
	CategoryOther         PollCategory = "other"
)

// ValidCategories is the set of accepted category values.
var ValidCategories = map[PollCategory]bool{
	CategoryTechnology:    true,
	CategorySports:        true,
	CategoryPolitics:      true,
	CategoryEntertainment: true,
	CategoryScience:       true,
	CategoryEducation:     true,
	CategoryHealth:        true,
	CategoryBusiness:      true,
	CategoryOther:         true,
}

// Poll represents a survey question with multiple voting options.
type Poll struct {
	ID        uuid.UUID    `json:"id"`
	Question  string       `json:"question"`
	Category  PollCategory `json:"category"`
	CreatedAt time.Time    `json:"created_at"`
	Options   []Option     `json:"options"`
}

// Option represents a single choice within a Poll.
type Option struct {
	ID         uuid.UUID `json:"id"`
	PollID     uuid.UUID `json:"poll_id"`
	OptionText string    `json:"option_text"`
	VoteCount  int       `json:"vote_count"`
	Percentage float64   `json:"percentage"` // computed field, not stored in DB
}

// TotalVotes returns the sum of all votes across the poll's options.
func (p *Poll) TotalVotes() int {
	total := 0
	for _, o := range p.Options {
		total += o.VoteCount
	}
	return total
}

// ComputePercentages calculates and sets the Percentage field on each Option.
func (p *Poll) ComputePercentages() {
	total := p.TotalVotes()
	for i := range p.Options {
		if total == 0 {
			p.Options[i].Percentage = 0
		} else {
			p.Options[i].Percentage = float64(p.Options[i].VoteCount) / float64(total) * 100
		}
	}
}

// ── Request / Response DTOs ────────────────────────────────────────────────

// CreatePollRequest is the payload for POST /api/polls.
type CreatePollRequest struct {
	Question string       `json:"question" binding:"required,min=5,max=500"`
	Category PollCategory `json:"category" binding:"required"`
	Options  []string     `json:"options"  binding:"required,min=2,max=10,dive,min=1,max=255"`
}

// VoteRequest is the payload for PATCH /api/polls/:id/vote.
type VoteRequest struct {
	OptionID string `json:"option_id" binding:"required,uuid"`
}

// APIResponse is the standard envelope for all API responses.
type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	Message string      `json:"message,omitempty"`
}
