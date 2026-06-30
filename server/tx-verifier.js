// Server-side transaction verification for CPHY
const { ethers } = require('ethers');

const ERC20_ABI = [
  "function balanceOf(address account) view returns (uint256)",
  "function transfer(address recipient, uint256 amount) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];

const TOKEN_CONFIG = {
  address: process.env.TEST_CPHY_CONTRACT || '0x0000000000000000000000000000000000000000',
  rpc: 'https://sepolia.base.org',
  chainId: 84532,
  decimals: 18
};

let provider = null;

function getProvider() {
  if (!provider) {
    provider = new ethers.JsonRpcProvider(TOKEN_CONFIG.rpc);
  }
  return provider;
}

async function verifyTransaction(txHash, expectedAmount, toAddress) {
  try {
    const provider = getProvider();
    
    console.log('[Verify] txHash:', txHash, 'contract:', TOKEN_CONFIG.address);
    
    // Retry up to 5 times (10 seconds total) for recent transactions
    let receipt = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      receipt = await provider.getTransactionReceipt(txHash);
      if (receipt) {
        console.log('[Verify] Receipt found on attempt', attempt + 1);
        break;
      }
      console.log('[Verify] Not found, attempt', attempt + 1, '/ 5, retrying...');
      await new Promise(r => setTimeout(r, 2000));
    }
    
    if (!receipt) {
      console.log('[Verify] FAILED: Receipt not found after 5 attempts');
      return { valid: false, error: 'Transaction not found (not yet mined?)' };
    }
    
    console.log('[Verify] Receipt status:', receipt.status, 'to:', receipt.to);
    
    if (receipt.status !== 1) {
      return { valid: false, error: 'Transaction failed on-chain' };
    }
    
    // Check if transaction was to the token contract
    if (receipt.to.toLowerCase() !== TOKEN_CONFIG.address.toLowerCase()) {
      console.log('[Verify] FAILED: Receipt.to (' + receipt.to + ') !== contract (' + TOKEN_CONFIG.address + ')');
      return { valid: false, error: 'Transaction not to CPHY contract' };
    }
    
    // Decode logs
    const contract = new ethers.Contract(TOKEN_CONFIG.address, ERC20_ABI, provider);
    const transferEvent = receipt.logs.find(log => {
      try {
        const parsed = contract.interface.parseLog({
          topics: log.topics,
          data: log.data
        });
        return parsed && parsed.name === 'Transfer';
      } catch (e) {
        return false;
      }
    });
    
    if (!transferEvent) {
      return { valid: false, error: 'No Transfer event found' };
    }
    
    const parsed = contract.interface.parseLog({
      topics: transferEvent.topics,
      data: transferEvent.data
    });
    
    const amount = ethers.formatUnits(parsed.args.value, TOKEN_CONFIG.decimals);
    const to = parsed.args.to;
    
    console.log('[Verify] Transfer:', amount, 'CPHY to', to);
    
    // Verify amount
    if (parseFloat(amount) < expectedAmount) {
      return { 
        valid: false, 
        error: `Insufficient amount. Expected ${expectedAmount}, got ${amount}` 
      };
    }
    
    // Verify recipient (if specified)
    if (toAddress && to.toLowerCase() !== toAddress.toLowerCase()) {
      return { 
        valid: false, 
        error: `Wrong recipient. Expected ${toAddress}, got ${to}` 
      };
    }
    
    console.log('[Verify] SUCCESS');
    return { 
      valid: true, 
      amount: parseFloat(amount),
      from: parsed.args.from,
      to: to
    };
    
  } catch (error) {
    console.error('[Verify] ERROR:', error.message);
    return { valid: false, error: error.message };
  }
}

async function checkTokenBalance(address, minBalance) {
  try {
    const provider = getProvider();
    const contract = new ethers.Contract(
      TOKEN_CONFIG.address,
      ERC20_ABI,
      provider
    );
    
    const balance = await contract.balanceOf(address);
    const formatted = parseFloat(ethers.formatUnits(balance, TOKEN_CONFIG.decimals));
    
    return {
      hasEnough: formatted >= minBalance,
      balance: formatted
    };
  } catch (error) {
    console.error('Balance check error:', error);
    return { hasEnough: false, balance: 0, error: error.message };
  }
}

module.exports = {
  verifyTransaction,
  checkTokenBalance,
  TOKEN_CONFIG
};
