// Application state
let currentProject = null;
let ws = null;

// Initialize WebSocket connection
function initWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        console.log('WebSocket connected');
        updateStatus('Online');
    };
    
    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        handleWebSocketMessage(data);
    };
    
    ws.onclose = () => {
        console.log('WebSocket disconnected');
        updateStatus('Offline');
        // Reconnect after 3 seconds
        setTimeout(initWebSocket, 3000);
    };
    
    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

function handleWebSocketMessage(data) {
    switch (data.type) {
        case 'project_created':
            loadProjects();
            break;
        case 'event_created':
            loadEvents();
            addLogEntry(data.data);
            break;
        case 'asset_created':
            loadAssets();
            break;
    }
}

function updateStatus(status) {
    const statusEl = document.getElementById('status');
    statusEl.textContent = status;
    statusEl.style.background = status === 'Online' ? '#00ff88' : '#ff4444';
}

// Tab switching
function initTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');
    
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.dataset.tab;
            
            // Update buttons
            tabButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            // Update panes
            tabPanes.forEach(pane => {
                pane.classList.remove('active');
                if (pane.id === `${tabName}-tab`) {
                    pane.classList.add('active');
                }
            });
        });
    });
}

// Project management
async function loadProjects() {
    try {
        const response = await fetch('/api/projects');
        const projects = await response.json();
        
        const projectList = document.getElementById('project-list');
        projectList.innerHTML = '';
        
        projects.forEach(project => {
            const item = document.createElement('div');
            item.className = 'project-item';
            item.innerHTML = `
                <h4>${project.name}</h4>
                <p>${project.description || 'No description'}</p>
                <small style="color: #666;">${new Date(project.created).toLocaleDateString()}</small>
            `;
            item.addEventListener('click', () => selectProject(project));
            projectList.appendChild(item);
        });
    } catch (error) {
        console.error('Error loading projects:', error);
    }
}

function selectProject(project) {
    currentProject = project;
    
    // Update active state
    document.querySelectorAll('.project-item').forEach(item => {
        item.classList.remove('active');
    });
    event.currentTarget.classList.add('active');
    
    // Load project-specific data
    loadEvents();
    loadAssets();
}

// Modal management
function initModals() {
    const newProjectBtn = document.getElementById('new-project-btn');
    const newProjectModal = document.getElementById('new-project-modal');
    const closeProjectModal = document.getElementById('close-project-modal');
    const cancelProjectBtn = document.getElementById('cancel-project-btn');
    const newProjectForm = document.getElementById('new-project-form');
    
    newProjectBtn.addEventListener('click', () => {
        newProjectModal.classList.add('active');
    });
    
    closeProjectModal.addEventListener('click', () => {
        newProjectModal.classList.remove('active');
    });
    
    cancelProjectBtn.addEventListener('click', () => {
        newProjectModal.classList.remove('active');
    });
    
    newProjectForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const name = document.getElementById('project-name').value;
        const description = document.getElementById('project-description').value;
        
        try {
            const response = await fetch('/api/projects', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, description })
            });
            
            if (response.ok) {
                newProjectModal.classList.remove('active');
                newProjectForm.reset();
                loadProjects();
            }
        } catch (error) {
            console.error('Error creating project:', error);
        }
    });
}

// Tool execution
function initTools() {
    const toolModal = document.getElementById('tool-modal');
    const closeToolModal = document.getElementById('close-tool-modal');
    const cancelToolBtn = document.getElementById('cancel-tool-btn');
    const toolForm = document.getElementById('tool-form');
    const runToolBtns = document.querySelectorAll('.run-tool');
    
    let currentTool = null;
    
    runToolBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const card = e.target.closest('.tool-card');
            currentTool = card.dataset.tool;
            
            document.getElementById('tool-modal-title').textContent = `Run ${currentTool}`;
            
            // Add tool-specific fields
            const argsContainer = document.getElementById('tool-args');
            argsContainer.innerHTML = '';
            
            if (currentTool === 'nmap') {
                argsContainer.innerHTML = `
                    <label for="nmap-ports">Ports (optional)</label>
                    <input type="text" id="nmap-ports" placeholder="e.g., 80,443 or 1-1000">
                `;
            } else if (currentTool === 'gobuster') {
                argsContainer.innerHTML = `
                    <label for="gobuster-wordlist">Wordlist Path (optional)</label>
                    <input type="text" id="gobuster-wordlist" placeholder="/usr/share/wordlists/dirb/common.txt">
                `;
            }
            
            toolModal.classList.add('active');
        });
    });
    
    closeToolModal.addEventListener('click', () => {
        toolModal.classList.remove('active');
    });
    
    cancelToolBtn.addEventListener('click', () => {
        toolModal.classList.remove('active');
    });
    
    toolForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const target = document.getElementById('tool-target').value;
        const args = {};
        
        if (currentTool === 'nmap') {
            const ports = document.getElementById('nmap-ports')?.value;
            if (ports) args.ports = ports;
        } else if (currentTool === 'gobuster') {
            const wordlist = document.getElementById('gobuster-wordlist')?.value;
            if (wordlist) args.wordlist = wordlist;
        }
        
        try {
            const response = await fetch('/api/tools/execute', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tool: currentTool,
                    target,
                    args,
                    project_id: currentProject?.id || ''
                })
            });
            
            if (response.ok) {
                toolModal.classList.remove('active');
                toolForm.reset();
                
                // Show notification
                showNotification(`${currentTool} scan started for ${target}`);
            }
        } catch (error) {
            console.error('Error executing tool:', error);
        }
    });
}

function showNotification(message) {
    // Simple notification - could be enhanced
    const notification = document.createElement('div');
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 80px;
        right: 20px;
        background: #00ff88;
        color: #1a1a1a;
        padding: 15px 20px;
        border-radius: 4px;
        z-index: 3000;
        font-weight: 600;
    `;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Events/Logs
async function loadEvents() {
    try {
        const response = await fetch('/api/events');
        const events = await response.json();
        
        // Update sidebar events
        const eventList = document.getElementById('event-list');
        eventList.innerHTML = '';
        
        const recentEvents = events.slice(-10).reverse();
        recentEvents.forEach(event => {
            const item = document.createElement('div');
            item.className = `event-item ${event.status}`;
            item.innerHTML = `
                <strong>${event.name}</strong><br>
                <small>${new Date(event.timestamp).toLocaleTimeString()}</small>
            `;
            eventList.appendChild(item);
        });
        
        // Update logs tab
        const logEntries = document.getElementById('log-entries');
        logEntries.innerHTML = '';
        
        events.reverse().forEach(event => {
            addLogEntry(event);
        });
    } catch (error) {
        console.error('Error loading events:', error);
    }
}

function addLogEntry(event) {
    const logEntries = document.getElementById('log-entries');
    const entry = document.createElement('div');
    entry.className = `log-entry ${event.status}`;
    entry.innerHTML = `
        <div class="log-entry-header">
            <span class="log-entry-title">${event.name}</span>
            <span class="log-entry-time">${new Date(event.timestamp).toLocaleString()}</span>
        </div>
        <div class="log-entry-content">${event.output || 'No output'}</div>
    `;
    logEntries.insertBefore(entry, logEntries.firstChild);
}

// Assets
async function loadAssets() {
    try {
        const response = await fetch('/api/assets');
        const assets = await response.json();
        
        const assetList = document.getElementById('asset-list');
        assetList.innerHTML = '<h3 style="color: #00ff88; margin-bottom: 15px;">Assets</h3>';
        
        assets.forEach(asset => {
            const item = document.createElement('div');
            item.className = 'asset-item';
            item.innerHTML = `
                <h4>${asset.name}</h4>
                <p>Type: ${asset.type}</p>
                <p>IP: ${asset.ip || 'N/A'}</p>
                <p>Ports: ${asset.ports?.join(', ') || 'N/A'}</p>
            `;
            assetList.appendChild(item);
        });
        
        // Draw asset graph
        drawAssetGraph(assets);
    } catch (error) {
        console.error('Error loading assets:', error);
    }
}

function drawAssetGraph(assets) {
    const svg = document.getElementById('asset-graph');
    svg.innerHTML = '';
    
    if (assets.length === 0) {
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', '50%');
        text.setAttribute('y', '50%');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('fill', '#888');
        text.textContent = 'No assets to display. Add assets or run scans to populate the graph.';
        svg.appendChild(text);
        return;
    }
    
    // Simple force-directed layout
    const width = svg.clientWidth || 800;
    const height = svg.clientHeight || 600;
    const centerX = width / 2;
    const centerY = height / 2;
    
    assets.forEach((asset, i) => {
        const angle = (i / assets.length) * 2 * Math.PI;
        const radius = 200;
        const x = centerX + radius * Math.cos(angle);
        const y = centerY + radius * Math.sin(angle);
        
        // Draw connection to center
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('class', 'link');
        line.setAttribute('x1', centerX);
        line.setAttribute('y1', centerY);
        line.setAttribute('x2', x);
        line.setAttribute('y2', y);
        svg.appendChild(line);
        
        // Draw node
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'node');
        g.setAttribute('transform', `translate(${x},${y})`);
        
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('r', 25);
        g.appendChild(circle);
        
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('dy', 5);
        text.textContent = asset.name;
        g.appendChild(text);
        
        svg.appendChild(g);
    });
    
    // Draw center node
    const centerG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    centerG.setAttribute('class', 'node');
    centerG.setAttribute('transform', `translate(${centerX},${centerY})`);
    
    const centerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    centerCircle.setAttribute('r', 30);
    centerCircle.setAttribute('fill', '#00dd77');
    centerG.appendChild(centerCircle);
    
    const centerText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    centerText.setAttribute('dy', 5);
    centerText.textContent = 'Network';
    centerG.appendChild(centerText);
    
    svg.appendChild(centerG);
}

// Add asset button
document.getElementById('add-asset-btn')?.addEventListener('click', async () => {
    const name = prompt('Asset name:');
    if (!name) return;
    
    const ip = prompt('IP address (optional):');
    const type = prompt('Asset type (e.g., server, workstation):') || 'unknown';
    
    try {
        const response = await fetch('/api/assets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name,
                ip,
                type,
                ports: [],
                services: []
            })
        });
        
        if (response.ok) {
            loadAssets();
        }
    } catch (error) {
        console.error('Error creating asset:', error);
    }
});

// Export logs
document.getElementById('export-logs-btn')?.addEventListener('click', async () => {
    try {
        const response = await fetch('/api/events');
        const events = await response.json();
        
        const data = JSON.stringify(events, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `gostrike-logs-${Date.now()}.json`;
        a.click();
        
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error('Error exporting logs:', error);
    }
});

// Clear logs
document.getElementById('clear-logs-btn')?.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all logs?')) {
        document.getElementById('log-entries').innerHTML = '';
    }
});

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    initWebSocket();
    initTabs();
    initModals();
    initTools();
    loadProjects();
    loadEvents();
    loadAssets();
});
