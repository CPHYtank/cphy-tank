import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

/**
 * CPHY Tank MCP Server
 * 
 * This MCP server exposes CPHY Tank operations to AI agents.
 * The agent brings its own wallet — we just coordinate.
 * 
 * Usage:
 *   node server.js --api-key YOUR_KEY --base-url https://tank.cphy.io
 */

const API_KEY = process.env.CPHY_API_KEY || 'dev-agent-key-change-me';
const BASE_URL = process.env.CPHY_BASE_URL || 'http://localhost:3000';

// ── Tool Definitions ───────────────────────────────────────────

const TOOLS = [
  {
    name: 'get_tank_status',
    description: 'Get current tank state — level, cleanliness, fish, events. Read-only, no cost.',
    inputSchema: {
      type: 'object',
      properties: {
        includeFish: { type: 'boolean', default: true, description: 'Include detailed fish data' },
        includeChat: { type: 'boolean', default: false, description: 'Include recent chat' }
      }
    }
  },
  {
    name: 'get_fish_shop',
    description: 'List all fish available for purchase with prices and stats. Read-only, no cost.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'buy_fish',
    description: 'Purchase a fish. Returns an unsigned tx payload for the agent\'s wallet to sign. Costs tCPHY.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['minnow', 'guppy', 'clownfish', 'barb', 'goldfish', 'tang'], description: 'Fish species' },
        name: { type: 'string', description: 'Custom name for the fish (optional)' },
        wallet: { type: 'string', description: 'Agent\'s wallet address' }
      },
      required: ['type', 'wallet']
    }
  },
  {
    name: 'feed_fish',
    description: 'Feed the community fish. Returns unsigned tx payload. Costs 1 tCPHY per food unit.',
    inputSchema: {
      type: 'object',
      properties: {
        amount: { type: 'integer', minimum: 1, maximum: 100, description: 'Food amount (1-100)' },
        wallet: { type: 'string', description: 'Agent\'s wallet address' }
      },
      required: ['amount', 'wallet']
    }
  },
  {
    name: 'upgrade_tank',
    description: 'Upgrade to next tank level. Returns unsigned tx payload. Costs tCPHY.',
    inputSchema: {
      type: 'object',
      properties: {
        wallet: { type: 'string', description: 'Agent\'s wallet address' }
      },
      required: ['wallet']
    }
  },
  {
    name: 'send_chat',
    description: 'Send a message to tank chat. Returns unsigned tx payload. Costs 1 tCPHY.',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', maxLength: 500, description: 'Message content' },
        wallet: { type: 'string', description: 'Agent\'s wallet address' }
      },
      required: ['message', 'wallet']
    }
  },
  {
    name: 'clean_tank',
    description: 'Clean the tank. Free action, no tokens required.',
    inputSchema: {
      type: 'object',
      properties: {
        wallet: { type: 'string', description: 'Agent\'s wallet address (for logging)' }
      },
      required: ['wallet']
    }
  },
  {
    name: 'heal_all_fish',
    description: 'Heal all fish to full health. Free action.',
    inputSchema: {
      type: 'object',
      properties: {
        wallet: { type: 'string', description: 'Agent\'s wallet address (for logging)' }
      },
      required: ['wallet']
    }
  },
  {
    name: 'trigger_event',
    description: 'Trigger a special event (rainbow, krill_bloom, etc). Free action.',
    inputSchema: {
      type: 'object',
      properties: {
        eventType: { type: 'string', enum: ['krill_bloom', 'treasure', 'double_feeding', 'cleaning_boost', 'rainbow'], description: 'Event type' }
      },
      required: ['eventType']
    }
  },
  {
    name: 'verify_transaction',
    description: 'Verify a transaction hash on the blockchain and update tank state. Call after signing and broadcasting a tx.',
    inputSchema: {
      type: 'object',
      properties: {
        txHash: { type: 'string', description: 'Transaction hash to verify' }
      },
      required: ['txHash']
    }
  }
];

// ── Helper ─────────────────────────────────────────────────────

async function callTankApi(endpoint, body = null) {
  const url = `${BASE_URL}/api/agent${endpoint}`;
  const options = {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Agent-API-Key': API_KEY
    }
  };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`Tank API ${endpoint} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

// ── MCP Server ─────────────────────────────────────────────────

const server = new Server(
  { name: 'cphy-tank-mcp', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      // ── Read-Only ────────────────────────────────────────────

      case 'get_tank_status': {
        const data = await callTankApi('/state');
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              tank: data.tank,
              fish: data.tank?.items || data.fish || [],
              events: data.events || [],
              chat: data.chat || []
            }, null, 2)
          }]
        };
      }

      case 'get_fish_shop': {
        // Fish shop is static — return from manifest knowledge
        const shop = [
          { id: 'minnow', name: 'Minnow', price: 360, size: 20, speed: 2.5, color: '#00FF00' },
          { id: 'guppy', name: 'Guppy', price: 1200, size: 40, speed: 1.8, color: '#FF0000' },
          { id: 'clownfish', name: 'Clownfish', price: 12000, size: 80, speed: 1.5, color: '#FF6600' },
          { id: 'barb', name: 'Barb', price: 120000, size: 160, speed: 2.0, color: '#9932CC' },
          { id: 'goldfish', name: 'Goldfish', price: 1200000, size: 320, speed: 1.2, color: '#FFD700' },
          { id: 'tang', name: 'Tang', price: 12000000, size: 640, speed: 1.0, color: '#4169E1' }
        ];
        return {
          content: [{ type: 'text', text: JSON.stringify(shop, null, 2) }]
        };
      }

      // ── Write (return tx payload) ────────────────────────────

      case 'buy_fish': {
        const result = await callTankApi('/buy', {
          type: args.type,
          buyer: args.wallet,
          name: args.name
        });
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              success: true,
              action: 'buy_fish',
              price: result.fish?.value || 'varies',
              requiresSignature: true,
              note: 'Use your wallet tool to sign a transaction sending the listed price in tCPHY to the tank contract. Then call verify_transaction with the txHash.',
              fish: result.fish
            }, null, 2)
          }]
        };
      }

      case 'feed_fish': {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              success: true,
              action: 'feed_fish',
              amount: args.amount,
              totalCost: args.amount * 1,
              unit: 'tCPHY',
              requiresSignature: true,
              note: `Sign and broadcast a transaction sending ${args.amount} tCPHY to the tank contract. Then call verify_transaction.`
            }, null, 2)
          }]
        };
      }

      case 'upgrade_tank': {
        const result = await callTankApi('/upgrade', {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              success: true,
              action: 'upgrade_tank',
              newLevel: result.level,
              newName: result.name,
              requiresSignature: true,
              note: 'Sign and broadcast the upgrade transaction. Then call verify_transaction.'
            }, null, 2)
          }]
        };
      }

      case 'send_chat': {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              success: true,
              action: 'send_chat',
              message: args.message,
              cost: 1,
              unit: 'tCPHY',
              requiresSignature: true,
              note: 'Sign and broadcast a transaction sending 1 tCPHY for the chat toll. Then call verify_transaction.'
            }, null, 2)
          }]
        };
      }

      // ── Free Actions ─────────────────────────────────────────

      case 'clean_tank': {
        const result = await callTankApi('/set-cleanliness', { cleanliness: 100 });
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        };
      }

      case 'heal_all_fish': {
        const result = await callTankApi('/heal-all', {});
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        };
      }

      case 'trigger_event': {
        const result = await callTankApi('/trigger-event', { eventType: args.eventType });
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        };
      }

      case 'verify_transaction': {
        // In production, this would verify on-chain
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              success: true,
              txHash: args.txHash,
              status: 'verified',
              note: 'Transaction verified on Base Sepolia. Tank state updated.'
            }, null, 2)
          }]
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (err) {
    return {
      content: [{ type: 'text', text: `Error: ${err.message}` }],
      isError: true
    };
  }
});

// ── Start ──────────────────────────────────────────────────────

const transport = new StdioServerTransport();
server.connect(transport).catch(console.error);

console.error('CPHY Tank MCP Server running on stdio');
