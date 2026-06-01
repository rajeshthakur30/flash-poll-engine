-- Flash-Poll Engine: Initial Schema Migration
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Category enum type
CREATE TYPE poll_category AS ENUM (
    'technology',
    'sports',
    'politics',
    'entertainment',
    'science',
    'education',
    'health',
    'business',
    'other'
);

-- Polls table
CREATE TABLE IF NOT EXISTS polls (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    question    VARCHAR(500) NOT NULL,
    category    poll_category NOT NULL DEFAULT 'other',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT  question_not_empty CHECK (char_length(trim(question)) > 0)
);

-- Options table
CREATE TABLE IF NOT EXISTS options (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    poll_id     UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    option_text VARCHAR(255) NOT NULL,
    vote_count  INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT  vote_count_non_negative CHECK (vote_count >= 0),
    CONSTRAINT  option_text_not_empty CHECK (char_length(trim(option_text)) > 0)
);

-- Indexes for performance
CREATE INDEX idx_options_poll_id ON options(poll_id);
CREATE INDEX idx_polls_created_at ON polls(created_at DESC);
CREATE INDEX idx_polls_category ON polls(category);
