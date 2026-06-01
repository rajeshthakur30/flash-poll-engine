// Package database manages PostgreSQL connection pooling and schema migrations.
package database

import (
	"context"
	"fmt"
	"log"

	"github.com/flashpoll/engine/config"
	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"
	"github.com/jackc/pgx/v5/pgxpool"
)

// DB wraps the pgxpool.Pool for application-wide use.
type DB struct {
	Pool *pgxpool.Pool
}

// Connect establishes a connection pool to PostgreSQL.
func Connect(cfg *config.Config) (*DB, error) {
	poolCfg, err := pgxpool.ParseConfig(cfg.DSN())
	if err != nil {
		return nil, fmt.Errorf("parse db config: %w", err)
	}

	pool, err := pgxpool.NewWithConfig(context.Background(), poolCfg)
	if err != nil {
		return nil, fmt.Errorf("create db pool: %w", err)
	}

	// Verify connection
	if err := pool.Ping(context.Background()); err != nil {
		return nil, fmt.Errorf("ping db: %w", err)
	}

	log.Println("✅ Connected to PostgreSQL")
	return &DB{Pool: pool}, nil
}

// RunMigrations applies all pending UP migrations from the migrations directory.
func RunMigrations(cfg *config.Config) error {
	m, err := migrate.New("file://migrations", cfg.PostgresURL())
	if err != nil {
		return fmt.Errorf("create migrator: %w", err)
	}
	defer m.Close()

	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		return fmt.Errorf("run migrations: %w", err)
	}

	log.Println("✅ Migrations applied successfully")
	return nil
}

// Close gracefully shuts down the connection pool.
func (db *DB) Close() {
	db.Pool.Close()
	log.Println("📴 Database connection closed")
}
