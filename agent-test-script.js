const { CPHYAgent } = require('./public/agent-sdk');
const wallets = require('./test-wallets.json');

// Agent API config
const AGENT_API_KEY = process.env.AGENT_API_KEY || 'dev-agent-key-change-me';
const BASE_URL = 'http://localhost:3000';

const agent = new CPHYAgent(BASE_URL, AGENT_API_KEY);

async function fundWallet(wallet) {
  try {
    // Call the public faucet endpoint for ETH + CPHY
    const res = await fetch(`${BASE_URL}/api/faucet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: wallet.address })
    });
    const data = await res.json();
    console.log(`✅ Funded wallet ${wallet.index}:`, data.success ? 'Success' : data.error);
    return data;
  } catch (err) {
    console.error(`❌ Failed to fund wallet ${wallet.index}:`, err.message);
    return { error: err.message };
  }
}

async function buyFish(wallet, fishType, fishName) {
  try {
    const result = await agent.buyFish(fishType, wallet.address, fishName);
    console.log(`✅ Wallet ${wallet.index} bought ${fishType}:`, result.fish?.name);
    return result;
  } catch (err) {
    console.error(`❌ Wallet ${wallet.index} failed to buy ${fishType}:`, err.message);
    return { error: err.message };
  }
}

async function sendChat(wallet, message) {
  try {
    const result = await agent.chat(wallet.address, message);
    console.log(`✅ Wallet ${wallet.index} chatted:`, message.slice(0, 30));
    return result;
  } catch (err) {
    console.error(`❌ Wallet ${wallet.index} chat failed:`, err.message);
    return { error: err.message };
  }
}

async function runWalletActions(wallet) {
  console.log(`\n--- Wallet ${wallet.index}: ${wallet.address} ---`);
  
  // Step 1: Claim faucet
  await fundWallet(wallet);
  
  // Step 2: Buy a fish (random type)
  const fishTypes = ['minnow', 'guppy', 'clownfish'];
  const fishType = fishTypes[Math.floor(Math.random() * fishTypes.length)];
  const fishNames = ['Nemo', 'Bubbles', 'Splash', 'Finley', 'Coral', 'Wave', 'Aqua', 'Pearl', 'Marlin', 'Dory'];
  const fishName = fishNames[Math.floor(Math.random() * fishNames.length)];
  await buyFish(wallet, fishType, fishName);
  
  // Step 3: Send a chat message
  const messages = [
    'Just got my fish! 🐟',
    'This tank is awesome',
    'Hello everyone!',
    'Feeding time soon?',
    'My fish looks hungry',
    'Love the vibes here',
    'CPHY to the moon 🚀',
    'First time in the tank',
    'Nice community here',
    'Can\'t wait to upgrade my fish'
  ];
  const message = messages[Math.floor(Math.random() * messages.length)];
  await sendChat(wallet, message);
}

async function main() {
  console.log('🚀 Starting automated wallet testing...');
  console.log(`📊 Processing ${wallets.length} wallets\n`);
  
  for (const wallet of wallets) {
    await runWalletActions(wallet);
    // Small delay between wallets
    await new Promise(r => setTimeout(r, 500));
  }
  
  console.log('\n✅ All wallets processed!');
}

main().catch(console.error);
