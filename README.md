# 📸 HA-Puppet: Home Assistant Screenshot Service

[![GitHub Stars](https://img.shields.io/github/stars/jonestristand/ha-puppet?style=flat-square)](https://github.com/jonestristand/ha-puppet/stargazers)
[![GitHub License](https://img.shields.io/github/license/jonestristand/ha-puppet?style=flat-square)](https://github.com/jonestristand/ha-puppet/blob/main/LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Supported-blue?style=flat-square&logo=docker)](https://hub.docker.com)
[![Deno](https://img.shields.io/badge/Deno-2.1.2-black?style=flat-square&logo=deno)](https://deno.land)

A powerful, lightweight screenshot service for Home Assistant dashboards built with **Deno** and **Puppeteer**. Perfect for e-ink displays, digital photo frames, and automation workflows.

## ✨ Features

- 🚀 **High Performance**: Built with Deno and TypeScript for optimal performance
- 🎨 **E-ink Optimized**: Specialized color reduction and inversion for e-ink displays
- 🔄 **Smart Caching**: Browser persistence and intelligent preloading
- 🎛️ **Flexible Output**: Multiple formats (PNG, JPEG, WebP, BMP) and rotation options
- 🌐 **Theme Support**: Full Home Assistant theme integration
- 🌍 **Internationalization**: Multi-language support
- 📱 **Responsive**: Custom viewport sizing and zoom controls
- ⚡ **Fast Response**: Sub-second screenshot generation for cached pages

## 🚨 Security Notice

⚠️ **This is a prototype with NO built-in security.** Anyone with network access to the service can capture screenshots of your Home Assistant interface. Use appropriate network security measures.

## 📋 Table of Contents

- [Features](#-features)
- [Security Notice](#-security-notice)
- [Quick Start](#-quick-start)
- [Installation](#-installation)
- [Configuration](#️-configuration)
- [API Reference](#-api-reference)
- [Advanced Usage](#-advanced-usage)
- [Examples](#-examples)
- [Development](#️-development)
- [License](#-license)
- [Acknowledgments](#-acknowledgments)
- [Related Projects](#-related-projects)

## 🚀 Quick Start

1. **Create a Long-Lived Access Token** in Home Assistant:
   - Go to Profile → Long-Lived Access Tokens → Create Token
   - Copy the generated token

2. **Install and Configure** with your home assistant server's url and access token

3. **Start taking screenshots**:
   ```bash
   # Basic screenshot (1000x1000px)
   curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000" -o dashboard.png
   
   # E-ink optimized screenshot
   curl "http://homeassistant.local:10000/lovelace/0?viewport=800x600&eink=2&theme=Graphite%20E-ink%20Light" -o eink.png
   ```

## 📦 Installation

### Docker

```bash
docker run -d \
  --name ha-puppet \
  -p 10000:10000 \
  -e HASS_TOKEN="your_token_here" \
  -e HASS_URL="http://homeassistant:8123" \
  jonestristand/ha-puppet:latest
```

### Development Setup

```bash
# Clone the repository
git clone https://github.com/jonestristand/ha-puppet.git
cd ha-puppet

# Install Deno (if not already installed)
curl -fsSL https://deno.land/install.sh | sh

# Set environment variables
export HASS_TOKEN="your_long_lived_token"
export HASS_URL="http://localhost:8123"

# Run development server
deno task dev
```

## ⚙️ Configuration

### Environment Variables (Docker)

| Variable | Description | Default |
|----------|-------------|---------|
| `HASS_TOKEN` | Home Assistant access token | - |
| `HASS_URL` | Home Assistant URL | `http://homeassistant:8123` |
| `KEEP_BROWSER_OPEN` | Keep browser alive | `true` |
| `PORT` | Server port | `10000` |
| `SERVER_PATH` | ha_puppet server path (e.g. `ha-puppet.example.com`) | `localhost` |
| `CHROMIUM_PATH` | Path to Chromium executable | `/usr/bin/chromium` |

## 🔌 API Reference

### Base URL Structure

```
http://[host]:[port]/[path]?[parameters]
```

### Core Parameters

| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `viewport` | `WIDTHxHEIGHT` | Screenshot dimensions | `1000x600` |
| `format` | `png\|jpeg\|webp\|bmp` | Output format | `png` |
| `theme` | `string` | Home Assistant theme name | `Graphite E-ink Light` |
| `lang` | `string` | Language code | `en`, `de`, `nl` |
| `wait` | `number` | Additional wait time (ms) | `5000` |
| `zoom` | `number` | Zoom level | `1.0`, `1.5` |
| `rotate` | `90\|180\|270` | Rotation angle | `90` |

### E-ink Specific Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `eink` | `number` | Color reduction (2-8 colors) |
| `invert` | `flag` | Invert colors (for `eink=2`) |
| `dark` | `flag` | Enable dark mode |

### Performance Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `next` | `number` | Preload timing (seconds) |

## 📈 Advanced Usage

### E-ink Display Optimization

Perfect for e-paper displays with specialized color reduction:

```bash
# 2-color e-ink display (black & white)
curl "http://homeassistant.local:10000/lovelace/0?viewport=800x600&eink=2&theme=Graphite%20E-ink%20Light" -o eink-bw.png

# 4-color e-ink display (black, white, red, yellow)
curl "http://homeassistant.local:10000/lovelace/0?viewport=800x600&eink=4" -o eink-color.png

# Inverted colors for certain e-ink displays
curl "http://homeassistant.local:10000/lovelace/0?viewport=800x600&eink=2&invert" -o eink-inverted.png
```

### Performance Optimization

**Browser Persistence**: Keep the browser alive for faster subsequent requests:
```bash
# First request (cold start): ~10 seconds
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000"

# Subsequent requests (warm): ~0.6 seconds
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000"
```

**Preloading**: Schedule future screenshots for optimal performance:
```bash
# Current screenshot + preload next in 300 seconds
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&next=300"
```

### Custom Themes and Languages

```bash
# German interface with custom theme
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&lang=de&theme=iOS%20Dark%20Mode"

# Japanese interface in dark mode
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&lang=ja&dark"
```

### Multiple Output Formats

```bash
# High-quality JPEG (smaller file size)
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&format=jpeg" -o dashboard.jpg

# WebP format (best compression)
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&format=webp" -o dashboard.webp

# BMP format (uncompressed)
curl "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&format=bmp" -o dashboard.bmp
```

## 💡 Examples

### ESPHome E-ink Display Integration

Perfect for ESPHome-powered e-ink displays. See [`example/elecrow-7.yaml`](./example/elecrow-7.yaml) for a complete ESP32-S3 configuration.

```yaml
# ESPHome configuration snippet
http_request:
  useragent: esphome/device
  timeout: 30s

image:
  - file: "http://homeassistant.local:10000/lovelace/0?viewport=800x480&eink=2&theme=Graphite%20E-ink%20Light"
    id: dashboard_image
    type: PNG
    resize: 800x480
```

### Home Assistant Automation

```yaml
# automation.yaml
- alias: "Update E-ink Display"
  trigger:
    - platform: time_pattern
      minutes: "/15"  # Every 15 minutes
  action:
    - service: shell_command.update_display
      data:
        url: "http://localhost:10000/lovelace/0?viewport=800x600&eink=2"

# shell_command in configuration.yaml
shell_command:
  update_display: "curl '{{ url }}' -o /config/www/dashboard.png"
```

### Node-RED Integration

```json
[
    {
        "id": "screenshot_node",
        "type": "http request",
        "method": "GET",
        "ret": "bin",
        "url": "http://homeassistant.local:10000/lovelace/0?viewport=1000x1000&eink=2",
        "name": "Get Dashboard Screenshot"
    }
]
```

## 🛠️ Development

### Project Structure

```
ha-puppet/
├── src/
│   ├── main.ts           # Main server and routing
│   ├── screenshot.ts     # Browser and screenshot logic
│   ├── env.ts           # Environment configuration
│   ├── types.ts         # TypeScript type definitions
│   └── error.ts         # Error handling utilities
├── example/
│   └── elecrow-7.yaml   # ESPHome configuration example
├── deno.json            # Deno configuration and tasks
├── Dockerfile           # Container build instructions
└── README.md           # This file
```

### Available Tasks

```bash
# Development server with hot reload
deno task dev

# Production server
deno task start

# Format code
deno fmt

# Lint code
deno lint

# Type check
deno check src/main.ts
```

### Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes with proper TypeScript types
4. Test thoroughly with various Home Assistant setups
5. Update documentation if needed
6. Submit a pull request

### Building Docker Image

```bash
# Build local image
docker build -t ha-puppet:local .

# Multi-platform build
docker buildx build --platform linux/amd64,linux/arm64 -t ha-puppet:latest .
```

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Built with [Deno](https://deno.land) for modern JavaScript runtime
- Powered by [Puppeteer](https://puppeteer.org) for browser automation
- Image processing via [Sharp](https://sharp.pixelplumbing.com)

## 🔗 Related Projects

- [Graphite Theme](https://github.com/TilmanGriesel/graphite) - E-ink optimized Home Assistant themes
- [ESPHome](https://esphome.io) - Perfect for e-ink display integration
- [Home Assistant](https://home-assistant.io) - The amazing home automation platform

