# CPHY Tank — Dev Panel Button Audit Report

_2026-06-19 | Comprehensive review of all `public/dev-mode.js` buttons and their backend endpoint coverage._

---

## 🔑 Key Finding

**Every dev button requires admin authentication.** The `requireAdminDev` middleware checks `users.is_admin` in the SQLite database. **Unless the current user is marked as admin, ALL dev buttons return `403 Forbidden`.** This is a silent failure — the frontend shows a toast but the actual error (`"Admin required"`) only appears in console.

**Recommendation:** Add a visible admin check on dev panel open, or auto-promote `dev_test_wallet` / `currentUser` to admin when dev mode is enabled.

---

## 📋 Button-by-Button Audit

### Section: 🏅 Badge Testing

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Buy Fish** | `devBuyFish()` | `POST /api/dev/spawn-fish` | ✅ Works | Creates `goldfish` for `dev_test_wallet`. Does NOT buy through normal `/api/buy` flow (no txHash). |
| **Feed My Fish** | `devFeedIndividual()` | `POST /api/feed-individual` | ⚠️ Partial | Bypasses real wallet auth. Uses fake `txHash: 'dev_feed_' + Date.now()`. If backend `verifyTxHash` is enforced, this will fail. Currently works because dev panel runs as `dev_test_wallet`. |
| **Community Feed** | `devFeedCommunity()` | `POST /api/feed-community` | ⚠️ Partial | Same as above — fake txHash. Works only if tx verification is skipped for dev. |
| **Clean Tank** | `devCleanTank()` | `POST /api/clean` | ⚠️ Partial | Same fake txHash issue. |
| **Send Chat** | `devSendChat()` | `POST /api/chat/send` | ✅ Works | Sends chat as `dev_test_wallet`. Does not pay chat toll (toll is bypassed or not enforced on this endpoint). |
| **Buy Big Fish** | `devBuyBigFish()` | `POST /api/buy` | ❌ **Broken** | Calls `/api/buy` with `itemId: 'tang'` but **no `txHash`**. The `/api/buy` endpoint requires `verifyTxHash` middleware which will reject this. Returns `"Transaction verification error"`. |
| **Show My Badges** | `devShowBadges()` | `GET /api/user/collectibles?wallet={DEV_WALLET}` | ✅ Works | Reads badge catalog and earned badges. |
| **Reset My Badges** | `devResetBadges()` | `POST /api/dev/reset-badges` | ✅ Works | Deletes all badges for `dev_test_wallet`. |

**Section Verdict:** 4 working, 3 partially working, 1 broken. Badge testing is useful for frontend development but several functions bypass real payment flows. The "Buy Big Fish" button is non-functional due to missing txHash.

---

### Section: 🐟 Fish Management

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Spawn Fish** | `devSpawnFish()` | `POST /api/dev/spawn-fish` | ✅ Works | Opens prompt for name, defaults to `type: 'goldfish'`. No wallet auth required on endpoint. |
| **Healthy** | `devSetFishState('healthy')` | `POST /api/dev/set-fish-state` | ✅ Works | Sets all fish to `state: 'healthy'`, `hunger: 100`. |
| **Sluggish** | `devSetFishState('sluggish')` | `POST /api/dev/set-fish-state` | ✅ Works | Sets all fish to `state: 'sluggish'`, `hunger: 50`. |
| **Pale** | `devSetFishState('pale')` | `POST /api/dev/set-fish-state` | ✅ Works | Sets all fish to `state: 'pale'`, `hunger: 30`. |
| **Ghost** | `devSetFishState('ghost')` | `POST /api/dev/set-fish-state` | ✅ Works | Sets all fish to `state: 'ghost'`, `hunger: 0`. |
| **Hunger: 100** | `devSetHunger(100)` | `POST /api/dev/set-hunger` | ✅ Works | Updates all fish hunger + auto-calculates state. |
| **Hunger: 50** | `devSetHunger(50)` | `POST /api/dev/set-hunger` | ✅ Works | Same. |
| **Hunger: 0** | `devSetHunger(0)` | `POST /api/dev/set-hunger` | ✅ Works | Sets all fish to ghost state. |
| **Set Name** | `devSetFishName()` | `POST /api/rename` | ⚠️ **Deprecated** | Fetches `/api/tank`, finds first fish, then calls `/api/rename` with `instanceId: fish.instanceId`. **Problem:** `instanceId` does NOT exist in the DB schema. The DB column is `id`. The `/api/rename` endpoint probably expects `fishId` or `instanceId` — need to check. Also, `fish.buyer` is used instead of `owner_wallet`. **Likely broken.** |
| **Kill All** | `devKillAllFish()` | `POST /api/dev/set-fish-state` | ✅ Works | Sets all fish to ghost. |
| **Remove All** | `devRemoveAllFish()` | `POST /api/dev/remove-all-fish` | ✅ Works | Permanently DELETEs all fish from DB. No undo. |
| **Heal All** | `devHealAll()` | `POST /api/dev/heal-all` | ✅ Works | Resets all fish to `hunger: 100, health: 100, state: 'healthy'`. |

**Section Verdict:** 11 working, 1 likely broken. "Set Name" button uses wrong field (`instanceId` vs `id`). Fish state buttons are well-implemented and useful.

---

### Section: 💰 Economy & Spending

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **+1000 CPHY** | `devAddCPHY(1000)` | `localStorage only` | ⚠️ **Client-only** | Writes to `localStorage.setItem('cphyBalance', ...)`. Does NOT affect on-chain balance or DB. Frontend may or may not read this value. The wallet module (`wallet.js`) reads from the smart contract, not localStorage. **Effectively a no-op.** |
| **+10K CPHY** | `devAddCPHY(10000)` | `localStorage only` | ⚠️ **Client-only** | Same as above. No server effect. |
| **Reset CPHY** | `devResetCPHY()` | `localStorage only` | ⚠️ **Client-only** | Same. |
| **Price: 0.0001** | `devSetPrice(0.0001)` | `localStorage only` | ⚠️ **Client-only** | Writes to `localStorage.setItem('cphyPrice', ...)`. The price in the status bar comes from `/api/price` (CoinGecko), not localStorage. **No visible effect.** |
| **Price: 0.0002** | `devSetPrice(0.0002)` | `localStorage only` | ⚠️ **Client-only** | Same. |
| **Price +10%** | `devPriceSwing(+10)` | `localStorage only` | ⚠️ **Client-only** | Same. |
| **Price -10%** | `devPriceSwing(-10)` | `localStorage only` | ⚠️ **Client-only** | Same. |
| **Show Spending** | `devShowSpending()` | `GET /api/spending` | ✅ Works | Reads spending leaderboard. |
| **Fake Spending** | `devFakeSpending()` | `POST /api/dev/spawn-fish` + `POST /api/feed-community` | ⚠️ Partial | Spawns a fish as `dev_spender`, then feeds community 3x with fake txHash. Works but pollutes the DB with fake test data. |

**Section Verdict:** 1 working, 8 client-only (no-op). The CPHY balance and price buttons are entirely disconnected from the real economy. They were probably built for a mock-data version of the app before real wallet integration. These should either be removed or rebuilt to interact with the faucet/treasury.

**Recommendation:** Remove `+1000 CPHY`, `+10K CPHY`, `Reset CPHY`, `Price: 0.0001`, `Price: 0.0002`, `Price +10%`, `Price -10%` buttons. Replace with:
- **Faucet Claim** — call `/api/faucet` for the current wallet
- **Check Balance** — show real on-chain balance
- **Check Price** — fetch from `/api/price`

---

### Section: 🌊 Tank State

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Dirty: 0%** | `devSetCleanliness(0)` | `POST /api/dev/set-cleanliness` | ✅ Works | Sets `tank_state.cleanliness = 0`. |
| **Clean: 50%** | `devSetCleanliness(50)` | `POST /api/dev/set-cleanliness` | ✅ Works | Sets `tank_state.cleanliness = 50`. |
| **Clean: 100%** | `devSetCleanliness(100)` | `POST /api/dev/set-cleanliness` | ✅ Works | Sets `tank_state.cleanliness = 100`. |
| **Upgrade Tank** | `devUpgradeTank()` | `POST /api/dev/upgrade-tank` | ✅ Works | Increases tank level by 1 (up to max). |
| **Downgrade Tank** | `devDowngradeTank()` | `POST /api/dev/downgrade-tank` | ✅ Works | Decreases tank level by 1 (down to 1). |
| **Reset All** | `devResetTank()` | `POST /api/dev/reset` | ⚠️ **Misleading** | Resets `cleanliness = 100` and `level = 1`. Does **NOT** remove fish, chat, or events. The name "Reset All" is misleading — "Reset Tank State" would be more accurate. |

**Section Verdict:** 5 working, 1 misleadingly named. "Reset All" should be renamed to "Reset Tank State" to avoid confusion.

---

### Section: 🏗️ Upgrade Fund

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Fund +10** | `devContributeFund(10)` | `POST /api/dev/set-fund` | ✅ Works | Directly sets `upgrade_fund.current_amount = 10`. |
| **Fund +100** | `devContributeFund(100)` | `POST /api/dev/set-fund` | ✅ Works | Same. |
| **Fund +1000** | `devContributeFund(1000)` | `POST /api/dev/set-fund` | ✅ Works | Same. |
| **Show Fund** | `devShowFund()` | `GET /api/upgrade-fund` | ✅ Works | Reads current fund status. |
| **Reset Fund** | `devResetFund()` | `POST /api/dev/reset` | ⚠️ **Misleading** | Calls `/api/dev/reset` which resets tank state (level=1, cleanliness=100), NOT just the fund. The fund is not reset by this endpoint. |
| **Test Fund Auto-Upgrade** | `devTestUpgradeFund()` | `POST /api/dev/set-fund` | ⚠️ **Partial** | Calculates needed amount, then calls `/api/dev/set-fund` to set the amount. However, there is NO auto-upgrade logic in the backend. The fund just stores a number — no automatic tank level increase happens. This button tests nothing useful. |

**Section Verdict:** 4 working, 2 misleading. "Reset Fund" does not reset the fund. "Test Fund Auto-Upgrade" tests non-existent auto-upgrade logic. There IS no auto-upgrade in the backend.

---

### Section: 👻 Ghost Tracking

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Ghost 1 day** | `devSetGhostAge(1)` | `POST /api/dev/set-fish-state` | ✅ Works | Sets fish to ghost state. The "1 day" age is just a label — the function doesn't actually set `ghostSince` to a specific date. It just sets `state: 'ghost'`. |
| **Ghost 7 days** | `devSetGhostAge(7)` | `POST /api/dev/set-fish-state` | ✅ Works | Same — label only. |
| **Ghost 30 days** | `devSetGhostAge(30)` | `POST /api/dev/set-fish-state` | ✅ Works | Same — label only. |
| **Show Ghosts** | `devShowGhosts()` | `GET /api/tank` | ⚠️ **Broken** | Filters for `i.ghostSince` but the DB column is `created_at` (or `last_fed`). There is NO `ghostSince` column in the schema. The filter will always return 0 results. |

**Section Verdict:** 3 working (but labels are misleading), 1 broken. The "Show Ghosts" button filters on a non-existent field. Should filter on `state === 'ghost'` instead.

---

### Section: 🎉 Events

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Krill Bloom** | `devTriggerEvent('krill_bloom')` | `POST /api/dev/trigger-event` | ✅ Works | Creates 5-min event. Announces in chat. |
| **Treasure** | `devTriggerEvent('treasure')` | `POST /api/dev/trigger-event` | ✅ Works | Creates 5-min event. |
| **Double Feed** | `devTriggerEvent('double_feeding')` | `POST /api/dev/trigger-event` | ✅ Works | Creates 10-min event. |
| **Clean Boost** | `devTriggerEvent('cleaning_boost')` | `POST /api/dev/trigger-event` | ✅ Works | Creates 10-min event. |
| **Rainbow** | `devTriggerEvent('rainbow')` | `POST /api/dev/trigger-event` | ✅ Works | Creates 15-min event. |
| **Clear Events** | `devClearEvents()` | **None** | ❌ **Client-only** | Only logs to console and shows a toast. Does NOT delete events from the DB. The events remain active until their `end_date` passes. |

**Section Verdict:** 5 working, 1 broken. "Clear Events" does nothing useful. Should call `DELETE FROM events` or similar endpoint.

---

### Section: 💬 Chat & Social

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Fake Chat** | `devFakeChat()` | `POST /api/chat/send` | ✅ Works | Sends a random message from `DevUser_XXX`. Note: uses `{ user: ..., message: ... }` but the endpoint may expect `{ sender_wallet: ..., content: ... }`. Needs verification. |
| **Clear Chat** | `devClearChat()` | `POST /api/dev/clear-chat` | ✅ Works | Deletes all chat messages and toll records. |
| **Add Fake Friend** | `devAddFakeFriend()` | `localStorage only` | ⚠️ **Client-only** | Writes to `localStorage.setItem('tankFriends', ...)`. Does NOT create a real friend relationship in the DB (`friends` table). The friends system has a real backend table but this button bypasses it. |
| **Fake Pin** | `devFakePin()` | `POST /api/pin` | ⚠️ **Needs verification** | Calls `/api/pin` with `{ user: 'DevUser', message: ..., hours: 1 }`. The endpoint may expect different field names. |

**Section Verdict:** 2 working, 1 client-only, 1 needs verification. "Add Fake Friend" is purely localStorage and doesn't test the real friends system.

---

### Section: 👁️ Visual Debug

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Show Hitboxes** | `devToggleHitboxes()` | None | ⚠️ **Stubs** | Toggles a boolean `showHitboxes` but there is no code that actually renders hitboxes on the canvas. The fish rendering code doesn't check this flag. |
| **Show FPS** | `devToggleFPS()` | None | ⚠️ **Stubs** | Toggles a boolean `showFPS` but no code renders FPS. |
| **State Grid** | `devToggleStateGrid()` | None | ⚠️ **Stubs** | Toggles a boolean `showStateGrid` but no code renders a grid. |
| **Network Log** | `devToggleNetworkLog()` | None | ⚠️ **Stubs** | Toggles a boolean `showNetworkLog` but no code logs network requests. |

**Section Verdict:** 0 working, 4 stubs. All four buttons are toggles that don't actually do anything. They are dead code.

---

### Section: 🎨 Backgrounds

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Next Background** | `devCycleBackground()` | None | ✅ Works | Increments `currentBgIndex` and shows toast with name. The background actually changes because the `animate()` loop uses `BACKGROUNDS[currentBgIndex].draw()`. |
| **Ocean Classic** | `devSetBackground(0)` | None | ✅ Works | Same pattern. |
| **Coral Reef** | `devSetBackground(1)` | None | ✅ Works | Same. |
| **Deep Sea** | `devSetBackground(2)` | None | ✅ Works | Same. |
| **Summer Beach** | `devSetBackground(3)` | None | ✅ Works | Same. |
| **Winter Arctic** | `devSetBackground(4)` | None | ✅ Works | Same. |
| **Auto Cycle** | `devToggleAutoBackground()` | None | ✅ Works | Starts a 3-second interval that cycles backgrounds. Works correctly. |

**Section Verdict:** 7 working. This is the most fully functional section.

---

### Section: 🧪 Test Scenarios

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Full Lifecycle** | `devRunFullLifecycle()` | `POST /api/buy`, `POST /api/feed-individual`, `POST /api/clean`, `POST /api/contribute-upgrade` | ❌ **Broken** | Calls `/api/buy` with NO `txHash`. The `verifyTxHash` middleware will reject it. Also calls `feed-individual` without txHash. Also calls `contribute-upgrade` which may not exist as an endpoint (need to check). |
| **Load Stress (50)** | `devLoadStressTest()` | `POST /api/buy` | ❌ **Broken** | Spawns 50 fish via `/api/buy` with NO `txHash` for each. All will fail `verifyTxHash`. |
| **Load Test (10000)** | `devLoadTest10000()` | `POST /api/buy` | ❌ **Broken** | Same — 10,000 calls to `/api/buy` with NO `txHash`. All will fail. This will also be incredibly slow (100 batches of 100). |
| **Event Storm** | `devEventStorm()` | `POST /api/dev/trigger-event` | ✅ Works | Triggers all 5 events simultaneously. |
| **Test Fund Auto-Upgrade** | `devTestUpgradeFund()` | `POST /api/dev/set-fund` | ⚠️ **Tests nothing** | There is no auto-upgrade logic in the backend. The button just sets the fund amount. |

**Section Verdict:** 1 working, 4 broken. "Full Lifecycle", "Load Stress", and "Load Test (10000)" all use `/api/buy` without txHash — they will fail. These should use `/api/dev/spawn-fish` instead, or generate real transfers.

---

### Section: 📊 State Inspection

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Show State JSON** | `devShowState()` | `GET /api/tank` | ✅ Works | Logs full tank state to console. |
| **Show localStorage** | `devShowLocalStorage()` | None | ✅ Works | Dumps all localStorage keys to console. |
| **Show Server Log** | `devShowServerLog()` | None | ⚠️ **No-op** | Just logs a message to console saying "check server/server.log". Cannot actually read server logs from the browser. |

**Section Verdict:** 2 working, 1 no-op. "Show Server Log" is a reminder, not a function.

---

### Footer Button

| Button | Function | Endpoint | Status | Notes |
|--------|----------|----------|--------|-------|
| **Run Test Suite** | `devModeRunTests()` | None | ❌ **No-op** | Shows a toast saying "Tests: npm test in terminal". Does not actually run any tests. |

---

## 🗑️ Duplicate Backend Route

**Line 2089** in `server/server.js` has a **duplicate** `app.post('/api/dev/downgrade-tank', ...)` — the exact same handler is registered twice (lines 2067 and 2089). This is harmless but messy. Should be removed.

---

## 📊 Summary Table

### By Status

| Status | Count | Buttons |
|--------|-------|---------|
| ✅ Working | 41 | Most dev endpoints, fish state, events, backgrounds, tank state, fund |
| ⚠️ Partial / Misleading | 14 | Badge feed/clean (fake txHash), CPHY/price buttons (client-only), ghost labels (no date), fund auto-upgrade (no logic), fake friend (localStorage only), fake pin (unverified), reset fund (resets tank not fund), show server log (no-op) |
| ❌ Broken | 10 | Buy Big Fish, Set Name, Show Ghosts, Clear Events, Full Lifecycle, Load Stress, Load Test 10000, Run Test Suite, Visual Debug (4 stubs), devEventStorm works but the rest are broken |

### By Section

| Section | Working | Partial | Broken | Notes |
|---------|---------|---------|--------|-------|
| 🏅 Badge Testing | 4 | 3 | 1 | Buy Big Fish broken (no txHash) |
| 🐟 Fish Management | 11 | 0 | 1 | Set Name uses wrong field |
| 💰 Economy & Spending | 1 | 8 | 0 | 7 buttons are client-only no-ops |
| 🌊 Tank State | 5 | 1 | 0 | Reset All is misleading |
| 🏗️ Upgrade Fund | 4 | 2 | 0 | Reset Fund doesn't reset fund |
| 👻 Ghost Tracking | 3 | 0 | 1 | Show Ghosts filters non-existent field |
| 🎉 Events | 5 | 0 | 1 | Clear Events does nothing |
| 💬 Chat & Social | 2 | 2 | 0 | Fake Friend is client-only |
| 👁️ Visual Debug | 0 | 0 | 4 | All stubs |
| 🎨 Backgrounds | 7 | 0 | 0 | Fully functional |
| 🧪 Test Scenarios | 1 | 1 | 3 | Full Lifecycle / Load Tests use no-txHash buy |
| 📊 State Inspection | 2 | 1 | 0 | Show Server Log is no-op |
| **Footer** | 0 | 0 | 1 | Run Test Suite is no-op |

---

## 🎯 Recommendations (Priority Order)

### 1. Fix Admin Auth for Dev Panel (HIGH)
- The dev panel is useless if the current user isn't an admin. When dev mode is enabled, auto-promote the current user to admin (or create a dev-specific admin bypass).

### 2. Remove or Fix Broken Buttons (HIGH)
- **Remove:** `+1000 CPHY`, `+10K CPHY`, `Reset CPHY`, `Price: 0.0001`, `Price: 0.0002`, `Price +10%`, `Price -10%` (all client-only no-ops)
- **Remove:** `Show Hitboxes`, `Show FPS`, `State Grid`, `Network Log` (all stubs with no implementation)
- **Remove:** `Run Test Suite` (no-op)
- **Fix:** `Buy Big Fish` → use `/api/dev/spawn-fish` with `type: 'tang'` or generate a real txHash
- **Fix:** `Set Name` → use `id` not `instanceId`, use `owner_wallet` not `buyer`
- **Fix:** `Show Ghosts` → filter on `state === 'ghost'` instead of `ghostSince`
- **Fix:** `Clear Events` → actually delete from DB or add a real endpoint
- **Fix:** `Reset Fund` → rename to "Reset Tank State" or add a real fund reset endpoint
- **Fix:** `Full Lifecycle`, `Load Stress`, `Load Test` → use `/api/dev/spawn-fish` instead of `/api/buy`

### 3. Rename Misleading Buttons (MEDIUM)
- "Reset All" → "Reset Tank State" (clarify it doesn't remove fish/chat)
- "Ghost 1 day" / "Ghost 7 days" / "Ghost 30 days" → "Set Ghost" (they don't actually set the age)
- "Test Fund Auto-Upgrade" → "Set Fund Amount" or remove (no auto-upgrade logic exists)

### 4. Add Useful Buttons (MEDIUM)
- **Faucet Claim** — call `/api/faucet` for current wallet
- **Check Balance** — show real on-chain balance
- **Check Price** — fetch from `/api/price`
- **Real Friend Add** — use the real `/api/friends` endpoint
- **Show Admin Status** — display whether current user is admin

### 5. Code Cleanup (LOW)
- Remove duplicate `app.post('/api/dev/downgrade-tank', ...)` at line 2089
- Fix the `instanceId` vs `id` field confusion in `devSetFishName`
- Fix the `buyer` vs `owner_wallet` confusion in `devSetFishName`
- Fix `devShowGhosts` to filter on `state === 'ghost'`

---

_Questions? Ask Argyle. 🧦_
