// main is the entry point for the Flash-Poll Engine backend server.
package main

import (
	"log"

	"github.com/flashpoll/engine/config"
	"github.com/flashpoll/engine/internal/database"
	"github.com/flashpoll/engine/internal/handlers"
	"github.com/flashpoll/engine/internal/middleware"
	"github.com/flashpoll/engine/internal/repository"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	// ── Load configuration ──────────────────────────────────────────────────
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("❌ Failed to load config: %v", err)
	}

	// ── Database connection ─────────────────────────────────────────────────
	db, err := database.Connect(cfg)
	if err != nil {
		log.Fatalf("❌ Failed to connect to database: %v", err)
	}
	defer db.Close()

	// ── Run migrations ──────────────────────────────────────────────────────
	if err := database.RunMigrations(cfg); err != nil {
		log.Fatalf("❌ Migration failed: %v", err)
	}

	// ── Wire dependencies ───────────────────────────────────────────────────
	pollRepo := repository.NewPollRepository(db)
	pollHandler := handlers.NewPollHandler(pollRepo)

	// ── Gin router setup ────────────────────────────────────────────────────
	gin.SetMode(cfg.GinMode)
	router := gin.New()
	router.Use(gin.Recovery())
	router.Use(middleware.Logger())

	// CORS – allow the React dev server and production frontend origins
	router.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"http://localhost:3000", "http://localhost:5173", "*"},
		AllowMethods:     []string{"GET", "POST", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: false,
	}))

	// ── Health check ────────────────────────────────────────────────────────
	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "service": "flash-poll-engine"})
	})

	// ── API v1 routes ───────────────────────────────────────────────────────
	api := router.Group("/api")
	{
		polls := api.Group("/polls")
		{
			polls.GET("", pollHandler.GetPolls)
			polls.POST("", pollHandler.CreatePoll)
			polls.PATCH("/:id/vote", pollHandler.Vote)
			polls.DELETE("/:id", pollHandler.DeletePoll)
		}
		// Real-time stream endpoint (Server-Sent Events)
		api.GET("/stream", pollHandler.Stream)
	}

	// ── Start server ────────────────────────────────────────────────────────
	addr := ":" + cfg.ServerPort
	log.Printf("🚀 Flash-Poll Engine API running on %s", addr)
	if err := router.Run(addr); err != nil {
		log.Fatalf("❌ Server error: %v", err)
	}
}
