-- Rollback: Drop all tables and types
DROP TABLE IF EXISTS options;
DROP TABLE IF EXISTS polls;
DROP TYPE IF EXISTS poll_category;
DROP EXTENSION IF EXISTS "uuid-ossp";
