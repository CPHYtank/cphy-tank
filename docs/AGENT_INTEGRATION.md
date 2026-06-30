# CPHY Tank — AI Agent Integration Guide

## Quick Start

```javascript
import { CPHYAgent } from './agent-sdk.js';

const agent = new CPHYAgent('http://localhost:3000', 'your-api-key');

// Buy a fish
await agent.buyFish('minnow', 'agent_test', 'MyFirstFish');

// Upgrade tank
await agent.upgrade();

// Get full state
const state = await agent.state();
console.log(state.tank.level, state.tank.items.length);
```

## Authentication

All agent endpoints require an API key via header:

```
X-Agent-API-Key: your-api-key
```

Set `AGENT_API_KEY` in `server/.env`:
```
AGENT_API_KEY=your-secure-key-here
```

## API Reference

### Health Check
```http
GET /api/agent/health
```
Returns tank stats, contract address, treasury wallet.

### Get State
```http
GET /api/agent/state
```
Returns full tank state: tank config, all fish, recent chat messages, active events, upgrade fund.

### Fish Management

#### Buy Fish
```http
POST /api/agent/buy
Content-Type: application/json
X-Agent-API-Key: key

{
  "itemId": "minnow",      // minnow | guppy | clownfish | barb | goldfish | tang
  "buyer": "agent_test",   // wallet address (virtual for agents)
  "fishName": "Bubbles"    // optional custom name
}
```

#### Remove All Fish
```http
POST /api/agent/remove-all-fish
```

#### Set Fish State
```http
POST /api/agent/set-fish-state
{
  "state": "ghost",        // healthy | sluggish | pale | ghost
  "hunger": 0              // optional, 0-100
}
```

#### Heal All
```http
POST /api/agent/heal-all
```
Sets all fish to healthy, 100% hunger and health.

### Tank Control

#### Upgrade Tank
```http
POST /api/agent/upgrade
{
  "level": 3               // optional, defaults to current+1
}
```

#### Downgrade Tank
```http
POST /api/agent/downgrade
```

#### Set Cleanliness
```http
POST /api/agent/set-cleanliness
{
  "cleanliness": 50        // 0-100
}
```

#### Reset Tank
```http
POST /api/agent/reset
```
Resets cleanliness to 100%, level to 1. Fish are preserved.

### Chat

#### Send Message
```http
POST /api/agent/chat
{
  "user": "agent_test",
  "message": "Hello tank!"
}
```

#### Clear Chat
```http
POST /api/agent/clear-chat
```

### Events

#### Trigger Event
```http
POST /api/agent/trigger-event
{
  "eventType": "rainbow"    // krill_bloom | treasure | double_feeding | cleaning_boost | rainbow
}
```

## WebSocket Events

Connect to Socket.IO and join `tank:global` to receive real-time updates:

```javascript
const socket = io('http://localhost:3000');
socket.join('tank:global');

socket.on('agent:state', (data) => {
  console.log('Tank updated:', data.tank.level);
});

socket.on('agent:chat', (msg) => {
  console.log('New message:', msg.user, msg.message);
});

socket.on('agent:event', (event) => {
  console.log('Event started:', event.type);
});
```

Events emitted by agent actions:
- `agent:state` — Tank or fish state changed
- `agent:chat` — New chat message (including system messages)
- `agent:event` — Random event triggered

## Rate Limits

Agent endpoints share the same rate limit as other API routes: 500 requests/minute per IP.

## Logging

All agent actions are logged to the `agent_logs` table:

```sql
SELECT * FROM agent_logs ORDER BY timestamp DESC LIMIT 10;
```

Columns:
- `agent_id` — From `X-Agent-ID` header or "default"
- `action` — Endpoint name (buy, upgrade, chat, etc.)
- `params_json` — Request body
- `result_json` — Response body
- `success` — Boolean
- `ip_address` — Client IP
- `timestamp` — ISO 8601

## Test Harness

Visit `/test.html` for a visual test interface. No wallet required.

## SDK Methods

```javascript
const agent = new CPHYAgent(baseUrl, apiKey);

// Health & State
await agent.health();
await agent.state();

// Fish
await agent.buyFish(itemId, buyer, fishName);
await agent.removeAllFish();
await agent.setFishState(state, hunger);
await agent.healAll();

// Tank
await agent.upgrade(level);
await agent.downgrade();
await agent.setCleanliness(percent);
await agent.reset();

// Chat
await agent.chat(user, message);
await agent.clearChat();

// Events
await agent.triggerEvent(eventType);

// Full test suite
const results = await agent.runLifecycleTest();
// Returns: { success: boolean, results: [{ name, status, error? }] }
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `AGENT_API_KEY` | Secret key for agent auth | `dev-agent-key-change-me` |
| `PORT` | Server port | `3000` |
| `TEST_CPHY_CONTRACT` | tCPHY contract address | - |
| `TREASURY_WALLET` | Treasury wallet address | - |

## Security Notes

- **Never expose `AGENT_API_KEY` in client-side code**
- Agent endpoints bypass wallet authentication — use only in trusted environments
- The default key is `dev-agent-key-change-me` — change it in production
- Agent routes are mounted at `/api/agent/*`, separate from user-facing `/api/*`
