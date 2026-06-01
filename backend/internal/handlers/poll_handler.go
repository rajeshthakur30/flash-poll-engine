// Package handlers contains the Gin HTTP handlers for the Flash-Poll Engine API.
package handlers

import (
	"errors"
	"net/http"

	"github.com/flashpoll/engine/internal/models"
	"github.com/flashpoll/engine/internal/repository"
	"github.com/flashpoll/engine/internal/realtime"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// PollHandler groups all poll-related HTTP handlers.
type PollHandler struct {
	repo *repository.PollRepository
}

// NewPollHandler creates a new PollHandler with the given repository.
func NewPollHandler(repo *repository.PollRepository) *PollHandler {
	return &PollHandler{repo: repo}
}

// ── GET /api/polls ──────────────────────────────────────────────────────────

// GetPolls returns all polls with their options and vote percentages.
func (h *PollHandler) GetPolls(c *gin.Context) {
	polls, err := h.repo.GetAll(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Error:   "Failed to fetch polls",
		})
		return
	}
	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    polls,
	})
}

// ── POST /api/polls ─────────────────────────────────────────────────────────

// CreatePoll validates the request body and creates a new poll.
func (h *PollHandler) CreatePoll(c *gin.Context) {
	var req models.CreatePollRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	// Validate category
	if !models.ValidCategories[req.Category] {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   "invalid category value",
		})
		return
	}

	// Deduplicate options
	seen := map[string]bool{}
	deduped := req.Options[:0]
	for _, opt := range req.Options {
		if !seen[opt] {
			seen[opt] = true
			deduped = append(deduped, opt)
		}
	}
	req.Options = deduped

	if len(req.Options) < 2 {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   "at least 2 unique options are required",
		})
		return
	}

	poll, err := h.repo.Create(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Error:   "Failed to create poll",
		})
		return
	}

	c.JSON(http.StatusCreated, models.APIResponse{
		Success: true,
		Data:    poll,
		Message: "Poll created successfully",
	})
}

// ── PATCH /api/polls/:id/vote ────────────────────────────────────────────────

// Vote atomically records a vote for a specific option within a poll.
func (h *PollHandler) Vote(c *gin.Context) {
	pollID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   "invalid poll id",
		})
		return
	}

	var req models.VoteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   err.Error(),
		})
		return
	}

	optionID, err := uuid.Parse(req.OptionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   "invalid option_id",
		})
		return
	}

	poll, err := h.repo.Vote(c.Request.Context(), pollID, optionID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Error:   "poll or option not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Error:   "Failed to record vote",
		})
		return
	}

	// Broadcast the updated poll to any connected real-time clients.
	go realtime.Publish(*poll)

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Data:    poll,
		Message: "Vote recorded successfully",
	})
}

// ── DELETE /api/polls/:id ────────────────────────────────────────────────────

// DeletePoll removes a poll and all its associated options.
func (h *PollHandler) DeletePoll(c *gin.Context) {
	pollID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.APIResponse{
			Success: false,
			Error:   "invalid poll id",
		})
		return
	}

	if err := h.repo.Delete(c.Request.Context(), pollID); err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			c.JSON(http.StatusNotFound, models.APIResponse{
				Success: false,
				Error:   "poll not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, models.APIResponse{
			Success: false,
			Error:   "Failed to delete poll",
		})
		return
	}

	c.JSON(http.StatusOK, models.APIResponse{
		Success: true,
		Message: "Poll deleted successfully",
	})
}

// Stream opens a Server-Sent Events connection and streams poll updates.
func (h *PollHandler) Stream(c *gin.Context) {
	realtime.ServeSSE(c)
}
