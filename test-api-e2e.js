const { ethers } = require('ethers');
const fs = require('fs');

/**
 * CPHY Tank — API End-to-End Test
 * 
 * 1. Create test wallet
 * 2. Fund via faucet
 * 3. Sign tCPHY transfer to treasury (buy fish)
 * 4. Verify tx on-chain
 * 5. Call /api/buy with txHash
 * 6. Verify fish created
 */

const RPC_URL = 'https://sepolia.base.org';
const TCPHY_CONTRACT = '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4';
const TREASURY = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
const API_URL = 'http://localhost:3000';

const ERC20_ABI = [
  'function transfer(address recipient, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

async function test() {
  console.log('═'.repeat(60));
  console.log('CPHY Tank — API End-to-End Test');
  console.log('═'.repeat(60));

  // 1. Create wallet
  const wallet = ethers.Wallet.createRandom();
  console.log('\n▶ Step 1: Created wallet');
  console.log('  Address:', wallet.address);

  // 2. Fund via faucet
  console.log('\n▶ Step 2: Claiming faucet...');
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
  console.log('✅ Faucet claimed:', faucetData.message);
  console.log('  ETH tx:', faucetData.transactions?.eth?.hash);
  console.log('  tCPHY tx:', faucetData.transactions?.tcpy?.hash);

  // Wait a moment for tx to settle
  await new Promise(r => setTimeout(r, 2000));

  // 3. Check balances
  console.log('\n▶ Step 3: Checking balances...');
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const connectedWallet = wallet.connect(provider);
  
  const ethBalance = await provider.getBalance(wallet.address);
  console.log('  ETH:', ethers.formatEther(ethBalance));
  
  const tokenContract = new ethers.Contract(TCPHY_CONTRACT, ERC20_ABI, provider);
  const tcpyBalance = await tokenContract.balanceOf(wallet.address);
  const decimals = await tokenContract.decimals();
  console.log('  tCPHY:', ethers.formatUnits(tcpyBalance, decimals));

  // 4. Sign tCPHY transfer (buy fish: 120 tCPHY)
  console.log('\n▶ Step 4: Signing tCPHY transfer for fish purchase...');
  const fishPrice = ethers.parseUnits('120', decimals);
  
  const tokenWithSigner = tokenContract.connect(connectedWallet);
  const tx = await tokenWithSigner.transfer(TREASURY, fishPrice);
  console.log('  Tx sent:', tx.hash);
  console.log('  Waiting for confirmation...');
  
  const receipt = await tx.wait();
  console.log('✅ Confirmed in block', receipt.blockNumber);

  // 5. Call /api/buy with txHash
  console.log('\n▶ Step 5: Calling /api/buy...');
  const buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      itemId: 'minnow',
      buyer: wallet.address,
      txHash: tx.hash,
      fishName: 'TestFish'
    })
  });
  const buyData = await buyRes.json();
  console.log('  Response:', JSON.stringify(buyData, null, 2));

  // 6. Verify
  console.log('\n▶ Step 6: Verification...');
  if (buyData.success) {
    console.log('✅ Fish purchased successfully!');
    console.log('  Fish ID:', buyData.fish?.id);
    console.log('  Name:', buyData.fish?.customName || buyData.fish?.name);
    
    // Verify on-chain: check fish exists in DB via API
    const stateRes = await fetch(`${API_URL}/api/agent/state`, {
      headers: { 'X-Agent-API-Key': 'argyle-dev-key-2026' }
    });
    const stateData = await stateRes.json();
    const userFish = stateData.tank?.items?.filter(f => f.owner_wallet === wallet.address.toLowerCase());
    console.log('  Fish in tank:', userFish?.length || 0);
  } else {
    console.log('❌ Purchase failed:', buyData.error);
  }

  // Check remaining balance
  const remainingTcpy = await tokenContract.balanceOf(wallet.address);
  console.log('\n  Remaining tCPHY:', ethers.formatUnits(remainingTcpy, decimals));

  console.log('\n' + '═'.repeat(60));
  console.log('Test complete');
  console.log('═'.repeat(60));
}

test().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
