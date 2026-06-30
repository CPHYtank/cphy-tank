const { ethers } = require('ethers');
const { CPHYAgent } = require('../public/agent-sdk.js');
const wallets = require('../test-wallets.json');

const BASE_URL = 'http://localhost:3000';
const API_KEY = 'argyle-dev-key-2026';
const RPC_URL = 'https://sepolia.base.org';
const TREASURY = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
const TOKEN_CONTRACT = '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4';
const TOKEN_DECIMALS = 18;

const FISH_TYPES = [
  { id: 'minnow', size: 20, price: 120 },
  { id: 'guppy', size: 40, price: 1200 },
  { id: 'clownfish', size: 80, price: 12000 },
  { id: 'barb', size: 160, price: 120000 },
  { id: 'goldfish', size: 320, price: 1200000 },
  { id: 'tang', size: 640, price: 12000000 }
];

const provider = new ethers.JsonRpcProvider(RPC_URL);
const tokenAbi = ['function transfer(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)'];

async function main() {
  const agent = new CPHYAgent(BASE_URL, API_KEY);
  const state = await agent.state();
  const allFish = state.tank.items;

  console.log('🐟 Upgrading fish for all wallets...');
  console.log('');

  const results = [];

  for (let i = 0; i < wallets.length; i++) {
    const wallet = wallets[i];
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const token = new ethers.Contract(TOKEN_CONTRACT, tokenAbi, signer);
    const shortAddr = wallet.address.slice(0, 8) + '...' + wallet.address.slice(-4);

    // Find current fish
    const current = allFish.find(f => f.owner_wallet.toLowerCase() === wallet.address.toLowerCase());
    const currentType = current ? FISH_TYPES.find(t => t.size === current.size) : null;

    if (!currentType) {
      console.log(`  ⚠️ Wallet ${i+1} ${shortAddr} - no fish found, buying minnow`);
    }

    // Find next larger fish
    const nextType = currentType
      ? FISH_TYPES.find(t => t.size > currentType.size)
      : FISH_TYPES[0]; // minnow if no fish

    if (!nextType) {
      console.log(`  ⚠️ Wallet ${i+1} ${shortAddr} - already has largest fish (${currentType.id}), skipping`);
      results.push({ wallet: i+1, status: 'skip', reason: 'already max' });
      continue;
    }

    const cost = nextType.price;

    try {
      // Check balance
      const bal = await token.balanceOf(wallet.address);
      const cphy = parseFloat(ethers.formatUnits(bal, TOKEN_DECIMALS));
      if (cphy < cost) {
        console.log(`  ⚠️ Wallet ${i+1} ${shortAddr} - insufficient balance (${cphy.toFixed(0)} < ${cost}), skipping`);
        results.push({ wallet: i+1, status: 'skip', reason: 'insufficient balance' });
        continue;
      }

      // Send tokens
      const value = ethers.parseUnits(cost.toString(), TOKEN_DECIMALS);
      const tx = await token.transfer(TREASURY, value);
      await tx.wait();

      // Buy next fish
      const buyRes = await agent.buyFish(nextType.id, wallet.address, current?.custom_name || nextType.name, tx.hash);

      const fromName = currentType ? currentType.id : 'none';
      console.log(`  ✅ Wallet ${i+1} ${shortAddr} - ${fromName} → ${nextType.id} (${cost} CPHY)`);
      results.push({ wallet: i+1, status: 'pass', from: fromName, to: nextType.id, cost, txHash: tx.hash });
    } catch (err) {
      console.log(`  ❌ Wallet ${i+1} ${shortAddr} - ${err.message}`);
      results.push({ wallet: i+1, status: 'fail', error: err.message });
    }
  }

  // Summary
  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const skipped = results.filter(r => r.status === 'skip').length;
  const totalSpent = results.filter(r => r.status === 'pass').reduce((sum, r) => sum + r.cost, 0);

  console.log('');
  console.log('📊 Fish Upgrade Complete');
  console.log('========================');
  console.log('✅ Upgraded:', passed);
  console.log('❌ Failed:', failed);
  console.log('⚠️ Skipped:', skipped);
  console.log('');
  console.log('Total spent:', totalSpent.toLocaleString(), 'CPHY');
}

main().catch(err => {
  console.error('💥 Fatal error:', err.message);
  process.exit(1);
});
