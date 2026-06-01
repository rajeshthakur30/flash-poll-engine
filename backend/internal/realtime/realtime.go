package realtime

import (
    "encoding/json"
    "fmt"
    "net/http"
    "sync"

    "github.com/flashpoll/engine/internal/models"
    "github.com/gin-gonic/gin"
)

var (
    mu      sync.RWMutex
    clients = map[chan models.Poll]struct{}{}
)

// ServeSSE registers the request as an SSE client and streams poll updates.
func ServeSSE(c *gin.Context) {
    // Ensure this is treated as an event-stream
    w := c.Writer
    r := c.Request
    w.Header().Set("Content-Type", "text/event-stream")
    w.Header().Set("Cache-Control", "no-cache")
    w.Header().Set("Connection", "keep-alive")

    ch := make(chan models.Poll, 8)

    mu.Lock()
    clients[ch] = struct{}{}
    mu.Unlock()

    // Cleanup when client disconnects
    defer func() {
        mu.Lock()
        delete(clients, ch)
        close(ch)
        mu.Unlock()
    }()

    // Stream loop
    ctx := r.Context()
    flusher, _ := w.(http.Flusher)
    for {
        select {
        case <-ctx.Done():
            return
        case p := <-ch:
            b, err := json.Marshal(p)
            if err != nil {
                continue
            }
            // SSE data field
            fmt.Fprintf(w, "data: %s\n\n", b)
            flusher.Flush()
        }
    }
}

// Publish broadcasts a poll update to all connected SSE clients.
func Publish(p models.Poll) {
    mu.RLock()
    defer mu.RUnlock()
    for ch := range clients {
        select {
        case ch <- p:
        default:
            // drop if client is slow
        }
    }
}
