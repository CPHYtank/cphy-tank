// ================================================================
// BETA LAUNCH PREP: Onboarding, Toasts, Loading, Wallet Reconnect
// ================================================================

// --- Toast System ---
function showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// --- Loading Overlay ---
function showLoading(text = 'Transaction pending...') {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
        overlay.querySelector('p').textContent = text;
        overlay.style.display = 'flex';
    }
}

function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
}

// --- Onboarding Modal ---
async function checkOnboarding() {
    if (!currentUser || currentUser === 'anonymous') return;
    
    try {
        // Check if user has a real username (not auto-generated like 0x1234abcd)
        const res = await fetch(`${API_URL}/api/agent/user?wallet=${currentUser}`);
        const user = await res.json();
        
        const isAutoUsername = !user.username || /^0x[0-9a-f]{8}$/i.test(user.username);
        
        if (isAutoUsername) {
            showUsernameModal();
        } else if (!user.has_fish) {
            showBuyFishPrompt();
        }
    } catch (e) {
        console.log('Onboarding check failed:', e);
    }
}

function showUsernameModal() {
    const modal = document.getElementById('onboardingModal');
    if (modal) modal.style.display = 'flex';
}

function hideUsernameModal() {
    const modal = document.getElementById('onboardingModal');
    if (modal) modal.style.display = 'none';
}

function showBuyFishPrompt() {
    const modal = document.getElementById('buyFishPrompt');
    if (modal) modal.style.display = 'flex';
}

function hideBuyFishPrompt() {
    const modal = document.getElementById('buyFishPrompt');
    if (modal) modal.style.display = 'none';
}

async function submitUsername() {
    const input = document.getElementById('onboardingUsername');
    const errorDiv = document.getElementById('onboardingError');
    const submitBtn = document.getElementById('onboardingSubmit');
    const username = input.value.trim();
    
    if (!username) {
        errorDiv.textContent = 'Username required';
        return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        errorDiv.textContent = 'Alphanumeric and underscores only';
        return;
    }
    if (username.length > 20) {
        errorDiv.textContent = 'Max 20 characters';
        return;
    }
    
    submitBtn.disabled = true;
    errorDiv.textContent = '';
    
    try {
        const res = await fetch(`${API_URL}/api/agent/user/username`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ wallet: currentUser, username })
        });
        const data = await res.json();
        
        if (data.success) {
            hideUsernameModal();
            showToast('Welcome, ' + username + '!', 'success');
            showBuyFishPrompt();
        } else {
            errorDiv.textContent = data.error || 'Failed to set username';
        }
    } catch (e) {
        errorDiv.textContent = 'Network error. Try again.';
    } finally {
        submitBtn.disabled = false;
    }
}

// --- Wallet Reconnect ---
function initWalletReconnect() {
    const saved = localStorage.getItem('connectedWallet');
    if (saved && window.ethereum) {
        window.ethereum.request({ method: 'eth_accounts' })
            .then(accounts => {
                if (accounts.length > 0 && accounts[0].toLowerCase() === saved.toLowerCase()) {
                    currentUser = accounts[0];
                    updateWalletUI(accounts[0]);
                    checkOnboarding();
                }
            })
            .catch(() => {});
    }
}

function saveWallet(wallet) {
    localStorage.setItem('connectedWallet', wallet);
}

function clearWallet() {
    localStorage.removeItem('connectedWallet');
}

// --- Error Boundary ---
function safeLoadTank() {
    try {
        loadTank();
    } catch (e) {
        console.error('Failed to load tank:', e);
        showToast('⚠️ Can\'t reach the tank. Click to retry.', 'error', 10000);
        document.getElementById('tankContainer').addEventListener('click', () => {
            safeLoadTank();
        }, { once: true });
    }
}

// --- Setup Event Listeners ---
document.addEventListener('DOMContentLoaded', () => {
    // Onboarding submit
    const submitBtn = document.getElementById('onboardingSubmit');
    if (submitBtn) {
        submitBtn.addEventListener('click', submitUsername);
    }
    
    // Enter key on username input
    const usernameInput = document.getElementById('onboardingUsername');
    if (usernameInput) {
        usernameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') submitUsername();
        });
    }
    
    // Go to shop button
    const gotoShop = document.getElementById('gotoShopBtn');
    if (gotoShop) {
        gotoShop.addEventListener('click', () => {
            hideBuyFishPrompt();
            openShop();
        });
    }
    
    // Initialize wallet reconnect
    initWalletReconnect();
});

// ================================================================
// EXISTING APP.JS CODE BELOW
// ================================================================

