# CPHY Tank v2.0 — Human QA Checklist

**Version:** 2.0  
**Date:** 2026-06-17  
**Purpose:** Manual testing for visual, interactive, and browser-specific features that cannot be fully automated.

**Prerequisites:**
- Server running on `http://localhost:3000`
- MetaMask or other Web3 wallet installed (with testnet CPHY tokens)
- Modern browser (Chrome, Firefox, Safari)
- Mobile device or browser devtools mobile emulation

---

## 1. Visual Rendering & Animations

### 1.1 Tank Canvas
**Objective:** Fish appear, move, and animate correctly.

**Steps:**
1. Open browser to `http://localhost:3000`
2. Wait for page to fully load (tank canvas appears)
3. Observe the fish in the tank

**Pass Criteria:**
- [ ] Fish are visible (colored shapes/sprites, not invisible)
- [ ] Fish move continuously (swimming animation, not static)
- [ ] Fish change direction naturally (no jerky teleportation)
- [ ] Bubble particles float upward
- [ ] Tank background is visible (not blank white/black)

**Fail Criteria:**
- Canvas is blank/white
- Fish appear but don't move
- Fish snap positions abruptly (no smooth animation)
- Console shows canvas rendering errors

### 1.2 Fish States (Visual)
**Objective:** Different hunger states show visually.

**Steps:**
1. Buy a fish (if not already owned)
2. Wait 24+ hours (or use admin to lower hunger in DB)
3. Refresh page

**Pass Criteria:**
- [ ] Healthy fish: bright, vibrant colors
- [ ] Sluggish fish (50-75 hunger): slightly dimmed
- [ ] Pale fish (25-50 hunger): noticeably faded
- [ ] Ghost fish (<25 hunger): translucent/gray

**Fail Criteria:**
- All fish look identical regardless of hunger
- No visual distinction between states

### 1.3 Event Visuals
**Objective:** Active events show visual effects.

**Steps:**
1. Trigger an event (or wait for random one)
2. Check event banner at top of page
3. Observe tank during event

**Pass Criteria:**
- [ ] Event banner appears with event name and description
- [ ] Visual effect overlays tank (e.g., rainbow colors, snow overlay)
- [ ] Event banner disappears after event expires

**Fail Criteria:**
- Event triggers but no visual indication
- Banner persists after event expires

---

## 2. Wallet Connection

### 2.1 MetaMask Connection
**Objective:** Wallet connects and authenticates user.

**Steps:**
1. Click "Connect Wallet" button (or equivalent)
2. MetaMask popup appears
3. Select account and confirm connection
4. Wait for page to update

**Pass Criteria:**
- [ ] MetaMask popup appears when clicking connect
- [ ] After connection, wallet address shown in UI (truncated, e.g., `0x1234...abcd`)
- [ ] Personal bowl shows "Your Fish" section with owned fish
- [ ] Chat input shows user is authenticated (can send messages)

**Fail Criteria:**
- MetaMask doesn't open
- Connection hangs indefinitely
- Wallet address not shown after connection
- Can send chat without wallet connected

### 2.2 Wallet Signature
**Objective:** Signature flow works for authentication.

**Steps:**
1. Clear browser cache/localStorage (fresh session)
2. Connect wallet
3. If prompted, sign message in MetaMask
4. Verify signature is accepted

**Pass Criteria:**
- [ ] Signature prompt appears on first connection
- [ ] After signing, user is authenticated
- [ ] No signature prompt on subsequent connections (session cached)

**Fail Criteria:**
- Signature rejected by server
- Infinite loop of signature prompts
- Session lost on page refresh

### 2.3 Disconnect Wallet
**Objective:** Wallet can be disconnected.

**Steps:**
1. With wallet connected, click disconnect
2. Refresh page

**Pass Criteria:**
- [ ] Wallet address removed from UI
- [ ] Personal bowl hidden or shows "Connect to see your fish"
- [ ] Chat shows "Connect wallet to chat" message

**Fail Criteria:**
- Wallet still appears connected after disconnect
- Can still interact as previous user

---

## 3. Chat Interaction

### 3.1 Send Message
**Objective:** Messages appear in chat feed.

**Steps:**
1. Connect wallet
2. Click chat input
3. Type "Hello tank!"
4. Press Enter or click Send

**Pass Criteria:**
- [ ] Message appears in chat immediately (<1 second)
- [ ] Username shown next to message
- [ ] Timestamp visible (e.g., "2m ago")
- [ ] Message persists after refresh

**Fail Criteria:**
- Message doesn't appear
- Delay >3 seconds
- Message lost on refresh

### 3.2 Chat Toll (Transaction)
**Objective:** Sending message costs 1 CPHY.

**Steps:**
1. Note wallet balance (if visible)
2. Send a message
3. Check MetaMask for transaction confirmation

**Pass Criteria:**
- [ ] MetaMask prompts for transaction approval
- [ ] After approval, message is sent
- [ ] CPHY balance decreased by ~1 (plus gas)

**Fail Criteria:**
- Message sent without transaction
- Transaction fails but message still appears
- No MetaMask prompt

### 3.3 Pin Message
**Objective:** Pinning a message costs CPHY and shows at top.

**Steps:**
1. Type a message
2. Click "Pin" button (or use /pin command)
3. Select duration (1h or 24h)
4. Confirm transaction

**Pass Criteria:**
- [ ] Pinned message appears at top of chat in highlighted box
- [ ] Pin shows duration and cost
- [ ] Pin disappears after duration expires
- [ ] Multiple pins can coexist

**Fail Criteria:**
- Pin doesn't appear visually distinct
- Pin never expires
- Can pin without paying

### 3.4 Reactions
**Objective:** Can add emoji reactions to messages.

**Steps:**
1. Hover over any chat message
2. Click emoji reaction button (if available)
3. Select an emoji (e.g., 👍)

**Pass Criteria:**
- [ ] Emoji appears below message
- [ ] Reaction counter increments
- [ ] Other users can see the reaction
- [ ] Can remove reaction by clicking again

**Fail Criteria:**
- Reaction doesn't appear
- Counter doesn't update
- Other users don't see reaction

### 3.5 Chat Commands
**Objective:** /commands work and show responses.

**Steps:**
1. In chat input, type `/price` and press Enter
2. Type `/help` and press Enter
3. Type `/feed` and press Enter
4. Type `/leaderboard` and press Enter

**Pass Criteria:**
- [ ] `/price` shows current CPHY price with change %
- [ ] `/help` shows list of available commands
- [ ] `/feed` shows your fish's hunger level
- [ ] `/leaderboard` shows leaderboard panel
- [ ] Invalid command shows "Unknown command" message

**Fail Criteria:**
- Command shows as regular text (no system response)
- System response is wrong or missing
- Command crashes chat

---

## 4. DM System

### 4.1 Start DM Conversation
**Objective:** Can start a direct message with another user.

**Steps:**
1. Click "Friends" tab in right panel
2. Click "+" or "New DM" button
3. Enter another user's wallet address
4. Click Start

**Pass Criteria:**
- [ ] DM conversation created
- [ ] DM panel opens with conversation
- [ ] Can send message in DM thread
- [ ] DM appears in conversation list

**Fail Criteria:**
- Cannot start DM with valid wallet
- DM message appears in public chat instead
- DM conversation not saved

### 4.2 DM Privacy
**Objective:** DMs are private and only visible to participants.

**Steps:**
1. User A sends DM to User B
2. Log in as User C (different wallet)
3. Check if User C can see the DM

**Pass Criteria:**
- [ ] User C cannot see A↔B conversation in their DM list
- [ ] User C cannot access DM messages via API
- [ ] DM messages don't appear in public chat

**Fail Criteria:**
- Other users can see private DMs
- DM messages leak to public chat
- API returns DM messages to unauthorized users

---

## 5. Friends System

### 5.1 Send Friend Request
**Objective:** Can send and receive friend requests.

**Steps:**
1. Click "Friends" tab
2. Click "+ Add Friend"
3. Enter wallet address of another user
4. Click Send

**Pass Criteria:**
- [ ] Friend request appears in recipient's pending list
- [ ] Sender sees "Pending" status
- [ ] Recipient gets notification (toast or badge)

**Fail Criteria:**
- Request doesn't appear for recipient
- Can send duplicate requests
- No notification to recipient

### 5.2 Accept/Reject Friend Request
**Objective:** Can accept or reject incoming requests.

**Steps:**
1. As recipient, click "Friends" tab
2. See pending request
3. Click "Accept" or "Reject"

**Accept Pass Criteria:**
- [ ] Friend appears in friends list
- [ ] Can start DM with accepted friend
- [ ] Sender sees "Accepted" status

**Reject Pass Criteria:**
- [ ] Request disappears from pending
- [ ] Sender sees "Rejected" or request removed
- [ ] Cannot start DM with rejected user

**Fail Criteria:**
- Accept doesn't add to friends list
- Reject doesn't remove request
- Can still DM after rejection

---

## 6. Tipping Economy

### 6.1 Send Tip via UI
**Objective:** Can tip another user through the interface.

**Steps:**
1. Click on another user's username in chat
2. Click "Tip" button in profile modal
3. Enter amount (e.g., 50 CPHY)
4. Confirm transaction in MetaMask

**Pass Criteria:**
- [ ] MetaMask prompts for transfer
- [ ] After confirmation, tip is recorded
- [ ] Public announcement appears in chat: "💸 UserA tipped UserB 50 CPHY!"
- [ ] Recipient's balance increased

**Fail Criteria:**
- Tip button missing or broken
- Transaction fails but still shows success
- No public announcement
- Balance not updated

### 6.2 Tip via Chat Command
**Objective:** /tip command works.

**Steps:**
1. In chat, type `/tip @wallet_address 100`
2. Press Enter

**Pass Criteria:**
- [ ] System shows tip instructions or initiates tip
- [ ] If enough balance, MetaMask opens for transfer
- [ ] Tip appears in public chat after confirmation

**Fail Criteria:**
- Command shows as regular text
- No MetaMask prompt
- Tip amount parsing fails

---

## 7. Admin Dashboard

### 7.1 Admin Panel Access
**Objective:** Admin panel only accessible by admins.

**Steps:**
1. Log in as regular user
2. Check if "⚙️ Admin" tab is visible in chat panel
3. Log in as admin user
4. Check if admin tab is visible

**Pass Criteria:**
- [ ] Regular user: No admin tab visible
- [ ] Admin user: Admin tab visible
- [ ] Clicking admin tab shows dashboard
- [ ] Non-admin accessing admin API gets 403

**Fail Criteria:**
- Regular user sees admin tab
- Admin tab visible but content accessible to all
- Admin API accepts any wallet

### 7.2 Admin Stats
**Objective:** Admin stats display correctly.

**Steps:**
1. Log in as admin
2. Click "⚙️ Admin" tab
3. View stats cards

**Pass Criteria:**
- [ ] User count shows correct number
- [ ] Message count shows correct number
- [ ] Fish count shows correct number
- [ ] CPHY locked shows correct amount
- [ ] Stats update when data changes

**Fail Criteria:**
- Stats show incorrect numbers
- Stats don't update
- Stats cards missing or broken layout

### 7.3 Ban User
**Objective:** Admin can ban users.

**Steps:**
1. As admin, go to admin tab
2. Enter wallet address of user to ban
3. Enter reason "Testing ban"
4. Click "Ban User"
5. Verify banned user cannot send messages

**Pass Criteria:**
- [ ] Ban confirmation appears
- [ ] Banned user's chat messages show error or are blocked
- [ ] Banned user count in stats increases
- [ ] Banned user can be unbanned

**Fail Criteria:**
- Ban button doesn't work
- Banned user can still chat
- No confirmation feedback
- Cannot unban user

---

## 8. Search

### 8.1 Message Search
**Objective:** Can search through chat history.

**Steps:**
1. Click "🔍 Search" tab in chat panel
2. Type a keyword from previous messages (e.g., "Hello")
3. Press Enter or click Search button

**Pass Criteria:**
- [ ] Search results appear below input
- [ ] Results show message content, sender, and time
- [ ] Results are clickable (scroll to message in chat)
- [ ] No results shows "No messages found"

**Fail Criteria:**
- Search returns no results when messages exist
- Results not clickable
- Search crashes or hangs
- Wrong messages in results

---

## 9. Mobile Responsiveness

### 9.1 Mobile Layout
**Objective:** Site is usable on mobile devices.

**Steps:**
1. Open site on mobile device (or use Chrome DevTools mobile emulation: iPhone 12 Pro)
2. Check all panels (left sidebar, center, right sidebar)
3. Try to interact with chat, shop, fish

**Pass Criteria:**
- [ ] No horizontal scrolling required
- [ ] Text is readable (not too small)
- [ ] Buttons are tappable (min 44px touch target)
- [ ] Chat panel is accessible (may be collapsed by default)
- [ ] Tank canvas scales to fit screen
- [ ] Sidebars become bottom tabs or hamburger menu

**Fail Criteria:**
- Horizontal scroll bars appear
- Text too small to read
- Buttons too small to tap accurately
- Layout breaks (overlapping elements)
- Cannot access chat on mobile

### 9.2 Mobile Wallet Connection
**Objective:** Wallet connection works on mobile.

**Steps:**
1. On mobile, open site in browser
2. Click "Connect Wallet"
3. Choose MetaMask mobile or WalletConnect
4. Complete connection

**Pass Criteria:**
- [ ] Mobile wallet app opens or QR code appears
- [ ] Connection completes successfully
- [ ] Can send messages and transactions on mobile

**Fail Criteria:**
- Wallet doesn't open on mobile
- Connection fails on mobile networks
- Cannot sign transactions on mobile

---

## 10. Cross-Browser Testing

### 10.1 Chrome (Desktop)
**Objective:** All features work in Chrome.

**Steps:**
1. Open site in Chrome
2. Run through sections 1-9 above

**Pass Criteria:**
- [ ] All features functional
- [ ] No console errors (except expected warnings)
- [ ] Smooth animations

### 10.2 Safari (Desktop)
**Objective:** All features work in Safari.

**Steps:**
1. Open site in Safari
2. Run through sections 1-9 above

**Pass Criteria:**
- [ ] All features functional
- [ ] No Safari-specific CSS issues
- [ ] WebSocket connections stable

**Safari-Specific Checks:**
- [ ] Canvas 2D rendering works
- [ ] WebSocket fallback to polling works if needed
- [ ] CSS variables (custom properties) render correctly

### 10.3 Firefox (Desktop)
**Objective:** All features work in Firefox.

**Steps:**
1. Open site in Firefox
2. Run through sections 1-9 above

**Pass Criteria:**
- [ ] All features functional
- [ ] No Firefox-specific JS errors
- [ ] Extensions don't interfere with Web3 connection

---

## 11. Error Handling & Edge Cases

### 11.1 Network Offline
**Objective:** Graceful handling when network disconnects.

**Steps:**
1. Open site and connect wallet
2. Disable network (turn off WiFi or enable "Offline" in DevTools)
3. Try to send a message
4. Re-enable network

**Pass Criteria:**
- [ ] Shows "Offline" or "Reconnecting..." indicator
- [ ] Queued messages send when back online
- [ ] No infinite loading spinners
- [ ] WebSocket reconnects automatically

**Fail Criteria:**
- Page crashes when offline
- Messages lost forever
- No reconnection attempt
- Must refresh page to reconnect

### 11.2 Wallet Rejected Transaction
**Objective:** Handle rejected transactions gracefully.

**Steps:**
1. Try to send a message (triggers toll)
2. In MetaMask, click "Reject" instead of "Confirm"
3. Observe UI behavior

**Pass Criteria:**
- [ ] Message not sent (not in chat)
- [ ] User sees error: "Transaction rejected"
- [ ] Can retry without refreshing page
- [ ] No toll charged for rejected tx

**Fail Criteria:**
- Message appears even though tx rejected
- No error shown to user
- Toll charged for rejected tx
- Page crashes on rejection

### 11.3 Insufficient Balance
**Objective:** Handle low/no CPHY balance.

**Steps:**
1. Create wallet with 0 CPHY
2. Try to send a message
3. Try to buy a fish
4. Try to pin a message

**Pass Criteria:**
- [ ] Clear error: "Insufficient CPHY balance"
- [ ] Message not sent
- [ ] Purchase blocked
- [ ] Suggests getting CPHY from faucet (if available)

**Fail Criteria:**
- Transaction attempted with 0 balance (wastes gas)
- Unclear error message
- UI hangs waiting for impossible transaction

### 11.4 Banned User Behavior
**Objective:** Banned users are properly restricted.

**Steps:**
1. As admin, ban a test wallet
2. Log in as banned wallet
3. Try to send a message
4. Try to buy a fish
5. Try to send a DM

**Pass Criteria:**
- [ ] Banned user sees "You are banned" message
- [ ] Cannot send chat messages
- [ ] Cannot buy fish
- [ ] Cannot send DMs
- [ ] Can still view read-only content

**Fail Criteria:**
- Banned user can still chat
- No indication of ban status
- Banned user can perform state-changing actions

---

## 12. Performance & Load

### 12.1 Page Load Time
**Objective:** Initial page load is fast.

**Steps:**
1. Clear browser cache
2. Open `http://localhost:3000`
3. Time from navigation to fully interactive

**Pass Criteria:**
- [ ] First paint < 1 second
- [ ] Fully interactive < 3 seconds
- [ ] Tank renders within 3 seconds
- [ ] Chat loads within 2 seconds

**Fail Criteria:**
- Blank page >3 seconds
- Tank takes >5 seconds to appear
- Chat not usable for >5 seconds

### 12.2 Chat with Many Messages
**Objective:** Chat performs well with 100+ messages.

**Steps:**
1. Send 50+ messages in chat
2. Scroll through chat history
3. Send a new message

**Pass Criteria:**
- [ ] Scroll is smooth (no jank)
- [ ] New message appears instantly
- [ ] No browser freeze
- [ ] Memory usage stable

**Fail Criteria:**
- Browser freezes with many messages
- Scroll is laggy
- Memory usage grows unbounded
- Page crashes after 100 messages

### 12.3 WebSocket Reconnection
**Objective:** Reconnects seamlessly after network interruption.

**Steps:**
1. Connect wallet and observe WebSocket connection (DevTools → Network → WS)
2. Disconnect network for 5 seconds
3. Reconnect network
4. Wait for reconnection

**Pass Criteria:**
- [ ] WebSocket reconnects within 10 seconds
- [ ] Chat messages received after reconnect
- [ ] No manual refresh needed
- [ ] Reconnection count in console (e.g., "Reconnected (attempt 2/5)")

**Fail Criteria:**
- WebSocket never reconnects
- Must refresh page to reconnect
- Messages lost during disconnect
- Duplicate messages after reconnect

---

## Summary Checklist

| Category | Tests | Pass | Fail | Notes |
|----------|-------|------|------|-------|
| Visual Rendering | 3 | | | |
| Wallet Connection | 3 | | | |
| Chat Interaction | 5 | | | |
| DM System | 2 | | | |
| Friends System | 2 | | | |
| Tipping Economy | 2 | | | |
| Admin Dashboard | 3 | | | |
| Search | 1 | | | |
| Mobile Responsiveness | 2 | | | |
| Cross-Browser | 3 | | | |
| Error Handling | 4 | | | |
| Performance | 3 | | | |
| **Total** | **33** | | | |

---

## Sign-off

**Tester:** _____________________  **Date:** _____________________

**Overall Result:** ☐ PASS  ☐ FAIL (with notes below)

**Critical Issues Found:**

```
(List any blockers that prevent release)
```

**Minor Issues Found:**

```
(List any non-blocking issues for future fixes)
```

**Approved for Release:** ☐ YES  ☐ NO — needs fixes first

---

*This checklist should be completed before any production deployment. All critical tests must pass. Minor issues can be documented for post-launch fixes.*
