/**
 * CPHY Tank — Faucet Claim Script for 20 Test Wallets
 * 
 * Claims one faucet per wallet via /api/faucet
 * Verifies ETH + tCPHY balance on each wallet after
 * 
 * Run: node claim-faucet-all.js
 */

const fs = require('fs');
const { ethers } = require('ethers');

const CONFIG = {
  baseUrl: process.env.TANK_URL || 'http://localhost:3000',
  rpcUrl: 'https://sepolia.base.org',
  tokenContract: '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4',
  tokenDecimals: 18,
  walletsFile: './test-wallets.json',
};

const wallets = JSON.parse(fs.readFileSync(CONFIG.walletsFile, 'utf8'));
const provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl);

const tokenAbi = [
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)'
];

async function claimFaucet(walletAddress) {
  const res = await fetch(`${CONFIG.baseUrl}/api/faucet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress })
  });
  
  const text = await res.text();
  try {
    return { status: res.status, data: JSON.parse(text) };
  } catch {
    return { status: res.status, data: text };
  }
}

async function getBalances(address) {
  const eth = await provider.getBalance(address);
  const token = new ethers.Contract(CONFIG.tokenContract, tokenAbi, provider);
  const cphy = await token.balanceOf(address);
  
  return {
    eth: ethers.formatEther(eth),
    cphy: ethers.formatUnits(cphy, CONFIG.tokenDecimals)
  };
}

async function main() {
  console.log('🚰 Claiming faucet for 20 test wallets');
  console.log('========================================\n');
  
  const results = [];
  
  for (const wallet of wallets) {
    const addr = wallet.address;
    const shortAddr = addr.slice(0, 8) + '...' + addr.slice(-4);
    
    process.stdout.write(`Wallet ${wallet.index} ${shortAddr}: claiming... `);
    
    try {
      const res = await claimFaucet(addr);
      
      if (res.status === 200 && res.data.success) {
        console.log('✅ claimed');
        results.push({ wallet: addr, index: wallet.index, status: 'claimed', claimsUsed: res.data.claimsUsed });
      } else if (res.status === 429) {
        console.log('⚠️ already claimed (max reached)');
        results.push({ wallet: addr, index: wallet.index, status: 'already-claimed' });
      } else {
        console.log(`❌ error: ${res.data.error || res.status}`);
        results.push({ wallet: addr, index: wallet.index, status: 'error', error: res.data.error || res.status });
      }
    } catch (err) {
      console.log(`❌ exception: ${err.message}`);
      results.push({ wallet: addr, index: wallet.index, status: 'error', error: err.message });
    }
    
    // Small delay between claims to avoid hammering the server
    await new Promise(r => setTimeout(r, 500));
  }
  
  console.log('\n========================================');
  console.log('🔍 Verifying balances on-chain...');
  console.log('========================================\n');
  
  let funded = 0;
  let empty = 0;
  
  for (const wallet of wallets) {
    const addr = wallet.address;
    const shortAddr = addr.slice(0, 8) + '...' + addr.slice(-4);
    
    try {
      const balances = await getBalances(addr);
      const ethOk = parseFloat(balances.eth) > 0;
      const cphyOk = parseFloat(balances.cphy) > 0;
      
      if (ethOk && cphyOk) {
        console.log(`Wallet ${wallet.index} ${shortAddr}: ✅ ETH ${balances.eth.slice(0, 6)} + CPHY ${balances.cphy.slice(0, 12)}`);
        funded++;
      } else if (ethOk || cphyOk) {
        console.log(`Wallet ${wallet.index} ${shortAddr}: ⚠️ ETH ${balances.eth.slice(0, 6)} + CPHY ${balances.cphy.slice(0, 12)} (partial)`);
      } else {
        console.log(`Wallet ${wallet.index} ${shortAddr}: ❌ empty`);
        empty++;
      }
      
      const result = results.find(r => r.wallet === addr);
      if (result) result.balances = balances;
    } catch (err) {
      console.log(`Wallet ${wallet.index} ${shortAddr}: ❌ error checking balance: ${err.message}`);
    }
    
    await new Promise(r => setTimeout(r, 200));
  }
  
  console.log('\n========================================');
  console.log('📊 Summary');
  console.log('========================================');
  console.log(`Total wallets: ${wallets.length}`);
  console.log(`Funded (ETH + CPHY): ${funded}`);
  console.log(`Empty: ${empty}`);
  
  const claimed = results.filter(r => r.status === 'claimed').length;
  const already = results.filter(r => r.status === 'already-claimed').length;
  const errors = results.filter(r => r.status === 'error').length;
  
  console.log(`New claims: ${claimed}`);
  console.log(`Already claimed: ${already}`);
  console.log(`Errors: ${errors}`);
  
  // Save results
  fs.writeFileSync('./faucet-claim-results.json', JSON.stringify(results, null, 2));
  console.log('\n💾 Results saved to faucet-claim-results.json');
  
  if (funded === wallets.length) {
    console.log('\n🎉 All wallets funded!');
  } else {
    console.log(`\n⚠️ ${empty} wallets are empty. Server may need faucet refill.`);
  }
}

main().catch(err => {
  console.error('💥 Fatal error:', err);
  process.exit(1);
});
