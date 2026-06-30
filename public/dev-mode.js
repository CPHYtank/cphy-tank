/*
 * CPHY Tank — Public User Flow Test Panel
 * Tests everything a real user would do, without needing MetaMask or real txs.
 * Toggle: Shift+D or ?dev=true in URL
 */

(function() {
  'use strict';

  let devPanel = null;
  let testWallet = null;
  const API_URL = window.location.origin;

  // Check for dev mode in URL
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('dev') === 'true') enableDevMode();

  // Keyboard shortcut: Shift+D
  document.addEventListener('keydown', (e) => {
    if (e.shiftKey && e.key === 'D') toggleDevMode();
  });

  function toggleDevMode() {
    if (devPanel?.style.display === 'block') {
      devPanel.style.display = 'none';
    } else {
      enableDevMode();
    }
  }

  function enableDevMode() {
    if (!devPanel) createDevPanel();
    devPanel.style.display = 'block';
    console.log('🧪 Dev Mode: Public User Flow Testing');
    refreshWalletDisplay();
  }

  function createDevPanel() {
    devPanel = document.createElement('div');
    devPanel.id = 'dev-panel';
    devPanel.style.cssText = `
      position: fixed; bottom: 10px; right: 10px; width: 380px; max-height: 90vh;
      overflow-y: auto; background: rgba(0,0,0,0.95); color: #00ff00;
      border: 2px solid #00ff00; border-radius: 8px; padding: 12px;
      font-family: monospace; font-size: 12px; z-index: 10000; display: none;
    `;

    devPanel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;color:#00ff00;">🧪 TEST PANEL</h3>
        <button onclick="this.closest('#dev-panel').style.display='none'"
          style="background:#ff4444;color:white;border:none;padding:2px 8px;cursor:pointer;border-radius:4px;">✕</button>
      </div>

      <!-- Wallet Status -->
      <div id="dev-wallet-status" style="background:#111;padding:8px;border-radius:4px;margin-bottom:10px;">
        <strong>🔑 Wallet:</strong> <span id="dev-wallet-addr">Not connected</span><br>
        <strong>💰 Balance:</strong> <span id="dev-wallet-bal">—</span>
      </div>

      <!-- Results Log -->
      <div id="dev-results" style="background:#111;padding:8px;border-radius:4px;margin-bottom:10px;max-height:120px;overflow-y:auto;font-size:11px;color:#ccc;">
        <div style="color:#888;">Click a button to test...</div>
      </div>

      <div id="dev-sections"></div>
    `;

    document.body.appendChild(devPanel);
    createDevSections();
  }

  function createDevSections() {
    const sections = document.getElementById('dev-sections');
    if (!sections) return;

    sections.innerHTML = `
      <div class="dev-section" style="margin-bottom:10px;">
        <h4 style="margin:5px 0;color:#ffff00;">🔑 Wallet</h4>
        <button onclick="devConnectWallet()">Connect Test Wallet</button>
        <button onclick="devClaimFaucet()">🚰 Claim Faucet</button>
        <button onclick="devCheckBalance()">Check Balance</button>
        <button onclick="devDisconnect()">Disconnect</button>
      </div>

      <div class="dev-section" style="margin-bottom:10px;">
        <h4 style="margin:5px 0;color:#ffff00;">🐟 My Fish</h4>
        <button onclick="devBuyFish('minnow')">Buy Minnow</button>
        <button onclick="devUpgradeFish()">Upgrade Fish</button>
        <button onclick="devDowngradeFish()">Downgrade Fish</button>
        <button onclick="devFeedIndividual()">Feed My Fish</button>
        <button onclick="devRenameFish()">Rename Fish</button>
        <button onclick="devSetFishState('healthy')">Healthy</button>
        <button onclick="devSetFishState('ghost')">Ghost</button>
      </div>

      <div class="dev-section" style="margin-bottom:10px;">
        <h4 style="margin:5px 0;color:#ffff00;">🌊 Tank Actions</h4>
        <button onclick="devCleanTank()">Clean Tank</button>
        <button onclick="devFeedCommunity(10)">Feed Community (10)</button>
        <button onclick="devContributeUpgrade(10)">Fund Upgrade (10)</button>
        <button onclick="devBuyChatCredits(100)">Buy Chat Credits (100)</button>
        <button onclick="devUpgradeTank()">Upgrade Tank Lvl</button>
        <button onclick="devDowngradeTank()">Downgrade Tank</button>
        <div style="margin-top:8px;border-top:1px solid #555;padding-top:8px;">
          <small style="color:#aaa;">Set Cleanliness State:</small><br>
          <button onclick="devSetCleanliness(100)" style="margin:2px;">💎 Crystal (100%)</button>
          <button onclick="devSetCleanliness(90)" style="margin:2px;">✨ Sparkling (90%)</button>
          <button onclick="devSetCleanliness(70)" style="margin:2px;">🍀 Mild Algae (70%)</button>
          <button onclick="devSetCleanliness(50)" style="margin:2px;">🟢 Murky (50%)</button>
          <button onclick="devSetCleanliness(30)" style="margin:2px;">🟤 Algae Bloom (30%)</button>
          <button onclick="devSetCleanliness(10)" style="margin:2px;">⚫ Filthy (10%)</button>
          <button onclick="devSetCleanliness(0)" style="margin:2px;">☠️ Toxic (0%)</button>
        </div>
      </div>

      <div class="dev-section" style="margin-bottom:10px;">
        <h4 style="margin:5px 0;color:#ffff00;">💬 Social</h4>
        <button onclick="devSendChat()">Send Chat</button>
        <button onclick="devAddFriend()">Add Friend</button>
        <button onclick="devClearChat()">Clear Chat</button>
      </div>

      <div class="dev-section" style="margin-bottom:10px;">
        <h4 style="margin:5px 0;color:#ffff00;">📊 State</h4>
        <button onclick="devShowMyFish()">Show My Fish</button>
        <button onclick="devShowTankState()">Show Tank State</button>
        <button onclick="devShowEvents()">Show Events</button>
        <button onclick="devShowBadges()">Show My Badges</button>
        <button onclick="devResetBadges()">Reset Badges</button>
      </div>

      <div class="dev-section" style="margin-bottom:10px;">
        <h4 style="margin:5px 0;color:#ffff00;">🔧 Quick Scenarios</h4>
        <button onclick="devFullLifecycle()" style="background:#0066cc;color:white;font-weight:bold;">▶ Full Lifecycle</button>
        <button onclick="devResetAll()">Reset All</button>
        <button onclick="devKillAll()">Kill All Fish</button>
        <button onclick="devHealAll()">Heal All</button>
        <button onclick="devCreateEvent()">Create Event</button>
        <button onclick="devDeleteEvent()">Delete Current Event</button>
      </div>
    `;

    sections.querySelectorAll('button').forEach(btn => {
      btn.style.cssText = `
        margin: 2px; padding: 4px 8px; background: #2d2d2d; color: #00ff00;
        border: 1px solid #444; border-radius: 4px; cursor: pointer; font-size: 11px;
        font-family: monospace;
      ` + (btn.style.cssText || '');
    });
  }

  // ─── Logging ───
  function log(msg, type = 'info') {
    const container = document.getElementById('dev-results');
    if (!container) return;
    const color = type === 'error' ? '#ff6666' : type === 'success' ? '#66ff66' : '#ccc';
    const time = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const line = document.createElement('div');
    line.style.cssText = `color:${color};margin:2px 0;`;
    line.textContent = `[${time}] ${msg}`;
    container.appendChild(line);
    container.scrollTop = container.scrollHeight;
    // Keep last 50 lines
    while (container.children.length > 50) container.removeChild(container.firstChild);
  }

  // ─── Wallet Helpers ───
  function getWallet() {
    return testWallet || window.currentUser || 'anonymous';
  }

  function isConnected() {
    return testWallet !== null || (window.currentUser && window.currentUser !== 'anonymous');
  }

  function getTestHeaders() {
    return { 'Content-Type': 'application/json', 'X-Dev-Test': 'true' };
  }

  function getFakeTxHash() {
    return 'dev_test_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
  }

  function refreshWalletDisplay() {
    const addrEl = document.getElementById('dev-wallet-addr');
    const balEl = document.getElementById('dev-wallet-bal');
    if (!addrEl) return;
    const wallet = getWallet();
    if (wallet === 'anonymous') {
      addrEl.textContent = 'Not connected';
      addrEl.style.color = '#888';
      balEl.textContent = '—';
    } else {
      addrEl.textContent = wallet.slice(0, 8) + '...' + wallet.slice(-4);
      addrEl.style.color = '#00ff00';
      devCheckBalance();
    }
  }

  // ─── API Functions ───

  window.devConnectWallet = async function() {
    testWallet = '0x' + Array.from({length: 40}, () => Math.floor(Math.random()*16).toString(16)).join('');
    window.currentUser = testWallet;
    log('Connected: ' + testWallet.slice(0, 12) + '...', 'success');
    refreshWalletDisplay();
    if (window.loadUserData) window.loadUserData();
    if (window.loadTank) window.loadTank();
  };

  window.devDisconnect = function() {
    testWallet = null;
    window.currentUser = 'anonymous';
    log('Disconnected', 'info');
    refreshWalletDisplay();
  };

  window.devClaimFaucet = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log('Claiming faucet...');
    try {
      const res = await fetch(`${API_URL}/api/faucet`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ walletAddress: wallet })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Faucet: ${data.amount} tCPHY + ${data.ethAmount} ETH`, 'success');
        refreshWalletDisplay();
      } else {
        log('❌ Faucet: ' + (data.error || 'failed'), 'error');
      }
    } catch (err) { log('❌ Faucet error: ' + err.message, 'error'); }
  };

  window.devCheckBalance = async function() {
    const wallet = getWallet();
    if (!isConnected()) return;
    try {
      const res = await fetch(`${API_URL}/api/user?wallet=${wallet}`);
      const data = await res.json();
      const balEl = document.getElementById('dev-wallet-bal');
      if (balEl) balEl.textContent = (data.tank_coins || 0) + ' tCPHY (DB) | ' + (data.balance || 0) + ' on-chain';
      log(`Balance: ${data.tank_coins || 0} tCPHY (DB)`);
    } catch (err) { log('Balance check failed', 'error'); }
  };

  window.devBuyFish = async function(itemId) {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log(`Buying ${itemId}...`);
    try {
      const res = await fetch(`${API_URL}/api/buy`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ itemId, buyer: wallet, txHash: getFakeTxHash(), fishName: 'Dev' + itemId })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Bought: ${data.fish.custom_name || data.fish.name} (${data.fish.size}px)`, 'success');
        if (data.newBadges?.length) log('🏅 Badges: ' + data.newBadges.map(b => b.name).join(', '));
        if (window.loadTank) window.loadTank();
        if (window.renderPersonalBowl) window.renderPersonalBowl();
        // Reload badge data
        setTimeout(() => { if (window.loadUserData) window.loadUserData(); }, 500);
      } else {
        log('❌ Buy failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Buy error: ' + err.message, 'error'); }
  };

  window.devUpgradeFish = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    
    // Get current fish
    try {
      const res = await fetch(`${API_URL}/api/tank`);
      const data = await res.json();
      const myFish = data.items?.find(i => i.type === 'fish' && i.owner_wallet === wallet.toLowerCase());
      
      if (!myFish) {
        log('No fish to upgrade. Buy one first.', 'error');
        return;
      }
      
      // Get shop config to find next tier
      const shopRes = await fetch(`${API_URL}/api/shop`);
      const shop = await shopRes.json();
      const fishList = shop.fish || [];
      
      // Sort by size ascending
      const sorted = [...fishList].sort((a, b) => a.size - b.size);
      const currentIndex = sorted.findIndex(f => f.size > myFish.size);
      
      if (currentIndex === -1) {
        log('Already at max tier!', 'error');
        return;
      }
      
      const nextFish = sorted[currentIndex];
      log(`Upgrading to ${nextFish.name}...`);
      
      await devBuyFish(nextFish.id);
    } catch (err) { log('❌ Upgrade error: ' + err.message, 'error'); }
  };

  window.devDowngradeFish = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    
    try {
      const res = await fetch(`${API_URL}/api/tank`);
      const data = await res.json();
      const myFish = data.items?.find(i => i.type === 'fish' && i.owner_wallet === wallet.toLowerCase());
      
      if (!myFish) {
        log('No fish to downgrade. Buy one first.', 'error');
        return;
      }
      
      const shopRes = await fetch(`${API_URL}/api/shop`);
      const shop = await shopRes.json();
      const fishList = shop.fish || [];
      
      const sorted = [...fishList].sort((a, b) => a.size - b.size);
      const currentIndex = sorted.findIndex(f => f.size >= myFish.size);
      
      if (currentIndex <= 0) {
        log('Already at lowest tier!', 'error');
        return;
      }
      
      const prevFish = sorted[currentIndex - 1];
      log(`Downgrading to ${prevFish.name}...`);
      
      await devBuyFish(prevFish.id);
    } catch (err) { log('❌ Downgrade error: ' + err.message, 'error'); }
  };

  window.devFeedIndividual = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log('Feeding individual...');
    try {
      const res = await fetch(`${API_URL}/api/feed-individual`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ buyer: wallet, txHash: getFakeTxHash() })
      });
      const data = await res.json();
      if (data.success) {
        log('✅ Fed individual fish', 'success');
        if (window.loadTank) window.loadTank();
        if (data.newBadges?.length) log('🏅 Badges: ' + data.newBadges.map(b => b.name).join(', '));
        setTimeout(() => { if (window.loadUserData) window.loadUserData(); }, 500);
      } else {
        log('❌ Feed failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Feed error: ' + err.message, 'error'); }
  };

  window.devRenameFish = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    const name = prompt('New fish name?');
    if (!name) return;
    log('Renaming to: ' + name);
    try {
      const res = await fetch(`${API_URL}/api/rename`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ buyer: wallet, txHash: getFakeTxHash(), newName: name })
      });
      const data = await res.json();
      if (data.success) {
        log('✅ Renamed to: ' + name, 'success');
        if (window.loadTank) window.loadTank();
      } else {
        log('❌ Rename failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Rename error: ' + err.message, 'error'); }
  };

  window.devSetFishState = async function(state) {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log('Setting fish state: ' + state);
    try {
      const res = await fetch(`${API_URL}/api/dev/set-fish-state`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ state, hunger: state === 'healthy' ? 100 : 0 })
      });
      const data = await res.json();
      if (data.success) {
        log('✅ State set: ' + state, 'success');
        if (window.loadTank) window.loadTank();
      } else {
        log('❌ State failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ State error: ' + err.message, 'error'); }
  };

  window.devCleanTank = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log('Cleaning tank (simulating 60s of scrubbing)...');
    try {
      const res = await fetch(`${API_URL}/api/clean`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer: wallet, duration: 60 })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Tank cleaned: ${data.scrubDuration?.toFixed(1)}s scrubbed, +${data.cleanedAmount?.toFixed(2)}% clean`, 'success');
        if (window.loadTank) window.loadTank();
        if (data.newBadges?.length) log('🏅 Badges: ' + data.newBadges.map(b => b.name).join(', '));
        setTimeout(() => { if (window.loadUserData) window.loadUserData(); }, 500);
      } else {
        log('❌ Clean failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Clean error: ' + err.message, 'error'); }
  };

  window.devFeedCommunity = async function(amount) {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log(`Feeding community: ${amount}...`);
    try {
      const res = await fetch(`${API_URL}/api/feed-community`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ buyer: wallet, txHash: getFakeTxHash(), amount })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Community fed: ${amount}`, 'success');
        if (window.loadTank) window.loadTank();
        if (data.newBadges?.length) log('🏅 Badges: ' + data.newBadges.map(b => b.name).join(', '));
        setTimeout(() => { if (window.loadUserData) window.loadUserData(); }, 500);
      } else {
        log('❌ Feed failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Feed error: ' + err.message, 'error'); }
  };

  window.devContributeUpgrade = async function(amount) {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log(`Contributing ${amount} to upgrade fund...`);
    try {
      const res = await fetch(`${API_URL}/api/upgrade`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ buyer: wallet, txHash: getFakeTxHash(), amount })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Contributed: ${amount}`, 'success');
        if (data.upgraded) log('🎉 TANK UPGRADED!', 'success');
        if (data.newBadges?.length) log('🏅 Badges: ' + data.newBadges.map(b => b.name).join(', '));
        if (window.loadUpgradeFund) window.loadUpgradeFund();
        if (window.loadTank) window.loadTank();
        setTimeout(() => { if (window.loadUserData) window.loadUserData(); }, 500);
      } else {
        log('❌ Contribute failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Contribute error: ' + err.message, 'error'); }
  };

  window.devBuyChatCredits = async function(amount) {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log(`Buying ${amount} chat credits...`);
    try {
      const res = await fetch(`${API_URL}/api/buy-chat-credits`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ buyer: wallet, txHash: getFakeTxHash(), amount })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ +${data.purchased} chat credits! Balance: ${data.credits}`, 'success');
        if (data.newBadges?.length) log('🏅 Badges: ' + data.newBadges.map(b => b.name).join(', '));
        setTimeout(() => { if (window.loadUserData) window.loadUserData(); }, 500);
      } else {
        log('❌ Credit purchase failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Credit error: ' + err.message, 'error'); }
  };

  window.devUpgradeTank = async function() {
    log('Upgrading tank...');
    try {
      const res = await fetch(`${API_URL}/api/dev/upgrade-tank`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      const data = await res.json();
      if (data.success) {
        log(`✅ Tank upgraded: Level ${data.level} (${data.name})`, 'success');
        if (window.loadTank) window.loadTank();
      } else {
        log('❌ Upgrade failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Upgrade error: ' + err.message, 'error'); }
  };

  window.devDowngradeTank = async function() {
    log('Downgrading tank...');
    try {
      const res = await fetch(`${API_URL}/api/dev/downgrade-tank`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      const data = await res.json();
      if (data.success) {
        log(`✅ Tank downgraded: Level ${data.level} (${data.name})`, 'success');
        if (window.loadTank) window.loadTank();
      } else {
        log('❌ Downgrade failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Downgrade error: ' + err.message, 'error'); }
  };

  window.devSetCleanliness = async function(level) {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log(`Setting cleanliness to ${level}%...`);
    try {
      const res = await fetch(`${API_URL}/api/dev/set-cleanliness`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ cleanliness: level })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Cleanliness set to ${data.cleanliness}%`, 'success');
        if (window.loadTank) window.loadTank();
      } else {
        log('❌ Failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Error: ' + err.message, 'error'); }
  };

  window.devSendChat = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    const msg = prompt('Chat message?');
    if (!msg) return;
    log('Sending chat...');
    try {
      const res = await fetch(`${API_URL}/api/chat/send`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ user: wallet, message: msg })
      });
      const data = await res.json();
      if (data.success) {
        log('✅ Chat sent', 'success');
        if (window.loadChatMessages) window.loadChatMessages();
      } else {
        log('❌ Chat failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Chat error: ' + err.message, 'error'); }
  };

  window.devAddFriend = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    const friend = prompt('Friend wallet address?');
    if (!friend) return;
    log('Adding friend...');
    try {
      const res = await fetch(`${API_URL}/api/friends/request`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ wallet: wallet, recipientWallet: friend })
      });
      const data = await res.json();
      if (data.success) {
        log('✅ Friend request sent', 'success');
      } else {
        log('❌ Friend failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Friend error: ' + err.message, 'error'); }
  };

  window.devClearChat = async function() {
    log('Clearing chat...');
    try {
      const res = await fetch(`${API_URL}/api/dev/clear-chat`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      const data = await res.json();
      if (data.success) {
        log('✅ Chat cleared', 'success');
        if (window.loadChatMessages) window.loadChatMessages();
      } else {
        log('❌ Clear failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Clear error: ' + err.message, 'error'); }
  };

  window.devShowMyFish = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    try {
      const res = await fetch(`${API_URL}/api/tank`);
      const data = await res.json();
      const myFish = data.items?.filter(i => i.type === 'fish' && i.owner_wallet === wallet.toLowerCase());
      if (myFish?.length) {
        myFish.forEach(f => {
          log(`🐟 ${f.custom_name || f.name} | ${f.type} | size:${f.size} | hunger:${f.hunger} | state:${f.state}`);
        });
      } else {
        log('No fish found for this wallet');
      }
    } catch (err) { log('❌ Show fish error: ' + err.message, 'error'); }
  };

  window.devShowTankState = async function() {
    try {
      const res = await fetch(`${API_URL}/api/tank`);
      const data = await res.json();
      log(`Tank: Level ${data.level} | Cleanliness: ${Math.round(data.cleanliness)}% | Fish: ${data.items?.filter(i => i.type === 'fish').length || 0}`);
      log(`TVL: ${data.total_value || 0} | Food: ${data.community_food_pool || 0}`);
    } catch (err) { log('❌ Tank state error: ' + err.message, 'error'); }
  };

  window.devShowEvents = async function() {
    try {
      const res = await fetch(`${API_URL}/api/events`);
      const data = await res.json();
      if (data.length) {
        data.forEach(e => log(`🎉 ${e.name} | ${e.description} | until ${new Date(e.end_date).toLocaleTimeString()}`));
      } else {
        log('No active events');
      }
    } catch (err) { log('❌ Events error: ' + err.message, 'error'); }
  };

  window.devShowBadges = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    try {
      const res = await fetch(`${API_URL}/api/user/collectibles?wallet=${wallet}`);
      const data = await res.json();
      if (data.collectibles?.length) {
        data.collectibles.forEach(b => {
          const id = typeof b === 'string' ? b : b.id;
          const name = (typeof b === 'string' ? null : b.name) || (window.BADGE_CATALOG?.[id]?.name) || id;
          log(`🏅 ${name} (${id})`);
        });
      } else {
        log('No badges yet');
      }
    } catch (err) { log('❌ Badges error: ' + err.message, 'error'); }
  };

  window.devResetBadges = async function() {
    const wallet = getWallet();
    if (!isConnected()) { log('Connect wallet first', 'error'); return; }
    log('Resetting badges for ' + wallet.slice(0, 8) + '...');
    try {
      const res = await fetch(`${API_URL}/api/dev/reset-badges`, {
        method: 'POST',
        headers: getTestHeaders(),
        body: JSON.stringify({ targetWallet: wallet })
      });
      const data = await res.json();
      if (data.success) {
        log('✅ Server: ' + data.message, 'success');
        // Clear client state immediately
        if (window.clearBadgeState) window.clearBadgeState();
        // Reload from server
        if (window.loadUserData) {
          log('Reloading user data...');
          await window.loadUserData();
          log('Reload complete');
        }
      } else {
        log('❌ Server error: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Network error: ' + err.message, 'error'); }
  };

  // ─── Quick Scenarios ───

  window.devFullLifecycle = async function() {
    log('▶ Starting full lifecycle test...', 'success');
    await devConnectWallet();
    await new Promise(r => setTimeout(r, 500));
    await devClaimFaucet();
    await new Promise(r => setTimeout(r, 500));
    await devBuyFish('minnow');
    await new Promise(r => setTimeout(r, 500));
    await devFeedIndividual();
    await new Promise(r => setTimeout(r, 500));
    await devCleanTank();
    await new Promise(r => setTimeout(r, 500));
    await devShowMyFish();
    await new Promise(r => setTimeout(r, 500));
    await devShowTankState();
    log('✅ Full lifecycle complete!', 'success');
  };

  window.devResetAll = async function() {
    log('Resetting all...');
    try {
      await fetch(`${API_URL}/api/dev/reset`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      await fetch(`${API_URL}/api/dev/remove-all-fish`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      log('✅ Reset complete', 'success');
      if (window.loadTank) window.loadTank();
    } catch (err) { log('❌ Reset error: ' + err.message, 'error'); }
  };

  window.devKillAll = async function() {
    log('Killing all fish...');
    try {
      const res = await fetch(`${API_URL}/api/dev/kill-all`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      const data = await res.json();
      if (data.success) {
        log('✅ All fish killed', 'success');
        if (window.loadTank) window.loadTank();
      }
    } catch (err) { log('❌ Kill error: ' + err.message, 'error'); }
  };

  window.devHealAll = async function() {
    log('Healing all fish...');
    try {
      const res = await fetch(`${API_URL}/api/dev/heal-all`, { method: 'POST', headers: getTestHeaders(), body: '{}' });
      const data = await res.json();
      if (data.success) {
        log('✅ All fish healed', 'success');
        if (window.loadTank) window.loadTank();
      }
    } catch (err) { log('❌ Heal error: ' + err.message, 'error'); }
  };

  window.devCreateEvent = async function() {
    const name = prompt('Event name:');
    if (!name) return;
    const description = prompt('Event description:') || name;
    const duration = parseInt(prompt('Duration (minutes):') || '60');
    const collectibleId = prompt('Collectible ID (optional):') || null;
    const collectibleName = prompt('Collectible name (optional):') || null;
    
    log(`Creating scheduled event: ${name}...`);
    try {
      const res = await fetch(`${API_URL}/api/dev/create-event`, {
        method: 'POST', headers: getTestHeaders(),
        body: JSON.stringify({ name, description, duration, collectibleId, collectibleName })
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Event created: ${data.event.name} (${data.event.duration} min)`, 'success');
      } else {
        log('❌ Event failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Event error: ' + err.message, 'error'); }
  };

  window.devDeleteEvent = async function() {
    log('Deleting current event...');
    try {
      const res = await fetch(`${API_URL}/api/dev/delete-event`, {
        method: 'POST', headers: getTestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        log(`✅ Deactivated ${data.deactivated} event(s)`, 'success');
      } else {
        log('❌ Delete failed: ' + (data.error || 'unknown'), 'error');
      }
    } catch (err) { log('❌ Delete error: ' + err.message, 'error'); }
  };

  console.log('[DevMode] Public User Flow Test Panel loaded');
})();
