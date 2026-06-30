const { ethers } = require('ethers');

/**
 * CPHY Tank — Fresh API End-to-End Test
 * 
 * Creates NEW wallet, funds, signs fresh tx, buys fish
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

async function test() {
  console.log('═'.repeat(60));
  console.log('CPHY Tank — Fresh API Test');
  console.log('═'.repeat(60));

  // 1. Create wallet
  const wallet = ethers.Wallet.createRandom();
  console.log('\n▶ Wallet:', wallet.address);

  // 2. Fund via faucet
  console.log('\n▶ Funding via faucet...');
  const faucetRes = await fetch(`${API_URL}/api/faucet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress: wallet.address })
  });
  const faucetData = await faucetRes.json();
  if (!faucetData.success) {
    console.error('❌ Faucet failed:', faucetData.error);
    return;
  }
  console.log('✅ Funded:', faucetData.message);
  await new Promise(r => setTimeout(r, 2000));

  // 3. Check balances
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const connectedWallet = wallet.connect(provider);
  const token = new ethers.Contract(TCPHY_CONTRACT, ERC20_ABI, provider);
  
  const ethBal = await provider.getBalance(wallet.address);
  const tcpyBal = await token.balanceOf(wallet.address);
  const decimals = await token.decimals();
  console.log('  ETH:', ethers.formatEther(ethBal));
  console.log('  tCPHY:', ethers.formatUnits(tcpyBal, decimals));

  // 4. Sign transfer (120 tCPHY for minnow)
  console.log('\n▶ Signing transfer...');
  const price = ethers.parseUnits('120', decimals);
  const tokenSigned = token.connect(connectedWallet);
  const tx = await tokenSigned.transfer(TREASURY, price);
  console.log('  Tx:', tx.hash);
  const receipt = await tx.wait();
  console.log('✅ Confirmed block', receipt.blockNumber);
  await new Promise(r => setTimeout(r, 1000));

  // 5. Call /api/buy
  console.log('\n▶ Calling /api/buy...');
  const buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      itemId: 'minnow',
      buyer: wallet.address,
      txHash: tx.hash,
      fishName: 'Bubbles'
    })
  });
  
  const buyText = await buyRes.text();
  console.log('  Status:', buyRes.status);
  try {
    const buyData = JSON.parse(buyText);
    console.log('  Response:', JSON.stringify(buyData, null, 2));
    
    if (buyData.success) {
      console.log('\n✅ SUCCESS! Fish purchased:');
      console.log('  Fish:', buyData.fish?.name || buyData.fish?.customName);
      console.log('  ID:', buyData.fish?.id);
    } else {
      console.log('\n❌ Failed:', buyData.error);
    }
  } catch (e) {
    console.log('  Raw response (not JSON):', buyText.substring(0, 200));
  }

  // 6. Verify state
  console.log('\n▶ Verifying state...');
  const stateRes = await fetch(`${API_URL}/api/agent/state`, {
    headers: { 'X-Agent-API-Key': 'argyle-dev-key-2026' }
  });
  const state = await stateRes.json();
  const userFish = state.tank?.items?.filter(f => f.owner_wallet === wallet.address.toLowerCase());
  console.log('  Fish in tank:', userFish?.length || 0);
  if (userFish?.length > 0) {
    console.log('  Fish name:', userFish[0].custom_name || userFish[0].name);
    console.log('  Fish type:', userFish[0].type);
  }

  console.log('\n' + '═'.repeat(60));
}

test().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
