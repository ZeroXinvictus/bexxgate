# BexxGate on Termux

Termux is the easiest target: no native modules, no compiler, plain Node.

## Prerequisites

1. Install Termux from F-Droid (the Play Store build is stale).
2. `pkg update && pkg install nodejs-lts git`

## Install and run

```sh
git clone <your-bexxgate-repo> bexxgate
cd bexxgate
npm install
npm run build
```

Then start in the foreground so you can see the logs:

```sh
PORT=8080 npm start
```

The server binds `0.0.0.0:8080`. From another device on the same network:

```
http://<your-ip>:8080
```

Find your IP with `ifconfig wlan0` in a second Termux session.

## Keep it running

Termux kills background processes on exit. Options:

- `nohup npm start > bexx.log 2>&1 &` for a quick start.
- Install `tmux` (`pkg install tmux`) and keep a session open.
- Use `termux-wake-lock` (`termux-wake-lock`) so the OS does not suspend
  the app while it is in the background.

## Data and secrets

Everything lives in `./data`:

- `data/bexxgate.json` — providers, combos, keys, log, settings.
- `data/secret.key` — generated AES-256-GCM key for provider API keys.

Back up the whole `data/` folder to keep your configuration and history.
To move to another machine, copy `node_modules` is not needed — just copy
`data/` and run `npm install && npm run build` there.

## First request

```sh
curl http://127.0.0.1:8080/api/health
```

Then open the dashboard at `http://127.0.0.1:8080/login` with the
credentials you set in `.env` (`ADMIN_USER` / `ADMIN_PASSWORD`).
