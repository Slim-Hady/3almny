# Deploy 3almny for Free (GitHub Student Developer Pack — 2026)

Deploy **3almny** 24/7 with automatic HTTPS, a custom `.me` domain, PostgreSQL, `pdftoppm`, and headless Chromium PDF export for **\$0** with **no credit card required** using the **GitHub Student Developer Pack**.

*(Note: DigitalOcean left the GitHub Student Developer Pack on July 31, 2026 — **Microsoft Azure for Students** is now the best VPS perk in the pack and needs no credit card.)*

---

## Stack (\$0 Total, No Credit Card)

| Service | Student Pack Benefit | Cost |
|---|---|---|
| **Microsoft Azure for Students** (Ubuntu 24.04 Linux VM) | **\$100/year credit** + **750 free hrs/mo** for `Standard_B2ats_v2` | **\$0** |
| **Namecheap (`nc.me`)** | **Free 1-year `.me` domain** *(no organization needed)* | **\$0** |
| **PostgreSQL 16 + Caddy HTTPS** | Runs in Docker on your Azure VM via `compose.prod.yaml` | **\$0** |
| **Cloudflare R2** | 10 GB free forever + \$0 egress | **\$0** |
| **AI & Voice** | OpenCode Go (`gpt-6-luna` only) + Edge TTS / Web Speech | **\$0** |

---

## Step 1 — Activate Microsoft Azure for Students (3 minutes, No Card)

1. Open **[education.github.com/pack](https://education.github.com/pack)**, find **Microsoft Azure**, and click **Get access by connecting your GitHub account on Microsoft Azure** (or go to **[azure.microsoft.com/free/students](https://azure.microsoft.com/free/students)**).
2. Click **Start free** and sign in with a Microsoft account (or create one).
3. Verify using your **GitHub Student account** or **university email** — **no credit card is asked**.
4. Once activated, you have **\$100 credit** + **12 months of free services**.

---

## Step 2 — Claim Your Free `.me` Domain on Namecheap (No Organization Needed)

1. Go directly to **[nc.me](https://nc.me)** (or click **Namecheap** in your GitHub Student Pack → `nc.me/github/auth`).
2. Search for an available `.me` domain (e.g. `3almny.me`) and click **Add**.
3. Choose **GitHub Student Developer Pack** to verify:
   - On GitHub's `Authorize namecheapedu` screen, you do **NOT** need an Organization — ignore the organization section and click **Authorize**.
4. Create/sign in to a **personal** Namecheap account:
   - Leave **"registering on behalf of a company/organization"** **unchecked**.
   - Finish checkout for **\$0.00**.
   - *(Tip: Turn off auto-renew later so you're never billed in year 2.)*
   - *(Backup: If Namecheap gives any trouble, the pack also includes free 1-year domains from **Name.com** and **`.TECH`**.)*

---

## Step 3 — Create Your Ubuntu VM on Azure (3 minutes)

In **[portal.azure.com](https://portal.azure.com)** → **Virtual machines → Create → Azure virtual machine**:

1. **Basics tab:**
   - **Subscription:** `Azure for Students`
   - **Resource group:** Create new → `almny-rg`
   - **Virtual machine name:** `almny-vm`
   - **Region:** Pick the closest region (e.g. `West Europe`, `Germany West Central`, or `East US`)
   - **Image:** `Ubuntu Server 24.04 LTS - x64 Gen2`
   - **Size:** Pick **one**:
     - **Recommended (fast builds & smooth Chromium PDFs):** `Standard_B2als_v2` (2 vCPU, **4 GB RAM** — ~\$12–15/mo from your \$100 credit = **6–8 months free**).
     - **Longest free runtime (12 full months without touching \$100 credit):** `Standard_B2ats_v2` (2 vCPU, 1 GB RAM — **750 free hrs/mo**; make sure to add the 4 GB swap in Step 5).
   - **Authentication type:** `SSH public key` (click *Generate new key pair* and download the `.pem` file — or choose `Password`).
   - **Public inbound ports:** Check **HTTP (80)**, **HTTPS (443)**, and **SSH (22)**.
2. **Disks tab:**
   - Set OS disk size to **64 GiB (P6)** *(free tier includes two 64 GiB P6 SSDs!)*.
3. Click **Review + create → Create**.
4. After deployment finishes (~1 min), click **Go to resource** and copy the **Public IP address** (e.g. `20.xxx.xxx.xxx`).
   - *(Optional but good: click the Public IP → **Configuration** → confirm Assignment is **Static** so your IP never changes on reboot.)*

---

## Step 4 — Point Your `.me` Domain to Your Azure VM (2 minutes)

In **Namecheap → Domain List → Manage → Advanced DNS**, delete any default parking/redirect records and add **2 `A` Records**:

| Type | Host | Value | TTL |
|---|---|---|---|
| `A Record` | `@` | `<YOUR_AZURE_PUBLIC_IP>` | Automatic |
| `A Record` | `www` | `<YOUR_AZURE_PUBLIC_IP>` | Automatic |

*(Production auth cookies require `Secure` HTTPS — Caddy automatically fetches a free Let's Encrypt SSL certificate as soon as DNS points to your VM.)*

---

## Step 5 — SSH In, Install Docker & Launch 3almny (5 minutes)

Connect to your Azure VM:

```bash
# If you downloaded an SSH key (.pem):
chmod 400 ~/Downloads/almny-vm_key.pem
ssh -i ~/Downloads/almny-vm_key.pem azureuser@<YOUR_AZURE_PUBLIC_IP>

# Or if you chose password login:
ssh azureuser@<YOUR_AZURE_PUBLIC_IP>
```

### 5.1 Install Docker + Docker Compose Plugin

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
```

### 5.2 Add Swap Space (4 GB for 1 GB VM, or 2 GB for 4 GB VM)

```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 5.3 Clone 3almny & Fill `.env`

```bash
sudo mkdir -p /opt/3almny && sudo chown $USER:$USER /opt/3almny
git clone https://github.com/Slim-Hady/3almny.git /opt/3almny
cd /opt/3almny
cp .env.example .env
nano .env
```

Fill in `.env`:

```env
POSTGRES_USER=almny
POSTGRES_PASSWORD=<pick-a-strong-random-password>
POSTGRES_DB=almny

DOMAIN="yourdomain.me"
APP_URL="https://yourdomain.me"

# Generate one with: openssl rand -hex 24
JWT_SECRET="<paste-48-char-hex-secret>"

# Optional Google OAuth
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""

# Cloudflare R2 (same keys as local .env)
CLOUD_FLARE_R2_ID="<your-r2-id>"
S3_API="https://<account-id>.r2.cloudflarestorage.com"
R2_BUCKET_NAME="3almny-lectures"
R2_ACCESS_KEY_ID="<your-r2-access-key>"
R2_SECRET_ACCESS_KEY="<your-r2-secret-key>"

# Choose one AI provider: opencode or gemini
AI_PROVIDER="opencode"
OPENCODE_API_KEY="<your-opencode-api-key>"
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-3.5-flash"
```

### 5.4 Build, Start & Push Database Tables

```bash
docker compose -f compose.prod.yaml up -d --build
docker compose -f compose.prod.yaml exec web npx prisma db push
```

Verify health:

```bash
docker compose -f compose.prod.yaml ps
curl -I https://yourdomain.me/api/health
```

Open **`https://yourdomain.me`** — you're live!

---

## Step 6 — Update Cloudflare R2 CORS & Google OAuth

1. **Cloudflare R2 → Bucket → Settings → CORS Policy:** Add `"https://yourdomain.me"` to `AllowedOrigins` (`GET`, `PUT`, `HEAD`).
2. **Google Cloud Console** *(only if using Google Sign-In)*: Add `https://yourdomain.me/api/v1/auth/google/callback` to **Authorized redirect URIs**.

---

## Deploying Future Updates

```bash
cd /opt/3almny
git pull origin main
docker compose -f compose.prod.yaml up -d --build
# Only needed if prisma/schema.prisma changed:
docker compose -f compose.prod.yaml exec web npx prisma db push
```

*(Never run `docker compose down -v` in production — `-v` deletes your PostgreSQL volume.)*
