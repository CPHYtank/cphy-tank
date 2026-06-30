/**
 * CPHY Tank — Multi-Wallet Test Orchestrator
 * 
 * Reads test-scenarios.json and executes actions for each wallet
 * with REAL on-chain token transfers on Base Sepolia.
 * 
 * Run: node test/multi-wallet-orchestrator.js
 */

const fs = require('fs');
const { ethers } = require('ethers');
const { CPHYAgent } = require('../public/agent-sdk.js');

const CONFIG = JSON.parse(fs.readFileSync('./test/test-scenarios.json', 'utf8'));
const { testConfig, wallets } = CONFIG;

const provider = new ethers.JsonRpcProvider(testConfig.rpcUrl);

const tokenAbi = [
  'function transfer(address,uint256) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)'
];

const log = (icon, ...args) => console.log(`${icon} ${args.join(' ')}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

class WalletExecutor {
  constructor(scenario) {
    this.scenario = scenario;
    this.wallet = new ethers.Wallet(scenario.privateKey, provider);
    this.agent = new CPHYAgent(testConfig.baseUrl, testConfig.apiKey);
    this.token = new ethers.Contract(testConfig.tokenContract, tokenAbi, this.wallet);
    this.address = this.wallet.address;
    this.shortAddr = this.address.slice(0, 8) + '...' + this.address.slice(-4);
  }

  async checkBalance() {
    const eth = await provider.getBalance(this.address);
    const cphy = await this.token.balanceOf(this.address);
    return {
      eth: parseFloat(ethers.formatEther(eth)),
      cphy: parseFloat(ethers.formatUnits(cphy, testConfig.tokenDecimals))
    };
  }

  async sendTokens(to, amount) {
    const value = ethers.parseUnits(amount.toString(), testConfig.tokenDecimals);
    const tx = await this.token.transfer(to, value);
    await tx.wait();
    return tx.hash;
  }

  async execute() {
    const persona = this.scenario.persona;
    log('🎭', `Wallet ${this.scenario.index}`, `| ${persona} | ${this.shortAddr}`);
    
    const bal = await this.checkBalance();
    log('  💰', `Balance: ${bal.eth.toFixed(4)} ETH, ${bal.cphy.toFixed(0)} CPHY`);

    if (bal.eth < 0.001) {
      log('  ⚠️', 'Insufficient ETH for gas, skipping...');
      return { skipped: true, reason: 'no eth' };
    }

    const results = [];

    for (const action of this.scenario.actions) {
      await sleep(action.delay || testConfig.delayBetweenActions);
      
      try {
        const result = await this.executeAction(action);
        results.push({ action: action.type, status: 'pass', result });
        log('    ✅', action.type);
      } catch (err) {
        results.push({ action: action.type, status: 'fail', error: err.message });
        log('    ❌', action.type, '-', err.message);
      }
    }

    return { skipped: false, results };
  }

  async executeAction(action) {
    switch (action.type) {
      case 'setUsername':
        return await this.agent.setUsername(this.address, action.username);

      case 'buyFish': {
        const shop = await this.agent.getShop();
        let item = shop.fish.find(f => f.id === action.fishType);
        if (!item) throw new Error(`Fish type ${action.fishType} not found`);
        
        // Check if wallet already has fish - if so, skip buy (can't downgrade)
        try {
          const state = await this.agent.state();
          const existing = state.tank.items.find(f => f.owner_wallet.toLowerCase() === this.address.toLowerCase());
          if (existing) {
            if (item.size <= existing.size) {
              // Skip buy - already have same or larger fish
              return { success: true, skipped: true, message: `Already have ${existing.type} (size ${existing.size}), skipping buy` };
            }
            // Has smaller fish, will replace it
          }
        } catch (e) {}
        
        const txHash = await this.sendTokens(testConfig.treasuryWallet, item.price);
        const result = await this.agent.buyFish(item.id, this.address, action.name, txHash);
        result.txHash = txHash;
        result.tokensSpent = item.price;
        result.fishType = item.id;
        return result;
      }

      case 'feedIndividual': {
        // Send 1 CPHY for feed
        const txHash = await this.sendTokens(testConfig.treasuryWallet, 1);
        return await this.agent.feedIndividual(this.address, txHash);
      }

      case 'feedCommunity': {
        const amount = action.amount || 1;
        const txHash = await this.sendTokens(testConfig.treasuryWallet, amount);
        return await this.agent.feedCommunity(this.address, amount, txHash);
      }

      case 'chat':
        return await this.agent.chat(this.address, action.message);

      case 'sendDM': {
        // Start conversation and get ID directly
        const startRes = await this.agent.startDM(this.address, action.recipient);
        if (!startRes.success || !startRes.conversation) throw new Error('Failed to start DM conversation');
        return await this.agent.sendDM(this.address, startRes.conversation.id, action.message);
      }

      case 'tip': {
        const txHash = await this.sendTokens(action.recipient, action.amount);
        return await this.agent.sendTip(this.address, action.recipient, action.amount, txHash);
      }

      case 'upgradeTank':
        return await this.agent.upgrade();

      case 'addFriend': {
        return await this.agent.sendFriendRequest(this.address, action.friendWallet);
      }

      case 'react': {
        // Get last message to react to
        const state = await this.agent.state();
        const lastMsg = state.chat[0];
        if (!lastMsg) throw new Error('No messages to react to');
        return await this.agent.reactToMessage(this.address, lastMsg.id, action.emoji);
      }

      default:
        throw new Error(`Unknown action type: ${action.type}`);
    }
  }
}

async function main() {
  log('🚀', 'CPHY Multi-Wallet Test Orchestrator');
  log('🔗', 'Base URL:', testConfig.baseUrl);
  log('⛓️', 'Network:', 'Base Sepolia');
  log('🐟', 'Wallets:', wallets.length);
  log('');

  const allResults = [];
  let completed = 0;
  let skipped = 0;
  let failed = 0;

  for (const scenario of wallets) {
    const executor = new WalletExecutor(scenario);
    const result = await executor.execute();
    
    if (result.skipped) {
      skipped++;
    } else {
      completed++;
      const failedActions = result.results.filter(r => r.status === 'fail').length;
      if (failedActions > 0) failed++;
      allResults.push({ wallet: scenario.index, ...result });
    }

    // Delay between wallets
    await sleep(testConfig.delayBetweenWallets);
  }

  // Summary
  log('');
  log('📊', 'Test Complete');
  log('================');
  log('✅ Completed:', completed);
  log('⚠️ Skipped:', skipped);
  log('❌ With failures:', failed);
  log('');

  // Save results
  fs.writeFileSync('./test/multi-wallet-results.json', JSON.stringify(allResults, null, 2));
  log('💾 Results saved to test/multi-wallet-results.json');
}

main().catch(err => {
  log('💥', 'Fatal error:', err.message);
  process.exit(1);
});
