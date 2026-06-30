const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

// Configuration
const RPC_URL = 'https://sepolia.base.org';
const PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY;

if (!PRIVATE_KEY) {
  console.error('❌ DEPLOYER_PRIVATE_KEY env var required');
  process.exit(1);
}

// Simple ERC20 bytecode + ABI (compiled via solc or Remix)
// For now, we'll use a placeholder approach - compile with solc first
async function main() {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
  
  console.log('Deploying from:', wallet.address);
  console.log('Balance:', ethers.formatEther(await provider.getBalance(wallet.address)), 'ETH');
  
  // Check if we have compiled bytecode
  const bytecodePath = path.join(__dirname, 'TestCPHY.bin');
  const abiPath = path.join(__dirname, 'TestCPHY.abi');
  
  if (!fs.existsSync(bytecodePath) || !fs.existsSync(abiPath)) {
    console.error('❌ Compile contract first:');
    console.error('   npx solcjs --bin --abi TestCPHY.sol -o .');
    console.error('   Or use Remix IDE to compile and paste bytecode/ABI here');
    process.exit(1);
  }
  
  const bytecode = fs.readFileSync(bytecodePath, 'utf8').trim();
  const abi = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
  
  const factory = new ethers.ContractFactory(abi, bytecode, wallet);
  
  console.log('Deploying TestCPHY...');
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  
  const address = await contract.getAddress();
  console.log('✅ TestCPHY deployed to:', address);
  console.log('');
  console.log('Add to .env:');
  console.log(`TEST_CPHY_CONTRACT=${address}`);
  console.log('');
  console.log('Verify on Basescan Sepolia:');
  console.log(`https://sepolia.basescan.org/address/${address}`);
  
  // Save deployment info
  const deploymentInfo = {
    contract: 'TestCPHY',
    network: 'Base Sepolia',
    chainId: 84532,
    address: address,
    deployer: wallet.address,
    timestamp: new Date().toISOString()
  };
  
  fs.writeFileSync(
    path.join(__dirname, 'deployment.json'),
    JSON.stringify(deploymentInfo, null, 2)
  );
  
  console.log('Deployment info saved to deployment.json');
}

main().catch(console.error);
