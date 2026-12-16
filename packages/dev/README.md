# crbn — Carbon Dev CLI

Per-worktree development environment manager. By default, worktrees share one set of containers: Postgres, PgBouncer, Storage, imgproxy and Inbucket, with one JWT secret for every worktree. Each worktree has its own database, Storage tenant, Redis DB and ports, and runs its own Envoy gateway, PostgREST, GoTrue, Realtime and Inngest. `crbn up --isolated` gives a worktree its own full stack.

## Setup

```bash
source ./setup.sh   # adds crbn to PATH + installs shell wrapper
```

## Commands

### Worktrees

| Command | Description |
|---|---|
| `crbn checkout <branch>` | Switch into worktree for `<branch>`. Creates one if missing (auto-fetches from origin). |
| `crbn checkout -b <branch>` | Create new branch + worktree from `--base` (default HEAD). |
| `crbn checkout <pr-number>` | Fetch PR head from GitHub into `pr-<num>` branch + worktree. |
| `crbn checkout main` | cd into the main checkout (never creates a separate worktree). |
| `crbn new [branch]` | Interactive worktree creation. Optional branch name pre-fills the prompt. |
| `crbn list` | Show all worktrees with stack status. |
| `crbn list --json` | The same list as JSON, for scripts and agents. |
| `crbn remove` | Multi-select worktrees to delete (concurrent teardown with progress). |
| `crbn remove <branch-or-path...>` | Remove the named worktrees without the picker (`CARBON_DEV_YES=1` skips the confirmation). |
| `crbn remove --prune` | Also delete the git branch after removing each worktree. |
| `crbn prune` | Destroy stacks no worktree can reach: slots whose directory is gone, and stacks with no slot. Lists them and confirms first; volumes are wiped. |
| `crbn prune --all` | Destroy every crbn stack on the machine, running ones included. Worktrees, branches and live slots are kept; the next `crbn up` rebuilds the database. |
| `crbn prune --tree` | Also clean up git worktrees: forget ones whose directory is gone. With `--all`, remove this repo's linked worktrees too. The main checkout, the current worktree, and any with uncommitted changes or a detached HEAD are kept; branches are never deleted. |

### Stack

| Command | Description |
|---|---|
| `crbn up` | Boot compose stack + apps. Picker includes opt-in apps: Assembler, Email previews (react-email server for every email template at `email.<branch>.dev`), Studio (the Supabase dashboard at `studio.<branch>.dev`, with the Postgres-Meta it reads through). |
| `crbn up --all` | Launch all apps without the picker (ERP, MES, email previews, Studio; assembler when its OCCT build exists). |
| `crbn up --no-portless` | Localhost mode: fixed ports (API `:54321`, ERP `:3000`, MES `:3001`). |
| `crbn up --lan` | LAN mode: same fixed ports, URLs use this machine's IP, apps bind `0.0.0.0`. |
| `crbn up --borrow` | Reuse another worktree's running containers (DB, API, etc). |
| `crbn up --no-apps` | Services only (API gateway, GoTrue, PostgREST, Realtime, Inngest; the shared containers start too). |
| `crbn up --isolated` | Start the private stack: Postgres, PgBouncer, Storage, imgproxy and mail inside the worktree's own project. Use it on a branch that changes the Postgres, Realtime or Storage image. |
| `crbn up --full` | Also start Studio, Postgres-Meta, the edge runtime and imgproxy (HEIC conversion). They are off by default; `crbn reload studio` or `crbn reload imgproxy` starts one on a running stack. |
| `crbn up --no-hibernate` | Keep everything up. By default the containers stop after 30 min without ERP/MES traffic (the next request wakes them in about 8 s), and the dev servers stop after 2 h (that wake takes about 40 s). `CRBN_IDLE_MINUTES` and `CRBN_APPS_IDLE_MINUTES` change the waits. |
| `crbn up --no-migrate` | Skip database migrations. |
| `crbn up --no-regen` | Skip type/swagger regeneration. |
| `crbn up --pull` | Force `docker compose pull` even if images exist locally. |
| `crbn down` | Stop stack (the database and volumes are kept). |
| `crbn down --purge` | Also drop the worktree database (or the volumes, isolated) and release the slot. |
| `crbn reset` | Drop the worktree database (or wipe the volumes, isolated) + flush redis db, then `up` in the same mode. |
| `crbn status` | Port assignment + container health. |
| `crbn status --json` | The slot and containers as JSON, for scripts and agents. |
| `crbn migrate` | Apply DB migrations against the running stack. |
| `crbn migrate` with `CI` set | Boot only Postgres, Storage, GoTrue and Realtime to migrate (GitHub's runners set `CI`). |
| `crbn test` | Run the unit, integration and e2e tests (`--unit`, `--integration`, `--e2e`; none runs all three), each on a test stack of its own. Arguments after `--` go to the suite's runner. |

`CARBON_DEV_APPS` skips the picker: `CARBON_DEV_APPS=erp,mes,email crbn up`.
Comma-separated, from `erp`, `mes`, `assembler`, `email`, `studio` — unrecognized names
are dropped silently. Shell-level only; it is not read from `.env.local`.

### Files

| Command | Description |
|---|---|
| `crbn copy <file...>` | Copy file(s) from main checkout into current worktree. |
| `crbn env sync` | Sync files listed in `package.json#crbn.copy` from main checkout. |

## Docker

When Docker is not running, `crbn up` (and `migrate`, `reset`, `prune`, and `test` for its database suites) offers to start the runtime the docker CLI points at, then carries on once it answers:

| Runtime | Started with |
|---|---|
| Docker Desktop (macOS) | `open -g -a Docker` |
| Docker Desktop (Linux) | `systemctl --user start docker-desktop` |
| OrbStack | `orbctl start` |
| Colima | `colima start` (`--profile <name>` for another profile) |

In a terminal it asks first; in scripts and with `CARBON_DEV_YES=1` it starts without asking. `CARBON_DOCKER_AUTOSTART=0` turns this off. A system `dockerd` (needs sudo) or a remote `DOCKER_HOST` is never started. Docker keeps running after `crbn down`: other worktrees share it.

`crbn test` starts its stack on the same engine, the docker CLI's current context (`docker context use kiri`, say), and its suites get it as `DOCKER_HOST`.

## Portless vs Localhost

By default, `crbn up` uses [portless](https://github.com/nicholasgasior/portless) for `.dev` TLS URLs (e.g. `https://erp.dev.dev`). Pass `--no-portless` (or set `CARBON_PORTLESS=0`) for localhost mode with fixed ports:

| Service | Port |
|---|---|
| Supabase API (Envoy gateway) | `54321` |
| ERP | `3000` |
| MES | `3001` |

OAuth redirect URIs in localhost mode use `http://localhost:54321/auth/v1/callback`.

`pnpm dev` defaults to `crbn up --no-portless`.

Once a day `crbn up` checks npm for a newer portless. In a terminal it asks before it updates (a declined version is not offered again); in scripts and with `CARBON_DEV_YES=1` it only warns. `CARBON_PORTLESS_UPDATE_CHECK=0` turns the check off.

## LAN access (tablets / other devices on your network)

Use **`crbn up --lan`** (or set `CARBON_DEV_LAN=1` / `CARBON_DEV_HOST=192.168.x.x` in `.env` before `crbn up`).

- Disables portless (`.dev` hostnames do not work on other devices).
- Writes `ERP_URL`, `MES_URL`, and `SUPABASE_URL` with your LAN IP.
- Binds ERP/MES dev servers on **`0.0.0.0`** with fixed ports **3000** / **3001**. Kong stays on loopback; browsers reach it through the ERP dev server.
- Open **`http://<your-ip>:3000`** (ERP) and **`http://<your-ip>:3001`** (MES) from phones or shop-floor devices on the same network.
- **Magic links** use the ERP port (`http://<your-ip>:3000/auth/v1/...`). You do not need to expose the Supabase API port on the firewall.
- Allow inbound TCP **3000** and **3001** through your OS firewall if connections time out.

After changing LAN settings, run **`crbn down`** then **`crbn up --lan`** so GoTrue reloads `API_EXTERNAL_URL` from `.env.local`.

To pin a specific interface IP when auto-detection picks the wrong one:

```bash
CARBON_DEV_HOST=192.168.1.42 crbn up --lan
```

### Troubleshooting LAN dev

**Blank page with "Upgrade Required" in the corner** — Vite HMR could not open its websocket (HTTP 426). Common causes:

- `CARBON_DEV_HOST` points at a stale or virtual NIC IP (e.g. Hyper-V `192.168.218.1`) while you browse `http://10.x.x.x:3000`. Pin the real LAN IP: `CARBON_DEV_HOST=10.66.77.77 crbn up --lan`, then `crbn down` and restart.
- After changing `.env.local`, restart dev servers (`crbn down` / `crbn up --lan`).

HMR uses the hostname from your browser URL. It does not hard-code `CARBON_DEV_HOST` for the websocket (see `packages/dev/vite.js`).

## Project naming

Compose projects are prefixed `carbon-<slug>` (e.g. `carbon-feature-foo`). The slug is derived from the worktree directory name and persisted in `.carbon-worktree`.

## Shared containers

By default every worktree uses one set of shared containers, compose project `crbn-shared`. Each worktree gets its own database, `wt_<slug>`, and its own Storage tenant. `crbn prune --all` removes them. See `packages/dev/docs/dev-shared-services.md`.

| Container | Host port |
|---|---|
| `carbon-postgres` (one database per worktree) | `54322` |
| `carbon-pgbouncer` (transaction mode) | `54329` |
| `carbon-inbucket` (mail) | `54324` |
| `carbon-storage` (admin API) | `54326` |
| `carbon-imgproxy` | none |
