// Wallet Integration Module for CPHY Tank
// Multi-wallet support: MetaMask, Coinbase, Rainbow, WalletConnect
// Network: Base Sepolia (testnet)

const CPHY_CONFIG = {
  testnet: {
    address: '0xC5B4f6a56a734cBA957312bd4C30359Eae3246e4', // TestCPHY deployed on Base Sepolia
    chainId: 84532,
    rpc: 'https://sepolia.base.org',
    name: 'Base Sepolia',
    nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }
  }
};

const ERC20_ABI = [
  "function balanceOf(address account) view returns (uint256)",
  "function transfer(address recipient, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function name() view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];

const MIN_CPHY_FOR_ACCESS = 100;

const TOKEN_CONFIG = CPHY_CONFIG.testnet;

let provider = null;
let signer = null;
let walletAddress = null;
let cphyBalance = 0;
let cphyDecimals = 18;
let selectedWallet = null;

// ====================
// WALLET UI
// ====================

function initWalletUI() {
  const container = document.getElementById('walletContainer') || document.body;
  
  const walletDiv = document.createElement('div');
  walletDiv.id = 'walletComponent';
  walletDiv.className = 'wallet-component';

  walletDiv.innerHTML = `
    <button id="connectWalletBtn" class="wallet-connect-btn">
      <span class="wallet-icon">🔗</span>
      <span>Connect Wallet</span>
    </button>
    <div id="walletInfo" class="wallet-info">
      <div class="wallet-card">
        <div class="wallet-header">
          <span id="walletAddress" class="wallet-address"></span>
          <span class="wallet-network-badge">${TOKEN_CONFIG.name}</span>
        </div>
        <div class="wallet-balance">
          <span class="wallet-balance-label">Balance</span>
          <span id="walletBalance" class="wallet-balance-value">0 tCPHY</span>
        </div>
        <div class="wallet-actions">
          <button id="faucetBtn" class="btn-small btn-faucet">🚰 Faucet</button>
          <button id="disconnectWalletBtn" class="btn-small btn-disconnect">Disconnect</button>
        </div>
      </div>
    </div>
  `;

  container.appendChild(walletDiv);

  document.getElementById('connectWalletBtn').addEventListener('click', showWalletModal);
  document.getElementById('disconnectWalletBtn').addEventListener('click', disconnectWallet);
  document.getElementById('faucetBtn').addEventListener('click', requestFaucet);
}

function showWalletModal() {
  const existing = document.getElementById('walletModal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'walletModal';
  modal.className = 'wallet-modal-overlay';

  modal.innerHTML = `
    <div class="wallet-modal">
      <h2>Connect Wallet</h2>
      <p class="wallet-modal-subtitle">Connect to Base Sepolia testnet</p>
      
      <button id="connectBrowserWallet" class="wallet-option-btn">
        <span class="wallet-option-icon">🦊</span>
        <span>Browser Wallet (MetaMask / Rabby)</span>
      </button>
      
      <button id="connectCoinbase" class="wallet-option-btn">
        <span class="wallet-option-icon">🔵</span>
        <span>Coinbase Wallet</span>
      </button>
      
      <button id="connectWalletConnect" class="wallet-option-btn disabled">
        <span class="wallet-option-icon">🔗</span>
        <span>WalletConnect (Coming Soon)</span>
      </button>
      
      <button id="closeWalletModal" class="wallet-modal-cancel">Cancel</button>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('connectBrowserWallet').addEventListener('click', () => connectWallet('browser'));
  document.getElementById('connectCoinbase').addEventListener('click', () => connectWallet('coinbase'));
  document.getElementById('connectWalletConnect').addEventListener('click', () => connectWallet('walletconnect'));
  document.getElementById('closeWalletModal').addEventListener('click', () => modal.remove());
}

async function connectWallet(walletType = 'browser') {
  selectedWallet = walletType;

  try {
    if (walletType === 'browser' || walletType === 'metamask') {
      if (!window.ethereum) {
        alert('Please install a browser wallet (MetaMask, Rabby, etc.)');
        return;
      }
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      walletAddress = accounts[0];
      provider = new ethers.BrowserProvider(window.ethereum);
      signer = await provider.getSigner();
    } else if (walletType === 'coinbase') {
      if (!window.ethereum) {
        alert('Please install Coinbase Wallet');
        return;
      }
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      walletAddress = accounts[0];
      provider = new ethers.BrowserProvider(window.ethereum);
      signer = await provider.getSigner();
    } else if (walletType === 'walletconnect') {
      alert('WalletConnect integration requires additional setup. For now, use a browser wallet (MetaMask/Rabby).');
      return;
    }

    await ensureCorrectNetwork();
    await loadTokenInfo();
    await updateBalance();
    
    // Start balance polling (every 5 seconds)
    if (window._balancePollInterval) clearInterval(window._balancePollInterval);
    window._balancePollInterval = setInterval(() => {
      if (walletAddress) updateBalance();
    }, 5000);

    localStorage.setItem('connectedWallet', walletAddress);
    localStorage.setItem('selectedWallet', walletType);
    
    window.currentUser = walletAddress.toLowerCase();
    
    // Dispatch event for other modules
    window.dispatchEvent(new CustomEvent('walletConnected', { detail: { wallet: walletAddress } }));
    
    if (window.loadUserData) {
      window.loadUserData();
    }
    
    updateWalletUI();
    await checkTokenGate();

    const modal = document.getElementById('walletModal');
    if (modal) modal.remove();

    console.log('Wallet connected:', walletAddress, 'Type:', walletType);

  } catch (error) {
    console.error('Wallet connection failed:', error);
    alert('Failed to connect wallet: ' + error.message);
  }
}

async function ensureCorrectNetwork() {
  const chainId = await window.ethereum.request({ method: 'eth_chainId' });
  const targetChainId = '0x' + TOKEN_CONFIG.chainId.toString(16);

  if (chainId !== targetChainId) {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: targetChainId }]
      });
    } catch (switchError) {
      if (switchError.code === 4902) {
        await addNetwork();
      } else {
        throw switchError;
      }
    }
  }
}

async function addNetwork() {
  const network = {
    chainId: '0x14a34',
    chainName: 'Base Sepolia',
    nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://sepolia.base.org'],
    blockExplorerUrls: ['https://sepolia.basescan.org']
  };

  try {
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [network]
    });
  } catch (error) {
    console.error('Failed to add network:', error);
  }
}

async function loadTokenInfo() {
  try {
    const contract = new ethers.Contract(TOKEN_CONFIG.address, ERC20_ABI, provider);
    cphyDecimals = await contract.decimals();
  } catch (error) {
    console.error('Failed to load token info:', error);
  }
}

async function updateBalance() {
  try {
    if (!walletAddress) return;
    
    const contract = new ethers.Contract(TOKEN_CONFIG.address, ERC20_ABI, provider);
    const balance = await contract.balanceOf(walletAddress);
    cphyBalance = parseFloat(ethers.formatUnits(balance, cphyDecimals));
    
    const balanceEl = document.getElementById('walletBalance');
    if (balanceEl) {
      balanceEl.textContent = `${cphyBalance.toLocaleString()} tCPHY`;
    }
  } catch (error) {
    console.error('Failed to update balance:', error);
  }
}

function updateWalletUI() {
  const btn = document.getElementById('connectWalletBtn');
  const info = document.getElementById('walletInfo');
  const addressEl = document.getElementById('walletAddress');

  if (walletAddress) {
    btn.style.display = 'none';
    info.classList.add('active');
    addressEl.textContent = `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`;
  }
}

function disconnectWallet() {
  walletAddress = null;
  signer = null;
  provider = null;
  selectedWallet = null;
  window.currentUser = 'anonymous';
  localStorage.removeItem('connectedWallet');
  localStorage.removeItem('selectedWallet');
  
  // Stop balance polling
  if (window._balancePollInterval) {
    clearInterval(window._balancePollInterval);
    window._balancePollInterval = null;
  }
  
  // Clear collectibles/badges panel
  if (window.clearBadgeState) {
    window.clearBadgeState();
  }
  
  // Clear chat credits display
  const creditsLine = document.getElementById('chatCreditsLine');
  if (creditsLine) creditsLine.textContent = '';
  
  const btn = document.getElementById('connectWalletBtn');
  const info = document.getElementById('walletInfo');
  if (btn) btn.style.display = 'flex';
  if (info) info.classList.remove('active');
}

async function checkTokenGate() {
  try {
    const contract = new ethers.Contract(TOKEN_CONFIG.address, ERC20_ABI, provider);
    const balance = await contract.balanceOf(walletAddress);
    const formatted = parseFloat(ethers.formatUnits(balance, cphyDecimals));
    
    if (formatted < MIN_CPHY_FOR_ACCESS) {
      showTokenGateModal();
    }
  } catch (error) {
    console.error('Token gate check failed:', error);
  }
}

function showTokenGateModal() {
  const existing = document.getElementById('tokenGateModal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'tokenGateModal';
  modal.className = 'token-gate-overlay';

  modal.innerHTML = `
    <div class="token-gate-modal">
      <h2>⛔ Token Gate</h2>
      <p class="token-gate-text">
        You need at least <strong>${MIN_CPHY_FOR_ACCESS} tCPHY</strong> to access the tank.
      </p>
      <p class="token-gate-hint">
        Claim free test tokens from the faucet to get started.
      </p>
      <div class="token-gate-actions">
        <button id="tokenGateFaucetBtn" class="btn-primary">🚰 Claim from Faucet</button>
        <button id="tokenGateDisconnect" class="btn-text">or disconnect and use anonymous mode</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('tokenGateFaucetBtn').addEventListener('click', requestFaucet);
  document.getElementById('tokenGateDisconnect').addEventListener('click', () => {
    disconnectWallet();
    modal.remove();
  });
}

async function requestFaucet() {
  try {
    const btn = document.getElementById('faucetBtn') || document.getElementById('tokenGateFaucetBtn');
    if (btn) {
      btn.textContent = 'Claiming...';
      btn.disabled = true;
    }

    const response = await fetch('/api/faucet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletAddress: walletAddress })
    });

    const result = await response.json();

    if (result.success) {
      if (btn) {
        btn.textContent = '✅ Claimed!';
        btn.style.background = '#00aa00';
      }
      alert(`${result.message}\n\nRefresh in 10 seconds to see your new balance.`);
      setTimeout(() => {
        if (btn) {
          btn.textContent = '🚰 Claim Faucet';
          btn.style.background = '#00aa66';
          btn.disabled = false;
        }
        updateBalance();
      }, 3000);
    } else {
      if (btn) {
        btn.textContent = '❌ Failed';
        btn.style.background = '#cc4444';
      }
      alert(result.error || 'Faucet request failed');
      setTimeout(() => {
        if (btn) {
          btn.textContent = '🚰 Claim Faucet';
          btn.style.background = '#00aa66';
          btn.disabled = false;
        }
      }, 3000);
    }
  } catch (error) {
    console.error('Faucet request failed:', error);
    alert('Faucet request failed: ' + error.message);
    const btn = document.getElementById('faucetBtn') || document.getElementById('tokenGateFaucetBtn');
    if (btn) {
      btn.textContent = '🚰 Claim Faucet';
      btn.style.background = '#00aa66';
      btn.disabled = false;
    }
  }
}

// ====================
// TOKEN TRANSFERS
// ====================

async function transferCPHY(amount, toAddress) {
  try {
    if (!provider || !walletAddress) {
      throw new Error('Wallet not connected');
    }
    
    // Get fresh signer to ensure we're using the current wallet account
    const freshSigner = await provider.getSigner();
    const contract = new ethers.Contract(TOKEN_CONFIG.address, ERC20_ABI, freshSigner);
    const amountWei = ethers.parseUnits(amount.toString(), cphyDecimals);
    
    const tx = await contract.transfer(toAddress, amountWei);
    const receipt = await tx.wait();
    
    return { success: true, hash: tx.hash, receipt: receipt };
  } catch (error) {
    console.error('Transfer failed:', error);
    return { success: false, error: error.message };
  }
}

// Buy Fish - uses actual price passed from frontend
async function buyFishWithCPHY(itemId, fishName, cost, treasuryAddress) {
  try {
    const result = await transferCPHY(cost, treasuryAddress);
    if (!result.success) return result;

    const response = await fetch('/api/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemId: itemId,
        buyer: walletAddress,
        fishName: fishName,
        txHash: result.hash,
        amount: cost
      })
    });

    const data = await response.json();
    data.txHash = result.hash;
    return data;
  } catch (error) {
    console.error('Buy fish failed:', error);
    return { success: false, error: error.message };
  }
}

// Feed - reads actual price from button data
async function feedIndividualWithCPHY(treasuryAddress) {
  try {
    const cost = 1; // Individual feed cost
    const result = await transferCPHY(cost, treasuryAddress);
    if (!result.success) return result;

    const response = await fetch('/api/feed-individual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        buyer: walletAddress,
        txHash: result.hash
      })
    });

    return await response.json();
  } catch (error) {
    console.error('Feed failed:', error);
    return { success: false, error: error.message };
  }
}

// Feed Community - amount is passed from button click
async function feedCommunityWithCPHY(amount, treasuryAddress) {
  try {
    const result = await transferCPHY(amount, treasuryAddress);
    if (!result.success) return result;

    const response = await fetch('/api/feed-community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amount,
        buyer: walletAddress,
        txHash: result.hash
      })
    });

    return await response.json();
  } catch (error) {
    console.error('Feed community failed:', error);
    return { success: false, error: error.message };
  }
}

// Rename Fish
async function renameFishWithCPHY(newName, treasuryAddress) {
  try {
    const cost = 5; // Rename cost
    const result = await transferCPHY(cost, treasuryAddress);
    if (!result.success) return result;

    const response = await fetch('/api/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newName: newName,
        buyer: walletAddress,
        txHash: result.hash
      })
    });

    return await response.json();
  } catch (error) {
    console.error('Rename failed:', error);
    return { success: false, error: error.message };
  }
}

// Contribute to Upgrade Fund - amount is passed from button click
async function contributeUpgradeWithCPHY(amount, treasuryAddress) {
  try {
    const result = await transferCPHY(amount, treasuryAddress);
    if (!result.success) return result;

    const response = await fetch('/api/upgrade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amount,
        buyer: walletAddress,
        txHash: result.hash
      })
    });

    return await response.json();
  } catch (error) {
    console.error('Upgrade contribution failed:', error);
    return { success: false, error: error.message };
  }
}

// ====================
// EXPORTS
// ====================

window.WalletAPI = {
  connect: connectWallet,
  disconnect: disconnectWallet,
  getAddress: () => walletAddress,
  getBalance: () => cphyBalance,
  updateBalance: updateBalance,
  transfer: transferCPHY,
  buyFish: buyFishWithCPHY,
  feedIndividual: feedIndividualWithCPHY,
  feedCommunity: feedCommunityWithCPHY,
  renameFish: renameFishWithCPHY,
  contributeUpgrade: contributeUpgradeWithCPHY
};

window.buyFishWithCPHY = buyFishWithCPHY;
window.feedIndividualWithCPHY = feedIndividualWithCPHY;
window.feedCommunityWithCPHY = feedCommunityWithCPHY;
window.renameFishWithCPHY = renameFishWithCPHY;
window.contributeUpgradeWithCPHY = contributeUpgradeWithCPHY;
window.updateBalance = updateBalance;

// Auto-init on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initWalletUI);
} else {
  initWalletUI();
}
