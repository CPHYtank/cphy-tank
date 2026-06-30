# CPHY Tank Beta Launch Prep Plan

## Branch: `launch-prep`

### Goal
Fix the 6 critical items needed for a safe, usable beta launch before any real users touch the dApp.

---

## 1. Remove Dev Test Bypass (CRITICAL — Security)

**Problem:** `x-dev-test: true` header bypasses all on-chain payment verification. Anyone can use it to get free fish, free feeds, free everything.

**Fix:**
- Set `DEV_TEST_ENABLED=false` in `.env` (or remove the env var entirely)
- In `server.js` `verifyTxHash()` function: if `DEV_TEST_ENABLED` is false, the bypass code never runs
- Alternatively: remove the bypass block entirely (hardcode it off)

**Risk if skipped:** Users discover the header = instant exploit, tank economy breaks, reputation damage.

**Estimated time:** 5 minutes

---

## 2. Add "Set Username" Onboarding Modal (CRITICAL — UX)

**Problem:** New users connect wallet → try to buy fish → get 403 "Username required" with zero UI guidance. They don't know what to do.

**Fix:**
- Detect first-time users (no username in `users` table, or username is auto-generated like `0x1234abcd`)
- Show a **blocking modal** on page load:
  - Title: "Welcome to CPHY Tank!"
  - Input: "Choose a username" (max 20 chars, alphanumeric + underscore)
  - Submit button: "Enter the Tank"
  - Backend: call `POST /api/agent/username` or `POST /api/set-username`
- Modal stays until username is set
- After username set, show "Buy your first fish!" prompt pointing to the shop

**Files to modify:**
- `public/app.js` — add modal detection + show logic
- `public/index.html` — add modal HTML structure
- `public/style.css` — basic modal styling (can be simple, doesn't need to be pretty)

**Risk if skipped:** Users bounce immediately. No one figures out they need a username first.

**Estimated time:** 30-45 minutes

---

## 3. Add Error Toast Notifications (HIGH — UX)

**Problem:** When a tx fails, user gets nothing. No feedback. They think the site is broken.

**Fix:**
- Create a simple toast system (can be 20 lines of vanilla JS)
- Show toasts for:
  - "❌ Not enough CPHY" (balance check before sending tx)
  - "❌ Transaction failed — check your wallet"
  - "✅ Fish purchased!"
  - "✅ Tip sent!"
  - "⚠️ Fish required — buy a fish first"
  - "⚠️ Username required — set a username first"
- Auto-dismiss after 4 seconds

**Where to hook:**
- All `fetch()` calls in `public/app.js` that hit game API routes
- Wrap them in try/catch and show toast on error

**Risk if skipped:** Users blame the site for being "broken" when really they just had low balance or wrong state. Support headache.

**Estimated time:** 20-30 minutes

---

## 4. Wallet Reconnect on Page Refresh (MEDIUM — UX)

**Problem:** User refreshes page → wallet disconnects → they have to click "Connect Wallet" again. Annoying.

**Fix:**
- On successful wallet connection, store `connectedWallet` in `localStorage`
- On page load, check `localStorage.getItem('connectedWallet')`
- If present and `window.ethereum` exists, auto-call `eth_requestAccounts` to reconnect
- Don't auto-connect if user explicitly disconnected

**Risk if skipped:** Minor annoyance. Users will reconnect manually. Not a blocker but worth fixing.

**Estimated time:** 15-20 minutes

---

## 5. Loading Spinner During Transaction (MEDIUM — UX)

**Problem:** User clicks "Buy Fish" → nothing happens for 5-10 seconds while tx confirms → they click again → double purchase.

**Fix:**
- Add a global loading overlay or button spinner
- Show "Transaction pending..." on button click
- Disable the button until tx confirms or fails
- Clear spinner on success or error toast

**Where to hook:**
- All buy buttons (fish shop, feed, tip, upgrade)
- The `verifyTxHash` game API calls that take 5-10s

**Risk if skipped:** Double transactions, confused users, wasted gas.

**Estimated time:** 20-30 minutes

---

## 6. Simple Error Boundary (MEDIUM — Reliability)

**Problem:** If the server 500s or the frontend crashes, user sees a blank page or broken UI. No recovery path.

**Fix:**
- Wrap the main `loadTank()` call in try/catch
- If it fails, show: "⚠️ Can't reach the tank. Retry?" button
- On retry, re-call `loadTank()`
- Add a simple `window.onerror` handler that logs to console (not user-facing, just for debugging)

**Risk if skipped:** If the server hiccups during beta, users see a broken page and leave. One retry button fixes 90% of transient issues.

**Estimated time:** 10-15 minutes

---

## Total Estimated Time

| # | Task | Time |
|---|------|------|
| 1 | Remove dev test bypass | 5 min |
| 2 | Username onboarding modal | 30-45 min |
| 3 | Error toast notifications | 20-30 min |
| 4 | Wallet reconnect on refresh | 15-20 min |
| 5 | Loading spinner during tx | 20-30 min |
| 6 | Simple error boundary | 10-15 min |
| **Total** | | **~2 hours** |

---

## Order of Execution

1. **#1 first** (security — blocks everything else)
2. **#2 second** (onboarding — without it users can't start)
3. **#3 + #5 together** (feedback + loading — both are "what happens when user clicks")
4. **#4** (convenience — nice to have but not blocking)
5. **#6 last** (reliability — polish)

---

## Testing Plan

After each item:
- Open browser in incognito
- Connect wallet (new user)
- Verify the flow works end-to-end
- Check error cases (low balance, no username, etc.)

Before merge:
- Full walkthrough with a fresh wallet
- Verify all 6 items work together
- Check no regressions on existing features

---

## Notes

- Keep styling minimal. This is beta — functional > beautiful.
- Don't add new dependencies. Use vanilla JS.
- Don't touch the smart contract or token logic. Only frontend + one env var.
- The goal is "safe and usable" not "polished and perfect."

**Ready to start?** Say yes and I'll begin with #1 (dev test bypass removal).
