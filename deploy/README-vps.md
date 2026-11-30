# BexxGate on a VPS

## 1. Install Node

Node 20 or 22 is fine. Using `nvm`:

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
nvm install 22
nvm use 22
```

## 2. Build

```sh
git clone <your-bexxgate-repo> /opt/bexxgate
cd /opt/bexxgate
npm ci
npm run build
```

Create the env file from the template:

```sh
cp .env.example .env
nano .env
```

At minimum set `PORT`, `DATA_DIR`, `ADMIN_PASSWORD`, and
`BEXX_ENCRYPTION_SECRET` (32+ random bytes, e.g.
`openssl rand -hex 32`).

## 3. systemd unit

`/etc/systemd/system/bexxgate.service`:

```ini
[Unit]
Description=BexxGate AI router
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/bexxgate
EnvironmentFile=/opt/bexxgate/.env
ExecStart=/usr/bin/node /opt/bexxgate/node_modules/.bin/next start -H 0.0.0.0 -p ${PORT}
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

`next start` is the production runner (the package `start` script). If your
system does not have `next` on the PATH for the service user, point
`ExecStart` at the full `node_modules/.bin/next` path or use:

```ini
ExecStart=/usr/bin/node /opt/bexxgate/node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${PORT}
```

Then:

```sh
systemctl daemon-reload
systemctl enable --now bexxgate
journalctl -u bexxgate -f
```

Confirm:

```sh
curl http://127.0.0.1:${PORT}/api/health
```

## 4. Reverse proxy for SSE

Streaming responses require that the proxy does not buffer. Pick one.

### Nginx

```nginx
server {
  listen 80;
  server_name gateway.example.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";

    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 300s;
    proxy_connect_timeout 10s;
  }
}
```

### Caddyfile

```
gateway.example.com {
  reverse_proxy 127.0.0.1:3000 {
    flush -1
    flush_interval 0s
  }
}
```

Caddy's `flush -1` disables buffering for all response sizes; this is the
cleanest way to keep `text/event-stream` chunking in order.

## 5. TLS

Let Caddy do it automatically by using your domain in the Caddyfile, or
point Nginx at a certificate:

```nginx
ssl_certificate     /etc/letsencrypt/live/gateway.example.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/gateway.example.com/privkey.pem;
```

After the proxy is up, set `publicBaseUrl` in the dashboard (Settings) to
`https://gateway.example.com` so the console can print copy-ready curl
examples.

## 6. Backups

The whole world is `DATA_DIR`. Cron:

```sh
0 3 * * * tar czf /var/backups/bexxgate-$(date +\%F).tar.gz -C /opt bexxgate/data
```
