# GoStrike

A Golang-based red team platform with a full-screen web UI for penetration testing and security assessment operations.

![GoStrike Interface](https://github.com/user-attachments/assets/8dac1bc2-4d79-421a-adfd-6446bcb1d460)

## Features

### 🎯 Full-Screen Web UI
- **Left Sidebar**: Manage projects and events with real-time updates
- **Sticky Top Bar**: Displays application title, connection status, and quick access to settings
- **Main Pane**: Tabbed interface with multiple views

### 📊 Tabbed Interface

#### 1. Asset Flowchart/Node Graph
- Visual representation of discovered assets
- Interactive node graph showing network topology
- Asset list with detailed information (IP, ports, services)

#### 2. Logs & Scan Results
- Real-time display of tool execution results
- Filterable log entries by tool type
- Export functionality for reporting
- Syntax-highlighted output

#### 3. Files & Resources
- Organized file structure for reports, wordlists, scripts, and screenshots
- File upload capability
- Resource management

#### 4. Security Tools
- Pre-configured security tools including:
  - **Nmap**: Network scanner
  - **Gobuster**: Directory/file brute forcer
  - **Nikto**: Web server scanner
  - **Ping**: Network connectivity test

### 🔌 Plugin Architecture
- Extensible tool system for seamless expansion
- Plugin interface for custom tool integration
- Simple registration mechanism

### 📡 Real-Time Updates
- WebSocket-based live updates
- Automatic event notifications
- Connection status monitoring

### 💾 Output Capture
- All tool output is captured and stored
- Persistent event history
- JSON export for reporting and analysis

## Installation

### Prerequisites
- Go 1.24 or later
- Optional: Security tools (nmap, gobuster, nikto) for full functionality

### Build from Source

```bash
# Clone the repository
git clone https://github.com/CyberSecDef/GoStrike.git
cd GoStrike

# Download dependencies
go mod download

# Build the application
go build -o gostrike .

# Run the server
./gostrike
```

The server will start on port 8080 by default. Access the web interface at `http://localhost:8080`

### Custom Port

```bash
PORT=9000 ./gostrike
```

## Usage

### Creating a Project
1. Click "+ New Project" in the left sidebar
2. Enter project name and description
3. Click "Create"

### Running Security Tools
1. Navigate to the "Tools" tab
2. Click "Run" on any tool
3. Enter the target (IP address or domain)
4. Configure tool-specific options
5. Click "Execute"

### Viewing Results
- Switch to the "Logs & Results" tab to see tool output
- Events appear in real-time in the sidebar
- Filter logs by tool type using the dropdown

### Managing Assets
1. Go to the "Asset Graph" tab
2. Click "+ Add Asset" to manually add assets
3. Assets are automatically discovered from tool scans
4. View the network topology in the node graph

### Exporting Data
- Click "Export" in the Logs tab to download all events as JSON
- Use exported data for reporting and analysis

## Plugin Development

Create custom plugins by implementing the `Plugin` interface:

```go
type Plugin interface {
    Name() string
    Execute(args map[string]string) (string, error)
    Description() string
}
```

Register your plugin in `main.go`:

```go
func init() {
    RegisterPlugin(&MyCustomPlugin{})
}
```

## Architecture

### Backend (Go)
- RESTful API using Gorilla Mux
- WebSocket support for real-time updates
- In-memory storage for projects, events, and assets
- Concurrent tool execution
- Embedded static file serving

### Frontend (Vanilla JavaScript)
- No framework dependencies
- WebSocket client for live updates
- Responsive CSS with dark theme
- SVG-based asset graph visualization

## API Endpoints

### Projects
- `GET /api/projects` - List all projects
- `POST /api/projects` - Create a new project
- `GET /api/projects/{id}` - Get project details
- `DELETE /api/projects/{id}` - Delete a project

### Events
- `GET /api/events` - List all events
- `POST /api/events` - Create an event
- `GET /api/events/{id}` - Get event details

### Assets
- `GET /api/assets` - List all assets
- `POST /api/assets` - Create an asset

### Tools
- `GET /api/tools/list` - List available tools
- `POST /api/tools/execute` - Execute a tool

### WebSocket
- `WS /ws` - WebSocket connection for real-time updates

## Security Considerations

⚠️ **Warning**: This tool is designed for authorized penetration testing and security assessments only. Ensure you have proper authorization before scanning any systems.

- Always use in isolated environments for testing
- Configure firewall rules appropriately
- Implement authentication for production use
- Store sensitive data securely

## Contributing

Contributions are welcome! Please feel free to submit pull requests or open issues for bugs and feature requests.

## License

This project is open source and available under the MIT License.

## Screenshots

### Tools Interface
![Tools Interface](https://github.com/user-attachments/assets/ae17b8e8-dd51-4b46-98ba-ee44df6ed863)

### Logs & Results
![Logs and Results](https://github.com/user-attachments/assets/ed6a3a27-deee-41c2-b815-43edee7f562b)

## Roadmap

- [ ] Database persistence (SQLite/PostgreSQL)
- [ ] User authentication and authorization
- [ ] Multi-user collaboration
- [ ] Advanced asset correlation
- [ ] Automated vulnerability detection
- [ ] Report generation (PDF/HTML)
- [ ] Docker containerization
- [ ] Cloud deployment support
