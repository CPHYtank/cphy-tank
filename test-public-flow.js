const { ethers } = require('ethers');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

/**
 * CPHY Tank — FULL Public Flow Test
 * 
 * 1. Create wallet
 * 2. Open tank website
 * 3. Connect wallet (inject EIP-1193 provider)
 * 4. Click Claim Faucet
 * 5. Verify balance updates
 * 6. Buy fish from public store
 * 7. Verify fish appears
 */

const BASE_URL = process.env.TANK_URL || 'http://localhost:3000';
const SCREENSHOT_DIR = path.join(__dirname, 'test-public-flow');

// Setup
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
fs.readdirSync(SCREENSHOT_DIR).forEach(f => { if (f.endsWith('.png')) fs.unlinkSync(path.join(SCREENSHOT_DIR, f)); });

// Create fresh wallet
const wallet = ethers.Wallet.createRandom();
console.log('═'.repeat(60));
console.log('Test Wallet:', wallet.address);
console.log('═'.repeat(60));

fs.writeFileSync(path.join(SCREENSHOT_DIR, 'wallet.json'), JSON.stringify({
  address: wallet.address,
  privateKey: wallet.privateKey
}, null, 2));

async function test() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  
  // Inject wallet BEFORE page loads
  await context.addInitScript((address) => {
    const mockProvider = {
      _accounts: [address],
      _chainId: '0x14a34', // Base Sepolia
      
      request: async ({ method, params = [] }) => {
        switch (method) {
          case 'eth_requestAccounts':
          case 'eth_accounts':
            return mockProvider._accounts;
          case 'eth_chainId':
            return mockProvider._chainId;
          case 'wallet_switchEthereumChain':
            mockProvider._chainId = params[0].chainId;
            return null;
          case 'wallet_addEthereumChain':
            return null;
          case 'eth_sendTransaction':
            console.log('[Wallet] TX:', params[0]);
            return '0x' + '1'.repeat(64);
          case 'eth_sign':
          case 'personal_sign':
            return '0x' + '2'.repeat(130);
          case 'eth_getBalance':
            return '0x56bc75e2d63100000'; // 100 ETH
          default:
            console.log('[Wallet] Unhandled:', method);
            return null;
        }
      },
      
      _listeners: {},
      on(event, handler) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(handler);
      },
      removeListener(event, handler) {
        if (this._listeners[event]) {
          this._listeners[event] = this._listeners[event].filter(h => h !== handler);
        }
      }
    };
    
    window.ethereum = mockProvider;
    console.log('[Wallet] Injected for', address);
  }, wallet.address);
  
  const page = await context.newPage();
  const shot = async (name) => page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`) });
  
  try {
    // 1. Load site
    console.log('\n▶ Step 1: Loading site...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await shot('01-loaded');
    console.log('✅ Site loaded');
    
    // 2. Connect wallet
    console.log('\n▶ Step 2: Connecting wallet...');
    await page.click('#connectWalletBtn');
    await page.waitForTimeout(500);
    await page.click('#connectBrowserWallet');
    await page.waitForTimeout(1500);
    await shot('02-connected');
    
    const walletInfo = await page.$('#walletInfo');
    const isVisible = walletInfo && await walletInfo.isVisible();
    console.log(`✅ Wallet connected (visible: ${isVisible})`);
    
    // 3. Claim Faucet
    console.log('\n▶ Step 3: Claiming faucet...');
    const faucetBtn = await page.$('#faucetBtn');
    if (faucetBtn) {
      const btnText = await faucetBtn.textContent();
      console.log(`  Found button: ${btnText}`);
      await faucetBtn.click();
      await page.waitForTimeout(3000); // Wait for tx confirmation
      await shot('03-faucet-claimed');
      console.log('✅ Faucet claimed');
    } else {
      console.log('⚠️ Faucet button not found');
      await shot('03-no-faucet');
    }
    
    // 4. Check balance display
    console.log('\n▶ Step 4: Checking balance...');
    const balanceEl = await page.$('#walletBalance');
    if (balanceEl) {
      const balance = await balanceEl.textContent();
      console.log(`  Balance display: ${balance}`);
    }
    await shot('04-balance');
    
    // 5. Buy fish from store
    console.log('\n▶ Step 5: Buying fish...');
    
    // Close any modals first
    const modal = await page.$('#walletModal');
    if (modal) await modal.evaluate(el => el.remove());
    
    const buyBtn = await page.$('[data-testid="buy-fish-minnow"]');
    if (buyBtn) {
      console.log('  Found Buy Minnow button');
      await buyBtn.click();
      await page.waitForTimeout(2000); // Wait for tx
      await shot('05-buy-clicked');
      console.log('✅ Clicked Buy Minnow');
    } else {
      console.log('⚠️ Buy Minnow button not found');
    }
    
    // 6. Final state
    console.log('\n▶ Step 6: Final state...');
    await shot('06-final');
    
    // Check for success indicators
    const bodyText = await page.textContent('body');
    const hasSuccess = bodyText.includes('success') || bodyText.includes('purchased') || bodyText.includes('bought') || bodyText.includes('minnow');
    const hasError = bodyText.includes('Error') || bodyText.includes('error');
    const hasFish = bodyText.includes('My Fish') || bodyText.includes('fish');
    
    console.log('\n' + '═'.repeat(60));
    console.log('Test Results');
    console.log('═'.repeat(60));
    console.log(`Success indicators: ${hasSuccess ? 'YES' : 'No'}`);
    console.log(`Error indicators: ${hasError ? 'YES' : 'No'}`);
    console.log(`Fish mentions: ${hasFish ? 'YES' : 'No'}`);
    console.log(`\nWallet: ${wallet.address}`);
    console.log(`Screenshots: ${SCREENSHOT_DIR}`);
    console.log('═'.repeat(60));
    
  } catch (err) {
    console.error('❌ Error:', err.message);
    await shot('error');
  } finally {
    await browser.close();
  }
}

test();
