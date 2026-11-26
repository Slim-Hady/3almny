# Deploy 3almny for Free (GitHub Student Developer Pack)

Deploy **3almny** 24/7 with automatic HTTPS, a custom `.me` domain, PostgreSQL, `pdftoppm`, and headless Chromium PDF export for **\$0 for 12 months** using the **GitHub Student Developer Pack**.

---

## Stack (\$0 Total)

| Service | Pack Benefit | Cost |
|---|---|---|
| **DigitalOcean Droplet** (Ubuntu 24.04 · 2 GB RAM / 1 vCPU) | **\$200 credit** (valid 1 year) — `\$12/mo × 12 = \$144` | **\$0** |
| **Namecheap `.me` Domain** (e.g. `3almny.me`) | **Free 1-year `.me` domain + SSL** | **\$0** |
| **PostgreSQL 16 + Caddy HTTPS** | Runs inside Docker on your Droplet via `compose.prod.yaml` | **\$0** |
| **Cloudflare R2** | 10 GB free forever + \$0 egress | **\$0** |
| **AI & Voice** | Gemini + OpenCode (`DEV_FREE_MODELS="true"`) + Edge TTS / Web Speech | **\$0** |

> Want zero lag when multiple people export PDFs at once? Pick the **4 GB RAM / 2 vCPU Droplet (`\$24/mo`)** — your \$200 credit still covers **8+ months free**.

---

## Step 1 — Claim Your 2 Student Pack Perks (3 minutes)

1. Go to **[education.github.com/pack](https://education.github.com/pack)** and claim:
   - **DigitalOcean:** Copy your \$200 promo code and redeem it on a new DigitalOcean account.
   - **Namecheap:** Claim your free 1-year `.me` domain (example: `3almny.me`).

---

## Step 2 — Create Your DigitalOcean Droplet (2 minutes)

1. In DigitalOcean, click **Create → Droplets**:
   - **Region:** Pick the closest region to you (e.g. **Frankfurt** or **Amsterdam** for Egypt/EU, **New York** for US).
   - **Image:** **Marketplace → Docker on Ubuntu 24.04** *(Docker + Docker Compose come pre-installed!)*.
   - **Size:** **Basic → Regular → \$12/mo (2 GB RAM / 1 vCPU / 50 GB SSD)** *(or \$24/mo for 4 GB RAM)*.
   - **Authentication:** Add your SSH key (or set a strong root password).
2. Click **Create Droplet** and copy its **IPv4 address** (e.g. `164.92.xxx.xxx`).

---

## Step 3 — Point Your Free Namecheap Domain to the Droplet (2 minutes)

In **Namecheap → Domain List → Manage → Advanced DNS**, delete any default parking/redirect records and add **2 `A` records**:

| Type | Host | Value | TTL |
|---|---|---|---|
| `A Record` | `@` | `<YOUR_DROPLET_IP>` | Automatic |
| `A Record` | `www` | `<YOUR_DROPLET_IP>` | Automatic |

*(Auth cookies use `Secure` in production, so HTTPS via your domain is required — Caddy automatically fetches a free Let's Encrypt certificate the moment DNS points to your Droplet.)*

---

## Step 4 — SSH In & Deploy 3almny (5 minutes)

SSH into your Droplet:

```bash
ssh root@<YOUR_DROPLET_IP>
```

### 4.1 Add 2 GB Swap (keeps Chromium PDF export rock-solid on 2 GB RAM)

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### 4.2 Open HTTP/HTTPS Firewall Ports

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
```

### 4.3 Clone & Configure `.env`

```bash
git clone https://github.com/Slim-Hady/3almny.git /opt/3almny
cd /opt/3almny
cp .env.example .env
nano .env
```

Fill in `.env` with your production values:

```env
# PostgreSQL (Docker internal DB)
POSTGRES_USER=almny
POSTGRES_PASSWORD=<pick-a-strong-random-password>
POSTGRES_DB=almny

# Domain & Public URL (replace with your real .me domain)
DOMAIN="yourdomain.me"
APP_URL="https://yourdomain.me"

# Fresh random 48-char secret (run: openssl rand -hex 24)
JWT_SECRET="<paste-48-char-hex-secret>"

# Optional: Google OAuth (leave empty to hide Google button)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""

# Cloudflare R2 (same keys as your local .env)
CLOUD_FLARE_R2_ID="<your-r2-id>"
S3_API="https://<account-id>.r2.cloudflarestorage.com"
R2_BUCKET_NAME="3almny-lectures"
R2_ACCESS_KEY_ID="<your-r2-access-key>"
R2_SECRET_ACCESS_KEY="<your-r2-secret-key>"

# AI Providers
GEMINI_API_KEY="<your-gemini-api-key>"
OPENCODE_API_KEY="<your-opencode-api-key>"
DEV_FREE_MODELS="true"
```

*(Note: `compose.prod.yaml` automatically wires `DATABASE_URL` inside the container to `db:5432`, so you don't have to worry about hostnames.)*

### 4.4 Build, Start & Push Database Schema

```bash
docker compose -f compose.prod.yaml up -d --build
```

Wait ~2–4 minutes for the first build, then create the PostgreSQL tables:

```bash
docker compose -f compose.prod.yaml exec web npx prisma db push
```

Verify everything is healthy:

```bash
docker compose -f compose.prod.yaml ps
curl -I https://yourdomain.me/api/health
```

Open **`https://yourdomain.me`** — you're live!

---

## Step 5 — Update Cloudflare R2 CORS & Google OAuth

1. **Cloudflare R2 → Your Bucket → Settings → CORS Policy:** Add `https://yourdomain.me` to `AllowedOrigins`:
   ```json
   [
     {
       "AllowedOrigins": ["https://yourdomain.me", "http://localhost:3000"],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
2. **Google Cloud Console (only if using Google Sign-In):** Add `https://yourdomain.me/api/v1/auth/google/callback` under **Authorized redirect URIs**.

---

## Deploying Future Updates (30 seconds)

Whenever you push new commits to `main`:

```bash
ssh root@<YOUR_DROPLET_IP>
cd /opt/3almny
git pull origin main
docker compose -f compose.prod.yaml up -d --build
# Only needed if prisma/schema.prisma changed:
docker compose -f compose.prod.yaml exec web npx prisma db push
```

*(Never run `docker compose down -v` in production — the `-v` flag deletes your PostgreSQL volume.)*
