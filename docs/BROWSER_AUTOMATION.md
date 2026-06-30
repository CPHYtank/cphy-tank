# CPHY Tank — Browser Automation Guide

## Overview

The CPHY Tank UI is fully instrumented for browser automation with `data-testid` attributes on all interactive elements. This guide covers accessing the tank via automated browsers and common automation patterns.

## Access Methods

### Local Development
```
http://localhost:3000
```

### External Access (for remote automation)
Use `localtunnel` or `ngrok`:
```bash
npx localtunnel --port 3000
# Or
ngrok http 3000
```

## data-testid Reference

### Navigation & Status
| Element | data-testid |
|---------|-------------|
| Status bar | `status-bar` |
| HODL count | `hodl-count` |
| TVL value | `tvl-value` |
| Cleanliness | `cleanliness-value` |
| Food bowl | `food-bowl-value` |
| Tank level | `tank-level-value` |
| CPHY price | `cphy-price` |

### Chat
| Element | data-testid |
|---------|-------------|
| Chat tab | `tab-chat` |
| Friends tab | `tab-friends` |
| DMs tab | `tab-dms` |
| Search tab | `tab-search` |
| Chat input | `chat-input` |
| Send button | `chat-send-btn` |
| Add friend | `add-friend-btn` |
| New DM | `dm-new-btn` |
| Message react | `msg-react-btn` |
| Message pin | `msg-pin-btn` |
| DM conversation | `dm-conversation` |

### Fish Store
| Element | data-testid |
|---------|-------------|
| Buy minnow | `buy-fish-minnow` |
| Buy guppy | `buy-fish-guppy` |
| Buy clownfish | `buy-fish-clownfish` |
| Buy barb | `buy-fish-barb` |
| Buy goldfish | `buy-fish-goldfish` |
| Buy tang | `buy-fish-tang` |

### Feed & Upgrade
| Element | data-testid |
|---------|-------------|
| Feed 1 | `feed-1` |
| Feed 10 | `feed-10` |
| Feed 100 | `feed-100` |
| Feed 1K | `feed-1k` |
| Fund +10 | `upgrade-10` |
| Fund +100 | `upgrade-100` |
| Fund +1K | `upgrade-1k` |

### Friends
| Element | data-testid |
|---------|-------------|
| Friend DM | `friend-dm-btn` |
| Remove friend | `friend-remove-btn` |
| Accept request | `friend-accept-btn` |
| Reject request | `friend-reject-btn` |

### Dev Panel (Shift+D to open)
| Element | data-testid |
|---------|-------------|
| Close panel | `dev-panel-close` |
| Run tests | `dev-run-tests` |
| Buy fish | `dev-buy-fish` |
| Feed individual | `dev-feed-individual` |
| Feed community | `dev-feed-community` |
| Clean tank | `dev-clean-tank` |
| Send chat | `dev-send-chat` |
| Show badges | `dev-show-badges` |
| Spawn fish | `dev-spawn-fish` |
| Set healthy | `dev-set-healthy` |
| Set sluggish | `dev-set-sluggish` |
| Set pale | `dev-set-pale` |
| Set ghost | `dev-set-ghost` |
| Hunger 100 | `dev-set-hunger-100` |
| Hunger 50 | `dev-set-hunger-50` |
| Hunger 0 | `dev-set-hunger-0` |
| Kill all | `dev-kill-all` |
| Remove all | `dev-remove-all` |
| Heal all | `dev-heal-all` |
| Add CPHY +1K | `dev-add-cphy-1k` |
| Add CPHY +10K | `dev-add-cphy-10k` |
| Set dirty | `dev-set-dirty` |
| Set clean 50% | `dev-set-clean-50` |
| Set clean 100% | `dev-set-clean-100` |
| Upgrade tank | `dev-upgrade-tank` |
| Downgrade tank | `dev-downgrade-tank` |
| Reset tank | `dev-reset-tank` |
| Fund +10 | `dev-fund-10` |
| Fund +100 | `dev-fund-100` |
| Fund +1K | `dev-fund-1k` |
| Event: Krill | `dev-event-krill` |
| Event: Rainbow | `dev-event-rainbow` |
| Event: Double | `dev-event-double` |
| Event: Clean | `dev-event-clean` |
| Event: Treasure | `dev-event-treasure` |
| Full lifecycle | `dev-lifecycle` |
| Show state | `dev-show-state` |

## Playwright Example

```javascript
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  await page.goto('http://localhost:3000');
  
  // Open dev panel
  await page.keyboard.press('Shift+D');
  
  // Buy a fish
  await page.click('[data-testid="dev-buy-fish"]');
  
  // Feed it
  await page.click('[data-testid="dev-feed-individual"]');
  
  // Send chat
  await page.fill('[data-testid="chat-input"]', 'Hello from automation!');
  await page.click('[data-testid="chat-send-btn"]');
  
  // Check tank level
  const level = await page.textContent('[data-testid="tank-level-value"]');
  console.log('Tank level:', level);
  
  await browser.close();
})();
```

## OpenClaw Browser Tool Example

```bash
# Start server and tunnel
npx localtunnel --port 3000

# Take screenshot
browser snapshot url=https://your-tunnel-url.loca.lt

# Click element
browser act request='{"kind":"click","selector":"[data-testid=dev-buy-fish]"}'

# Type in chat
browser act request='{"kind":"type","selector":"[data-testid=chat-input]","text":"Hello"}'
```

## Common Pitfalls

1. **Caching**: The server disables cache headers, but browsers may still cache. Use `?nocache=1` or hard-refresh.

2. **Wallet Connection**: Automated tests don't need a wallet. Use the dev panel or `/test.html` for wallet-free testing.

3. **Shift+D Timing**: The dev panel may take a moment to initialize. Wait for page load before sending keyboard shortcuts.

4. **Dynamic Content**: Fish buttons, chat messages, and friend lists are rendered dynamically. Use `waitForSelector` or polling.

5. **Localtunnel Timeouts**: localtunnel.me can be unreliable. For stable automation, use ngrok or host the server publicly.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Shift+D` | Toggle dev panel |
| `Ctrl+Shift+A` | Toggle Argyle Mode (planned) |
| `Ctrl+Shift+T` | Run full test suite (planned) |
| `Ctrl+Shift+R` | Reset tank state (planned) |

## Test Page

Visit `/test.html` for a standalone test harness with all API endpoints exposed as buttons. No wallet or browser extension required.

## Troubleshooting

**Element not found**: Check if content is dynamically loaded. Use `browser snapshot` to see current state.

**Dev panel won't open**: Ensure `dev-mode.js` is loaded (check Network tab). The shortcut listener attaches on page load.

**Localhost blocked**: OpenClaw browser automation may block localhost. Use a tunnel service.

**Rate limited**: If hitting 429 errors, add delays between actions. Default limit is 500 req/min.
