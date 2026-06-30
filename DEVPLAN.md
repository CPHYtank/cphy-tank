# CPHY Tank Dev Plan

## Core Constraints
- One fish per wallet
- No personal tanks — community tank only
- Fish bowls are the personal view
- Ghost state = final starvation state, reversible
- Community feed distributed to hungriest first, tie-breaker by creation timestamp
- 1 food per day per fish (20 hunger lost/24h, 20 hunger gained per 1 food)
- All fish at 100 hunger = overflow pool, which auto-feeds when fish get hungry

---

## Phase 1: Core Life Systems — **COMPLETE** ✅

### 1.1 Hunger/Health State Tracking — ✅ Complete
- Hunger (0-100), decays 20 per 24 hours
- 5 states: healthy → sluggish → pale → skeleton → ghost
- Server-side tracking with auto-update on API calls

### 1.2 Feeding System — ✅ Complete
- Individual: "Feed My Fish" button, 1 CPHY = +20 hunger
- Community: 10/100/1000 CPHY options, distributed to hungriest first
- Overflow pool: Auto-feeds when fish get hungry

### 1.3 Tank Cleaning — ✅ Complete
- Dirtiness accumulates 100% per 24 hours
- Click-and-hold scrub to clean (1 hour = 100% clean)
- 80%+ dirtiness doubles hunger decay

---

## Phase 2: Chat & Social — **COMPLETE** ✅

### 2.1 Chat System — ✅ Complete
- Right side panel under tank frame
- POST/GET `/api/chat` endpoints
- Messages stored in `chat.json` (persisted)
- Auto-refresh every 10 seconds

### 2.2 Fish Bowl — ✅ Complete
- Bottom left, outside tank frame
- Shows your own fish with icon, name, hunger, value, state
- Updates automatically

### 2.3 User Profile Modal — ✅ Complete
- Click username in chat → profile modal
- Shows fish name, hunger, state, value, owner
- Add Friend / Remove Friend button
- DM button

### 2.4 DM/Friends — ✅ Complete
- Friend list stored in localStorage
- Friend list shown in fish bowl panel
- Simple DM chat interface (stored in localStorage)
- DM history persisted

---

## Phase 3: Market & Visual Indicators — **COMPLETE** ✅

### 3.1 Border Surround — ✅ Complete
- Tank border glows green when CPHY price up, red when down
- Intensity scales with percentage change
- Auto-refreshes every 30 seconds
- Mock CPHY price with realistic fluctuations

### 3.2 Random Events — ✅ Complete
- Krill bloom: Free food particles
- Treasure chest: Click for CPHY reward (10-50 CPHY)
- Double feeding: 2x hunger restore
- Cleaning boost: 2x scrubbing effectiveness
- Rainbow: Visual overlay
- Events announced in chat, auto-expire after duration
- 5% chance every 30 minutes to trigger event

---

## Phase 4: Customization & Monetization — **COMPLETE** ✅

### 4.1 Fish Customization — ✅ MVP Complete
- Fish naming: Mandatory on first purchase, displayed above fish
- Rename: Available for all fish (small CPHY fee)
- Name floats above fish in tank
- Name stored as `customName` on fish

### 4.2 Pin Messages — ✅ Complete
- POST `/api/pin` with user, message, hours (1, 4, 24)
- Cost: 10 CPHY per hour
- Pinned messages stored with expiration
- GET `/api/pins` returns active pins

### 4.3 Fish Naming — ✅ Complete
- Mandatory on first fish purchase (prompt appears)
- Name stored as `customName` on fish
- Displayed above fish in tank
- Rename button in profile modal
- POST `/api/rename` endpoint

---

## Phase 5: Leaderboards — **COMPLETE** ✅

- **Richest fish:** By value (top 10)
- **Oldest survivor:** By days alive (top 10)
- API: GET `/api/leaderboard`
- Frontend: Tabs for Richest vs Oldest
- Auto-refresh every 60 seconds

---

## All Features Implemented

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Hunger/health system | ✅ Complete |
| 1 | Individual feeding | ✅ Complete |
| 1 | Community feeding | ✅ Complete |
| 1 | Tank cleaning | ✅ Complete |
| 2 | Chat system | ✅ Complete |
| 2 | Fish bowl | ✅ Complete |
| 2 | User profile | ✅ Complete |
| 2 | DM/Friends | ✅ Complete |
| 3 | Market border | ✅ Complete |
| 3 | Random events | ✅ Complete |
| 4 | Fish naming | ✅ Complete |
| 4 | Pin messages | ✅ Complete |
| 4 | Rename fish | ✅ Complete |
| 5 | Leaderboards | ✅ Complete |

---

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/shop` | GET | Shop items (fish, food) |
| `/api/tank` | GET | Full tank state |
| `/api/tank-config` | GET | Tank levels config |
| `/api/buy` | POST | Purchase item |
| `/api/feed-individual` | POST | Feed your fish |
| `/api/feed-community` | POST | Community feed |
| `/api/clean` | POST | Clean tank |
| `/api/reset` | POST | Reset tank |
| `/api/upgrade` | POST | Upgrade tank |
| `/api/rename` | POST | Rename fish |
| `/api/chat` | GET | Get chat messages |
| `/api/chat/send` | POST | Send chat message |
| `/api/pin` | POST | Pin message |
| `/api/pins` | GET | Get pinned messages |
| `/api/market` | GET | CPHY price |
| `/api/events` | GET | Active events |
| `/api/claim-treasure` | POST | Claim treasure reward |
| `/api/leaderboard` | GET | Leaderboard data |

---

## Files

- `server/server.js` — Express server
- `server/tank-state.json` — Tank data
- `server/chat.json` — Chat messages
- `public/index.html` — Frontend
- `public/app.js` — Frontend logic
- `public/styles.css` — Styling
