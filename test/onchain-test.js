/**
 * CPHY Tank — On-Chain Transaction Test
 * 
 * Tests the full flow of real token transfers:
 * 1. Create wallet
 * 2. Claim faucet
 * 3. Buy fish with real CPHY
 * 4. Feed with real CPHY
 * 5. Send tip with real CPHY
 * 
 * Requires: npm install ethers
 * Run: cd cphy/tank && node test/onchain-test.js
 */

const { ethers } = require('ethers');
const { CPHYAgent } = require('../public/agent-sdk.js');

// ================================================================
// CONFIG
// ================================================================

const CONFIG = {
  baseUrl: process.env.TANK_URL || 'http://localhost:3000',
  apiKey: process.env.AGENT_API_KEY || 'argyle-dev-key-2026',
  rpcUrl: 'https://sepolia.base.org',
  chainId: 84532,
  tokenContract: '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4',
  tokenDecimals: 18,
  treasuryWallet: '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3',
};

// ================================================================
// ON-CHAIN TESTER
// ================================================================

class OnChainTester {
  constructor() {
    this.agent = new CPHYAgent(CONFIG.baseUrl, CONFIG.apiKey);
    this.provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl);
    this.results = [];
  }

  log(step, status, details = '') {
    const icon = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '⏳';
    console.log(`${icon} ${step} ${details}`);
    this.results.push({ step, status, details });
  }

  async run() {
    console.log('🔗 On-Chain Transaction Test');
    console.log('============================');
    console.log(`Network: Base Sepolia (Chain ID: ${CONFIG.chainId})`);
    console.log(`Token: ${CONFIG.tokenContract}`);
    console.log('');

    // Step 1: Generate or load wallet
    await this.setupWallet();

    // Step 2: Check balance
    await this.checkBalance();

    // Step 3: Claim faucet if needed
    await this.claimFaucet();

    // Step 4: Test real buy (with txHash)
    await this.testRealBuy();

    // Step 5: Test real feed (with txHash)
    await this.testRealFeed();

    // Step 6: Test real tip (with txHash)
    await this.testRealTip();

    // Summary
    this.printSummary();
  }

  async setupWallet() {
    this.log('Setup Wallet', 'running');

    // Use existing private key or generate new
    const privateKey = process.env.TEST_PRIVATE_KEY;
    if (privateKey) {
      this.wallet = new ethers.Wallet(privateKey, this.provider);
      this.log('Setup Wallet', 'pass', `(existing: ${this.wallet.address.slice(0, 12)}...)`);
    } else {
      this.wallet = ethers.Wallet.createRandom().connect(this.provider);
      this.log('Setup Wallet', 'pass', `(new: ${this.wallet.address.slice(0, 12)}...)`);
      console.log('⚠️  New wallet has no funds. Set TEST_PRIVATE_KEY env var to use existing wallet.');
    }

    // Setup token contract
    this.token = new ethers.Contract(
      CONFIG.tokenContract,
      [
        'function transfer(address,uint256) returns (bool)',
        'function balanceOf(address) view returns (uint256)',
        'function decimals() view returns (uint8)'
      ],
      this.wallet
    );
  }

  async checkBalance() {
    this.log('Check Balance', 'running');

    try {
      const ethBalance = await this.provider.getBalance(this.wallet.address);
      const cphyBalance = await this.token.balanceOf(this.wallet.address);

      this.ethBalance = ethers.formatEther(ethBalance);
      this.cphyBalance = ethers.formatUnits(cphyBalance, CONFIG.tokenDecimals);

      this.log('Check Balance', 'pass', `ETH: ${this.ethBalance.slice(0, 6)}, CPHY: ${this.cphyBalance.slice(0, 10)}`);
    } catch (err) {
      this.log('Check Balance', 'fail', err.message);
    }
  }

  async claimFaucet() {
    this.log('Claim Faucet', 'running');

    // Check if we need faucet
    if (parseFloat(this.ethBalance) > 0.001 && parseFloat(this.cphyBalance) > 100) {
      this.log('Claim Faucet', 'pass', 'Already funded');
      return;
    }

    try {
      const res = await this.agent.claimFaucet(this.wallet.address);
      if (res.success) {
        this.log('Claim Faucet', 'pass', `Got ${res.eth} ETH + ${res.cphy} CPHY`);
        // Wait a bit for balance to update
        await new Promise(r => setTimeout(r, 3000));
        await this.checkBalance();
      } else {
        this.log('Claim Faucet', 'fail', res.error || 'Unknown error');
      }
    } catch (err) {
      this.log('Claim Faucet', 'fail', err.message);
    }
  }

  async sendTokens(to, amount) {
    const value = ethers.parseUnits(amount.toString(), CONFIG.tokenDecimals);
    this.log(`Send ${amount} CPHY`, 'running', `to ${to.slice(0, 12)}...`);

    try {
      const tx = await this.token.transfer(to, value);
      this.log(`Send ${amount} CPHY`, 'pass', `tx: ${tx.hash.slice(0, 20)}...`);

      const receipt = await tx.wait();
      this.log(`Confirm TX`, 'pass', `block ${receipt.blockNumber}`);

      return tx.hash;
    } catch (err) {
      this.log(`Send ${amount} CPHY`, 'fail', err.message);
      throw err;
    }
  }

  async testRealBuy() {
    this.log('Real Buy Fish', 'running');

    try {
      // Get shop to find price
      const shop = await this.agent.getShop();
      const minnow = shop.fish.find(f => f.id === 'minnow');
      if (!minnow) throw new Error('Minnow not found in shop');

      // Send real tokens
      const txHash = await this.sendTokens(CONFIG.treasuryWallet, minnow.price);

      // Call agent API with proof
      const res = await this.agent.buyFish('minnow', this.wallet.address, 'OnChainTest');
      
      if (res.success) {
        this.log('Real Buy Fish', 'pass', `${minnow.price} CPHY for minnow`);
      } else {
        this.log('Real Buy Fish', 'fail', 'API returned success=false');
      }
    } catch (err) {
      this.log('Real Buy Fish', 'fail', err.message);
    }
  }

  async testRealFeed() {
    this.log('Real Feed Individual', 'running');

    try {
      // Send 1 CPHY for feeding
      const txHash = await this.sendTokens(CONFIG.treasuryWallet, 1);

      // Call agent API with proof
      const res = await this.agent.feedIndividual(this.wallet.address, txHash);

      if (res.success) {
        this.log('Real Feed Individual', 'pass', '1 CPHY for feed');
      } else {
        this.log('Real Feed Individual', 'fail', 'API returned success=false');
      }
    } catch (err) {
      this.log('Real Feed Individual', 'fail', err.message);
    }
  }

  async testRealTip() {
    this.log('Real Tip', 'running');

    try {
      const tipAmount = 10;
      const recipient = CONFIG.treasuryWallet; // Tip to treasury for testing

      // Send real tokens to recipient
      const txHash = await this.sendTokens(recipient, tipAmount);

      // Call agent API with proof
      const res = await this.agent.sendTip(this.wallet.address, recipient, tipAmount, txHash);

      if (res.success) {
        this.log('Real Tip', 'pass', `${tipAmount} CPHY tipped`);
      } else {
        this.log('Real Tip', 'fail', 'API returned success=false');
      }
    } catch (err) {
      this.log('Real Tip', 'fail', err.message);
    }
  }

  printSummary() {
    console.log('\n' + '='.repeat(50));
    console.log('📊 On-Chain Test Summary');
    console.log('='.repeat(50));

    const passed = this.results.filter(r => r.status === 'pass').length;
    const failed = this.results.filter(r => r.status === 'fail').length;

    this.results.forEach(r => {
      const icon = r.status === 'pass' ? '✅' : r.status === 'fail' ? '❌' : '⏳';
      console.log(`${icon} ${r.step}: ${r.details}`);
    });

    console.log(`\n${passed} passed, ${failed} failed`);

    if (failed > 0) {
      console.log('\n⚠️  Some tests failed. Check:');
      console.log('  - Wallet has enough ETH for gas');
      console.log('  - Wallet has enough CPHY tokens');
      console.log('  - Server is running and connected to Base Sepolia');
      process.exit(1);
    } else {
      console.log('\n🎉 All on-chain tests passed!');
      process.exit(0);
    }
  }
}

// ================================================================
// RUN
// ================================================================

if (require.main === module) {
  const tester = new OnChainTester();
  tester.run().catch(err => {
    console.error('💥 Fatal error:', err);
    process.exit(1);
  });
}

module.exports = { OnChainTester };
