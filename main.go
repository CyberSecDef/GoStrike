package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/exec"
	"sync"
	"time"

	"github.com/gorilla/mux"
	"github.com/gorilla/websocket"
)

//go:embed static/*
var staticFiles embed.FS

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type Project struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Created     time.Time `json:"created"`
	Status      string    `json:"status"`
}

type Event struct {
	ID          string    `json:"id"`
	ProjectID   string    `json:"project_id"`
	Name        string    `json:"name"`
	Type        string    `json:"type"`
	Timestamp   time.Time `json:"timestamp"`
	Status      string    `json:"status"`
	Output      string    `json:"output"`
}

type Asset struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Type     string   `json:"type"`
	IP       string   `json:"ip"`
	Ports    []int    `json:"ports"`
	Services []string `json:"services"`
}

type ToolExecutor struct {
	Name        string
	Command     string
	Args        []string
	Description string
}

var (
	projects   = make(map[string]*Project)
	events     = make(map[string]*Event)
	assets     = make(map[string]*Asset)
	projectsMu sync.RWMutex
	eventsMu   sync.RWMutex
	assetsMu   sync.RWMutex
	clients    = make(map[*websocket.Conn]bool)
	clientsMu  sync.RWMutex
	broadcast  = make(chan interface{})
)

// Plugin interface for tool expansion
type Plugin interface {
	Name() string
	Execute(args map[string]string) (string, error)
	Description() string
}

var plugins = make(map[string]Plugin)

func RegisterPlugin(p Plugin) {
	plugins[p.Name()] = p
}

func main() {
	r := mux.NewRouter()

	// API routes
	r.HandleFunc("/api/projects", handleGetProjects).Methods("GET")
	r.HandleFunc("/api/projects", handleCreateProject).Methods("POST")
	r.HandleFunc("/api/projects/{id}", handleGetProject).Methods("GET")
	r.HandleFunc("/api/projects/{id}", handleDeleteProject).Methods("DELETE")

	r.HandleFunc("/api/events", handleGetEvents).Methods("GET")
	r.HandleFunc("/api/events", handleCreateEvent).Methods("POST")
	r.HandleFunc("/api/events/{id}", handleGetEvent).Methods("GET")

	r.HandleFunc("/api/assets", handleGetAssets).Methods("GET")
	r.HandleFunc("/api/assets", handleCreateAsset).Methods("POST")

	r.HandleFunc("/api/tools/execute", handleExecuteTool).Methods("POST")
	r.HandleFunc("/api/tools/list", handleListTools).Methods("GET")

	r.HandleFunc("/ws", handleWebSocket)

	// Static files
	staticFS, err := fs.Sub(staticFiles, "static")
	if err != nil {
		log.Fatal(err)
	}
	r.PathPrefix("/").Handler(http.FileServer(http.FS(staticFS)))

	// Start WebSocket broadcaster
	go handleMessages()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Starting GoStrike server on port %s", port)
	log.Fatal(http.ListenAndServe(":"+port, r))
}

func handleGetProjects(w http.ResponseWriter, r *http.Request) {
	projectsMu.RLock()
	defer projectsMu.RUnlock()

	projectList := make([]*Project, 0, len(projects))
	for _, p := range projects {
		projectList = append(projectList, p)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(projectList)
}

func handleCreateProject(w http.ResponseWriter, r *http.Request) {
	var project Project
	if err := json.NewDecoder(r.Body).Decode(&project); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	project.ID = fmt.Sprintf("proj-%d", time.Now().UnixNano())
	project.Created = time.Now()
	project.Status = "active"

	projectsMu.Lock()
	projects[project.ID] = &project
	projectsMu.Unlock()

	broadcast <- map[string]interface{}{
		"type": "project_created",
		"data": project,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(project)
}

func handleGetProject(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	id := vars["id"]

	projectsMu.RLock()
	project, exists := projects[id]
	projectsMu.RUnlock()

	if !exists {
		http.Error(w, "Project not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(project)
}

func handleDeleteProject(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	id := vars["id"]

	projectsMu.Lock()
	delete(projects, id)
	projectsMu.Unlock()

	broadcast <- map[string]interface{}{
		"type": "project_deleted",
		"data": map[string]string{"id": id},
	}

	w.WriteHeader(http.StatusNoContent)
}

func handleGetEvents(w http.ResponseWriter, r *http.Request) {
	eventsMu.RLock()
	defer eventsMu.RUnlock()

	eventList := make([]*Event, 0, len(events))
	for _, e := range events {
		eventList = append(eventList, e)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(eventList)
}

func handleCreateEvent(w http.ResponseWriter, r *http.Request) {
	var event Event
	if err := json.NewDecoder(r.Body).Decode(&event); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	event.ID = fmt.Sprintf("evt-%d", time.Now().UnixNano())
	event.Timestamp = time.Now()

	eventsMu.Lock()
	events[event.ID] = &event
	eventsMu.Unlock()

	broadcast <- map[string]interface{}{
		"type": "event_created",
		"data": event,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(event)
}

func handleGetEvent(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	id := vars["id"]

	eventsMu.RLock()
	event, exists := events[id]
	eventsMu.RUnlock()

	if !exists {
		http.Error(w, "Event not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(event)
}

func handleGetAssets(w http.ResponseWriter, r *http.Request) {
	assetsMu.RLock()
	defer assetsMu.RUnlock()

	assetList := make([]*Asset, 0, len(assets))
	for _, a := range assets {
		assetList = append(assetList, a)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(assetList)
}

func handleCreateAsset(w http.ResponseWriter, r *http.Request) {
	var asset Asset
	if err := json.NewDecoder(r.Body).Decode(&asset); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	asset.ID = fmt.Sprintf("asset-%d", time.Now().UnixNano())

	assetsMu.Lock()
	assets[asset.ID] = &asset
	assetsMu.Unlock()

	broadcast <- map[string]interface{}{
		"type": "asset_created",
		"data": asset,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(asset)
}

type ToolRequest struct {
	Tool      string            `json:"tool"`
	Target    string            `json:"target"`
	Args      map[string]string `json:"args"`
	ProjectID string            `json:"project_id"`
}

func handleExecuteTool(w http.ResponseWriter, r *http.Request) {
	var req ToolRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Execute tool in background
	go executeTool(req)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "started",
		"message": fmt.Sprintf("Executing %s on %s", req.Tool, req.Target),
	})
}

func executeTool(req ToolRequest) {
	var cmd *exec.Cmd
	var toolName string

	switch req.Tool {
	case "nmap":
		toolName = "nmap"
		args := []string{"-sV", req.Target}
		if ports, ok := req.Args["ports"]; ok {
			args = append([]string{"-p", ports}, args...)
		}
		cmd = exec.Command("nmap", args...)
	case "gobuster":
		toolName = "gobuster"
		wordlist := req.Args["wordlist"]
		if wordlist == "" {
			wordlist = "/usr/share/wordlists/dirb/common.txt"
		}
		cmd = exec.Command("gobuster", "dir", "-u", req.Target, "-w", wordlist)
	case "nikto":
		toolName = "nikto"
		cmd = exec.Command("nikto", "-h", req.Target)
	case "ping":
		toolName = "ping"
		cmd = exec.Command("ping", "-c", "4", req.Target)
	default:
		// Check if it's a registered plugin
		if plugin, exists := plugins[req.Tool]; exists {
			output, err := plugin.Execute(req.Args)
			createEventFromToolOutput(req.ProjectID, plugin.Name(), req.Target, output, err)
			return
		}
		log.Printf("Unknown tool: %s", req.Tool)
		return
	}

	output, err := cmd.CombinedOutput()
	createEventFromToolOutput(req.ProjectID, toolName, req.Target, string(output), err)
}

func createEventFromToolOutput(projectID, tool, target, output string, err error) {
	status := "success"
	if err != nil {
		status = "failed"
		output = fmt.Sprintf("Error: %s\n\n%s", err.Error(), output)
	}

	event := Event{
		ID:        fmt.Sprintf("evt-%d", time.Now().UnixNano()),
		ProjectID: projectID,
		Name:      fmt.Sprintf("%s scan of %s", tool, target),
		Type:      tool,
		Timestamp: time.Now(),
		Status:    status,
		Output:    output,
	}

	eventsMu.Lock()
	events[event.ID] = &event
	eventsMu.Unlock()

	broadcast <- map[string]interface{}{
		"type": "event_created",
		"data": event,
	}
}

func handleListTools(w http.ResponseWriter, r *http.Request) {
	tools := []map[string]string{
		{"name": "nmap", "description": "Network scanner"},
		{"name": "gobuster", "description": "Directory/file brute forcer"},
		{"name": "nikto", "description": "Web server scanner"},
		{"name": "ping", "description": "Network connectivity test"},
	}

	// Add registered plugins
	for name, plugin := range plugins {
		tools = append(tools, map[string]string{
			"name":        name,
			"description": plugin.Description(),
		})
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(tools)
}

func handleWebSocket(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println(err)
		return
	}
	defer conn.Close()

	clientsMu.Lock()
	clients[conn] = true
	clientsMu.Unlock()

	defer func() {
		clientsMu.Lock()
		delete(clients, conn)
		clientsMu.Unlock()
	}()

	for {
		_, _, err := conn.ReadMessage()
		if err != nil {
			break
		}
	}
}

func handleMessages() {
	for {
		msg := <-broadcast

		clientsMu.RLock()
		for client := range clients {
			err := client.WriteJSON(msg)
			if err != nil {
				log.Printf("WebSocket error: %v", err)
				client.Close()
				clientsMu.Lock()
				delete(clients, client)
				clientsMu.Unlock()
			}
		}
		clientsMu.RUnlock()
	}
}
