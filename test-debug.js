const { ethers } = require('ethers');
const { CPHYAgent } = require('./public/agent-sdk.js');

const agent = new CPHYAgent('http://localhost:3000', 'argyle-dev-key-2026');
const address = '0xA82bC95776fE9E14eb5C837Ae21f1ae0fe047c82';
const action = { fishType: 'barb', name: 'OceanKing' };

async function test() {
  const shop = await agent.getShop();
  let item = shop.fish.find(f => f.id === action.fishType);
  console.log('Step 1: item =', item?.id, 'price =', item?.price);
  
  const state = await agent.state();
  const existing = state.tank.items.find(f => f.owner_wallet.toLowerCase() === address.toLowerCase());
  console.log('Step 2: existing =', existing?.type, existing?.size);
  
  if (existing && item.size <= existing.size) {
    const candidates = shop.fish.filter(f => f.size > existing.size);
    console.log('Step 3: candidates =', candidates.map(c => c.id + ':' + c.size + ':' + c.price));
    const sorted = candidates.sort((a,b) => a.size - b.size);
    console.log('Step 4: sorted =', sorted.map(c => c.id + ':' + c.size + ':' + c.price));
    const larger = sorted[0];
    console.log('Step 5: larger =', larger?.id, larger?.price);
    if (larger) item = larger;
  }
  
  console.log('Step 6: final item =', item.id, 'price =', item.price);
  
  const provider = new ethers.JsonRpcProvider('https://sepolia.base.org');
  const wallet = new ethers.Wallet('0xe9fb101f45a272b7371a327137d929e5c0fda38ce5ef74b79498f4f4a941a2a0', provider);
  const token = new ethers.Contract('0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4', ['function transfer(address,uint256) returns (bool)'], wallet);
  
  const value = ethers.parseUnits(item.price.toString(), 18);
  console.log('Step 7: value =', value.toString(), 'hex =', '0x' + value.toString(16));
  
  try {
    const tx = await token.transfer('0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3', value);
    console.log('Step 8: SUCCESS tx', tx.hash);
  } catch (err) {
    console.log('Step 8: ERROR', err.message);
  }
}

test().catch(console.error);
