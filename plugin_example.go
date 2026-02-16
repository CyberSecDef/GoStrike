package main

import (
	"fmt"
	"log"
	"net"
	"time"
)

// ExamplePlugin demonstrates the plugin architecture
type PortScannerPlugin struct{}

func (p *PortScannerPlugin) Name() string {
	return "port-scanner"
}

func (p *PortScannerPlugin) Description() string {
	return "Simple TCP port scanner"
}

func (p *PortScannerPlugin) Execute(args map[string]string) (string, error) {
	target := args["target"]
	if target == "" {
		return "", fmt.Errorf("target is required")
	}

	ports := []int{21, 22, 23, 25, 80, 443, 3306, 3389, 8080, 8443}
	var output string
	openPorts := 0

	output += fmt.Sprintf("Scanning %s...\n\n", target)

	for _, port := range ports {
		address := fmt.Sprintf("%s:%d", target, port)
		conn, err := net.DialTimeout("tcp", address, 2*time.Second)
		if err == nil {
			output += fmt.Sprintf("Port %d: OPEN\n", port)
			openPorts++
			conn.Close()
		} else {
			output += fmt.Sprintf("Port %d: CLOSED\n", port)
		}
	}

	output += fmt.Sprintf("\nScan complete. Found %d open ports.\n", openPorts)
	return output, nil
}

// Register the plugin on initialization
func init() {
	p := &PortScannerPlugin{}
	log.Printf("Registering plugin: %s", p.Name())
	RegisterPlugin(p)
}
