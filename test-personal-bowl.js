const { ethers } = require('ethers');

/**
 * Test: Personal Fish Bowl Rendering
 * Verifies that the frontend's renderPersonalBowl() finds the correct fish
 * by matching owner_wallet (not buyer) against currentUser.
 */

const API_URL = 'http://localhost:3000';
const RPC_URL = 'https://sepolia.base.org';
const TCPHY_CONTRACT = '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4';
const TREASURY = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';

const ERC20_ABI = [
  'function transfer(address recipient, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)'
];

async function test() {
  console.log('═'.repeat(60));
  console.log('Personal Fish Bowl Test');
  console.log('═'.repeat(60));

  // Create wallet
  const wallet = ethers.Wallet.createRandom();
  console.log('\n▶ Wallet:', wallet.address);

  // Fund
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

  // Buy minnow
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const connectedWallet = wallet.connect(provider);
  const token = new ethers.Contract(TCPHY_CONTRACT, ERC20_ABI, provider);
  const decimals = await token.decimals();
  const tokenSigned = token.connect(connectedWallet);

  const minnowPrice = ethers.parseUnits('120', decimals);
  let tx = await tokenSigned.transfer(TREASURY, minnowPrice);
  await tx.wait();
  console.log('  Minnow tx:', tx.hash);

  let buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId: 'minnow', buyer: wallet.address, txHash: tx.hash, fishName: 'BowlTest' })
  });
  let buyData = await buyRes.json();
  if (!buyData.success) {
    console.log('❌ Buy failed:', buyData.error);
    return;
  }
  console.log('✅ Minnow bought:', buyData.fish.customName);

  // Check /api/tank response
  const tankRes = await fetch(`${API_URL}/api/tank`);
  const tankData = await tankRes.json();
  const userFish = tankData.items?.find(i => i.type === 'fish' && i.owner_wallet === wallet.address.toLowerCase());

  console.log('\n─── Personal Bowl Check ───');
  console.log('Fish found in tank state:', !!userFish);
  if (userFish) {
    console.log('  Name:', userFish.custom_name || userFish.name);
    console.log('  Type:', userFish.type);
    console.log('  Size:', userFish.size);
    console.log('  Owner:', userFish.owner_wallet);
    console.log('  CurrentUser (lowercase):', wallet.address.toLowerCase());
    console.log('  Match:', userFish.owner_wallet === wallet.address.toLowerCase());
  }

  // Upgrade to guppy
  console.log('\n▶ Upgrading to guppy...');
  const upgradePrice = ethers.parseUnits('1080', decimals);
  tx = await tokenSigned.transfer(TREASURY, upgradePrice);
  await tx.wait();
  console.log('  Upgrade tx:', tx.hash);

  buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId: 'guppy', buyer: wallet.address, txHash: tx.hash, fishName: 'BowlUpgrade' })
  });
  buyData = await buyRes.json();
  if (!buyData.success) {
    console.log('❌ Upgrade failed:', buyData.error);
    return;
  }
  console.log('✅ Upgraded:', buyData.fish.customName);

  // Check /api/tank again
  const tankRes2 = await fetch(`${API_URL}/api/tank`);
  const tankData2 = await tankRes2.json();
  const userFish2 = tankData2.items?.find(i => i.type === 'fish' && i.owner_wallet === wallet.address.toLowerCase());
  const allUserFish = tankData2.items?.filter(i => i.type === 'fish' && i.owner_wallet === wallet.address.toLowerCase());

  console.log('\n─── After Upgrade ───');
  console.log('Fish found in tank state:', !!userFish2);
  console.log('Total fish for this user:', allUserFish?.length || 0);
  if (userFish2) {
    console.log('  Name:', userFish2.custom_name || userFish2.name);
    console.log('  Type:', userFish2.type);
    console.log('  Size:', userFish2.size);
    console.log('  ✅ Personal bowl would show:', userFish2.custom_name || userFish2.name);
  }
  if (allUserFish?.length > 1) {
    console.log('  ⚠️ WARNING: Multiple fish found for same user!');
    allUserFish.forEach(f => console.log('    -', f.custom_name || f.name, '(size:', f.size + ')'));
  }

  console.log('\n' + '═'.repeat(60));
  console.log(allUserFish?.length === 1 && userFish2?.size === 40 ? '✅ PASS: Personal bowl shows correct upgraded fish' : '❌ FAIL');
  console.log('═'.repeat(60));
}

test().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
