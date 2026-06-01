// Package repository implements the data-access layer for Flash-Poll Engine.
package repository

import (
	"context"
	"errors"
	"fmt"

	"github.com/flashpoll/engine/internal/database"
	"github.com/flashpoll/engine/internal/models"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// ErrNotFound is returned when a requested entity does not exist.
var ErrNotFound = errors.New("record not found")

// PollRepository handles all poll-related database operations.
type PollRepository struct {
	db *database.DB
}

// NewPollRepository creates a new PollRepository.
func NewPollRepository(db *database.DB) *PollRepository {
	return &PollRepository{db: db}
}

// GetAll fetches all polls with their options, ordered by creation date descending.
func (r *PollRepository) GetAll(ctx context.Context) ([]models.Poll, error) {
	// Fetch polls
	pollRows, err := r.db.Pool.Query(ctx,
		`SELECT id, question, category, created_at FROM polls ORDER BY created_at DESC`,
	)
	if err != nil {
		return nil, fmt.Errorf("query polls: %w", err)
	}
	defer pollRows.Close()

	var polls []models.Poll
	pollIndex := map[uuid.UUID]int{}

	for pollRows.Next() {
		var p models.Poll
		if err := pollRows.Scan(&p.ID, &p.Question, &p.Category, &p.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan poll: %w", err)
		}
		p.Options = []models.Option{}
		pollIndex[p.ID] = len(polls)
		polls = append(polls, p)
	}
	if err := pollRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate polls: %w", err)
	}

	if len(polls) == 0 {
		return []models.Poll{}, nil
	}

	// Collect poll IDs for batch option fetch
	ids := make([]uuid.UUID, len(polls))
	for i, p := range polls {
		ids[i] = p.ID
	}

	// Fetch all options in one query
	optRows, err := r.db.Pool.Query(ctx,
		`SELECT id, poll_id, option_text, vote_count FROM options WHERE poll_id = ANY($1)`,
		ids,
	)
	if err != nil {
		return nil, fmt.Errorf("query options: %w", err)
	}
	defer optRows.Close()

	for optRows.Next() {
		var o models.Option
		if err := optRows.Scan(&o.ID, &o.PollID, &o.OptionText, &o.VoteCount); err != nil {
			return nil, fmt.Errorf("scan option: %w", err)
		}
		if idx, ok := pollIndex[o.PollID]; ok {
			polls[idx].Options = append(polls[idx].Options, o)
		}
	}
	if err := optRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate options: %w", err)
	}

	// Compute percentages
	for i := range polls {
		polls[i].ComputePercentages()
	}

	return polls, nil
}

// GetByID fetches a single poll with its options.
func (r *PollRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.Poll, error) {
	var p models.Poll
	err := r.db.Pool.QueryRow(ctx,
		`SELECT id, question, category, created_at FROM polls WHERE id = $1`, id,
	).Scan(&p.ID, &p.Question, &p.Category, &p.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("query poll: %w", err)
	}

	optRows, err := r.db.Pool.Query(ctx,
		`SELECT id, poll_id, option_text, vote_count FROM options WHERE poll_id = $1`, id,
	)
	if err != nil {
		return nil, fmt.Errorf("query options: %w", err)
	}
	defer optRows.Close()

	p.Options = []models.Option{}
	for optRows.Next() {
		var o models.Option
		if err := optRows.Scan(&o.ID, &o.PollID, &o.OptionText, &o.VoteCount); err != nil {
			return nil, fmt.Errorf("scan option: %w", err)
		}
		p.Options = append(p.Options, o)
	}
	if err := optRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate options: %w", err)
	}

	p.ComputePercentages()
	return &p, nil
}

// Create inserts a new poll and its options within a transaction.
func (r *PollRepository) Create(ctx context.Context, req *models.CreatePollRequest) (*models.Poll, error) {
	tx, err := r.db.Pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Insert poll
	var p models.Poll
	err = tx.QueryRow(ctx,
		`INSERT INTO polls (question, category) VALUES ($1, $2)
		 RETURNING id, question, category, created_at`,
		req.Question, req.Category,
	).Scan(&p.ID, &p.Question, &p.Category, &p.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert poll: %w", err)
	}

	// Insert options
	p.Options = make([]models.Option, 0, len(req.Options))
	for _, text := range req.Options {
		var o models.Option
		err = tx.QueryRow(ctx,
			`INSERT INTO options (poll_id, option_text) VALUES ($1, $2)
			 RETURNING id, poll_id, option_text, vote_count`,
			p.ID, text,
		).Scan(&o.ID, &o.PollID, &o.OptionText, &o.VoteCount)
		if err != nil {
			return nil, fmt.Errorf("insert option: %w", err)
		}
		p.Options = append(p.Options, o)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit tx: %w", err)
	}

	p.ComputePercentages()
	return &p, nil
}

// Vote atomically increments the vote_count for the given option.
// Returns the updated poll so the client can refresh its state.
func (r *PollRepository) Vote(ctx context.Context, pollID, optionID uuid.UUID) (*models.Poll, error) {
	// Verify the option belongs to the poll and atomically increment
	tag, err := r.db.Pool.Exec(ctx,
		`UPDATE options SET vote_count = vote_count + 1
		 WHERE id = $1 AND poll_id = $2`,
		optionID, pollID,
	)
	if err != nil {
		return nil, fmt.Errorf("update vote: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrNotFound
	}

	// Return the fresh poll state
	return r.GetByID(ctx, pollID)
}

// Delete removes a poll and all its options (CASCADE handles options).
func (r *PollRepository) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := r.db.Pool.Exec(ctx, `DELETE FROM polls WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete poll: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
