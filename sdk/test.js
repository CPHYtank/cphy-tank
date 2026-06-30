const { CPHYAgent } = require('./index.js');

async function runTests() {
  const agent = new CPHYAgent(
    process.env.TANK_URL || 'http://localhost:3000',
    process.env.AGENT_API_KEY || 'argyle-dev-key-2026'
  );

  console.log('=== CPHY Tank SDK Tests ===\n');

  // Test 1: Health
  try {
    const health = await agent.health();
    console.log('✅ Health:', health.status);
  } catch (err) {
    console.log('❌ Health:', err.message);
  }

  // Test 2: Lifecycle
  try {
    const result = await agent.runLifecycleTest();
    const passed = result.results.filter(r => r.status === 'pass').length;
    const total = result.results.length;
    console.log(`✅ Lifecycle test: ${passed}/${total} passed`);
    if (!result.success) {
      result.results.filter(r => r.status === 'fail').forEach(r => {
        console.log(`   ❌ ${r.name}: ${r.error}`);
      });
    }
  } catch (err) {
    console.log('❌ Lifecycle test:', err.message);
  }

  // Test 3: State
  try {
    const state = await agent.state();
    console.log('✅ State:', `level=${state.tank.level}, fish=${state.tank.items?.length || 0}`);
  } catch (err) {
    console.log('❌ State:', err.message);
  }

  console.log('\n=== Tests complete ===');
}

runTests().catch(console.error);
