const { ethers } = require('ethers');
const { CPHYAgent } = require('../public/agent-sdk.js');
const wallets = require('../test-wallets.json');

const BASE_URL = 'http://localhost:3000';
const API_KEY = 'argyle-dev-key-2026';
const RPC_URL = 'https://sepolia.base.org';
const TREASURY = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
const TOKEN_CONTRACT = '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4';
const TOKEN_DECIMALS = 18;

const provider = new ethers.JsonRpcProvider(RPC_URL);
const tokenAbi = ['function transfer(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)'];
const COST = 5000; // level 2 cost

async function main() {
  console.log('🚀 Upgrading tank for all 20 wallets...');
  console.log('Cost per wallet:', COST, 'CPHY');
  console.log('');

  const results = [];

  for (let i = 0; i < wallets.length; i++) {
    const wallet = wallets[i];
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const token = new ethers.Contract(TOKEN_CONTRACT, tokenAbi, signer);
    const agent = new CPHYAgent(BASE_URL, API_KEY);
    const shortAddr = wallet.address.slice(0, 8) + '...' + wallet.address.slice(-4);

    try {
      // Check balance
      const bal = await token.balanceOf(wallet.address);
      const cphy = parseFloat(ethers.formatUnits(bal, TOKEN_DECIMALS));
      if (cphy < COST) {
        console.log(`  ⚠️ Wallet ${i+1} ${shortAddr} - insufficient balance (${cphy.toFixed(0)} CPHY), skipping`);
        results.push({ wallet: i+1, status: 'skip', reason: 'insufficient balance' });
        continue;
      }

      // Send tokens for upgrade
      const value = ethers.parseUnits(COST.toString(), TOKEN_DECIMALS);
      const tx = await token.transfer(TREASURY, value);
      await tx.wait();

      // Call upgrade with level 2 and txHash
      const upgradeRes = await agent.upgrade(wallet.address, tx.hash, 2);

      console.log(`  ✅ Wallet ${i+1} ${shortAddr} - upgraded (tx: ${tx.hash.slice(0, 20)}...)`);
      results.push({ wallet: i+1, status: 'pass', txHash: tx.hash, cost: COST });
    } catch (err) {
      console.log(`  ❌ Wallet ${i+1} ${shortAddr} - ${err.message}`);
      results.push({ wallet: i+1, status: 'fail', error: err.message });
    }
  }

  // Summary
  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const skipped = results.filter(r => r.status === 'skip').length;

  console.log('');
  console.log('📊 Upgrade Complete');
  console.log('==================');
  console.log('✅ Passed:', passed);
  console.log('❌ Failed:', failed);
  console.log('⚠️ Skipped:', skipped);
  console.log('');
  console.log('Total spent:', passed * COST, 'CPHY');
}

main().catch(err => {
  console.error('💥 Fatal error:', err.message);
  process.exit(1);
});
