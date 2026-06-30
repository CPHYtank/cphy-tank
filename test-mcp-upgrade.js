const { ethers } = require('ethers');

/**
 * CPHY Tank — MCP-style Upgrade Test
 * 
 * Upgrades fish from minnow → guppy using the same API the MCP wraps.
 * Wallet: 0x05f6... already has a minnow from previous test.
 */

const RPC_URL = 'https://sepolia.base.org';
const TCPHY_CONTRACT = '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4';
const TREASURY = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
const API_URL = 'http://localhost:3000';

const ERC20_ABI = [
  'function transfer(address recipient, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)'
];

// Wallet from previous test (has minnow + 9,999,880 tCPHY left)
const WALLET_KEY = '0x6d25c1eecb4e4f20c5f7c6d7b0a9f1a2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8'; // placeholder - need actual key

async function test() {
  console.log('═'.repeat(60));
  console.log('CPHY Tank — MCP-style Fish Upgrade Test');
  console.log('═'.repeat(60));

  // Create fresh wallet for full flow test
  console.log('\n▶ Creating wallet...');
  const wallet = ethers.Wallet.createRandom();
  console.log('  Wallet:', wallet.address);

  // Fund via faucet
  console.log('\n▶ Funding...');
  const faucetRes = await fetch(`${API_URL}/api/faucet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress: wallet.address })
  });
  const faucetData = await faucetRes.json();
  if (!faucetData.success) {
    console.log('❌ Faucet failed:', faucetData.error);
    return;
  }
  console.log('✅ Funded:', faucetData.message);
  await new Promise(r => setTimeout(r, 2000));

  // Buy minnow first
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const connectedWallet = wallet.connect(provider);
  const token = new ethers.Contract(TCPHY_CONTRACT, ERC20_ABI, provider);
  const decimals = await token.decimals();
  
  console.log('\n▶ Buying minnow...');
  const minnowPrice = ethers.parseUnits('120', decimals);
  const tokenSigned = token.connect(connectedWallet);
  let tx = await tokenSigned.transfer(TREASURY, minnowPrice);
  await tx.wait();
  console.log('  Minnow tx:', tx.hash);
  
  let buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId: 'minnow', buyer: wallet.address, txHash: tx.hash, fishName: 'Starter' })
  });
  let buyData = await buyRes.json();
  if (!buyData.success) {
    console.log('❌ Buy minnow failed:', buyData.error);
    return;
  }
  console.log('✅ Minnow bought:', buyData.fish.customName || buyData.fish.name);
  await new Promise(r => setTimeout(r, 1000));

  // Upgrade to guppy (pay difference: 1200 - 120 = 1080)
  console.log('\n▶ Upgrading to guppy...');
  const upgradePrice = ethers.parseUnits('1080', decimals);
  tx = await tokenSigned.transfer(TREASURY, upgradePrice);
  await tx.wait();
  console.log('  Upgrade tx:', tx.hash);
  
  buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId: 'guppy', buyer: wallet.address, txHash: tx.hash, fishName: 'Upgraded' })
  });
  buyData = await buyRes.json();
  
  console.log('  Response:', JSON.stringify(buyData, null, 2));
  
  if (buyData.success) {
    console.log('\n✅ UPGRADE SUCCESS!');
    console.log('  New fish:', buyData.fish.customName || buyData.fish.name);
    console.log('  Size:', buyData.fish.size);
    console.log('  Badges:', buyData.newBadges?.map(b => b.name).join(', '));
  } else {
    console.log('\n❌ Upgrade failed:', buyData.error);
  }

  // Verify in DB
  const verifyRes = await fetch(`${API_URL}/api/agent/state`, {
    headers: { 'X-Agent-API-Key': 'argyle-dev-key-2026' }
  });
  const verifyState = await verifyRes.json();
  const userFish = verifyState.tank?.items?.filter(f => f.owner_wallet === wallet.address.toLowerCase());
  console.log('\n  Fish in tank now:', userFish?.length || 0);
  if (userFish?.length > 0) {
    console.log('  Fish:', userFish[0].custom_name, '-', userFish[0].type, '(size:', userFish[0].size + ')');
  }

  console.log('\n' + '═'.repeat(60));
}

test().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
