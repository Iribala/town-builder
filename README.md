# Town Builder

A web-based 3D town building application with real-time multiplayer collaboration.

## Quick Start

### Prerequisites
- Go 1.27.4+ (required by `go.mod`)
- Redis (optional for a single-tab smoke test; required for multiplayer)
- [Kukicha](https://github.com/kukichalang/kukicha) 0.86.13 (required to brew `.kuki` sources — brewed `.go` files are gitignored build artifacts)

### Installation
```bash
# Clone the repository
git clone https://github.com/Iribala/town-builder.git
cd town-builder

# Extract the Kukicha standard library (fresh checkout or compiler upgrade)
kukicha init

# Sync Go modules
go mod download

# Make scripts executable
chmod +x scripts/*.sh

# Run setup (creates .env, checks dependencies)
./scripts/setup.sh
```

### Running the Application

**Development mode:**
```bash
./scripts/dev.sh
# or, after ./scripts/brew.sh:
go run ./cmd/server
```
- Starts server on http://127.0.0.1:5001
- Default CORS for localhost

**Production mode:**
```bash
./scripts/prod.sh
```
- Builds `bin/town-server` (with `-ldflags="-s -w"`) and execs it
- Listens on http://127.0.0.1:5001
- Requires proper JWT configuration

## Features

- **3D Town Building**: Drag-and-drop buildings, street pieces, trees, and props
- **Real-time Multiplayer**: Collaborate with others using Server-Sent Events
- **Physics Engine**: Kukicha WASM for high-performance collision detection and car physics
- **Multiple Modes**: Place, Edit, Delete, and Drive modes
- **Save/Load**: Persist your town layouts
- **Mobile Controls**: Touch-friendly interface

## Configuration

Create a `.env` file (or use `./scripts/setup.sh`). See `.env.example` for the
complete list.

```env
# Required when JWT auth is enabled (the production default)
JWT_SECRET_KEY=your_secure_random_string
DISABLE_JWT_AUTH=false

# Host and browser allowlists — use public hostnames/origins in production
ALLOWED_HOSTS=localhost,127.0.0.1
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5001

# Outbound Django/Kibigia allowlist (SSRF protection)
ALLOWED_DOMAINS=localhost,127.0.0.1

# Redis
REDIS_URL=redis://localhost:6379/0

# Environment: development or production
ENVIRONMENT=development

# Optional Django/Kibigia integration
TOWN_API_URL=http://localhost:8000/api/towns/
TOWN_API_JWT_TOKEN=your_django_api_jwt_token_here
KIBIGIA_EXCHANGE_URL=http://localhost:8000/issues/town-builder/exchange/
KIBIGIA_EXCHANGE_SECRET=your_shared_exchange_secret

# Reverse proxy path prefix (e.g., /town-builder when behind a proxy)
ROOT_PATH=
```

`ENVIRONMENT=production` requires `ALLOWED_HOSTS`; the server refuses to boot
without it. Auth-code launches require `KIBIGIA_EXCHANGE_SECRET`, and Django
sync requires `TOWN_API_URL` plus `TOWN_API_JWT_TOKEN`. Values already present
in the shell/container environment take precedence over `.env`.

**Security Note**: Never commit your `.env` file with secrets!

## Scripts

The `scripts/` directory contains helpful utilities:

- `setup.sh` - Initial setup and dependency check
- `brew.sh` - Transpile `.kuki` sources to gitignored Go files
- `dev.sh` - Brew and start development server
- `prod.sh` - Brew, build, and start production server
- `test-js.sh` - Run frontend `node:test` suites
- `check-health.sh` - System health diagnostics
- `clean.sh` - Clean build artifacts

See `scripts/README.md` for detailed usage.

## Controls

### General
- **Mouse**: Click & drag to rotate camera
- **Arrow keys/WASD**: Move camera
- **Mouse wheel**: Zoom in/out
- **Z key**: Zoom to selection

### Modes
- **Place Mode**: Select model → Click to place
- **Edit Mode**: Click object → Adjust position/rotation
- **Delete Mode**: Click object to remove
- **Drive Mode**: Click vehicle → W/↑ accelerate, S/↓ brake, A/← left, D/→ right

## Architecture

- **Backend**: Kukicha (transpiled to Go) with Redis — `net/http.ServeMux` + Go 1.22 method patterns and Routes → Services → Storage layering
- **Frontend**: Vanilla JavaScript (no framework) with a hand-written WebGL2 renderer (`static/js/webgl2/`)
- **Physics**: Kukicha WASM (spatial grid, collision detection, car physics)
- **Multiplayer**: Server-Sent Events + Redis Pub/Sub
- **Consistency**: saves preserve stable object IDs, and SSE envelopes carry `seq` plus `actor`/`did` attribution

Sources live in `*.kuki` files under `cmd/` and `internal/`; `./scripts/brew.sh` (run automatically by the dev/prod scripts) transpiles them to gitignored `.go` files for `go test` / `go build`.

**Current runtime note:** keyed `town_data:<townID>` storage exists, but most editing/query/history/snapshot routes still operate on the legacy global town. Per-town runtime isolation is in progress (see `docs/plans/actionable-plan.md` Workstream 2).

## Deployment

- **Docker**: Container build (see `Dockerfile`)
- **Kubernetes**: Full deployment manifests in `k8s/`
- **Valkey/Redis**: Required for multiplayer state

See `docs/ARCHITECTURE.md` for technical details.

## Development

### Running Tests
```bash
# Required on a fresh checkout and after editing .kuki sources:
./scripts/brew.sh
go test ./...
```

Frontend JavaScript tests (Node's built-in runner, no dependencies):
```bash
./scripts/test-js.sh
# or:
node --test tests/js/*.test.cjs
```

### Building WASM Modules
```bash
# Edit physics_wasm.kuki, then:
kukicha brew --stdout --build-tag "js && wasm" physics_wasm.kuki > physics_wasm.go
./build_wasm.sh
```
Outputs `static/wasm/physics_greentea.wasm`.

### Other tools
```bash
./scripts/check-health.sh   # System health diagnostics
./scripts/clean.sh          # Clean build artifacts and Go caches
```

## License

MIT License - See `LICENSE.md` for details.

## Credits

- Inspired by [Florian's Room](https://github.com/flo-bit/room)
- Assets from [Kaykit Bits](https://kaylousberg.itch.io/city-builder-bits)
