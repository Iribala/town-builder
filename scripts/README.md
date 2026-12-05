# Town Builder Scripts

This directory contains helper scripts for common development and deployment tasks.

## Available Scripts

### `setup.sh`
**Initial project setup**

Sets up the development environment by checking prerequisites, syncing Go modules, and creating configuration files.

```bash
./scripts/setup.sh
```

What it does:
- Checks Go version (1.26+ required)
- Checks Kukicha (required to brew the gitignored Go sources)
- Checks Redis installation and status
- Runs `go mod download`
- Creates .env from template
- Creates data directory

### `dev.sh`
**Start development server**

Starts the Kukicha backend on port 5001 via `go run`.

```bash
./scripts/dev.sh
```

Features:
- Auto-creates .env if missing
- Checks for Redis connection
- Execs `go run ./cmd/server`
- Accessible at http://127.0.0.1:5001/

### `prod.sh`
**Start production server**

Builds an optimized binary and execs it on port 5001.

```bash
./scripts/prod.sh
```

Safety checks:
- Verifies .env exists
- Checks JWT_SECRET_KEY is not default
- Warns if JWT auth is disabled
- Ensures Redis is running
- Verifies Go toolchain is available

What it does:
- Runs `./scripts/brew.sh` first (required on a fresh checkout)
- `go build -ldflags="-s -w" -o bin/town-server ./cmd/server`
- `exec ./bin/town-server`

### `check-health.sh`
**System health check**

Checks the health of all Town Builder components.

```bash
./scripts/check-health.sh
```

Checks:
- Server status and /readyz endpoint
- Redis connection and info
- Data directory and saved towns count
- Environment configuration
- Security warnings for production

### `clean.sh`
**Clean build artifacts**

Removes generated files and caches.

```bash
./scripts/clean.sh
```

Cleans:
- Go build and test caches (`go clean -cache -testcache`)
- Compiled binary (`bin/`)
- Extracted Kukicha stdlib (`.kukicha/` — re-extracted by `kukicha init`)
- Optional: WASM builds (commented out)
- Optional: Saved towns (commented out, requires confirmation)

### `test-js.sh`
**Run frontend JavaScript unit tests**

Runs the `node:test` suites in `tests/js/` using Node's built-in test runner.
No dependencies, bundler or browser required (requires Node.js 20+).

```bash
./scripts/test-js.sh
# or directly:
node --test tests/js/*.test.cjs
```

The script uses an explicit glob and fails if no test files are discovered.

What it covers:
- SSE event dispatch (`full`, `edit`, `delete`, `driver`, `name`, `cursor`, `users`, `error`)
- Full-snapshot reconciliation with and without stable object IDs
- Duplicate prevention and serialized back-to-back snapshots

## Making Scripts Executable

Before first use, make the scripts executable:

```bash
chmod +x scripts/*.sh
```

## Usage Examples

### First-time setup
```bash
# Make scripts executable
chmod +x scripts/*.sh

# Run setup
./scripts/setup.sh

# Edit configuration
nano .env

# Start Redis
redis-server &

# Start development server
./scripts/dev.sh
```

### Daily development
```bash
# Check health
./scripts/check-health.sh

# Start development server
./scripts/dev.sh

# In another terminal, watch logs
tail -f *.log
```

### Production deployment
```bash
# Verify configuration
cat .env

# Check health
./scripts/check-health.sh

# Build & start production server
./scripts/prod.sh
```

### Maintenance
```bash
# Clean cache files and compiled binary
./scripts/clean.sh

# Rebuild WASM (if physics_wasm.kuki changed)
kukicha brew --stdout --build-tag "js && wasm" physics_wasm.kuki > physics_wasm.go
./build_wasm.sh

# Check system health
./scripts/check-health.sh
```

## Integration with Claude Code

These scripts are also available as slash commands in Claude Code:

- `/dev` - Equivalent to `./scripts/dev.sh`
- `/prod` - Equivalent to `./scripts/prod.sh`
- `/check-deps` - Similar to `./scripts/check-health.sh`

See `.claude/commands/` for more Claude Code slash commands.

## Notes

- All scripts use `set -e` to exit on first error
- Scripts check for common issues before starting
- `prod.sh` has additional security checks (JWT key, Redis, .env presence)
- Health check script provides detailed diagnostics

## Troubleshooting

**Permission denied error:**
```bash
chmod +x scripts/*.sh
```

**Redis connection failed:**
```bash
redis-server &
```

**Port already in use:**
```bash
# Check what's using port 5001
lsof -i :5001

# Kill the process
kill -9 <PID>
```

**Missing dependencies:**
```bash
# Re-run setup
./scripts/setup.sh

# Or manually
go mod download
```
