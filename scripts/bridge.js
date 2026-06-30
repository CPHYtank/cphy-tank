const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

// ==========================================
// Base Sepolia Bridge Script
// Bridges ETH from Ethereum Sepolia to Base Sepolia
// ==========================================

// L1StandardBridge contract on Ethereum Sepolia
// From Base docs: https://docs.base.org/base-chain/network-information/base-contracts
const L1_STANDARD_BRIDGE = '0xfd0Bf71F60660E2f608ed56e1659C450eB113120';

// L1StandardBridge ABI (only the deposit function we need)
// Standard Optimism bridge ABI
const L1_BRIDGE_ABI = [
  "function depositETH(uint32 _l2Gas, bytes _data) external payable",
  "function depositETHTo(address _to, uint32 _l2Gas, bytes _data) external payable"
];

// Ethereum Sepolia RPC (L1)
const L1_RPC = 'https://sepolia.drpc.org';

// Base Sepolia RPC (L2 - for verification)
const L2_RPC = 'https://sepolia.base.org';

const DEPLOYER_ADDRESS = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';

async function bridge() {
  console.log('=== Base Sepolia Bridge Script ===');
  console.log('Bridging ETH from Ethereum Sepolia to Base Sepolia');
  console.log('');
  console.log('Source (Ethereum Sepolia):', DEPLOYER_ADDRESS);
  console.log('Target (Base Sepolia):    ', DEPLOYER_ADDRESS);
  console.log('Bridge Contract:', L1_STANDARD_BRIDGE);
  console.log('');

  // Load private key from environment
  const privateKey = process.env.DEPLOYER_PRIVATE_KEY;
  
  if (!privateKey) {
    console.error('❌ Set DEPLOYER_PRIVATE_KEY environment variable');
    console.error('Example: DEPLOYER_PRIVATE_KEY=0x... node bridge.js');
    process.exit(1);
  }

  const l1Provider = new ethers.JsonRpcProvider(L1_RPC);
  const wallet = new ethers.Wallet(privateKey, l1Provider);

  console.log('Connected as:', wallet.address);
  console.log('');
  
  // Check balance
  const balance = await l1Provider.getBalance(wallet.address);
  console.log('Ethereum Sepolia balance:', ethers.formatEther(balance), 'ETH');

  if (balance === 0n) {
    console.log('');
    console.log('❌ No ETH on Ethereum Sepolia. Cannot bridge.');
    process.exit(1);
  }

  const amount = '0.01'; // ETH to bridge
  const amountWei = ethers.parseEther(amount);

  console.log('');
  console.log('Bridge details:');
  console.log('  Amount:', amount, 'ETH');
  console.log('  From:', wallet.address);
  console.log('  To (Base Sepolia):', wallet.address);
  console.log('  L2 Gas Limit: 2000000');
  console.log('');

  try {
    const bridge = new ethers.Contract(L1_STANDARD_BRIDGE, L1_BRIDGE_ABI, wallet);

    // Deposit ETH to the bridge
    // We use depositETHTo to specify the recipient on L2
    console.log('Initiating bridge deposit...');
    
    const tx = await bridge.depositETHTo(
      wallet.address,           // recipient on L2 (Base Sepolia)
      2000000,                  // l2GasLimit (generous for contract deployment)
      '0x',                     // data (empty for simple ETH bridge)
      { 
        value: amountWei,       // ETH to send
        gasLimit: 300000        // L1 gas limit
      }
    );

    console.log('');
    console.log('Transaction submitted!');
    console.log('Hash:', tx.hash);
    console.log('View on Etherscan:', `https://sepolia.etherscan.io/tx/${tx.hash}`);
    console.log('');
    console.log('Waiting for L1 confirmation...');

    const receipt = await tx.wait();
    console.log('');
    console.log('✅ L1 transaction confirmed!');
    console.log('Block:', receipt.blockNumber);
    console.log('Gas used:', receipt.gasUsed.toString());
    console.log('');
    console.log('Next steps:');
    console.log('1. Wait 1-2 minutes for the L2 state to be finalized');
    console.log('2. Check your Base Sepolia balance');
    console.log('');
    console.log('Your ETH should arrive on Base Sepolia shortly.');
    console.log('Note: The bridge takes time to relay the transaction to L2.');

    // Verify L2 balance after a delay
    console.log('');
    console.log('Checking L2 balance in 30 seconds...');
    await new Promise(r => setTimeout(r, 30000));

    const l2Provider = new ethers.JsonRpcProvider(L2_RPC);
    const l2Balance = await l2Provider.getBalance(wallet.address);
    console.log('Base Sepolia balance:', ethers.formatEther(l2Balance), 'ETH');

    if (l2Balance > 0n) {
      console.log('');
      console.log('🎉 Bridge successful! ETH has arrived on Base Sepolia.');
    } else {
      console.log('');
      console.log('⏳ ETH not yet on Base Sepolia. Check again in a few minutes.');
      console.log('Track status: https://sepolia.basescan.org/address/' + wallet.address);
    }

  } catch (error) {
    console.log('');
    console.log('❌ Bridge failed:', error.message);
    console.log('');
    console.log('Possible reasons:');
    console.log('- Insufficient L1 balance for gas + bridge amount');
    console.log('- Network congestion');
    console.log('- Bridge contract ABI mismatch');
    console.log('');
    console.log('Full error:', error);
  }
}

bridge().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
