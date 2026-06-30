# CPHY Tank — Beta Deployment Checklist

Use this checklist when you're ready to deploy this afternoon. Check each box as you go.

---

## Phase 1: GitHub Setup

- [ ] **Create GitHub account** at <https://github.com/signup>
- [ ] **Verify email** (check your inbox)
- [ ] **Create new repo** at <https://github.com/new> named `cphy-tank`
- [ ] **Push code** from your Mac:

```bash
cd ~/.openclaw/workspace/cphy/tank
git remote add origin https://github.com/YOUR_USERNAME/cphy-tank.git
git push -u origin main
```

- [ ] **Confirm files are on GitHub** — visit `https://github.com/YOUR_USERNAME/cphy-tank`

---

## Phase 2: Render Setup

- [ ] **Create Render account** at <https://dashboard.render.com/register> (sign up with GitHub)
- [ ] **Click "New +"** → **"Web Service"**
- [ ] **Connect your GitHub repo** (`cphy-tank`)
- [ ] **Wait for build** — Render reads `render.yaml` and auto-configures

---

## Phase 3: Environment Variables (Secrets)

In Render dashboard, go to your service → **Environment** tab. Add these:

| Variable | Value | What it is |
|----------|-------|------------|
| `NODE_ENV` | `production` | Tells server it's live |
| `TREASURY_WALLET` | `0x...` | Your beta treasury wallet address |
| `FAUCET_WALLET_PRIVATE_KEY` | `0x...` | Your faucet wallet private key |
| `TEST_CPHY_CONTRACT` | `0x...` | Your tCPHY token contract on Sepolia |
| `ADMIN_SECRET` | random string | Admin auth password (make up something long) |
| `FAUCET_AMOUNT_CPHY` | `500` | Tokens per faucet claim |
| `FAUCET_AMOUNT_ETH` | `0.01` | ETH per faucet claim |

⚠️ **Never commit these to GitHub** — `.gitignore` already blocks `.env`

---

## Phase 4: Deploy & Test

- [ ] **Deploy** — Render auto-deploys when you push (or click "Manual Deploy")
- [ ] **Get your URL** — something like `https://cphy-tank-staging.onrender.com`
- [ ] **Test in browser** (incognito mode):
  - [ ] Connect wallet
  - [ ] Hit faucet → get test CPHY
  - [ ] Buy a fish
  - [ ] Verify fish appears in tank
- [ ] **Share URL with beta testers**

---

## Phase 5: Domain (Optional — Do Later)

- [ ] **Check domain availability** (see options below)
- [ ] **Purchase domain** (Namecheap, Cloudflare, or Porkbun — ~$10/year)
- [ ] **Add custom domain in Render** → Settings → Custom Domain
- [ ] **Configure DNS** (Render gives you a CNAME record to add)
- [ ] **Wait for DNS** (~5-60 minutes)
- [ ] **Test your custom domain**

---

## If Something Goes Wrong

- Build fails → Check Render logs (dashboard → Logs tab)
- Database missing → Check "Disk" is mounted (configured in `render.yaml`)
- Can't connect wallet → Make sure you're on **Base Sepolia** network
- Faucet empty → Your faucet wallet needs more Sepolia ETH

---

## Post-Launch (This Week)

- [ ] Monitor server logs for errors
- [ ] Check faucet balance daily
- [ ] Collect feedback from beta testers
- [ ] Fix critical bugs
- [ ] **Optional:** Add rate limiting (I can help with this)
- [ ] **Optional:** Custom domain

---

_Ready? Go through Phase 1 now. Come back when you hit the "Push code" step if you need help._
