const API_URL = 'http://localhost:3000';
const TEST_WALLET = '0x' + Array.from({length: 40}, () => Math.floor(Math.random()*16).toString(16)).join('');

const headers = { 'Content-Type': 'application/json', 'X-Dev-Test': 'true' };

async function runTest() {
  console.log('═'.repeat(60));
  console.log('Dev Panel — Full Lifecycle Test');
  console.log('Test Wallet:', TEST_WALLET);
  console.log('═'.repeat(60));

  // Step 1: Claim faucet
  console.log('\n▶ Step 1: Claim faucet...');
  const faucetRes = await fetch(`${API_URL}/api/faucet`, {
    method: 'POST', headers,
    body: JSON.stringify({ walletAddress: TEST_WALLET })
  });
  const faucet = await faucetRes.json();
  console.log(faucet.success ? `✅ Faucet: ${faucet.amount} tCPHY` : `❌ ${faucet.error}`);
  await new Promise(r => setTimeout(r, 500));

  // Step 2: Buy minnow
  console.log('\n▶ Step 2: Buy minnow...');
  const buyRes = await fetch(`${API_URL}/api/buy`, {
    method: 'POST', headers,
    body: JSON.stringify({ itemId: 'minnow', buyer: TEST_WALLET, txHash: 'dev_test_' + Date.now(), fishName: 'TestMinnow' })
  });
  const buy = await buyRes.json();
  console.log(buy.success ? `✅ Bought: ${buy.fish.customName}` : `❌ ${buy.error}`);
  await new Promise(r => setTimeout(r, 500));

  // Step 3: Feed individual
  console.log('\n▶ Step 3: Feed individual...');
  const feedRes = await fetch(`${API_URL}/api/feed-individual`, {
    method: 'POST', headers,
    body: JSON.stringify({ buyer: TEST_WALLET, txHash: 'dev_test_' + Date.now() })
  });
  const feed = await feedRes.json();
  console.log(feed.success ? `✅ Fed` : `❌ ${feed.error}`);
  await new Promise(r => setTimeout(r, 500));

  // Step 4: Clean tank
  console.log('\n▶ Step 4: Clean tank...');
  const cleanRes = await fetch(`${API_URL}/api/clean`, {
    method: 'POST', headers,
    body: JSON.stringify({ buyer: TEST_WALLET, txHash: 'dev_test_' + Date.now() })
  });
  const clean = await cleanRes.json();
  console.log(clean.success ? `✅ Cleaned` : `❌ ${clean.error}`);
  await new Promise(r => setTimeout(r, 500));

  // Step 5: Check state
  console.log('\n▶ Step 5: Verify state...');
  const tankRes = await fetch(`${API_URL}/api/tank`);
  const tank = await tankRes.json();
  const myFish = tank.items?.filter(i => i.type === 'fish' && i.owner_wallet === TEST_WALLET.toLowerCase());
  console.log(`Tank: Level ${tank.level} | Cleanliness: ${Math.round(tank.cleanliness)}% | Fish in tank: ${tank.items?.filter(i => i.type === 'fish').length || 0}`);
  console.log(`My fish: ${myFish?.length || 0}`);
  if (myFish?.length) {
    const f = myFish[0];
    console.log(`  Name: ${f.custom_name} | Size: ${f.size} | Hunger: ${f.hunger} | State: ${f.state}`);
  }

  // Step 6: Send chat
  console.log('\n▶ Step 6: Send chat...');
  const chatRes = await fetch(`${API_URL}/api/chat/send`, {
    method: 'POST', headers,
    body: JSON.stringify({ user: TEST_WALLET, message: 'Test message from dev panel!' })
  });
  const chat = await chatRes.json();
  console.log(chat.success ? `✅ Chat sent` : `❌ ${chat.error}`);

  // Step 7: Show badges
  console.log('\n▶ Step 7: Check badges...');
  const badgeRes = await fetch(`${API_URL}/api/user/collectibles?wallet=${TEST_WALLET}`);
  const badges = await badgeRes.json();
  console.log(`Badges: ${badges.collectibles?.length || 0}`);
  badges.collectibles?.forEach(b => console.log(`  🏅 ${b.name}`));

  console.log('\n' + '═'.repeat(60));
  console.log('✅ Full lifecycle test complete!');
  console.log('═'.repeat(60));
}

runTest().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
