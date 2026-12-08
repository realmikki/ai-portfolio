# AI portfolio backend

Node.js + Express server that answers chat questions on mikaelgaup.com using
Ollama (llama3.1) and keyword-based RAG over uploaded documents.

```
Visitor -> Vercel frontend -> https://api.mikaelgaup.com (Cloudflare Tunnel)
        -> this server on 127.0.0.1:3001 -> Ollama on localhost:11434
```

## Endpoints

| Method | Path          | Admin? | What it does |
|--------|---------------|--------|--------------|
| GET    | `/health`     | no     | `{ status: "ok" }` |
| POST   | `/ask`        | no     | `{ question, history }` -> `{ answer }`. Uses the last 10 history messages. |
| POST   | `/upload`     | yes    | Form field `file` (.pdf or .txt) -> `{ success, chunks, message: "Saved N chunks to disk" }` |
| GET    | `/docs`       | yes    | Lists uploaded documents. The admin panel also uses this to check the password. |
| POST   | `/clear-docs` | yes    | Deletes all uploaded documents |
| POST   | `/admin/login`| yes    | Returns `{ success: true }` if the password is right |

Admin endpoints need the header `x-admin-password`. The password lives only in
`server/.env`. After 10 wrong passwords from one visitor, they are blocked for 15 minutes.

Files the server writes (all git-ignored):
- `data/uploaded-docs.json`: uploaded document chunks
- `chat-logs.txt`: every question with a timestamp

`public/cv.pdf` and the built-in profile text in `server.js` are always loaded too.

## First-time setup on a new PC

1. Install Node.js 20+ and Ollama, then run `ollama pull llama3.1`.
2. In this folder:
   ```powershell
   npm install
   copy .env.example .env
   notepad .env
   ```
   Set `ADMIN_PASSWORD` to a long, new, random password.
3. Start everything: double-click `start.bat`.
4. Make it start on login: `powershell -ExecutionPolicy Bypass -File install-autostart.ps1`
5. Set up the Cloudflare Tunnel (below).

## Cloudflare Tunnel for api.mikaelgaup.com

Run these in PowerShell.

1. Install cloudflared. Either:
   - `winget install --id Cloudflare.cloudflared` (needs an admin popup), or
   - download `cloudflared-windows-amd64.exe` from
     https://github.com/cloudflare/cloudflared/releases and save it as
     `%LOCALAPPDATA%\Programs\cloudflared\cloudflared.exe` (no admin needed;
     `start.bat` looks there first). Use the full path in the commands below.

   Close and reopen PowerShell after installing.
   `cloudflared tunnel login` prints a link. You can open it on any device,
   but sign in to Cloudflare first, then open the link again.
2. Log in. A browser opens; pick the `mikaelgaup.com` site:
   ```powershell
   cloudflared tunnel login
   ```
3. Delete the old tunnel (its secret file was on the infected PC):
   ```powershell
   cloudflared tunnel list
   cloudflared tunnel cleanup <OLD-NAME>
   cloudflared tunnel delete <OLD-NAME>
   ```
   Or delete it in the Cloudflare dashboard: Zero Trust > Networks > Tunnels.
4. Create the new tunnel. Note the ID (a long code) it prints:
   ```powershell
   cloudflared tunnel create ai-portfolio
   ```
5. Create `C:\Users\<you>\.cloudflared\config.yml`:
   ```yaml
   tunnel: <TUNNEL-ID>
   credentials-file: C:\Users\<you>\.cloudflared\<TUNNEL-ID>.json

   ingress:
     - hostname: api.mikaelgaup.com
       service: http://127.0.0.1:3001
     - service: http_status:404
   ```
6. Point the DNS name at the new tunnel (replaces the old record):
   ```powershell
   cloudflared tunnel route dns --overwrite-dns ai-portfolio api.mikaelgaup.com
   ```
7. Test it:
   ```powershell
   cloudflared tunnel run ai-portfolio
   ```
   In another window: `curl.exe https://api.mikaelgaup.com/health`. If it works,
   stop it with Ctrl+C. From now on `start.bat` starts the tunnel for you.

Keep the `.cloudflared` folder private and never commit it. It holds the tunnel's secret.

## Frontend settings (Vercel)

- `VITE_API_URL` = `https://api.mikaelgaup.com`
- Do **not** set `VITE_ADMIN_PASSWORD`. Anything starting with `VITE_` is public in the browser.
