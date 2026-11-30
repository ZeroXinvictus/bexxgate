# BexxGate as a Pterodactyl egg

Pterodactyl panels expect a single start command and a `SERVER_PORT`
environment variable. BexxGate honors `PORT` first, then `SERVER_PORT`, so
the egg below just exports `SERVER_PORT` and runs the built server.

## Egg (JSON)

Save as `bexxgate-egg.json` and import under **Panels > Eggs > Create Egg**.

```json
{
  "name": "BexxGate",
  "author": "you",
  "version": "1.0.0",
  "docker_images": ["node:22-alpine"],
  "config": {
    "startup": "sh -c \"[ -d .next ] || npm run build; exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${SERVER_PORT}\"",
    "script": {
      "language": "bash",
      "entrypoint": "install",
      "reset": "rm -rf .next data bexxgate.json*",
      "script": [
        "set -e",
        "echo \"Installing BexxGate dependencies\"",
        "npm ci",
        "echo \"Building Next.js app\"",
        "npm run build",
        "echo \"Ready\""]
    },
    "file": [
      {
        "description": "Data folder for bexxgate.json, secret.key, and the request log.",
        "name": "data",
        "is_dir": true,
        "is_config": false
      }
    ],
    "env": {
      "DATA_DIR": "/container/data"
    },
    "variables": [
      {
        "name": "ADMIN_USER",
        "description": "Admin username for the dashboard.",
        "input_type": "text",
        "default_value": "admin"
      },
      {
        "name": "ADMIN_PASSWORD",
        "description": "Admin password for the dashboard.",
        "input_type": "text",
        "default_value": "change-me"
      },
      {
        "name": "BEXX_ENCRYPTION_SECRET",
        "description": "AES-256-GCM secret for provider API keys. 32+ random bytes.",
        "input_type": "text",
        "default_value": ""
      },
      {
        "name": "LOG_RETENTION_HOURS",
        "description": "Request log retention in hours.",
        "input_type": "number",
        "default_value": "72"
      }
    ]
  }
}
```

The startup line is idempotent: if `.next/` is missing it builds, then it
always starts with `next start`, which is the production runner.

## First boot

1. Create the server with the egg.
2. In **Files**, drop your repo into `/container` (or clone via the egg's
   install script).
3. Start the server. The first boot runs `npm ci && npm run build`, which
   needs a network connection for `next/font/google`.
4. After the build completes, open
   `http://<host>:<panel-mapped-port>/login` with the admin credentials.

## Data folder

The egg declares `data` as a container file so Pterodactyl keeps it outside
the `.next` build output. Back it up with **Backups** or a
`docker cp` of `/container/data`.

## Port

Pterodactyl exposes the container's `SERVER_PORT`. Use the port shown on
the server's **Web** tab when calling the API from other services.
