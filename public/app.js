const API_URL = window.location.origin;
const canvas = document.getElementById('tankCanvas');
const ctx = canvas.getContext('2d');
const personalBowlCanvas = document.getElementById('personalBowlCanvas');
const personalCtx = personalBowlCanvas ? personalBowlCanvas.getContext('2d') : null;

let tankState = { items: [], totalValue: 0, level: 1 };
let shopItems = {};
let tankConfig = { levels: [] };
let tankScale = 1.0;
let bubbles = [];
let animationId = null;
let currentBgIndex = 0;
let isScrubbing = false;
let lastScrubTime = 0;
let currentLeaderboard = 'topSpenders';
let currentSort = { field: null, direction: 'asc' };
let leaderboardData = {};
let userCollectibles = []; // Current user's earned badges
let userStats = {}; // Current user's stats
let totalScrubSeconds = 0; // Track cleaning time for this session
let userFish = null; // Current user's fish (one fish only)

// Current user (placeholder - will be set by wallet.js)
let cphyPrice = 0.0001;
let tvlValue = 0; // Real TVL from treasury balance
let currentUser = 'anonymous';

// Background definitions - seasonal and themed
const BACKGROUNDS = [
  {
    name: 'Ocean Classic',
    emoji: '🌊',
    description: 'Classic blue ocean',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#87CEEB');
      gradient.addColorStop(0.3, '#4682B4');
      gradient.addColorStop(0.7, '#1E3A5F');
      gradient.addColorStop(1, '#0F1F3A');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
  },
  {
    name: 'Coral Reef',
    emoji: '🪸',
    description: 'Warm coral reef',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#FFE4B5');
      gradient.addColorStop(0.3, '#FF7F50');
      gradient.addColorStop(0.7, '#CD5C5C');
      gradient.addColorStop(1, '#8B4513');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
  },
  {
    name: 'Deep Sea',
    emoji: '🌑',
    description: 'Mysterious deep ocean',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#191970');
      gradient.addColorStop(0.3, '#000080');
      gradient.addColorStop(0.7, '#000033');
      gradient.addColorStop(1, '#000011');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      // Bioluminescent particles
      ctx.fillStyle = 'rgba(0, 255, 200, 0.3)';
      for (let i = 0; i < 20; i++) {
        const x = (i * 137 + Date.now() * 0.0001) % width;
        const y = (i * 93) % (height * 0.8) + height * 0.1;
        const size = Math.sin(Date.now() * 0.001 + i) * 2 + 3;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  {
    name: 'Summer Beach',
    emoji: '🏖️',
    description: 'Tropical summer',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#87CEEB');
      gradient.addColorStop(0.2, '#40E0D0');
      gradient.addColorStop(0.5, '#20B2AA');
      gradient.addColorStop(0.8, '#F0E68C');
      gradient.addColorStop(1, '#DEB887');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
  },
  {
    name: 'Winter Arctic',
    emoji: '❄️',
    description: 'Icy winter waters',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#E0F7FA');
      gradient.addColorStop(0.3, '#B2EBF2');
      gradient.addColorStop(0.7, '#4DD0E1');
      gradient.addColorStop(1, '#006064');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      // Snow particles
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      for (let i = 0; i < 30; i++) {
        const x = (i * 97 + Date.now() * 0.02) % width;
        const y = (i * 53 + Date.now() * 0.05) % height;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  {
    name: 'Halloween Spooky',
    emoji: '🎃',
    description: 'Spooky dark waters',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#2F4F4F');
      gradient.addColorStop(0.3, '#1a1a1a');
      gradient.addColorStop(0.7, '#0d0d0d');
      gradient.addColorStop(1, '#000000');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
  },
  {
    name: 'Spring Blossom',
    emoji: '🌸',
    description: 'Cherry blossom spring',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#FFB6C1');
      gradient.addColorStop(0.3, '#FFC0CB');
      gradient.addColorStop(0.7, '#FF69B4');
      gradient.addColorStop(1, '#DB7093');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
  },
  {
    name: 'Holiday Festive',
    emoji: '🎄',
    description: 'Festive holiday waters',
    draw: (ctx, width, height) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, '#228B22');
      gradient.addColorStop(0.3, '#006400');
      gradient.addColorStop(0.7, '#004d00');
      gradient.addColorStop(1, '#003300');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
  }
];

let activeEvents = [];

// =========================
// INITIALIZATION
// =========================

let socket = null;
let socketConnected = false;

function initSocketIO() {
  if (typeof io === 'undefined') {
    console.log('Socket.IO client not available, using polling fallback');
    return;
  }
  
  socket = io(API_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000
  });
  
  socket.on('connect', () => {
    console.log('Socket.IO connected:', socket.id);
    socketConnected = true;
    
    // Sync any missed messages on reconnect
    loadChatMessages();
    
    // Authenticate with wallet
    if (currentUser && currentUser !== 'anonymous') {
      socket.emit('authenticate', currentUser);
    }
  });
  
  socket.on('disconnect', () => {
    console.log('Socket.IO disconnected');
    socketConnected = false;
  });
  
  // Real-time chat messages
  socket.on('chat:message', (msg) => {
    appendChatMessage(msg);
    
    // If this is a poll, also add it to the polls tab
    if (msg.message_type === 'poll') {
      const pollsContainer = document.getElementById('pollMessages');
      const pollsTab = document.getElementById('pollsTab');
      if (pollsContainer && pollsTab && pollsTab.classList.contains('active')) {
        // Append to polls tab
        pollsContainer.insertAdjacentHTML('beforeend', renderChatMessage(msg));
        // Initialize the poll
        setTimeout(() => {
          fetch(`${API_URL}/api/poll/results?messageId=${msg.id}&wallet=${currentUser}`)
            .then(r => r.json())
            .then(pollData => renderPoll(msg.id, pollData, pollData?.hasVoted || false))
            .catch(err => console.error('[Poll] Socket init failed:', err));
        }, 100);
      } else if (pollsContainer) {
        // Clear the empty state if it exists
        const emptyState = pollsContainer.querySelector('.empty-state');
        if (emptyState) {
          pollsContainer.innerHTML = '';
        }
        // Prepend (since polls are shown newest first)
        pollsContainer.insertAdjacentHTML('afterbegin', renderChatMessage(msg));
        setTimeout(() => {
          fetch(`${API_URL}/api/poll/results?messageId=${msg.id}&wallet=${currentUser}`)
            .then(r => r.json())
            .then(pollData => renderPoll(msg.id, pollData, pollData?.hasVoted || false))
            .catch(err => console.error('[Poll] Socket init failed:', err));
        }, 100);
      }
    }
  });
  
  // Real-time poll vote updates
  socket.on('poll:vote', (data) => {
    const { pollId } = data;
    if (!pollId) return;
    // Find poll containers and re-fetch with wallet to get hasVoted state
    document.querySelectorAll('[data-poll-msg]').forEach(el => {
      if (el.dataset.pollId == pollId) {
        const msgId = parseInt(el.dataset.pollMsg);
        fetch(`${API_URL}/api/poll/results?messageId=${msgId}&wallet=${currentUser}`)
          .then(r => r.json())
          .then(pollData => renderPoll(msgId, pollData, pollData?.hasVoted || false))
          .catch(err => console.error('[Poll] Socket update failed:', err));
      }
    });
  });
  
  // Real-time DM messages
  socket.on('dm:message', (msg) => {
    if (msg.conversation_id === currentConversationId) {
      const container = document.getElementById('dmMessages');
      if (container) {
        const msgHTML = `
          <div class="dm-message ${msg.sender_wallet === currentUser ? 'own' : ''}">
            ${msg.sender_wallet !== currentUser ? `<div class="dm-sender">${msg.sender_wallet.slice(0, 6)}...</div>` : ''}
            <div>${escapeHtml(msg.content)}</div>
          </div>
        `;
        container.insertAdjacentHTML('beforeend', msgHTML);
        // No auto-scroll — user controls their view
      }
    }
  });
  
  // DM notification (when not in the conversation)
  socket.on('dm:notification', (data) => {
    showToast(`💬 New DM from ${data.sender.slice(0, 6)}...`, 'chat');
    // Refresh DM list to show unread
    if (document.getElementById('dmsTab')?.classList.contains('active')) {
      loadDMConversations();
    }
  });
  
  // Friend request notification
  socket.on('friend:request', (data) => {
    showToast(`👋 Friend request from ${data.requester.slice(0, 6)}...`, 'info');
    if (document.getElementById('friendsTab')?.classList.contains('active')) {
      loadFriendsFromServer();
    }
  });
  
  // Badge earned
  socket.on('badge:earned', (badges) => {
    console.log('[Socket] badge:earned received:', badges);
    showBadgeToast(badges);
    // Reload user data so badge panel updates
    console.log('[Socket] Reloading user data for badge panel...');
    setTimeout(() => {
      loadUserData().then(() => {
        console.log('[Socket] User data reloaded, panel should update');
      }).catch(err => {
        console.error('[Socket] Failed to reload user data:', err);
      });
    }, 500);
  });
  
  // Tip received
  socket.on('tip:received', (data) => {
    showToast(data.message, 'success');
    // Refresh chat to show announcement
    loadChatMessages();
  });
  
  // Tip personal notification
  socket.on('tip:notification', (data) => {
    showToast(`💸 You received ${data.amount} CPHY from ${data.sender.slice(0, 6)}...!`, 'success');
  });
  
  // Event started
  socket.on('event:start', (event) => {
    showToast(`🎉 ${event.name}: ${event.description}`, 'success');
    checkEvents();
  });

  // Tank state update (fish state changes, etc.)
  socket.on('tank:update', (state) => {
    tankState = state;
    updateStatusBar();
    renderPersonalBowl();
  });
}

function joinDMRoom(conversationId) {
  if (socket && socketConnected) {
    socket.emit('join_dm', conversationId);
  }
}

function leaveDMRoom(conversationId) {
  if (socket && socketConnected) {
    socket.emit('leave_dm', conversationId);
  }
}

// =========================

function init() {
  // Sync currentUser with wallet module periodically
  setInterval(() => {
    if (window.currentUser && window.currentUser !== currentUser) {
      currentUser = window.currentUser;
      loadTank();
      renderPersonalBowl();
      
      // Re-authenticate socket with new wallet
      if (socket && socketConnected) {
        socket.emit('authenticate', currentUser);
      }
      
      // Check admin status
      checkAdminStatus();
      
      // Re-load chat so polls get proper hasVoted state
      loadChatMessages();
    }
  }, 1000);
  
  // Handle responsive DM layout
  window.addEventListener('resize', () => {
    const dmSidebar = document.getElementById('dmSidebar');
    const dmContainer = document.querySelector('.dm-container');
    if (!dmSidebar || !dmContainer) return;
    
    if (window.innerWidth >= 600 && dmContainer.classList.contains('has-chat')) {
      dmSidebar.classList.remove('hidden');
    } else if (window.innerWidth < 600 && dmContainer.classList.contains('has-chat')) {
      dmSidebar.classList.add('hidden');
    }
  });
  
  // Also listen for wallet connection events
  window.addEventListener('walletConnected', () => {
    console.log('[App] Wallet connected event, currentUser:', window.currentUser);
    if (window.currentUser) {
      currentUser = window.currentUser;
      saveWallet(currentUser); // BETA: save for reconnect
      checkOnboarding(); // BETA: check if new user needs onboarding
      
      // Re-authenticate socket with new wallet
      if (socket && socketConnected) {
        console.log('[Socket] Re-authenticating with wallet:', currentUser.slice(0, 8));
        socket.emit('authenticate', currentUser);
      }
      
      checkAdminStatus();
      
      // Re-load chat messages so polls get proper hasVoted state
      console.log('[App] Reloading chat after wallet connect...');
      loadChatMessages();
    }
  });
  
  window.addEventListener('walletDisconnected', () => {
    clearWallet(); // BETA: clear saved wallet
  });
  
  loadTankConfig().then(() => {
    loadShop();
    safeLoadTank();
    loadMarket();
    loadTVL();
    checkEvents();
    loadLeaderboard();
    setSeasonalBackground();
    animate();
    animatePersonalBowl();
    loadChatMessages();
    updateFriendList();
    initPanelTabs();
    initBubbles();
    initStoreListeners();
    initTankLvlPopup();
    initLeaderboardTabs();
    initChatListeners();
    initTipModal();
    initPinModal();
    applySavedTextSize();
    initSocketIO();
    initSearch();
    initAdminActions();
    checkAdminStatus();
  });
}

function initBubbles() {
  bubbles = [];
  for (let i = 0; i < 20; i++) {
    bubbles.push({
      x: Math.random() * canvas.width,
      y: canvas.height + Math.random() * 100,
      size: Math.random() * 5 + 2,
      speed: Math.random() * 2 + 1,
      wobble: Math.random() * Math.PI * 2
    });
  }
}

// =========================
// DATA LOADING
// =========================

function loadTankConfig() {
  return fetch(`${API_URL}/api/tank-config`)
    .then(r => r.json())
    .then(config => { tankConfig = config; });
}

function loadShop() {
  fetch(`${API_URL}/api/shop`)
    .then(r => r.json())
    .then(items => { shopItems = items; renderStore(); });
}

function loadTank() {
  fetch(`${API_URL}/api/tank`)
    .then(r => {
      if (!r.ok) throw new Error('Tank fetch failed: ' + r.status);
      return r.json();
    })
    .then(state => {
      tankState = state;
      const level = tankState.level || 1;
      const levelConfig = tankConfig.levels?.find(l => l.level === level);
      tankScale = levelConfig ? levelConfig.scale : 1.0;
      userFish = tankState.items?.find(i => (i.type === 'fish' || ['minnow','guppy','clownfish','barb','goldfish','tang'].includes(i.type)) && i.owner_wallet === currentUser) || null;
      
      // Initialize fish positions if not set
      tankState.items?.forEach(item => {
        if (item.type === 'fish' || ['minnow','guppy','clownfish','barb','goldfish','tang'].includes(item.type)) {
          if (item.x === undefined || item.x === null || isNaN(item.x)) {
            item.x = Math.random() * (canvas.width / tankScale - 100) + 50;
          }
          if (item.y === undefined || item.y === null || isNaN(item.y)) {
            item.y = Math.random() * (canvas.height / tankScale - 100) + 50;
          }
          if (item.direction === undefined) item.direction = Math.random() > 0.5 ? 1 : -1;
          if (item.currentSpeed === undefined) item.currentSpeed = item.speed || 1;
          if (item.wagPhase === undefined) item.wagPhase = Math.random() * Math.PI * 2;
          if (item.time === undefined) item.time = 0;
        }
      });
      
      updateStatusBar();
      renderPersonalBowl();
      renderStore();
    })
    .catch(err => console.error('[Tank] Load failed:', err));
}

function loadMarket() {
  fetch(`${API_URL}/api/price`)
    .then(r => {
      if (!r.ok) throw new Error('Price fetch failed: ' + r.status);
      return r.json();
    })
    .then(data => {
      cphyPrice = data.price;
      const el = document.getElementById('cphyPriceValue');
      if (el) {
        const changeStr = (data.change24h >= 0 ? '+' : '') + data.change24h.toFixed(1) + '%';
        const changeColor = data.change24h >= 0 ? '#32CD32' : '#FF6B6B';
        el.innerHTML = `$${data.price.toFixed(6)} <span style="color:${changeColor};font-size:0.75rem">${changeStr}</span>`;
      }
      
      // Update tank frame color based on 24hr change
      const tankFrame = document.getElementById('tankFrame');
      const bowlCanvas = document.getElementById('personalBowlCanvas');
      const isBullish = data.change24h >= 0;
      if (tankFrame) {
        tankFrame.classList.remove('bullish', 'bearish');
        tankFrame.classList.add(isBullish ? 'bullish' : 'bearish');
      }
      if (bowlCanvas) {
        bowlCanvas.classList.remove('bullish', 'bearish');
        bowlCanvas.classList.add(isBullish ? 'bullish' : 'bearish');
      }
    })
    .catch(err => console.error('[Market] Load failed:', err));
}

function loadTVL() {
  fetch(`${API_URL}/api/tvl`)
    .then(r => {
      if (!r.ok) throw new Error('TVL fetch failed: ' + r.status);
      return r.json();
    })
    .then(data => {
      if (data.success) {
        tvlValue = data.tvl;
        updateStatusBar();
      }
    })
    .catch(err => {
      console.error('[TVL] Failed to load:', err.message);
    });
}

function checkEvents() {
  fetch(`${API_URL}/api/events?wallet=${currentUser}`)
    .then(r => r.json())
    .then(data => {
      activeEvents = data.events || [];
      renderEventBanner();
    });
}

function renderEventBanner() {
  const container = document.getElementById('eventBannerContainer');
  if (!container) return;
  
  if (activeEvents.length === 0) {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }
  
  const event = activeEvents[0]; // Show first active event
  const colorClass = event.bannerColor || 'treasure';
  const claimed = event.claimed;
  
  container.innerHTML = `
    <div class="event-banner ${colorClass}">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px;">
        <div>
          <div style="font-weight: 900; margin-bottom: 2px;">${event.name}</div>
          <div style="font-size: 0.75rem; font-weight: 700; opacity: 0.9;">${event.description}</div>
        </div>
        ${claimed
          ? '<span style="font-weight: 900; opacity: 0.8;">✅ Claimed!</span>'
          : `<button
            onclick="claimEvent('${event.id}')"
            style="
              padding: 6px 14px;
              border: none;
              border-radius: 12px;
              background-color: var(--coral, #e07a5f);
              border-bottom: 4px solid var(--coral-dim, #a0523d);
              color: #fff;
              font-weight: 900;
              font-family: 'Nunito', sans-serif;
              font-size: 0.8rem;
              cursor: pointer;
              transition: transform 0.08s;
              flex-shrink: 0;
            "
          >Claim Collectible</button>`
        }
      </div>
    </div>
  `;
  container.style.display = 'flex';
}

function claimEvent(eventId) {
  fetch(`${API_URL}/api/events/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, eventId })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(`Claimed ${data.collectible.name}!`, 'success');
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      loadUserData(); // Refresh collectibles
      checkEvents(); // Refresh banner
    } else {
      showToast('Error: ' + data.error, 'error');
    }
  });
}

function loadUpgradeFund() {
  fetch(`${API_URL}/api/upgrade-fund`)
    .then(r => r.json())
    .then(fund => {
      const fill = document.getElementById('tankLvlFill');
      const popupText = document.getElementById('tankLvlProgress');
      if (fill) {
        const progress = fund.targetAmount > 0 
          ? Math.min(100, Math.round((fund.currentAmount / fund.targetAmount) * 100))
          : 0;
        fill.style.height = progress + '%';
      }
      if (popupText) {
        popupText.textContent = `${fund.currentAmount} / ${fund.targetAmount}`;
      }
    });
}

// Tank level popup positioning
function initTankLvlPopup() {
  const section = document.getElementById('tankLvlSection');
  const popup = document.getElementById('tankLvlPopup');
  if (!section || !popup) return;

  section.addEventListener('mouseenter', () => {
    const rect = section.getBoundingClientRect();
    popup.style.left = (rect.left + rect.width / 2) + 'px';
    popup.style.top = (rect.bottom + 10) + 'px';
    popup.style.transform = 'translateX(-50%)';
    popup.classList.add('visible');
  });

  section.addEventListener('mouseleave', () => {
    popup.classList.remove('visible');
  });
}

// =========================
// STATUS BAR
// =========================

function formatCompactNumber(num) {
  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(2).replace(/\.00$/, '') + 'B';
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(2).replace(/\.00$/, '') + 'M';
  if (num >= 1_000) return (num / 1_000).toFixed(2).replace(/\.00$/, '') + 'K';
  return num.toFixed(2);
}

function updateStatusBar() {
  const hodlCount = tankState.items?.filter(i => i.type === 'fish' || ['minnow','guppy','clownfish','barb','goldfish','tang'].includes(i.type)).length || 0;
  // TVL now comes from real treasury balance × price
  const tvl = tvlValue || (tankState.totalValue || 0) * (cphyPrice || 0.0001);
  // Cleanliness: 1% precision for display, .1% for math
  const cleanliness = Math.round(tankState.cleanliness || 100);
  const foodBowl = (tankState.communityFoodPool || 0) + (tankState.communityFoodOverflow || 0);
  const tankLvl = tankState.level || 1;

  setText('hodlCount', hodlCount);
  setText('tvlValue', '$' + formatCompactNumber(tvl));
  setText('cleanlinessValue', cleanliness + '%');
  setText('foodBowlValue', foodBowl);
  setText('tankLevelValue', tankLvl);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function isNearBottom(container, threshold = 60) {
  if (!container) return true;
  return container.scrollHeight - container.scrollTop - container.clientHeight <= threshold;
}

let unreadChatCount = 0;

function showScrollToBottomBtn() {
  unreadChatCount++;
  const btn = document.getElementById('scrollToBottomBtn');
  const countEl = document.getElementById('newMsgCount');
  if (btn) {
    btn.style.display = 'inline-block';
    if (countEl) countEl.textContent = unreadChatCount;
  }
}

function hideScrollToBottomBtn() {
  unreadChatCount = 0;
  const btn = document.getElementById('scrollToBottomBtn');
  if (btn) btn.style.display = 'none';
}

function scrollChatToBottom() {
  const container = document.getElementById('chatMessages');
  if (container) {
    container.scrollTop = container.scrollHeight;
  }
  hideScrollToBottomBtn();
}

// Hide scroll button when user scrolls to bottom manually
function initScrollButtonListener() {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  container.addEventListener('scroll', () => {
    if (isNearBottom(container)) {
      hideScrollToBottomBtn();
    }
  });
}

// =========================
// PERSONAL FISH BOWL
// =========================

function renderPersonalBowl() {
  const bowlInfo = document.getElementById('bowlInfo');
  const fish = tankState.items?.find(i => (i.type === 'fish' || ['minnow','guppy','clownfish','barb','goldfish','tang'].includes(i.type)) && i.owner_wallet === currentUser);

  if (!fish) {
    if (bowlInfo) bowlInfo.innerHTML = '<p>No fish yet</p>';
    return;
  }

  if (bowlInfo) {
    const stateClass = 'state-' + (fish.state || 'healthy');
    const displayName = fish.custom_name ? `${fish.custom_name} — ${fish.name}` : fish.name;
    bowlInfo.innerHTML = `
      <div class="fish-name">${displayName}</div>
      <div>Hunger: ${Math.round(fish.hunger || 0)}%</div>
      <span class="fish-state ${stateClass}">${fish.state || 'healthy'}</span>
    `;
  }
}

let bowlAnimationId = null;
let bowlTime = 0;

function animatePersonalBowl() {
  if (!personalCtx || !personalBowlCanvas) return;

  const bowlW = personalBowlCanvas.width;
  const bowlH = personalBowlCanvas.height;
  const centerX = bowlW / 2;
  const centerY = bowlH / 2;
  const bowlRadius = Math.min(centerX, centerY) - 5;

  const fish = tankState.items?.find(i => (i.type === 'fish' || ['minnow','guppy','clownfish','barb','goldfish','tang'].includes(i.type)) && i.owner_wallet === currentUser);

  personalCtx.clearRect(0, 0, bowlW, bowlH);

  // Water background
  const grad = personalCtx.createLinearGradient(0, 0, 0, bowlH);
  grad.addColorStop(0, '#1a3a5c');
  grad.addColorStop(1, '#0d2038');
  personalCtx.fillStyle = grad;
  personalCtx.beginPath();
  personalCtx.arc(centerX, centerY, bowlRadius, 0, Math.PI * 2);
  personalCtx.fill();

  // Subtle bowl rim highlight
  personalCtx.strokeStyle = 'rgba(255,255,255,0.1)';
  personalCtx.lineWidth = 2;
  personalCtx.beginPath();
  personalCtx.arc(centerX, centerY, bowlRadius - 2, 0, Math.PI * 2);
  personalCtx.stroke();

  if (fish) {
    bowlTime += 0.016;
    const fishSize = Math.min(50, bowlRadius / 2.5);
    // Gentle floating animation
    const floatY = centerY + Math.sin(bowlTime * 1.2) * 4;
    const floatX = centerX + Math.cos(bowlTime * 0.8) * 2;
    drawBowlFish(personalCtx, fish, floatX, floatY, fishSize);

    // Tiny bubbles in bowl
    personalCtx.fillStyle = 'rgba(255,255,255,0.2)';
    for (let i = 0; i < 3; i++) {
      const bx = centerX + Math.sin(bowlTime * 0.5 + i * 2) * (bowlRadius * 0.3);
      const by = centerY + Math.cos(bowlTime * 0.3 + i * 1.5) * (bowlRadius * 0.3) - 20;
      personalCtx.beginPath();
      personalCtx.arc(bx, by, 2 + Math.sin(bowlTime + i) * 0.5, 0, Math.PI * 2);
      personalCtx.fill();
    }
  } else {
    // Empty bowl message
    personalCtx.fillStyle = 'rgba(255,255,255,0.3)';
    personalCtx.font = '14px system-ui, sans-serif';
    personalCtx.textAlign = 'center';
    personalCtx.fillText('No fish yet', centerX, centerY);
  }

  bowlAnimationId = requestAnimationFrame(animatePersonalBowl);
}

function drawBowlFish(ctx, fish, x, y, size) {
  const state = fish.state || 'healthy';
  const baseColor = fish.color || '#FFD700';
  const direction = 1; // Always face right in personal bowl

  ctx.save();
  ctx.translate(x, y);

  switch(state) {
    case 'healthy': drawHealthyFish(ctx, size, baseColor, direction); break;
    case 'sluggish': drawSluggishFish(ctx, size, baseColor, direction); break;
    case 'pale': drawPaleFish(ctx, size, baseColor, direction); break;
    case 'ghost': drawGhostFish(ctx, size, direction); break;
  }

  ctx.restore();
}

// =========================
// STORE
// =========================

function renderStore() {
  const fishStore = document.getElementById('fishStoreRow');
  if (!fishStore || !shopItems.fish) return;
  
  // Render fish buttons
  fishStore.innerHTML = shopItems.fish.map(item => {
    const hasFish = userFish !== null;
    const isCurrent = userFish?.id === item.id;
    const isUpgrade = hasFish && item.size > userFish.size;
    const isDowngrade = hasFish && item.size <= userFish.size;
    
    let priceText, buttonClass, disabled = '';
    
    if (isCurrent) {
      priceText = 'Owned';
      buttonClass = 'store-btn fish-store-btn owned';
      disabled = 'disabled';
    } else if (isDowngrade) {
      priceText = 'Too small';
      buttonClass = 'store-btn fish-store-btn downgrade';
      disabled = 'disabled';
    } else if (isUpgrade) {
      const diff = item.price - (userFish.value || 0);
      priceText = `Upgrade: +${diff.toLocaleString()}`;
      buttonClass = 'store-btn fish-store-btn upgrade';
    } else {
      // First fish
      priceText = `${item.price.toLocaleString()}`;
      buttonClass = 'store-btn fish-store-btn';
    }
    
    return `
      <button class="${buttonClass}" data-fish-id="${item.id}" data-testid="buy-fish-${item.id}" ${disabled}>
        ${item.name}<br>${priceText}
      </button>
    `;
  }).join('');
  
  // Attach fish listeners
  fishStore.querySelectorAll('.fish-store-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => buyItem(btn.dataset.fishId));
  });
  
  // Food and tank buttons are static in HTML, just update their labels if needed
  // They already have correct data-amount attributes
}


function initStoreListeners() {
  // Feed buttons
  document.querySelectorAll('.feed-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const amount = parseInt(btn.dataset.amount);
      const hasWallet = window.currentUser && window.currentUser !== 'anonymous';
      
      if (hasWallet && window.feedIndividualWithCPHY) {
        const treasury = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
        if (amount === 1) {
          window.feedIndividualWithCPHY(treasury)
            .then(result => {
              if (!result.success) {
                showToast(result.error || 'Feed failed', 'error');
                return;
              }
              showToast('Fed fish! (1 tCPHY)', 'success');
              if (result.newBadges && result.newBadges.length > 0) {
                showBadgeToast(result.newBadges);
              }
              loadTank();
              setTimeout(() => loadUserData(), 500);
              if (window.updateBalance) window.updateBalance();
            });
        } else {
          window.feedCommunityWithCPHY(amount, treasury)
            .then(result => {
              if (!result.success) {
                showToast(result.error || 'Feed failed', 'error');
                return;
              }
              showToast(`Fed community! (${amount} tCPHY)`, 'success');
              if (result.newBadges && result.newBadges.length > 0) {
                showBadgeToast(result.newBadges);
              }
              loadTank();
              setTimeout(() => loadUserData(), 500);
              if (window.updateBalance) window.updateBalance();
            });
        }
      } else {
        // Free mode (no wallet)
        if (amount === 1) {
          feedIndividual();
        } else {
          feedCommunity(amount);
        }
      }
    });
  });
  
  // Upgrade buttons (tank fund contributions)
  document.querySelectorAll('.upgrade-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const amount = parseInt(btn.dataset.amount);
      const hasWallet = window.currentUser && window.currentUser !== 'anonymous';
      
      if (hasWallet && window.contributeUpgradeWithCPHY) {
        const treasury = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
        window.contributeUpgradeWithCPHY(amount, treasury)
          .then(result => {
            if (!result.success) {
              showToast(result.error || 'Contribution failed', 'error');
              return;
            }
            showToast(`Contributed ${amount} tCPHY to tank fund!`, 'success');
            if (result.newBadges && result.newBadges.length > 0) {
              showBadgeToast(result.newBadges);
            }
            loadTank();
            loadUpgradeFund();
            setTimeout(() => loadUserData(), 500);
            if (window.updateBalance) window.updateBalance();
          });
      } else {
        // Free mode
        contributeUpgrade(amount);
      }
    });
  });
  
  // Credit buttons (chat credits)
  document.querySelectorAll('.credit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const amount = parseInt(btn.dataset.amount);
      const hasWallet = window.currentUser && window.currentUser !== 'anonymous';
      
      if (hasWallet && window.transferCPHY) {
        const treasury = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
        window.transferCPHY(amount, treasury)
          .then(result => {
            if (!result.success) {
              showToast(result.error || 'Credit purchase failed', 'error');
              return;
            }
            // Backend call with txHash
            return fetch(`${API_URL}/api/buy-chat-credits`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ buyer: currentUser, amount, txHash: result.hash })
            });
          })
          .then(r => r ? r.json() : null)
          .then(data => {
            if (!data) return;
            if (data.success) {
              showToast(`+${data.purchased} chat credits! Balance: ${data.credits}`, 'success');
              if (data.newBadges && data.newBadges.length > 0) {
                showBadgeToast(data.newBadges);
              }
              setTimeout(() => loadUserData(), 500);
              if (window.updateBalance) window.updateBalance();
            } else {
              showToast(data.error || 'Credit purchase failed', 'error');
            }
          })
          .catch(err => {
            console.error('Buy credits error:', err);
            showToast('Credit purchase failed', 'error');
          });
      } else {
        // Free mode (no wallet) - for dev/testing
        buyChatCredits(amount);
      }
    });
  });
}

function buyItem(itemId) {
  const item = shopItems.fish?.find(i => i.id === itemId);
  if (!item) return;
  
  // Check if user has wallet connected
  const hasWallet = window.currentUser && window.currentUser !== 'anonymous';
  
  // Check if upgrade
  const isUpgrade = userFish !== null && item.size > userFish.size;
  
  let name = null;
  if (!isUpgrade) {
    // First fish - must name it
    name = prompt('Name your fish:');
    if (!name) return;
  } else {
    // Upgrade - ask if they want to rename
    const keepName = confirm(`Upgrade to ${item.name}?\n\nKeep name "${userFish.custom_name || userFish.name}"?\n\nOK = keep name, Cancel = rename`);
    if (keepName) {
      // Preserve old fish's custom name (or type name if no custom name)
      name = userFish.custom_name || userFish.name;
    } else {
      name = prompt('New name for your fish:');
      if (!name) return;
    }
  }
  
  // If wallet connected, do real token transfer first
  if (hasWallet && window.buyFishWithCPHY) {
    const cost = isUpgrade ? (item.price - (userFish.value || 0)) : item.price;
    const treasury = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3'; // Treasury wallet
    
    window.buyFishWithCPHY(itemId, name, cost, treasury)
      .then(result => {
        if (!result.success) {
          showToast(result.error || 'Purchase failed', 'error');
          return;
        }
        
        // Backend call with txHash
        return fetch(`${API_URL}/api/buy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            itemId, 
            buyer: currentUser, 
            fishName: name,
            txHash: result.txHash,
            amount: cost
          })
        });
      })
      .then(r => r ? r.json() : null)
      .then(data => {
        if (!data) return;
        if (data.success) {
          const msg = data.isUpgrade 
            ? `Upgraded to ${data.item.name}! (${data.upgradeDiff.toLocaleString()} CPHY)`
            : `Bought ${data.item.name}!`;
          showToast(msg, 'success');
          if (data.newBadges && data.newBadges.length > 0) {
            showBadgeToast(data.newBadges);
          }
          loadTank();
          loadUpgradeFund();
          renderStore();
          if (window.updateBalance) window.updateBalance();
          // Reload badge data
          setTimeout(() => loadUserData(), 500);
        } else {
          showToast(data.error || 'Purchase failed', 'error');
        }
      })
      .catch(err => {
        console.error('Buy error:', err);
        showToast('Purchase failed: ' + err.message, 'error');
      });
    return;
  }
  
  // Fallback: free mode (no wallet connected) - for testing without tokens
  fetch(`${API_URL}/api/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId, buyer: currentUser, fishName: name })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      const msg = data.isUpgrade 
        ? `Upgraded to ${data.item.name}! (${data.upgradeDiff.toLocaleString()} CPHY)`
        : `Bought ${data.item.name}!`;
      showToast(msg, 'success');
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      loadTank();
      loadUpgradeFund();
      renderStore();
      // Reload badge data
      setTimeout(() => loadUserData(), 500);
    } else {
      showToast('Error: ' + data.error, 'error');
    }
  });
}

function feedIndividual() {
  fetch(`${API_URL}/api/feed-individual`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buyer: currentUser })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(data.message, 'success');
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      loadTank();
      // Reload badge data
      setTimeout(() => loadUserData(), 500);
    } else {
      showToast(data.error, 'error');
    }
  });
}

function feedCommunity(amount) {
  fetch(`${API_URL}/api/feed-community`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, buyer: currentUser })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(data.message, 'success');
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      loadTank();
      // Reload badge data
      setTimeout(() => loadUserData(), 500);
    }
  });
}

function contributeUpgrade(amount) {
  fetch(`${API_URL}/api/upgrade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buyer: currentUser, amount })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(data.message, data.autoUpgraded ? 'success' : 'info');
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      loadTank();
      loadUpgradeFund();
      setTimeout(() => loadUserData(), 500);
    } else {
      showToast(data.error, 'error');
    }
  });
}

function buyChatCredits(amount) {
  fetch(`${API_URL}/api/buy-chat-credits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buyer: currentUser, amount })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(`+${data.purchased} chat credits! Balance: ${data.credits}`, 'success');
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      setTimeout(() => loadUserData(), 500);
      if (window.updateBalance) window.updateBalance();
    } else {
      showToast(data.error || 'Credit purchase failed', 'error');
    }
  })
  .catch(err => {
    console.error('Buy credits error:', err);
    showToast('Credit purchase failed', 'error');
  });
}

// =========================
// LEADERBOARD
// =========================

function initLeaderboardTabs() {
  document.querySelectorAll('.lb-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.lb-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentLeaderboard = btn.dataset.lb;
      currentSort = { field: null, direction: 'asc' };
      renderLeaderboard();
    });
  });
  
  // Sortable headers
  document.querySelectorAll('#leaderboardHeader th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const field = th.dataset.sort;
      if (currentSort.field === field) {
        currentSort.direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
      } else {
        currentSort.field = field;
        currentSort.direction = 'asc';
      }
      renderLeaderboard();
    });
  });
}

function loadLeaderboard() {
  fetch(`${API_URL}/api/leaderboard`)
    .then(r => r.json())
    .then(data => {
      leaderboardData = data;
      renderLeaderboard();
      loadUpgradeFund();
    });
}

function renderLeaderboard() {
  const tbody = document.getElementById('leaderboardBody');
  const thead = document.getElementById('leaderboardHeader');
  if (!tbody) return;

  let items = [];
  let columns = [];

  switch (currentLeaderboard) {
    case 'topSpenders':
      items = leaderboardData.topSpenders || [];
      columns = [
        { key: 'rank', label: '#' },
        { key: 'username', label: 'User' },
        { key: 'totalSpent', label: 'Total Spent' }
      ];
      break;
    case 'survivors':
      items = leaderboardData.survivors || [];
      columns = [
        { key: 'rank', label: '#' },
        { key: 'name', label: 'Fish' },
        { key: 'days', label: 'Survived' }
      ];
      break;
    case 'topTippers':
      items = leaderboardData.topTippers || [];
      columns = [
        { key: 'rank', label: '#' },
        { key: 'username', label: 'User' },
        { key: 'totalTipped', label: 'Total Tipped' }
      ];
      break;
  }

  // Update header
  if (thead) {
    thead.innerHTML = columns.map((col, i) => {
      const sortable = i === 2 ? 'sortable' : '';
      const arrow = currentSort.field === col.key ? (currentSort.direction === 'asc' ? ' ↑' : ' ↓') : '';
      return `<th class="${sortable}" data-sort="${col.key}">${col.label}${arrow}</th>`;
    }).join('');
    // Re-attach listeners
    thead.querySelectorAll('th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const field = th.dataset.sort;
        if (currentSort.field === field) {
          currentSort.direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
          currentSort.field = field;
          currentSort.direction = 'asc';
        }
        renderLeaderboard();
      });
    });
  }

  // Add rank if missing
  items = items.map((item, i) => ({ ...item, rank: item.rank || i + 1 }));

  // Sort if needed
  if (currentSort.field) {
    items.sort((a, b) => {
      let av = a[currentSort.field];
      let bv = b[currentSort.field];
      if (typeof av === 'string') av = av.toLowerCase();
      if (typeof bv === 'string') bv = bv.toLowerCase();
      if (av < bv) return currentSort.direction === 'asc' ? -1 : 1;
      if (av > bv) return currentSort.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }

  // Render
  tbody.innerHTML = items.map((item, i) => {
    const rank = currentSort.field ? i + 1 : item.rank;
    const rankColor = rank === 1 ? '#FFD700' : rank === 2 ? '#C0C0C0' : rank === 3 ? '#CD7F32' : '#7aa8d0';

    let valueCell = '';
    if (currentLeaderboard === 'topSpenders') {
      valueCell = `<td class="value-cell">${formatNumber(item.totalSpent)} CPHY</td>`;
    } else if (currentLeaderboard === 'survivors') {
      const neverTag = item.neverGhost ? ' <span class="survivor-star" title="Never been ghost">★</span>' : '';
      valueCell = `<td class="value-cell">${item.days} days${neverTag}</td>`;
    } else if (currentLeaderboard === 'topTippers') {
      valueCell = `<td class="value-cell">${formatNumber(item.totalTipped)} CPHY</td>`;
    }

    let nameCell = '';
    if (currentLeaderboard === 'topSpenders' || currentLeaderboard === 'topTippers') {
      // Show username with wallet fallback
      nameCell = `<td class="name-cell">${item.username || item.wallet?.slice(0, 8) + '...' || 'Unknown'}</td>`;
    } else if (currentLeaderboard === 'survivors') {
      // Show fish name for survivors
      nameCell = `<td class="name-cell">${item.name || 'Unknown Fish'}</td>`;
    }

    return `
      <tr>
        <td class="rank-cell" style="color:${rankColor}">${rank}</td>
        ${nameCell}
        ${valueCell}
      </tr>
    `;
  }).join('');

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" class="empty-state">No entries yet</td></tr>';
  }
}

// =========================
// CHAT (with tolls, pins, reactions, commands)
// =========================

let currentPinnedIndex = 0;
let currentConversationId = null;

function initChatListeners() {
  console.log('[DEBUG] initChatListeners called');
  initScrollButtonListener();
  
  const sendBtn = document.getElementById('chatSendBtn');
  const input = document.getElementById('chatInput');
  
  console.log('[DEBUG] sendBtn:', sendBtn, 'input:', input);
  
  sendBtn?.addEventListener('click', () => {
    console.log('[DEBUG] Send button clicked');
    sendChatMessage();
  });
  input?.addEventListener('keydown', (e) => {
    console.log('[DEBUG] keydown:', e.key);
    if (e.key === 'Enter') {
      console.log('[DEBUG] Enter pressed, calling sendChatMessage');
      sendChatMessage();
    }
  });
  input?.addEventListener('input', handleChatInput);
  
  // DM listeners
  const dmSendBtn = document.getElementById('dmSendBtn');
  const dmInput = document.getElementById('dmInput');
  const dmProfileBtn = document.getElementById('dmProfileBtn');
  dmSendBtn?.addEventListener('click', sendDMMessage);
  dmInput?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendDMMessage();
  });
  dmProfileBtn?.addEventListener('click', () => {
    if (currentConversationId) {
      // Find the conversation to get recipient wallet
      fetch(`${API_URL}/api/dm/conversations?wallet=${currentUser}`)
        .then(r => r.json())
        .then(data => {
          const conv = data.conversations?.find(c => c.id === currentConversationId);
          if (conv) showUserProfile(conv.otherUser.wallet);
        });
    }
  });
  
  document.getElementById('closeDMChat')?.addEventListener('click', closeDMChat);
  document.getElementById('startDMBtn')?.addEventListener('click', startNewDM);
  
  // Friend listeners
  document.getElementById('addFriendBtn')?.addEventListener('click', addFriend);
  
  // Profile listener
  document.getElementById('profileSaveUsername')?.addEventListener('click', saveUsername);
  document.getElementById('profileUsernameInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') saveUsername();
  });
  
  // Poll for updates (DMs only — chat uses WebSocket push)
  setInterval(() => {
    if (document.getElementById('dmsTab')?.classList.contains('active')) {
      loadDMConversations();
      if (currentConversationId) loadDMMessages(currentConversationId);
    }
  }, 3000);
}

let cachedUsernames = []; // Cache for autocomplete

function handleChatInput(e) {
  const input = e.target;
  let value = input.value;
  
  // Auto-convert emoticons to emojis
  const emojiMap = {
    ':)': '🙂',
    ':-)': '🙂',
    ':(': '🙁',
    ':-(': '🙁',
    ';)': '😉',
    ';-)': '😉',
    ':D': '😀',
    ':-D': '😀',
    ':P': '😛',
    ':-P': '😛',
    ':p': '😛',
    ':-p': '😛',
    ':O': '😮',
    ':-O': '😮',
    ':o': '😮',
    ':-o': '😮',
    ':/': '😕',
    ':-/': '😕',
    ':|': '😐',
    ':-|': '😐',
    ':\'(': '😢',
    ':,(': '😢',
    '<3': '❤️',
    '</3': '💔',
    ':fire:': '🔥',
    ':100:': '💯',
    ':rocket:': '🚀',
    ':skull:': '💀',
    ':thinking:': '🤔',
    ':thumbsup:': '👍',
    ':thumbsdown:': '👎',
    ':heart:': '❤️',
    ':star:': '⭐',
    ':check:': '✅',
    ':x:': '❌'
  };
  
  // Only convert at word boundaries or end of string
  let converted = false;
  for (const [emoticon, emoji] of Object.entries(emojiMap)) {
    // Match at end of string preceded by space or start
    const regex = new RegExp(`(^|\\s)${escapeRegex(emoticon)}$`);
    if (regex.test(value)) {
      value = value.replace(regex, `$1${emoji}`);
      converted = true;
      break; // Only convert one at a time
    }
  }
  
  if (converted) {
    input.value = value;
    // Move cursor to end
    input.setSelectionRange(value.length, value.length);
  }
  
  const suggestionsDiv = document.getElementById('commandSuggestions');
  
  // Check for @username autocomplete
  const atMatch = value.match(/@([a-zA-Z0-9_]*)$/);
  if (atMatch) {
    const query = atMatch[1].toLowerCase();
    
    // Fetch usernames if not cached
    if (cachedUsernames.length === 0) {
      fetch(`${API_URL}/api/users/names`)
        .then(r => r.json())
        .then(data => {
          cachedUsernames = data.users || [];
          showUsernameSuggestions(query, suggestionsDiv, input);
        });
    } else {
      showUsernameSuggestions(query, suggestionsDiv, input);
    }
    return;
  }
  
  if (value.startsWith('/')) {
    const cmd = value.slice(1).split(' ')[0].toLowerCase();
    const commands = [
      { name: '/price', desc: 'Show CPHY price' },
      { name: '/feed', desc: 'Check your fish hunger' },
      { name: '/clean', desc: 'Check tank cleanliness' },
      { name: '/leaderboard', desc: 'Show leaderboard' },
      { name: '/tip', desc: 'Tip a user: /tip @username amount' },
      { name: '/pin', desc: 'Pin a message (opens tier selector)' },
      { name: '/textsize', desc: 'Change chat text size: small, med, large' },
      { name: '/question', desc: 'Post a question for the community' },
      { name: '/challenge', desc: 'Post a fun challenge' },
      { name: '/job', desc: 'Post a job opportunity' },
      { name: '/link', desc: 'Share a link (10 CPHY)' },
      { name: '/poll', desc: 'Create a poll (10 CPHY)' },
      { name: '/style', desc: 'Style a message: font, color, effect (5 CPHY)' },
      { name: '/image', desc: 'Upload an image (20 CPHY)' },
      { name: '/gif', desc: 'Share a GIF (10 CPHY)' },
      { name: '/emoji', desc: 'Show emoji shortcuts' },
      { name: '/help', desc: 'Show all commands' }
    ];
    
    const filtered = commands.filter(c => c.name.includes(cmd));
    if (filtered.length > 0 && cmd.length > 0) {
      suggestionsDiv.innerHTML = filtered.map(c => `
        <div class="command-suggestion" onclick="insertCommand('${c.name} ')">
          <span class="cmd-name">${c.name}</span>
          <span class="cmd-desc">${c.desc}</span>
        </div>
      `).join('');
      suggestionsDiv.style.display = 'block';
    } else {
      suggestionsDiv.style.display = 'none';
    }
  } else {
    suggestionsDiv.style.display = 'none';
  }
}

function showUsernameSuggestions(query, suggestionsDiv, input) {
  const filtered = cachedUsernames
    .filter(u => u.username.toLowerCase().includes(query))
    .slice(0, 3);
  
  if (filtered.length > 0) {
    suggestionsDiv.innerHTML = filtered.map(u => `
      <div class="command-suggestion" onclick="insertUsername('@${u.username} ')">
        <span class="cmd-name">@${u.username}</span>
        <span class="cmd-desc">${u.wallet.slice(0, 6)}...${u.wallet.slice(-4)}</span>
      </div>
    `).join('');
    suggestionsDiv.style.display = 'block';
  } else {
    suggestionsDiv.style.display = 'none';
  }
}

function insertUsername(username) {
  const input = document.getElementById('chatInput');
  const value = input.value;
  // Replace the partial @query with the selected username
  input.value = value.replace(/@[a-zA-Z0-9_]*$/, username);
  document.getElementById('commandSuggestions').style.display = 'none';
  input.focus();
}

function insertCommand(cmd) {
  const input = document.getElementById('chatInput');
  input.value = cmd;
  input.focus();
  document.getElementById('commandSuggestions').style.display = 'none';
}

function updateTollDisplay(data) {
  const tollDisplay = document.getElementById('tollDisplay');
  const pendingDisplay = document.getElementById('pendingTollDisplay');
  
  if (!tollDisplay) return;
  
  // Credit-based system - show cost info only
  tollDisplay.textContent = '1 Credit per message';
  
  if (pendingDisplay && data.pendingToll > 0) {
    pendingDisplay.innerHTML = `| Pending: <span class="toll-pending">${data.pendingToll} CPHY</span>`;
  } else if (pendingDisplay) {
    pendingDisplay.innerHTML = '';
  }
}

function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  
  const pinCmdMatch = msg.match(/^\/(pin)\s+(.+)$/i);
  if (pinCmdMatch) {
    const content = pinCmdMatch[2].trim();
    if (content.length < 2) {
      showToast('Message too short', 'warning');
      return;
    }
    // Open pin modal for new message — user chooses tier in the modal
    openPinModalForNewMessage(content);
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /textsize command
  const textSizeMatch = msg.match(/^\/textsize\s+(small|medium|large|s|m|l|sm|med|lg)$/i);
  if (textSizeMatch) {
    setChatTextSize(textSizeMatch[1]);
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /poll command
  console.log('[DEBUG] sendChatMessage called, msg:', msg);
  if (msg === '/poll' || msg.startsWith('/poll ')) {
    console.log('[DEBUG] Opening poll modal');
    openPollModal();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /style command
  console.log('[DEBUG] Checking for /style, msg:', msg);
  if (msg === '/style' || msg.startsWith('/style ')) {
    console.log('[DEBUG] Opening style modal');
    const messageText = msg.slice(6).trim();
    openStyleModal(messageText);
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /image command
  console.log('[DEBUG] Checking for /image, msg:', msg);
  if (msg === '/image') {
    console.log('[DEBUG] Opening image modal');
    openImageModal();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /gif command
  console.log('[DEBUG] Checking for /gif, msg:', msg);
  if (msg === '/gif') {
    console.log('[DEBUG] Opening gif modal');
    openGifModal();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /emoji command
  console.log('[DEBUG] Checking for /emoji, msg:', msg);
  if (msg === '/emoji') {
    console.log('[DEBUG] Opening emoji helper');
    openEmojiHelper();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Get reply target if any
  const replyToId = input.dataset.replyToId ? parseInt(input.dataset.replyToId) : null;
  
  fetch(`${API_URL}/api/chat/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user: currentUser, message: msg, replyToId })
  })
  .then(res => res.json())
  .then(data => {
    if (data.error) {
      showToast(data.error, 'error');
      return;
    }
    
    // Handle tip modal command
    if (data.tipModal) {
      input.value = '';
      document.getElementById('commandSuggestions').style.display = 'none';
      openTipModal(data.tipModal.recipientWallet, data.tipModal.recipientUsername, data.tipModal.suggestedAmount);
      return;
    }
    
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    loadChatMessages();
    
    // Update credits display
    if (data.creditsRemaining !== undefined) {
      const creditsLine = document.getElementById('chatCreditsLine');
      if (creditsLine) creditsLine.textContent = `Chat Credits: ${data.creditsRemaining}`;
    }
    
    // Reload user data so badge progress updates (Gossip Guppy, etc.)
    setTimeout(() => loadUserData(), 500);
    
    if (data.newBadges && data.newBadges.length > 0) {
      showBadgeToast(data.newBadges);
    }
  })
  .catch(err => {
    showToast('Failed to send message', 'error');
  });
}

function loadChatMessages() {
  console.log('[Chat] loadChatMessages starting, currentUser:', currentUser);
  fetch(`${API_URL}/api/chat`)
    .then(r => {
      if (!r.ok) throw new Error('Chat fetch failed: ' + r.status);
      return r.json();
    })
    .then(data => {
      const container = document.getElementById('chatMessages');
      const banner = document.getElementById('pinnedMessagesBanner');
      if (!container) return;
      
      // Render pinned messages
      if (data.pinned && data.pinned.length > 0) {
        renderPinnedBanner(data.pinned);
      } else if (banner) {
        banner.style.display = 'none';
      }
      
      // Render messages - server returns DESC (newest first), so reverse for display
      const msgs = (data.messages || []).slice().reverse();
      container.innerHTML = msgs.map(msg => renderChatMessage(msg)).join('');
      console.log('[Chat] Rendered', msgs.length, 'messages');
      
      // Initialize any polls in the rendered messages
      let pollCount = 0;
      msgs.forEach(msg => {
        if (msg.message_type === 'poll') pollCount++;
      });
      console.log('[Chat] Found', pollCount, 'polls to initialize');
      
      if (pollCount > 0) {
        // Use initPollsInContainer for consistent initialization
        setTimeout(() => {
          initPollsInContainer('chatMessages');
        }, 100);
      }
      
      // Never auto-scroll — user controls their view
    })
    .catch(err => console.error('[Chat] Load failed:', err));
}

function renderChatMessage(msg, nestingLevel = 0) {
  const isSystem = msg.is_system || msg.user === 'System';
  const reactions = JSON.parse(msg.reactions_json || '{}');
  const reactionHTML = Object.entries(reactions).map(([emoji, count]) => 
    `<span class="reaction-btn ${count > 0 ? 'active' : ''}">${emoji} ${count}</span>`
  ).join('');
  
  // Badges for special message types
  const typeBadges = {
    question: `<span class="msg-badge question-badge">/question</span>`,
    challenge: `<span class="msg-badge challenge-badge">/challenge</span>`,
    job: `<span class="msg-badge job-badge">/job</span>`,
    link: `<span class="msg-badge link-badge">🔗 /link</span>`,
    poll: `<span class="msg-badge poll-badge">📊 /poll</span>`,
    styled: `<span class="msg-badge style-badge">✨ /style</span>`,
    image: `<span class="msg-badge image-badge">🖼️ /image</span>`,
    gif: `<span class="msg-badge gif-badge">🎬 /gif</span>`
  };
  const badge = msg.message_type ? (typeBadges[msg.message_type] || '') : '';
  
  // Reply indicator
  let replyHTML = '';
  if (msg.reply_to_id) {
    const parent = msg._replyParent;
    if (parent) {
      replyHTML = `<div class="reply-indicator" onclick="scrollToMessage(${parent.id})">↳ Replying to ${parent.sender_username || parent.sender_wallet?.slice(0, 6) + '...' || 'Unknown'}: "${escapeHtml(parent.content).slice(0, 40)}..."</div>`;
    } else {
      replyHTML = `<div class="reply-indicator">↳ Replying to message</div>`;
    }
  }
  
  // Build action buttons based on nesting level
  const canFollow = nestingLevel === 0;
  const canReply = nestingLevel < 2;
  
  const followBtn = canFollow ? `<button data-testid="msg-follow-btn" onclick="toggleFollow(${msg.id})" title="Follow thread">⭐</button>` : '';
  const replyBtn = canReply ? `<button data-testid="msg-reply-btn" onclick="startReply(${msg.id})">↳</button>` : '';
  
  return `
    <div class="chat-message ${isSystem ? 'system-message' : ''} ${msg.message_type || ''} ${nestingLevel > 0 ? 'reply-nested level-' + nestingLevel : ''}" data-msg-id="${msg.id}" data-nesting="${nestingLevel}">
      ${replyHTML}
      <div class="msg-header">
        <div class="msg-sender">
          <div class="username" onclick="showUserProfile('${msg.sender_wallet}')">${msg.sender_username || msg.user || msg.sender_wallet}</div>
          ${badge}
        </div>
        <div class="message-actions">
          ${followBtn}
          <button data-testid="msg-react-btn" onclick="showReactionPicker(${msg.id})">😀</button>
          ${replyBtn}
          <button data-testid="msg-pin-btn" onclick="openPinModal(${msg.id})" title="Pin message">📌</button>
        </div>
      </div>
      <div class="text">${renderMessageContent(msg)}</div>
      ${reactionHTML ? `<div class="message-reactions">${reactionHTML}</div>` : ''}
      ${msg.message_type === 'poll' ? `<div class="poll-container" data-poll-msg="${msg.id}">Loading poll...</div>` : ''}
    </div>
  `;
}

function appendChatMessage(msg) {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  
  // Handle reply — insert into parent thread in main chat
  if (msg.reply_to_id) {
    // Only look for parent in the main chat container (not followed tab)
    const parentEl = container.querySelector(`[data-msg-id="${msg.reply_to_id}"]`);
    if (parentEl) {
      // Determine nesting level: if parent is in a .replies-container, it's level 1 (reply to reply = level 2)
      const parentNesting = parseInt(parentEl.dataset.nesting) || 0;
      const childLevel = parentNesting + 1;
      
      let toggleBtn = parentEl.nextElementSibling;
      let repliesContainer = toggleBtn?.nextElementSibling;
      
      if (!toggleBtn || !toggleBtn.classList.contains('reply-toggle-btn')) {
        // First reply — create thread structure
        const newThread = `
          <button class="reply-toggle-btn" onclick="toggleReplies(${msg.reply_to_id})" data-count="1">
            💬 1 reply
          </button>
          <div class="replies-container" id="replies-${msg.reply_to_id}">
            ${renderChatMessage(msg, childLevel)}
          </div>
        `;
        parentEl.insertAdjacentHTML('afterend', newThread);
        
        // Re-get references after insertion
        toggleBtn = parentEl.nextElementSibling;
        repliesContainer = toggleBtn?.nextElementSibling;
        
        // Restore expanded state
        if (expandedReplies.has(msg.reply_to_id)) {
          if (repliesContainer) repliesContainer.classList.add('expanded');
          if (toggleBtn) toggleBtn.textContent = '🔼 Hide 1 reply';
        }
      } else if (repliesContainer && repliesContainer.classList.contains('replies-container')) {
        // Existing thread — append reply
        repliesContainer.insertAdjacentHTML('beforeend', renderChatMessage(msg, childLevel));
        
        // Update count
        const currentCount = parseInt(toggleBtn?.dataset.count) || 0;
        const newCount = currentCount + 1;
        if (toggleBtn) {
          toggleBtn.dataset.count = newCount;
          if (repliesContainer.classList.contains('expanded')) {
            toggleBtn.textContent = `🔼 Hide ${newCount} ${newCount === 1 ? 'reply' : 'replies'}`;
          } else {
            toggleBtn.textContent = `💬 ${newCount} ${newCount === 1 ? 'reply' : 'replies'}`;
          }
        }
      }
    } else {
      // Parent not found in main chat — fallback to appending at bottom
      container.insertAdjacentHTML('beforeend', renderChatMessage(msg));
    }
  } else {
    // Top-level message
    container.insertAdjacentHTML('beforeend', renderChatMessage(msg));
  }
  
  // Initialize poll if this is a poll message
  if (msg.message_type === 'poll') {
    setTimeout(() => {
      fetch(`${API_URL}/api/poll/results?messageId=${msg.id}&wallet=${currentUser}`)
        .then(r => r.json())
        .then(pollData => renderPoll(msg.id, pollData, pollData?.hasVoted || false))
        .catch(err => console.error('[Poll] Init failed:', err));
    }, 100);
  }
  
  // Keep DOM size bounded (remove oldest top-level messages)
  while (container.children.length > 100) {
    container.removeChild(container.firstChild);
  }
  
  // Show scroll-to-bottom button if user is scrolled up
  if (!isNearBottom(container)) {
    showScrollToBottomBtn();
  }
}

function renderPinnedBanner(pins) {
  const banner = document.getElementById('pinnedMessagesBanner');
  if (!banner) return;
  
  banner.style.display = 'block';
  
  // Cycle through pins
  const pin = pins[currentPinnedIndex % pins.length];
  const tier = pin.pin_tier || 'standard';
  
  banner.innerHTML = `
    <div class="pinned-banner ${tier}" onclick="cyclePinnedMessage()">
      <span class="pin-icon">📌</span>
      <div class="pin-content">${escapeHtml(pin.content || pin.message)}</div>
      <div class="pin-meta">${pin.sender_username || pin.user} • ${tier === 'premium' ? '⭐ Premium' : '📌 Standard'}</div>
      ${pins.length > 1 ? `
        <div class="pinned-nav">
          ${pins.map((_, i) => `<div class="pinned-dot ${i === currentPinnedIndex % pins.length ? 'active' : ''}"></div>`).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function cyclePinnedMessage() {
  currentPinnedIndex++;
  loadChatMessages();
}

function showReactionPicker(messageId) {
  const existing = document.getElementById('reactionPicker');
  if (existing) existing.remove();
  
  const emojis = ['🐟','🔥','💀','❤️','🚀','🎉','🤔','👀','👍','💯'];
  const picker = document.createElement('div');
  picker.id = 'reactionPicker';
  picker.className = 'reaction-picker';
  picker.innerHTML = `
    <div class="reaction-picker-bubble" data-msg-id="${messageId}">
      ${emojis.map(e => `<button class="reaction-emoji-btn" onclick="sendReaction(${messageId}, '${e}')">${e}</button>`).join('')}
    </div>
  `;
  
  document.body.appendChild(picker);
  
  // Position near the message
  const msgEl = document.querySelector(`[data-msg-id="${messageId}"]`);
  if (msgEl) {
    const rect = msgEl.getBoundingClientRect();
    picker.style.display = 'block';
    picker.style.position = 'fixed';
    picker.style.left = (rect.left + rect.width / 2 - 120) + 'px';
    picker.style.top = (rect.top - 50) + 'px';
    picker.style.zIndex = '1000';
  }
  
  // Close on outside click
  setTimeout(() => {
    document.addEventListener('click', function closePicker(e) {
      if (!picker.contains(e.target)) {
        picker.remove();
        document.removeEventListener('click', closePicker);
      }
    });
  }, 10);
}

function sendReaction(messageId, emoji) {
  const picker = document.getElementById('reactionPicker');
  if (picker) picker.remove();
  
  fetch(`${API_URL}/api/chat/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, messageId, reaction: emoji })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) loadChatMessages();
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function linkify(text) {
  const urlPattern = /(https?:\/\/[^\s<]+)/g;
  return text.replace(urlPattern, '<a href="/redirect?url=$1" target="_blank" rel="noopener" class="chat-link">$1</a>');
}

function renderMessageContent(msg) {
  const content = msg.content || msg.message || '';
  
  // Handle styled messages
  if (msg.message_type === 'styled' && msg.style_json) {
    try {
      const style = JSON.parse(msg.style_json);
      const classes = ['styled-message'];
      const inlineStyles = [];
      
      // Font class
      if (style.font) classes.push(`font-${style.font}`);
      
      // Effect class
      if (style.effect) classes.push(style.effect);
      
      // Rainbow color class
      if (style.color === 'rainbow') classes.push('rainbow');
      // Normal color inline
      else if (style.color) inlineStyles.push(`color: ${style.color}`);
      
      // Spacing class
      if (style.spacing) classes.push(`spacing-${style.spacing}`);
      
      const classStr = classes.join(' ');
      const styleStr = inlineStyles.length > 0 ? `style="${inlineStyles.join('; ')}"` : '';
      
      return `<span class="${classStr}" ${styleStr}>${escapeHtml(content)}</span>`;
    } catch (e) {
      return escapeHtml(content);
    }
  }
  
  // Handle image messages
  if (msg.message_type === 'image' && msg.media_url) {
    return `
      <div class="media-message">
        <img src="${escapeHtml(msg.media_url)}" alt="Image" class="chat-image" loading="lazy" />
        ${content !== '🖼️ Image' ? `<div class="media-caption">${escapeHtml(content)}</div>` : ''}
        <button class="report-btn" onclick="showToast('Report received', 'info')" title="Report">🚩</button>
      </div>
    `;
  }
  
  // Handle GIF messages
  if (msg.message_type === 'gif' && msg.media_url) {
    return `
      <div class="media-message">
        <img src="${escapeHtml(msg.media_url)}" alt="GIF" class="chat-gif" loading="lazy" />
        ${content !== '🎬 GIF' ? `<div class="media-caption">${escapeHtml(content)}</div>` : ''}
        <button class="report-btn" onclick="showToast('Report received', 'info')" title="Report">🚩</button>
      </div>
    `;
  }
  
  // Handle link messages
  if (msg.message_type === 'link') {
    return linkify(escapeHtml(content));
  }
  
  return escapeHtml(content);
}

// ═══════════════════════════════════════════════════════
// POLL FUNCTIONS
// ═══════════════════════════════════════════════════════

async function loadPollData(messageId) {
  try {
    const res = await fetch(`${API_URL}/api/chat`);
    const data = await res.json();
    const msg = (data.messages || []).find(m => m.id === messageId);
    if (!msg) return null;
    
    // Poll data is fetched separately via message_id
    const pollRes = await fetch(`${API_URL}/api/poll/results?messageId=${msg.id}&wallet=${currentUser}`);
    if (!pollRes.ok) return null;
    const pollData = await pollRes.json();
    return pollData;
  } catch (err) {
    console.error('[Poll] Load failed:', err);
    return null;
  }
}

function renderPoll(msgId, pollData, hasVoted) {
  // Find ALL poll containers with this message ID (main chat + polls tab)
  const containers = document.querySelectorAll(`[data-poll-msg="${msgId}"]`);
  console.log('[Poll] renderPoll called for msg', msgId, 'containers found:', containers.length, 'hasVoted:', hasVoted, 'data:', pollData ? 'yes' : 'no');
  if (containers.length === 0) {
    console.log('[Poll] No containers found for msg', msgId);
    return;
  }
  
  if (!pollData || !pollData.options) {
    console.log('[Poll] No data/options for msg', msgId, 'setting unavailable');
    containers.forEach(c => c.innerHTML = '<em>Poll unavailable</em>');
    return;
  }
  
  // Store poll_id on all containers for voting
  const pollId = pollData.poll_id || pollData.id;
  if (pollId) {
    containers.forEach(c => c.dataset.pollId = pollId);
  }
  
  const total = pollData.totalVotes || 0;
  const isExpired = pollData.expires_at && new Date(pollData.expires_at) < new Date();
  const showResults = hasVoted || isExpired || !pollData.is_active;
  
  console.log('[Poll] msg', msgId, 'showResults:', showResults, 'isExpired:', isExpired, 'is_active:', pollData.is_active);
  
  let html = '';
  
  if (showResults) {
    // Show results with bar charts
    html += '<div class="poll-results">';
    pollData.options.forEach(opt => {
      const votes = (pollData.votes || []).find(v => v.option_id === opt.id);
      const count = votes ? votes.count : 0;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      html += `
        <div class="poll-result-row">
          <div class="poll-option-text">${escapeHtml(opt.option_text)}</div>
          <div class="poll-bar-bg">
            <div class="poll-bar-fill" style="width: ${pct}%"></div>
            <span class="poll-bar-label">${count} (${pct}%)</span>
          </div>
        </div>
      `;
    });
    html += `<div class="poll-total">Total votes: ${total}</div>`;
    if (isExpired) html += '<div class="poll-expired">📊 Poll expired</div>';
    html += '</div>';
  } else {
    // Show voting options
    html += '<div class="poll-voting">';
    pollData.options.forEach(opt => {
      html += `
        <button class="poll-vote-btn" onclick="votePoll(${pollData.poll_id || pollData.id}, ${opt.id}, ${msgId})">
          ○ ${escapeHtml(opt.option_text)}
        </button>
      `;
    });
    html += '</div>';
  }
  
  console.log('[Poll] Updating', containers.length, 'containers for msg', msgId, 'html length:', html.length);
  containers.forEach((c, i) => {
    console.log('[Poll] Container', i, 'before:', c.innerHTML.substring(0, 50));
    c.innerHTML = html;
    console.log('[Poll] Container', i, 'after:', c.innerHTML.substring(0, 50));
  });
}

async function votePoll(pollId, optionId, msgId) {
  // If pollId wasn't passed, try to get it from the DOM
  if (!pollId && msgId) {
    const container = document.querySelector(`[data-poll-msg="${msgId}"]`);
    if (container) {
      pollId = container.dataset.pollId;
    }
  }
  if (!pollId) {
    showToast('Poll ID not found', 'error');
    return;
  }
  try {
    const res = await fetch(`${API_URL}/api/poll/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: currentUser, pollId, optionId })
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'warning');
      return;
    }
    // Re-render this poll with hasVoted=true
    renderPoll(msgId, { ...data.results, hasVoted: true }, true);
    showToast('Vote recorded!', 'success');
  } catch (err) {
    console.error('[Poll] Vote failed:', err);
    showToast('Failed to vote', 'error');
  }
}

function initPollsInContainer(containerId) {
  const container = document.getElementById(containerId);
  if (!container) {
    console.log('[Poll] initPollsInContainer - container not found:', containerId);
    return;
  }
  
  const pollElements = container.querySelectorAll('[data-poll-msg]');
  console.log('[Poll] initPollsInContainer - found', pollElements.length, 'poll elements in', containerId);
  pollElements.forEach(el => {
    const msgId = parseInt(el.dataset.pollMsg);
    if (msgId) {
      // Fetch poll results by messageId with wallet
      fetch(`${API_URL}/api/poll/results?messageId=${msgId}&wallet=${currentUser}`)
        .then(r => r.json())
        .then(pollData => {
          console.log('[Poll] initPollsInContainer - msg', msgId, 'hasVoted:', pollData?.hasVoted);
          if (pollData && pollData.options) {
            renderPoll(msgId, pollData, pollData?.hasVoted || false);
          } else {
            renderPoll(msgId, null, false);
          }
        })
        .catch(err => console.error('[Poll] Init failed:', err));
    }
  });
}

async function loadPollsTab() {
  const container = document.getElementById('pollMessages');
  if (!container) return;
  
  try {
    const res = await fetch(`${API_URL}/api/poll/messages`);
    const data = await res.json();
    if (!data.messages || data.messages.length === 0) {
      container.innerHTML = '<p class="empty-state">No polls yet. Create one with /poll!</p>';
      return;
    }
    
    const msgs = data.messages.slice().reverse();
    container.innerHTML = msgs.map(msg => renderChatMessage(msg)).join('');
    
    // Initialize polls
    msgs.forEach(msg => {
      if (msg.message_type === 'poll') {
        fetch(`${API_URL}/api/poll/results?messageId=${msg.id}&wallet=${currentUser}`)
          .then(r => r.json())
          .then(pollData => renderPoll(msg.id, pollData, pollData?.hasVoted || false))
          .catch(err => console.error('[Poll] Load failed:', err));
      }
    });
  } catch (err) {
    console.error('[Polls Tab] Load failed:', err);
    container.innerHTML = '<p class="empty-state">Failed to load polls</p>';
  }
}

function setChatTextSize(size) {
  const container = document.getElementById('chatMessages');
  const banner = document.getElementById('pinnedMessagesBanner');
  const followedContainer = document.getElementById('followedMessages');
  const dmContainer = document.getElementById('dmMessages');
  if (!container) return;
  
  const validSizes = ['small', 'medium', 'large'];
  const sizeMap = { s: 'small', sm: 'small', small: 'small', m: 'medium', med: 'medium', medium: 'medium', l: 'large', lg: 'large', large: 'large' };
  const resolved = sizeMap[size?.toLowerCase()] || 'small';
  
  [container, followedContainer, dmContainer].forEach(el => {
    if (el) {
      el.classList.remove('text-small', 'text-medium', 'text-large');
      el.classList.add('text-' + resolved);
    }
  });
  
  // Also sync pinned banner
  if (banner) {
    banner.classList.remove('text-small', 'text-medium', 'text-large');
    banner.classList.add('text-' + resolved);
  }
  
  localStorage.setItem('chatTextSize', resolved);
  
  const labels = { small: 'Small', medium: 'Medium', large: 'Large' };
  showToast(`Text size: ${labels[resolved]}`, 'success');
}

// Apply saved text size on load
function applySavedTextSize() {
  const saved = localStorage.getItem('chatTextSize');
  if (saved) setChatTextSize(saved);
}

// =========================
// FRIENDS (Server-backed)
// =========================

function renderFriendsList() {
  loadFriendsFromServer();
}

function loadFriendsFromServer() {
  fetch(`${API_URL}/api/friends/list?wallet=${currentUser}`)
    .then(r => r.json())
    .then(data => {
      const container = document.getElementById('friendsListContainer');
      const pendingContainer = document.getElementById('pendingRequestsContainer');
      const pendingList = document.getElementById('pendingRequestsList');
      
      if (!container) return;
      
      // Render friends
      if (data.friends && data.friends.length > 0) {
        container.innerHTML = data.friends.map(f => `
          <div class="friend-item" data-user="${f.wallet}">
            <span class="friend-name" onclick="openTipModal('${f.wallet}', '${f.username || f.wallet.slice(0,6)}')">${f.username || f.wallet}</span>
            <div class="friend-actions">
              <button class="friend-dm-btn" data-testid="friend-dm-btn" onclick="openDM('${f.wallet}')">DM</button>
              <button class="friend-remove-btn" data-testid="friend-remove-btn" onclick="removeFriend('${f.wallet}')">×</button>
            </div>
          </div>
        `).join('');
      } else {
        container.innerHTML = '<p class="empty-state">No friends yet. Click + to add someone.</p>';
      }
      
      // Render pending requests
      if (data.pending && data.pending.length > 0) {
        pendingContainer.style.display = 'block';
        pendingList.innerHTML = data.pending.map(p => `
          <div class="pending-item">
            <span class="pending-name">${p.wallet}</span>
            <div class="pending-actions">
              <button class="pending-accept" data-testid="friend-accept-btn" onclick="acceptFriend('${p.wallet}')">✓</button>
              <button class="pending-reject" data-testid="friend-reject-btn" onclick="rejectFriend('${p.wallet}')">✕</button>
            </div>
          </div>
        `).join('');
      } else {
        pendingContainer.style.display = 'none';
      }
    });
}

function addFriend() {
  const username = prompt('Enter username to add as friend:');
  if (!username || !username.trim()) return;
  
  fetch(`${API_URL}/api/friends/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, recipientUsername: username.trim() })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(`Friend request sent to ${data.recipient || username}!`, 'success');
    } else {
      showToast(data.error || 'Failed to send request', 'error');
    }
  });
}

function acceptFriend(requesterWallet) {
  fetch(`${API_URL}/api/friends/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, requesterWallet })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast('Friend request accepted!', 'success');
      loadFriendsFromServer();
    }
  });
}

function rejectFriend(requesterWallet) {
  fetch(`${API_URL}/api/friends/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, requesterWallet })
  })
  .then(r => r.json())
  .then(data => {
    loadFriendsFromServer();
  });
}

function removeFriend(wallet) {
  const confirmed = confirm('Remove this friend? You will need to send a new friend request to reconnect.');
  if (!confirmed) return;
  
  fetch(`${API_URL}/api/friends/remove`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, friendWallet: wallet })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast('Friend removed', 'info');
      loadFriendsFromServer();
    }
  });
}

// =========================
// DMs
// =========================

function openDM(wallet) {
  console.log('[DM] Opening DM with:', wallet.slice(0, 10));
  
  // Switch to DMs tab first
  const tabs = document.querySelectorAll('.chat-panel .panel-tab');
  const contents = document.querySelectorAll('.chat-panel .panel-content');
  tabs.forEach(t => t.classList.remove('active'));
  contents.forEach(c => { c.style.display = 'none'; c.classList.remove('active'); });
  document.querySelector('[data-tab="dms"]')?.classList.add('active');
  const dmsTabContent = document.getElementById('dmsTab');
  if (dmsTabContent) {
    dmsTabContent.style.display = 'flex';
    dmsTabContent.classList.add('active');
  }
  
  // Start or get conversation
  fetch(`${API_URL}/api/dm/conversation/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, recipientWallet: wallet })
  })
  .then(r => r.json())
  .then(data => {
    console.log('[DM] Conversation start response:', data);
    if (data.success) {
      currentConversationId = data.conversation.id;
      showDMChat(data.conversation);
      // Refresh the conversation list to show this one
      loadDMConversations();
    } else {
      showToast(data.error || 'Failed to open conversation', 'error');
    }
  })
  .catch(err => {
    console.error('[DM] Error opening conversation:', err);
    showToast('Failed to open conversation', 'error');
  });
}

function showDMChat(conversation) {
  // Leave previous room if any
  if (currentConversationId) {
    leaveDMRoom(currentConversationId);
  }
  
  const dmChat = document.getElementById('dmChat');
  const dmSidebar = document.getElementById('dmSidebar');
  const dmContainer = document.querySelector('.dm-container');
  const dmTitle = document.getElementById('dmChatTitle');
  
  if (dmTitle) dmTitle.textContent = conversation.recipient.username || conversation.recipient.wallet;
  if (dmChat) dmChat.classList.add('active');
  if (dmContainer) dmContainer.classList.add('has-chat');
  
  // On narrow screens, hide sidebar when chat is open
  if (window.innerWidth < 600 && dmSidebar) {
    dmSidebar.classList.add('hidden');
  }
  
  currentConversationId = conversation.id;
  joinDMRoom(conversation.id);
  loadDMMessages(conversation.id);
  
  // Focus input for immediate typing
  setTimeout(() => {
    document.getElementById('dmInput')?.focus();
  }, 100);
}

function closeDMChat() {
  if (currentConversationId) {
    leaveDMRoom(currentConversationId);
  }
  
  const dmChat = document.getElementById('dmChat');
  const dmSidebar = document.getElementById('dmSidebar');
  const dmContainer = document.querySelector('.dm-container');
  
  if (dmChat) dmChat.classList.remove('active');
  if (dmContainer) dmContainer.classList.remove('has-chat');
  if (dmSidebar) dmSidebar.classList.remove('hidden');
  currentConversationId = null;
}

function deleteDMConversation(conversationId) {
  const confirmed = confirm('Delete this conversation? All messages will be permanently removed.');
  if (!confirmed) return;
  
  fetch(`${API_URL}/api/dm/conversation/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, conversationId })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast('Conversation deleted', 'info');
      // If we were in this conversation, close it
      if (currentConversationId === conversationId) {
        closeDMChat();
      }
      loadDMConversations();
    } else {
      showToast(data.error || 'Failed to delete', 'error');
    }
  });
}

function startNewDM() {
  const wallet = prompt('Enter wallet address to message:');
  if (wallet) openDM(wallet.trim());
}

function loadDMConversations() {
  fetch(`${API_URL}/api/dm/conversations?wallet=${currentUser}`)
    .then(r => r.json())
    .then(data => {
      const list = document.getElementById('dmList');
      if (!list) return;
      
      if (data.conversations && data.conversations.length > 0) {
        list.innerHTML = data.conversations.map(c => `
          <div class="dm-item ${c.id === currentConversationId ? 'active' : ''}" data-testid="dm-conversation" data-conv-id="${c.id}" onclick="openDM('${c.otherUser.wallet}')">
            <div class="dm-item-content">
              <div class="dm-name">${c.otherUser.username}</div>
              <div class="dm-preview">${c.lastMessageAt ? 'Last message...' : 'No messages'}</div>
            </div>
            ${c.unreadCount > 0 ? `<span class="dm-unread">${c.unreadCount}</span>` : ''}
            <button class="dm-delete-btn" title="Delete conversation" onclick="event.stopPropagation(); deleteDMConversation(${c.id})">🗑️</button>
          </div>
        `).join('');
      } else {
        list.innerHTML = '<p class="empty-state">No conversations yet</p>';
      }
    });
}

function loadDMMessages(conversationId) {
  fetch(`${API_URL}/api/dm/messages?wallet=${currentUser}&conversationId=${conversationId}`)
    .then(r => r.json())
    .then(data => {
      const container = document.getElementById('dmMessages');
      if (!container) return;
      
      if (data.messages && data.messages.length > 0) {
        container.innerHTML = data.messages.map(msg => `
          <div class="dm-message ${msg.sender_wallet === currentUser ? 'own' : ''}">
            ${msg.sender_wallet !== currentUser ? `<div class="dm-sender">${msg.sender_wallet.slice(0, 6)}...</div>` : ''}
            <div>${escapeHtml(msg.content)}</div>
          </div>
        `).join('');
      } else {
        container.innerHTML = '<div class="dm-empty-state">No messages yet. Say hello! 👋</div>';
      }
      // No auto-scroll — user controls their view
    });
}

function sendDMMessage() {
  const input = document.getElementById('dmInput');
  const msg = input.value.trim();
  if (!msg || !currentConversationId) return;
  
  fetch(`${API_URL}/api/dm/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, conversationId: currentConversationId, content: msg })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      input.value = '';
      loadDMMessages(currentConversationId);
    }
  });
}

function showUserProfile(wallet) {
  // Show tip modal
  openTipModal(wallet);
}

function openTipModal(wallet, username, suggestedAmount) {
  const modal = document.getElementById('tipModal');
  const recipient = document.getElementById('tipRecipient');
  const amountInput = document.getElementById('tipAmount');
  
  if (!modal || !recipient) return;
  
  const displayName = username || wallet.slice(0, 6) + '...' + wallet.slice(-4);
  recipient.textContent = displayName;
  recipient.dataset.wallet = wallet;
  amountInput.value = suggestedAmount || '';
  modal.style.display = 'flex';
}

function initTipModal() {
  const modal = document.getElementById('tipModal');
  const sendBtn = document.getElementById('sendTipBtn');
  const cancelBtn = document.getElementById('cancelTipBtn');
  
  cancelBtn?.addEventListener('click', () => {
    modal.style.display = 'none';
  });
  
  sendBtn?.addEventListener('click', async () => {
    const recipient = document.getElementById('tipRecipient').dataset.wallet;
    const amount = parseFloat(document.getElementById('tipAmount').value);
    
    if (!amount || amount < 1) {
      showToast('Minimum tip is 1 CPHY', 'error');
      return;
    }
    
    // Use wallet.js transfer function
    if (window.WalletAPI && window.WalletAPI.transfer) {
      try {
        const result = await window.WalletAPI.transfer(amount, recipient);
        if (result.success) {
          // Record tip on server
          fetch(`${API_URL}/api/tip/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sender: currentUser,
              recipient: recipient,
              amount: amount,
              txHash: result.hash
            })
          })
          .then(r => r.json())
          .then(data => {
            if (data.success) {
              showToast(`Tipped ${amount} CPHY!`, 'success');
              modal.style.display = 'none';
              // Refresh balance immediately
              if (window.updateBalance) window.updateBalance();
            } else {
              showToast(data.error, 'error');
            }
          });
        } else {
          showToast('Transfer failed: ' + result.error, 'error');
        }
      } catch (err) {
        showToast('Error: ' + err.message, 'error');
      }
    } else {
      showToast('Wallet not connected', 'error');
    }
  });
}

// =========================
// SEARCH
// =========================

function initSearch() {
  const searchBtn = document.getElementById('searchBtn');
  const searchInput = document.getElementById('searchInput');
  
  searchBtn?.addEventListener('click', performSearch);
  searchInput?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') performSearch();
  });
  searchInput?.addEventListener('input', handleSearchInput);
}

function performSearch() {
  const input = document.getElementById('searchInput');
  let rawQuery = input.value.trim();
  const countEl = document.getElementById('searchResultCount');
  const suggestionsDiv = document.getElementById('searchSuggestions');
  if (suggestionsDiv) suggestionsDiv.style.display = 'none';

  if (!rawQuery || rawQuery.length < 2) {
    showToast('Search query must be at least 2 characters', 'warning');
    return;
  }

  // Parse slash commands
  let includeDms = false;

  // /help → show tips
  if (rawQuery.toLowerCase() === '/help') {
    const container = document.getElementById('searchResults');
    if (container) {
      container.innerHTML = `
        <div class="search-help">
          <h4>🔍 Search Tips</h4>
          <ul>
            <li><code>hello</code> — Find messages containing "hello"</li>
            <li><code>@JB1</code> — All messages from JB1</li>
            <li><code>@JB1 hello</code> — From JB1, containing "hello"</li>
            <li><code>/dm sweet</code> — Search DMs for "sweet"</li>
            <li><code>/dm @JB1</code> — DMs from JB1</li>
            <li><code>/question</code> — All questions</li>
            <li><code>/challenge</code> — All challenges</li>
            <li><code>/poll</code> — All polls</li>
            <li><code>/image</code> — All images</li>
            <li><code>/gif</code> — All GIFs</li>
          </ul>
          <p>Partial matching works: <code>hell</code> finds "helloWorld"</p>
        </div>
      `;
    }
    if (suggestionsDiv) suggestionsDiv.style.display = 'none';
    return;
  }

  // /dm → include DMs in search
  if (rawQuery.toLowerCase().startsWith('/dm ')) {
    includeDms = true;
    rawQuery = rawQuery.slice(4).trim();
  } else if (rawQuery.toLowerCase() === '/dm') {
    includeDms = true;
    rawQuery = '*';
  }

  // /question, /challenge, /job, /poll → filter by message type
  let typeFilter = '';
  const typeMatch = rawQuery.match(/^\/(question|challenge|job|poll|image|gif)(?:\s+(.+))?$/i);
  if (typeMatch) {
    typeFilter = typeMatch[1].toLowerCase();
    rawQuery = typeMatch[2] ? typeMatch[2].trim() : '*';
  }

  // @username anywhere in query → extract sender
  let senderFilter = '';
  const atMatch = rawQuery.match(/@([a-zA-Z0-9_]+)/);
  if (atMatch) {
    senderFilter = atMatch[1].toLowerCase();
    rawQuery = rawQuery.replace(atMatch[0], '').trim();
    if (!rawQuery) rawQuery = '*';
  }

  let url = `${API_URL}/api/search?q=${encodeURIComponent(rawQuery)}`;
  if (senderFilter) url += `&sender=${encodeURIComponent(senderFilter)}`;
  if (typeFilter) url += `&type=${encodeURIComponent(typeFilter)}`;
  if (includeDms && currentUser && currentUser !== 'anonymous') {
    url += `&includeDms=true&wallet=${currentUser}`;
  }

  fetch(url)
    .then(r => r.json())
    .then(data => {
      const container = document.getElementById('searchResults');
      if (!container) return;

      if (countEl) {
        countEl.style.display = 'block';
        countEl.textContent = `${data.count || 0} result${data.count !== 1 ? 's' : ''}`;
      }

      if (data.results && data.results.length > 0) {
        container.innerHTML = data.results.map(msg => {
          const hlQuery = (rawQuery === '*' || rawQuery === '') ? '' : rawQuery;
          const highlighted = highlightMatch(msg.content, hlQuery);
          const sourceBadge = msg.source === 'dm' ? '<span class="search-source-dm">DM</span>' : '';
          const typeBadges = {
            question: '<span class="search-type-badge question-badge">❓</span>',
            challenge: '<span class="search-type-badge challenge-badge">🏆</span>',
            job: '<span class="search-type-badge job-badge">💼</span>',
            poll: '<span class="search-type-badge poll-badge">📊</span>',
            image: '<span class="search-type-badge image-badge">🖼️</span>',
            gif: '<span class="search-type-badge gif-badge">🎬</span>'
          };
          const typeBadge = msg.message_type ? (typeBadges[msg.message_type] || '') : '';
          return `
            <div class="search-result ${msg.message_type || ''}" onclick="scrollToMessage(${msg.id})">
              <div class="search-sender">${typeBadge}${msg.sender_username || msg.sender_wallet?.slice(0, 6) + '...' || 'Unknown'} ${sourceBadge}</div>
              <div class="search-text">${highlighted}</div>
              <div class="search-time">${new Date(msg.created_at).toLocaleString()}</div>
            </div>
          `;
        }).join('');
      } else {
        container.innerHTML = '<p class="empty-state">No messages found</p>';
      }
    })
    .catch(err => {
      console.error('[Search] Failed:', err);
      showToast('Search failed', 'error');
    });
}
function handleSearchInput(e) {
  const input = e.target;
  const value = input.value;
  const suggestionsDiv = document.getElementById('searchSuggestions');
  if (!suggestionsDiv) return;
  
  // @username autocomplete
  const atMatch = value.match(/@([a-zA-Z0-9_]*)$/);
  if (atMatch) {
    const query = atMatch[1].toLowerCase();
    if (cachedUsernames.length === 0) {
      fetch(`${API_URL}/api/users/names`)
        .then(r => r.json())
        .then(data => {
          cachedUsernames = data.users || [];
          showSearchUsernameSuggestions(query, suggestionsDiv, input);
        });
    } else {
      showSearchUsernameSuggestions(query, suggestionsDiv, input);
    }
    return;
  }
  
  // / slash commands for search
  if (value.startsWith('/')) {
    const cmd = value.slice(1).split(' ')[0].toLowerCase();
    const commands = [
      { name: '/dm', desc: 'Include your DMs in search' },
      { name: '/question', desc: 'Search all questions' },
      { name: '/challenge', desc: 'Search all challenges' },
      { name: '/job', desc: 'Search all job posts' },
      { name: '/poll', desc: 'Search all polls' },
      { name: '/image', desc: 'Search all images' },
      { name: '/gif', desc: 'Search all GIFs' },
      { name: '/help', desc: 'Search tips' }
    ];
    
    const filtered = commands.filter(c => c.name.includes(cmd));
    if (filtered.length > 0 && cmd.length > 0) {
      suggestionsDiv.innerHTML = filtered.map(c => `
        <div class="command-suggestion" onclick="insertSearchCommand('${c.name} ')">
          <span class="cmd-name">${c.name}</span>
          <span class="cmd-desc">${c.desc}</span>
        </div>
      `).join('');
      suggestionsDiv.style.display = 'block';
    } else {
      suggestionsDiv.style.display = 'none';
    }
    return;
  }
  
  suggestionsDiv.style.display = 'none';
}

function showSearchUsernameSuggestions(query, suggestionsDiv, input) {
  const filtered = cachedUsernames
    .filter(u => u.username.toLowerCase().startsWith(query))
    .slice(0, 5);
  
  if (filtered.length > 0) {
    suggestionsDiv.innerHTML = filtered.map(u => `
      <div class="command-suggestion" onclick="insertSearchUsername('@${u.username} ')">
        <span class="cmd-name">@${u.username}</span>
        <span class="cmd-desc">${u.wallet.slice(0, 6)}...${u.wallet.slice(-4)}</span>
      </div>
    `).join('');
    suggestionsDiv.style.display = 'block';
  } else {
    suggestionsDiv.style.display = 'none';
  }
}

function insertSearchUsername(username) {
  const input = document.getElementById('searchInput');
  if (!input) return;
  input.value = input.value.replace(/@[a-zA-Z0-9_]*$/, username);
  document.getElementById('searchSuggestions').style.display = 'none';
  input.focus();
  performSearch();
}

function insertSearchCommand(cmd) {
  const input = document.getElementById('searchInput');
  if (!input) return;
  input.value = cmd;
  document.getElementById('searchSuggestions').style.display = 'none';
  input.focus();
}

function highlightMatch(text, query) {
  if (!text || !query) return escapeHtml(text);
  const safeText = escapeHtml(text);
  const safeQuery = escapeHtml(query);
  const regex = new RegExp(`(${safeQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return safeText.replace(regex, '<mark>$1</mark>');
}

function scrollToMessage(messageId) {
  // Switch to chat tab
  document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
  document.querySelector('[data-tab="chat"]')?.classList.add('active');
  document.querySelectorAll('.panel-content').forEach(c => { c.style.display = 'none'; c.classList.remove('active'); });
  const chatTab = document.getElementById('chatTab');
  if (chatTab) { chatTab.style.display = 'flex'; chatTab.classList.add('active'); }
  
  fetch(`${API_URL}/api/chat/around?aroundId=${messageId}&limit=25`)
    .then(r => r.json())
    .then(data => {
      const container = document.getElementById('chatMessages');
      if (!container) return;
      container.innerHTML = (data.messages || []).map(msg => renderChatMessage(msg)).join('');
      
      // Initialize any polls in the rendered messages
      (data.messages || []).forEach(msg => {
        if (msg.message_type === 'poll') {
          fetch(`${API_URL}/api/poll/results?messageId=${msg.id}&wallet=${currentUser}`)
            .then(r => r.json())
            .then(pollData => renderPoll(msg.id, pollData, pollData?.hasVoted || false))
            .catch(err => console.error('[Poll] Init failed:', err));
        }
      });
      
      const targetEl = container.querySelector(`[data-msg-id="${messageId}"]`);
      if (targetEl) {
        targetEl.classList.add('chat-message-target');
        targetEl.id = `msg-${messageId}`;
        setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      }
      if (data.pinned?.length > 0) renderPinnedBanner(data.pinned);
    })
    .catch(err => {
      console.error('[ScrollToMessage] Failed:', err);
      loadChatMessages();
    });
}

// Global slash-key shortcut to focus search
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    e.preventDefault();
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
      document.querySelector('[data-tab="search"]')?.classList.add('active');
      document.querySelectorAll('.panel-content').forEach(c => { c.style.display = 'none'; c.classList.remove('active'); });
      const searchTab = document.getElementById('searchTab');
      if (searchTab) { searchTab.style.display = 'flex'; searchTab.classList.add('active'); }
      searchInput.focus();
    }
  }
});

// =========================
// ADMIN DASHBOARD
// =========================

let isAdmin = false;

function checkAdminStatus() {
  console.log('[Admin] Checking admin status for:', currentUser);
  fetch(`${API_URL}/api/user?wallet=${currentUser}`)
    .then(r => r.json())
    .then(data => {
      console.log('[Admin] API response:', data.isAdmin, data.wallet);
      if (currentUser === 'test_user' || currentUser === 'dev_test_wallet' || data.isAdmin) {
        isAdmin = true;
        const adminTab = document.getElementById('adminTabBtn');
        console.log('[Admin] Admin detected! Showing tab:', adminTab);
        if (adminTab) adminTab.style.display = 'inline-block';
      }
    })
    .catch(err => console.error('[Admin] Check failed:', err));
}

// =========================
// PROFILE
// =========================

function loadProfile() {
  if (!currentUser) {
    document.getElementById('profileWallet').textContent = 'Connect wallet first';
    return;
  }
  
  fetch(`${API_URL}/api/user?wallet=${currentUser}`)
    .then(r => r.json())
    .then(data => {
      document.getElementById('profileWallet').textContent = data.wallet.slice(0, 10) + '...' + data.wallet.slice(-4);
      document.getElementById('profileUserNumber').textContent = '#' + (data.userNumber || '-');
      document.getElementById('profileJoined').textContent = data.joinedAt ? new Date(data.joinedAt).toLocaleDateString() : '-';
      document.getElementById('profileUsernameInput').value = data.username || '';
    });
}

function saveUsername() {
  const input = document.getElementById('profileUsernameInput');
  const username = input.value.trim();
  
  fetch(`${API_URL}/api/user/username`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: currentUser, username })
  })
  .then(r => r.json())
  .then(data => {
    if (data.success) {
      showToast(username ? `Username set to @${data.username}` : 'Username cleared', 'success');
      loadUserData(); // Refresh user data everywhere
    } else {
      showToast(data.error || 'Failed to set username', 'error');
    }
  });
}

function loadAdminStats() {
  if (!isAdmin) return;
  
  fetch(`${API_URL}/api/admin/stats?adminWallet=${currentUser}`)
    .then(r => r.json())
    .then(data => {
      document.getElementById('adminUserCount').textContent = data.users || 0;
      document.getElementById('adminMsgCount').textContent = data.totalMessages || 0;
      document.getElementById('adminFishCount').textContent = data.totalFish || 0;
      document.getElementById('adminCphyLocked').textContent = formatNumber(data.totalCphyLocked || 0);
      document.getElementById('adminTips').textContent = formatNumber(data.totalTips || 0);
      document.getElementById('adminBanned').textContent = data.bannedUsers || 0;
    })
    .catch(err => {
      console.error('Failed to load admin stats:', err);
    });
}

function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
}

function initAdminActions() {
  document.getElementById('adminBanBtn')?.addEventListener('click', () => {
    const target = document.getElementById('adminTargetWallet').value.trim();
    const reason = document.getElementById('adminBanReason').value.trim();
    if (!target) return;
    
    fetch(`${API_URL}/api/admin/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminWallet: currentUser, targetWallet: target, reason })
    })
    .then(r => r.json())
    .then(data => {
      if (data.success) {
        showToast('User banned', 'success');
        loadAdminStats();
      } else {
        showToast(data.error, 'error');
      }
    });
  });
  
  document.getElementById('adminUnbanBtn')?.addEventListener('click', () => {
    const target = document.getElementById('adminTargetWallet').value.trim();
    if (!target) return;
    
    fetch(`${API_URL}/api/admin/unban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminWallet: currentUser, targetWallet: target })
    })
    .then(r => r.json())
    .then(data => {
      if (data.success) {
        showToast('User unbanned', 'success');
        loadAdminStats();
      }
    });
  });
}

// =========================
// PANEL TABS
// =========================

function initPanelTabs() {
  const tabs = document.querySelectorAll('.chat-panel .panel-tab');
  const contents = document.querySelectorAll('.chat-panel .panel-content');
  
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab;
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      contents.forEach(c => { c.style.display = 'none'; c.classList.remove('active'); });
      const targetContent = document.getElementById(targetTab + 'Tab');
      if (targetContent) {
        targetContent.style.display = 'flex';
        targetContent.classList.add('active');
      }
      // Show/hide chat input based on tab — ONLY in Chat tab
      const chatInputWrapper = document.getElementById('chatInputWrapper');
      if (chatInputWrapper) {
        if (targetTab === 'chat') {
          chatInputWrapper.classList.remove('hidden');
        } else {
          chatInputWrapper.classList.add('hidden');
        }
      }
      if (targetTab === 'friends') loadFriendsFromServer();
      if (targetTab === 'dms') {
        loadDMConversations();
        // Hide any active chat when first entering DMs tab
        const dmChat = document.getElementById('dmChat');
        const dmContainer = document.querySelector('.dm-container');
        if (dmChat) dmChat.classList.remove('active');
        if (dmContainer) dmContainer.classList.remove('has-chat');
        currentConversationId = null;
      }
      if (targetTab === 'profile') loadProfile();
      if (targetTab === 'admin') loadAdminStats();
      if (targetTab === 'followed') renderFollowedTab();
      if (targetTab === 'polls') loadPollsTab();
      if (targetTab === 'chat') {
        // Re-initialize any polls that might be in loading state
        initPollsInContainer('chatMessages');
      }
    });
  });
}

function updateFriendList() {
  renderFriendsList();
}

// =========================
// VISUAL RENDERING (preserved from original)
// =========================

function darkenColor(hex, percent) {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.max((num >> 16) - amt, 0);
  const G = Math.max((num >> 8 & 0x00FF) - amt, 0);
  const B = Math.max((num & 0x0000FF) - amt, 0);
  return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

function lightenColor(hex, percent) {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = Math.min((num >> 16) + amt, 255);
  const G = Math.min((num >> 8 & 0x00FF) + amt, 255);
  const B = Math.min((num & 0x0000FF) + amt, 255);
  return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

function drawHealthyFish(ctx, size, color, direction) {
  ctx.scale(direction, 1);
  
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ctx.beginPath();
  ctx.ellipse(5, 5, size * 0.9, size * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-size * 0.8, 0);
  ctx.lineTo(-size * 1.5, -size * 0.4);
  ctx.lineTo(-size * 1.3, 0);
  ctx.lineTo(-size * 1.5, size * 0.4);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.45);
  ctx.lineTo(-size * 0.2, -size * 0.8);
  ctx.lineTo(size * 0.3, -size * 0.5);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.lineTo(-size * 0.2, size * 0.8);
  ctx.lineTo(size * 0.3, size * 0.5);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.ellipse(0, 0, size, size * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.2, -size * 0.15, size * 0.6, size * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size * 0.2, size * 0.1);
  ctx.lineTo(size * 0.6, size * 0.4);
  ctx.lineTo(size * 0.3, size * 0.3);
  ctx.closePath();
  ctx.fill();
  
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.arc(size * 0.5, -size * 0.15, size * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'black';
  ctx.beginPath();
  ctx.arc(size * 0.55, -size * 0.15, size * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.arc(size * 0.58, -size * 0.18, size * 0.03, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(size * 0.7, size * 0.05, size * 0.1, 0, Math.PI * 0.5);
  ctx.stroke();
}

function drawSluggishFish(ctx, size, color, direction) {
  ctx.globalAlpha = 0.9;
  ctx.scale(direction, 1);
  
  const dullColor = darkenColor(color, 40);
  ctx.fillStyle = dullColor;
  
  ctx.beginPath();
  ctx.moveTo(-size * 0.8, 0);
  ctx.lineTo(-size * 1.5, -size * 0.3);
  ctx.lineTo(-size * 1.3, 0);
  ctx.lineTo(-size * 1.5, size * 0.3);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.45);
  ctx.lineTo(-size * 0.1, -size * 0.6);
  ctx.lineTo(size * 0.2, -size * 0.5);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.lineTo(-size * 0.1, size * 0.6);
  ctx.lineTo(size * 0.2, size * 0.5);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.ellipse(0, 0, size, size * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.2, -size * 0.15, size * 0.6, size * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = dullColor;
  ctx.beginPath();
  ctx.moveTo(size * 0.2, size * 0.1);
  ctx.lineTo(size * 0.4, size * 0.3);
  ctx.lineTo(size * 0.3, size * 0.2);
  ctx.closePath();
  ctx.fill();
  
  ctx.fillStyle = '#FFF8DC';
  ctx.beginPath();
  ctx.arc(size * 0.5, -size * 0.15, size * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8B7355';
  ctx.beginPath();
  ctx.arc(size * 0.55, -size * 0.15, size * 0.08, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(size * 0.7, size * 0.08, size * 0.1, 0.5, Math.PI);
  ctx.stroke();
  
  ctx.globalAlpha = 1.0;
}

function drawPaleFish(ctx, size, color, direction) {
  ctx.globalAlpha = 0.5;
  ctx.scale(direction, 1);
  
  const paleColor = lightenColor(color, 60);
  ctx.fillStyle = paleColor;
  
  ctx.beginPath();
  ctx.moveTo(-size * 0.8, 0);
  ctx.lineTo(-size * 1.2, -size * 0.3);
  ctx.lineTo(-size * 1.1, 0);
  ctx.lineTo(-size * 1.2, size * 0.3);
  ctx.closePath();
  ctx.fill();
  
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.85, size * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(size * 0.45, -size * 0.15, size * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(139,69,19,0.5)';
  ctx.beginPath();
  ctx.arc(size * 0.5, -size * 0.15, size * 0.05, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.globalAlpha = 1.0;
}

function drawGhostFish(ctx, size, direction) {
  ctx.globalAlpha = 0.4;
  ctx.scale(direction, 1);
  
  ctx.shadowColor = 'rgba(255,255,255,0.8)';
  ctx.shadowBlur = 20;
  
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.moveTo(-size * 0.7, 0);
  ctx.quadraticCurveTo(-size * 1.2, -size * 0.3, -size * 1.0, 0);
  ctx.quadraticCurveTo(-size * 1.2, size * 0.3, -size * 0.7, 0);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.8, size * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(size * 0.4, -size * 0.15, size * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.6, -size * 0.15, size * 0.12, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.1, size * 0.06, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath();
  ctx.moveTo(-size * 0.3, size * 0.5);
  ctx.lineTo(-size * 0.5, size * 0.8);
  ctx.lineTo(-size * 0.1, size * 0.7);
  ctx.lineTo(size * 0.1, size * 0.9);
  ctx.lineTo(size * 0.3, size * 0.6);
  ctx.closePath();
  ctx.fill();
  
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1.0;
}

function drawFish(ctx, fish, x, y, size) {
  const state = fish.state || 'healthy';
  const baseColor = fish.color || '#FFD700';
  const direction = fish.direction || 1;
  
  ctx.save();
  ctx.translate(x, y);
  
  switch(state) {
    case 'healthy': drawHealthyFish(ctx, size, baseColor, direction); break;
    case 'sluggish': drawSluggishFish(ctx, size, baseColor, direction); break;
    case 'pale': drawPaleFish(ctx, size, baseColor, direction); break;
    case 'ghost': drawGhostFish(ctx, size, direction); break;
  }
  
  ctx.restore();
}

function drawSand(ctx, width, height) {
  const sandHeight = 40;
  const sandY = height - sandHeight;
  
  const gradient = ctx.createLinearGradient(0, sandY, 0, height);
  gradient.addColorStop(0, '#D2B48C');
  gradient.addColorStop(0.5, '#C19A6B');
  gradient.addColorStop(1, '#8B7355');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, sandY, width, sandHeight);
  
  // Static sand sparkles - fixed positions
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  for (let i = 0; i < 50; i++) {
    const x = (i * 73) % width;
    const y = sandY + ((i * 17) % sandHeight);
    ctx.beginPath();
    ctx.arc(x, y, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawReefs(ctx, width, height) {
  const sandHeight = 40;
  const baseY = height - sandHeight;
  
  const reefCount = Math.floor(width / 140);
  for (let i = 0; i < reefCount; i++) {
    const x = (i * 140) + 70 + Math.sin(i * 2.5) * 30;
    const scale = Math.sqrt(width / 800);
    const reefHeight = 40 + Math.sin(i * 1.7) * 20;
    
    ctx.fillStyle = 'rgba(0,50,30,0.4)';
    ctx.beginPath();
    ctx.moveTo(x - 30 * scale, baseY);
    ctx.lineTo(x - 20 * scale, baseY - reefHeight * scale);
    ctx.lineTo(x - 10 * scale, baseY - reefHeight * 0.7 * scale);
    ctx.lineTo(x, baseY - reefHeight * scale);
    ctx.lineTo(x + 10 * scale, baseY - reefHeight * 0.8 * scale);
    ctx.lineTo(x + 20 * scale, baseY - reefHeight * 0.6 * scale);
    ctx.lineTo(x + 30 * scale, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBubbles(ctx) {
  bubbles.forEach(bubble => {
    bubble.y -= bubble.speed;
    bubble.x += Math.sin(bubble.y * 0.02 + bubble.wobble) * 0.5;
    
    if (bubble.y < -10) {
      bubble.y = canvas.height + 10;
      bubble.x = Math.random() * canvas.width;
    }
    
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(bubble.x, bubble.y, bubble.size, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(bubble.x - bubble.size * 0.3, bubble.y - bubble.size * 0.3, bubble.size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawDirtinessOverlay(ctx, w, h) {
  const cleanliness = tankState.cleanliness || 100;
  const dirtiness = 100 - cleanliness; // 0 = fully clean, 100 = fully dirty
  if (dirtiness <= 0) return;

  if (dirtiness <= 20) {
    // Slight green tint
    ctx.fillStyle = 'rgba(34, 139, 34, 0.05)';
    ctx.fillRect(0, 0, w, h);
  } else if (dirtiness <= 40) {
    // Green/brown overlay, visible algae patches
    ctx.fillStyle = 'rgba(34, 139, 34, 0.15)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(34, 139, 34, 0.3)';
    for (let i = 0; i < 5; i++) {
      const x = (i * 137 + 50) % w;
      const y = (i * 93 + 30) % h;
      const size = 15 + (i * 3);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (dirtiness <= 60) {
    // Heavy murk, algae blooms
    ctx.fillStyle = 'rgba(34, 139, 34, 0.25)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(101, 67, 33, 0.2)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(34, 139, 34, 0.4)';
    for (let i = 0; i < 8; i++) {
      const x = (i * 137 + 50) % w;
      const y = (i * 93 + 30) % h;
      const size = 25 + (i * 5);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (dirtiness <= 80) {
    // Very dark, heavy algae
    ctx.fillStyle = 'rgba(34, 139, 34, 0.35)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(101, 67, 33, 0.3)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(34, 139, 34, 0.5)';
    for (let i = 0; i < 12; i++) {
      const x = (i * 137 + 50) % w;
      const y = (i * 93 + 30) % h;
      const size = 35 + (i * 4);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, 0, w, h);
  } else {
    // Extremely dirty - barely visible
    ctx.fillStyle = 'rgba(34, 139, 34, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(101, 67, 33, 0.4)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(34, 139, 34, 0.6)';
    for (let i = 0; i < 15; i++) {
      const x = (i * 137 + 50) % w;
      const y = (i * 93 + 30) % h;
      const size = 45 + (i * 5);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(0, 0, w, h);
  }
}

function animate() {
  const w = canvas.width;
  const h = canvas.height;
  
  ctx.clearRect(0, 0, w, h);
  
  const bg = window.BACKGROUNDS[window.currentBgIndex];
  if (bg && bg.draw) bg.draw(ctx, w, h);
  
  drawSand(ctx, w, h);
  drawReefs(ctx, w, h);
  drawBubbles(ctx);
  
  const now = Date.now() / 1000;
  tankState.items?.forEach(item => {
    if (item.type === 'fish' || ['minnow','guppy','clownfish','barb','goldfish','tang'].includes(item.type)) {
      // Safety: reinitialize position if lost
      if (item.x === undefined || item.x === null || isNaN(item.x)) {
        item.x = Math.random() * (w / tankScale - 100) + 50;
      }
      if (item.y === undefined || item.y === null || isNaN(item.y)) {
        item.y = Math.random() * (h / tankScale - 100) + 50;
      }
      if (item.direction === undefined || item.direction === null) item.direction = 1;
      if (item.currentSpeed === undefined || isNaN(item.currentSpeed)) item.currentSpeed = item.speed || 1;
      if (item.wagPhase === undefined) item.wagPhase = Math.random() * Math.PI * 2;
      if (item.time === undefined) item.time = 0;
      
      item.time = (item.time || 0) + 0.016;
      
      if (item.state === 'ghost') {
        const logicalW = w / tankScale;
        const logicalH = h / tankScale;
        const padding = (item.size || 30) + 10;
        
        item.y += Math.sin(item.time * 1.5 + item.wagPhase) * 0.3;
        
        const maxY = logicalH - 40 - padding;
        const minY = padding;
        item.y = Math.max(minY, Math.min(maxY, item.y));
      } else {
        const stateSpeedMultiplier = (() => {
          switch(item.state) {
            case 'healthy': return 1.0;
            case 'sluggish': return 0.7;
            case 'pale': return 0.35;
            default: return 1.0;
          }
        })();
        
        item.targetSpeed = (item.speed || 1) * stateSpeedMultiplier;
        item.currentSpeed += (item.targetSpeed - item.currentSpeed) * 0.15;
        
        const turnChance = item.state === 'healthy' ? 0.005 : 
                          item.state === 'sluggish' ? 0.003 : 0.001;
        if (Math.random() < turnChance) {
          item.direction *= -1;
        }
        
        item.x += item.currentSpeed * item.direction;
        item.y += Math.sin(item.time * 2 + item.wagPhase) * 0.5 * stateSpeedMultiplier;
        
        const logicalW = w / tankScale;
        const logicalH = h / tankScale;
        const padding = (item.size || 30) + 10;
        const maxX = logicalW - padding;
        const minX = padding;
        const maxY = logicalH - 40 - padding;
        const minY = padding;
        
        item.x = Math.max(minX, Math.min(maxX, item.x));
        item.y = Math.max(minY, Math.min(maxY, item.y));
      }
      
      const scaledSize = (item.size || 30) * tankScale;
      const drawX = item.x * tankScale;
      const drawY = item.y * tankScale;
      drawFish(ctx, item, drawX, drawY, scaledSize);
    }
  });
  
  if (activeEvents.find(e => e.type === 'rainbow')) {
    ctx.fillStyle = 'rgba(255,0,0,0.1)';
    ctx.fillRect(0, 0, w, h/6);
    ctx.fillStyle = 'rgba(255,165,0,0.1)';
    ctx.fillRect(0, h/6, w, h/6);
    ctx.fillStyle = 'rgba(255,255,0,0.1)';
    ctx.fillRect(0, h/3, w, h/6);
    ctx.fillStyle = 'rgba(0,255,0,0.1)';
    ctx.fillRect(0, h/2, w, h/6);
    ctx.fillStyle = 'rgba(0,0,255,0.1)';
    ctx.fillRect(0, h*2/3, w, h/6);
    ctx.fillStyle = 'rgba(238,130,238,0.1)';
    ctx.fillRect(0, h*5/6, w, h/6);
  }
  
  // Draw dirtiness overlay on top of everything
  drawDirtinessOverlay(ctx, w, h);
  
  animationId = requestAnimationFrame(animate);
  window.animationId = animationId;
}

function setSeasonalBackground() {
  const month = new Date().getMonth();
  const seasonalMap = [5, 0, 6, 0, 3, 3, 3, 0, 0, 4, 1, 7];
  window.currentBgIndex = seasonalMap[month] || 0;
}

// Fake txHash generator for dev mode
function getFakeTxHash() {
  return '0x' + Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('');
}

// =========================
// EVENT LISTENERS
// =========================

// Scrubbing for cleaning
const tankCanvas = document.getElementById('tankCanvas');
console.log('Tank canvas found:', !!tankCanvas);

// Accumulate scrub time locally, send to server on mouseup
let _scrubAccumulator = 0;

tankCanvas?.addEventListener('mousedown', (e) => { 
  console.log('MOUSEDOWN - starting scrub');
  isScrubbing = true; 
  lastScrubTime = Date.now(); 
  _scrubAccumulator = 0;
});

window.addEventListener('mouseup', () => { 
  if (!isScrubbing) return;
  console.log('MOUSEUP - stopping scrub');
  isScrubbing = false;
  
  // Send accumulated scrub time to server
  if (_scrubAccumulator > 0) {
    const scrubTime = _scrubAccumulator;
    _scrubAccumulator = 0;
    console.log('[Scrub] Sending accumulated scrub time:', scrubTime.toFixed(2), 'seconds');
    
    fetch(`${API_URL}/api/clean`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        buyer: currentUser || 'anonymous',
        duration: scrubTime
      })
    }).then(res => res.json()).then(data => {
      console.log('[Scrub] Server response:', data);
      if (data.success) {
        console.log('[Scrub] Cleaned', data.cleanedAmount?.toFixed(2), '% after', data.scrubDuration?.toFixed(1), 's');
      } else {
        console.error('[Scrub] Server error:', data.error);
      }
      if (data.newBadges && data.newBadges.length > 0) {
        showBadgeToast(data.newBadges);
      }
      // Always reload user data to show updated stats/badges
      setTimeout(() => loadUserData(), 500);
      // Refresh tank state
      loadTank();
    }).catch(err => console.error('[Scrub] Clean error:', err));
  }
});

tankCanvas?.addEventListener('mousemove', () => {
  if (isScrubbing) {
    const now = Date.now();
    const delta = (now - lastScrubTime) / 1000;
    lastScrubTime = now;
    const cleanAmount = delta * (100 / 3600); // 100% per hour of scrubbing
    
    if (cleanAmount > 0) {
      // Update locally immediately for real-time feel
      tankState.cleanliness = Math.min(100, (tankState.cleanliness || 0) + cleanAmount);
      updateStatusBar();
      
      // Accumulate for server sync
      _scrubAccumulator += delta;
      
      // Track cleaning time for Algae Assassin badge (frontend only, server has its own tracking)
      if (tankState.cleanliness < 100) {
        totalScrubSeconds += delta;
      }
    }
  }
});

document.getElementById('addFriendBtn')?.addEventListener('click', addFriend);

// Export for dev mode and other modules
window.loadTank = loadTank;
window.updateStatusBar = updateStatusBar;
window.loadChatMessages = loadChatMessages;
window.loadLeaderboard = loadLeaderboard;
window.renderFriendsList = renderFriendsList;
window.buyItem = buyItem;
window.currentBgIndex = currentBgIndex;
window.BACKGROUNDS = BACKGROUNDS;
window.animate = animate;
window.animationId = animationId;

// =========================
// COLLECTIBLES & BADGES
// =========================

let currentUsername = null; // Current user's username

async function loadUserData() {
  if (!currentUser || currentUser === 'anonymous') {
    console.log('[loadUserData] skipped: no currentUser');
    return;
  }
  try {
    console.log('[loadUserData] loading for', currentUser.slice(0, 8));
    const ts = Date.now();
    const res = await fetch(`${API_URL}/api/user?wallet=${currentUser}&_t=${ts}`);
    const data = await res.json();
    userCollectibles = data.collectibles || [];
    userStats = data.stats || {};
    currentUsername = data.username || null;
    console.log('[loadUserData] collectibles:', userCollectibles.length, 'stats keys:', Object.keys(userStats), 'username:', currentUsername);
    renderCollectibles();
    
    // Update chat credits display
    const creditsLine = document.getElementById('chatCreditsLine');
    if (creditsLine) {
      const credits = data.chatCredits || 0;
      creditsLine.textContent = `Chat Credits: ${credits}`;
    }
  } catch (err) {
    console.error('Failed to load user data:', err);
  }
}

function clearBadgeState() {
  userCollectibles = [];
  userStats = {};
  renderCollectibles();
  console.log('[clearBadgeState] client-side badge state cleared');
}

window.clearBadgeState = clearBadgeState;

function renderCollectibles() {
  const grid = document.getElementById('collectiblesGrid');
  if (!grid) return;

  if (!currentUser || currentUser === 'anonymous') {
    grid.innerHTML = '<p class="empty-state">Connect wallet to see your badges</p>';
    return;
  }

  // userCollectibles is array of strings from server
  const earnedIds = new Set(userCollectibles.map(b => typeof b === 'string' ? b : b.id));
  const visibleBadges = [];

  // Group catalog badges by track for tier lookups
  const trackGroups = {};
  if (window.BADGE_CATALOG) {
    for (const [id, badge] of Object.entries(window.BADGE_CATALOG)) {
      if (badge.track) {
        if (!trackGroups[badge.track]) trackGroups[badge.track] = [];
        trackGroups[badge.track].push({ id, badge });
      }
    }
    // Sort each track by tier ascending
    for (const track in trackGroups) {
      trackGroups[track].sort((a, b) => (a.badge.tier || 0) - (b.badge.tier || 0));
    }
  }

  // Check catalog badges
  if (window.BADGE_CATALOG) {
    for (const [id, badge] of Object.entries(window.BADGE_CATALOG)) {
      const isEarned = earnedIds.has(id);
      const statValue = userStats[badge.track] || 0;

      // MILESTONE badges (1/1): ONLY show if earned. Completely secret until then.
      if (badge.type === 'milestone') {
        if (isEarned) {
          visibleBadges.push({ id, badge, isEarned: true, progress: null, isEvent: false });
        }
        continue;
      }

      // TIERED badges
      if (badge.type === 'tier') {
        const tier = badge.tier || 1;
        const threshold = badge.threshold || 0;

        // Tier 1: show if any progress on this track (statValue > 0)
        if (tier === 1) {
          if (statValue > 0) {
            const progress = isEarned ? null : window.getBadgeProgress(id, userStats);
            visibleBadges.push({ id, badge, isEarned, progress, isEvent: false });
          }
          continue;
        }

        // Tier N (N>1): show ONLY if previous tier is earned AND progress started
        const trackBadges = trackGroups[badge.track] || [];
        const prevTierEntry = trackBadges.find(t => (t.badge.tier || 0) === tier - 1);

        if (prevTierEntry && earnedIds.has(prevTierEntry.id)) {
          const prevThreshold = prevTierEntry.badge.threshold || 0;
          // Progress "started" means statValue exceeds previous tier's threshold
          if (statValue > prevThreshold) {
            const progress = isEarned ? null : window.getBadgeProgress(id, userStats);
            visibleBadges.push({ id, badge, isEarned, progress, isEvent: false });
          }
        }
      }
    }
  }

  // Add event collectibles from user data (not in catalog)
  for (const collectible of userCollectibles) {
    const cid = typeof collectible === 'string' ? collectible : collectible.id;
    if (!window.BADGE_CATALOG || !window.BADGE_CATALOG[cid]) {
      const name = typeof collectible === 'string' ? 'Event Badge' : (collectible.name || 'Event Badge');
      const desc = typeof collectible === 'string' ? '' : (collectible.description || '');
      visibleBadges.push({
        id: cid,
        badge: {
          name: name,
          description: desc,
          svg: '<svg viewBox="0 0 40 40"><text x="20" y="26" font-size="20" text-anchor="middle">🎉</text></svg>',
          tier: 0
        },
        isEarned: true,
        progress: null,
        isEvent: true
      });
    }
  }

  if (visibleBadges.length === 0) {
    grid.innerHTML = '<p class="empty-state">No badges yet. Start playing!</p>';
    return;
  }

  // Sort: earned first, then by tier
  visibleBadges.sort((a, b) => {
    if (a.isEarned && !b.isEarned) return -1;
    if (!a.isEarned && b.isEarned) return 1;
    return (a.badge.tier || 0) - (b.badge.tier || 0);
  });

  const html = visibleBadges.map(({ badge, isEarned, progress, isEvent }) => {
    const tierClass = isEarned
      ? (badge.tier === 3 ? 'gold' : badge.tier === 2 ? 'silver' : badge.tier === 1 ? 'bronze' : 'earned')
      : 'locked';
    const earnedClass = isEarned ? 'earned' : 'in-progress';

    let progressHtml = '';
    if (!isEarned && progress) {
      progressHtml = `
        <div class="badge-progress-bar">
          <div class="badge-progress-fill" style="width: ${Math.min(100, progress.percent)}%"></div>
        </div>
        <div class="badge-progress-text">${Math.round(progress.current)}/${Math.round(progress.needed)}</div>
      `;
    }

    return `
      <div class="collectible-badge ${tierClass} ${earnedClass}" title="${badge.description}">
        <div class="badge-icon">${badge.svg}</div>
        <div class="badge-name">${badge.name}</div>
        ${progressHtml}
      </div>
    `;
  }).join('');

  grid.innerHTML = html;
}

function showBadgeToast(badges) {
  badges.forEach((badge, i) => {
    const catalogBadge = window.BADGE_CATALOG[badge.id];
    const svg = catalogBadge ? catalogBadge.svg : '';
    
    setTimeout(() => {
      const toast = document.createElement('div');
      toast.className = 'badge-toast';
      toast.innerHTML = `
        <div class="badge-toast-icon">${svg}</div>
        <div class="badge-toast-text">
          <div class="badge-toast-title">Badge Unlocked!</div>
          <div class="badge-toast-name">${badge.name}</div>
          <div class="badge-toast-desc">${badge.description}</div>
        </div>
      `;
      document.body.appendChild(toast);

      requestAnimationFrame(() => {
        toast.classList.add('show');
      });

      setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
      }, 4000);
    }, i * 600);
  });
}

// Load user data when tank loads
window.loadUserData = loadUserData;

// Event listener for dev mode updates
window.addEventListener('devModeUpdate', () => {
  loadTank();
  loadChatMessages();
  loadLeaderboard();
  loadUserData(); // Load collectibles + stats
});

// Keyboard shortcuts for AI Agent mode
window.addEventListener('keydown', (e) => {
  // Ctrl+Shift+A: Toggle Argyle Mode (open dev panel)
  if (e.ctrlKey && e.shiftKey && e.key === 'A') {
    e.preventDefault();
    if (window.devTogglePanel) window.devTogglePanel();
    console.log('🧦 Argyle Mode: Dev panel toggled');
  }
  // Ctrl+Shift+T: Run full test suite
  if (e.ctrlKey && e.shiftKey && e.key === 'T') {
    e.preventDefault();
    console.log('🧦 Argyle Mode: Running test suite...');
    if (window.devResetAll) window.devResetAll();
    setTimeout(() => {
      if (window.devSpawnFish) window.devSpawnFish();
      setTimeout(() => {
        if (window.devUpgradeTank) window.devUpgradeTank();
        setTimeout(() => {
          if (window.devHealAll) window.devHealAll();
          console.log('🧦 Argyle Mode: Test suite complete');
        }, 500);
      }, 500);
    }, 500);
  }
  // Ctrl+Shift+R: Reset tank state
  if (e.ctrlKey && e.shiftKey && e.key === 'R') {
    e.preventDefault();
    if (window.devResetAll) window.devResetAll();
    console.log('🧦 Argyle Mode: Tank reset');
  }
});

// Start
init();

// Refresh intervals (chat removed — uses WebSocket push)
setInterval(loadMarket, 30000);
setInterval(loadTVL, 30000);
setInterval(checkEvents, 60000);
setInterval(loadLeaderboard, 60000);
setInterval(loadTank, 10000);
setInterval(loadUpgradeFund, 30000);

// ═══════════════════════════════════════════════════════
// DASHBOARD VIEW CYCLER
// ═══════════════════════════════════════════════════════

const VIEW_NAMES = ['default', 'view-1', 'view-2', 'view-5', 'view-7'];
const VIEW_LABELS = {
  'default': 'Default',
  'view-1': 'Chat | Tank',
  'view-2': 'Tank | Chat',
  'view-5': 'Chat Only',
  'view-7': 'Tank Screen'
};
const DASHBOARD_VIEW_KEY = 'cphy-dashboard-view';

function getSavedView() {
  try {
    return localStorage.getItem(DASHBOARD_VIEW_KEY) || 'default';
  } catch (e) {
    return 'default';
  }
}

function saveView(viewName) {
  try {
    localStorage.setItem(DASHBOARD_VIEW_KEY, viewName);
  } catch (e) {}
}

function applyView(viewName) {
  const grid = document.querySelector('.main-grid');
  if (!grid) return;
  
  // Remove all view classes
  VIEW_NAMES.forEach(v => grid.classList.remove(v));
  
  // Add the current view class (if not default)
  if (viewName !== 'default') {
    grid.classList.add(viewName);
  }
  
  // Update button label
  const btn = document.getElementById('viewCycleBtn');
  if (btn) {
    btn.textContent = 'View: ' + (VIEW_LABELS[viewName] || 'Default');
  }
  
  // Canvas stays at fixed 800x400; no dynamic resize needed
}

function cycleView() {
  const current = getSavedView();
  const currentIndex = VIEW_NAMES.indexOf(current);
  const nextIndex = (currentIndex + 1) % VIEW_NAMES.length;
  const nextView = VIEW_NAMES[nextIndex];
  
  applyView(nextView);
  saveView(nextView);
}

function initDashboardViews() {
  // Force default view, ignore any saved preference
  applyView('default');

  // Hook up the view cycle button
  const btn = document.getElementById('viewCycleBtn');
  if (btn) {
    btn.addEventListener('click', cycleView);
  }
}

function shareTank() {
  const canvas = document.getElementById('tankCanvas');
  if (!canvas) {
    showToast('Tank not ready', 'error');
    return;
  }
  
  try {
    // Capture the canvas as a PNG
    const dataUrl = canvas.toDataURL('image/png');
    
    // Download the image
    const link = document.createElement('a');
    link.download = 'cphy-tank.png';
    link.href = dataUrl;
    link.click();
    
    // Copy share text to clipboard
    const shareText = 'Check out my CPHY Fish Tank! 🐠 https://cyphertempre.ai';
    navigator.clipboard.writeText(shareText).then(() => {
      showToast('Screenshot saved + link copied! Paste anywhere', 'success');
    }).catch(() => {
      showToast('Screenshot saved! Copy link: https://cyphertempre.ai', 'success');
    });
  } catch (err) {
    console.error('[Share] Failed:', err);
    showToast('Failed to capture tank', 'error');
  }
}

function openPollModal() {
  const modal = document.getElementById('pollModal');
  if (modal) {
    modal.style.display = 'flex';
    document.getElementById('pollQuestion')?.focus();
  }
}

function closePollModal() {
  const modal = document.getElementById('pollModal');
  if (modal) {
    modal.style.display = 'none';
    // Clear inputs
    ['pollQuestion', 'pollOpt1', 'pollOpt2', 'pollOpt3', 'pollOpt4', 'pollOpt5'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  }
}

async function submitPoll() {
  const question = document.getElementById('pollQuestion')?.value.trim();
  const opt1 = document.getElementById('pollOpt1')?.value.trim();
  const opt2 = document.getElementById('pollOpt2')?.value.trim();
  const opt3 = document.getElementById('pollOpt3')?.value.trim();
  const opt4 = document.getElementById('pollOpt4')?.value.trim();
  const opt5 = document.getElementById('pollOpt5')?.value.trim();
  const expiry = document.getElementById('pollExpiry')?.value;
  
  if (!question || !opt1 || !opt2) {
    showToast('Question and at least 2 answers required', 'warning');
    return;
  }
  
  const options = [opt1, opt2];
  if (opt3) options.push(opt3);
  if (opt4) options.push(opt4);
  if (opt5) options.push(opt5);
  
  // Calculate expiry date
  const expiryMap = { '1h': 1, '6h': 6, '24h': 24, '3d': 72, '7d': 168, '30d': 720 };
  const hours = expiryMap[expiry] || 24;
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  
  try {
    const res = await fetch(`${API_URL}/api/poll/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: currentUser, question, options, expiresAt })
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'error');
      return;
    }
    showToast('Poll created!', 'success');
    closePollModal();
    // Update credits display
    if (data.creditsRemaining !== undefined) {
      const creditsLine = document.getElementById('chatCreditsLine');
      if (creditsLine) creditsLine.textContent = `Chat Credits: ${data.creditsRemaining}`;
    }
  } catch (err) {
    console.error('[Poll] Create failed:', err);
    showToast('Failed to create poll', 'error');
  }
}

// Poll modal event listeners
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('cancelPollBtn')?.addEventListener('click', closePollModal);
  document.getElementById('createPollBtn')?.addEventListener('click', submitPoll);
  
  // Close modal on background click
  document.getElementById('pollModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'pollModal') closePollModal();
  });
});

// Call on init
document.addEventListener('DOMContentLoaded', initDashboardViews);

// Text transform helpers
function applyTextTransform(text, transform) {
  if (!transform || !text) return text;
  switch (transform) {
    case 'uppercase':
      return text.toUpperCase();
    case 'alternating':
      return text.split('').map((c, i) => i % 2 === 0 ? c.toLowerCase() : c.toUpperCase()).join('');
    case 'leet':
      const leetMap = { 'a': '4', 'e': '3', 'i': '1', 'o': '0', 's': '5', 't': '7', 'l': '1', 'g': '9' };
      return text.toLowerCase().split('').map(c => leetMap[c] || c).join('');
    default:
      return text;
  }
}
// ═══════════════════════════════════════════════════════

function openStyleModal(prefillMessage = '') {
  console.log('[DEBUG] openStyleModal called');
  const modal = document.getElementById('styleModal');
  console.log('[DEBUG] styleModal element:', modal);
  if (modal) {
    document.getElementById('styleMessage').value = prefillMessage;
    modal.style.display = 'flex';
    console.log('[DEBUG] styleModal display set to flex');
    document.getElementById('styleMessage')?.focus();
  } else {
    console.log('[DEBUG] styleModal NOT FOUND');
  }
}

function closeStyleModal() {
  const modal = document.getElementById('styleModal');
  if (modal) {
    modal.style.display = 'none';
    document.getElementById('styleMessage').value = '';
    document.getElementById('styleFont').value = '';
    document.getElementById('styleColor').value = '';
    document.getElementById('styleEffect').value = '';
    document.getElementById('styleTransform').value = '';
    document.getElementById('styleSpacing').value = '';
    // Reset preview
    const preview = document.getElementById('stylePreview');
    if (preview) {
      preview.textContent = 'Your styled message will appear here';
      preview.style = '';
      preview.className = '';
    }
  }
}

async function submitStyleMessage() {
  let message = document.getElementById('styleMessage')?.value.trim();
  const font = document.getElementById('styleFont')?.value;
  const color = document.getElementById('styleColor')?.value;
  const effect = document.getElementById('styleEffect')?.value;
  const transform = document.getElementById('styleTransform')?.value;
  const spacing = document.getElementById('styleSpacing')?.value;
  
  if (!message) {
    showToast('Message required', 'warning');
    return;
  }
  
  // Apply text transform before sending
  message = applyTextTransform(message, transform);
  
  try {
    const res = await fetch(`${API_URL}/api/chat/style`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        wallet: currentUser,
        message,
        style: { font, color, effect, transform, spacing }
      })
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'error');
      return;
    }
    showToast('Styled message sent!', 'success');
    closeStyleModal();
    if (data.creditsRemaining !== undefined) {
      const creditsLine = document.getElementById('chatCreditsLine');
      if (creditsLine) creditsLine.textContent = `Chat Credits: ${data.creditsRemaining}`;
    }
  } catch (err) {
    console.error('[Style] Send failed:', err);
    showToast('Failed to send styled message', 'error');
  }
}

function openImageModal() {
  const modal = document.getElementById('imageModal');
  if (modal) {
    modal.style.display = 'flex';
    document.getElementById('imageUrl')?.focus();
  }
}

function closeImageModal() {
  const modal = document.getElementById('imageModal');
  if (modal) {
    modal.style.display = 'none';
    document.getElementById('imageFile').value = '';
    document.getElementById('imageUrl').value = '';
    document.getElementById('imageCaption').value = '';
    document.getElementById('imagePreview').style.display = 'none';
  }
}

function openGifModal() {
  const modal = document.getElementById('gifModal');
  if (modal) {
    modal.style.display = 'flex';
    document.getElementById('gifUrl')?.focus();
  }
}

function closeGifModal() {
  const modal = document.getElementById('gifModal');
  if (modal) {
    modal.style.display = 'none';
    document.getElementById('gifFile').value = '';
    document.getElementById('gifUrl').value = '';
    document.getElementById('gifCaption').value = '';
    document.getElementById('gifPreview').style.display = 'none';
  }
}

async function submitImage() {
  const file = document.getElementById('imageFile')?.files[0];
  const url = document.getElementById('imageUrl')?.value.trim();
  const caption = document.getElementById('imageCaption')?.value.trim();
  
  if (!file && !url) {
    showToast('Select an image or paste a URL', 'warning');
    return;
  }
  
  const formData = new FormData();
  formData.append('wallet', currentUser);
  if (caption) formData.append('caption', caption);
  if (file) {
    formData.append('image', file);
  } else {
    formData.append('imageUrl', url);
  }
  
  try {
    const res = await fetch(`${API_URL}/api/chat/image`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'error');
      return;
    }
    showToast('Image shared!', 'success');
    closeImageModal();
    if (data.creditsRemaining !== undefined) {
      const creditsLine = document.getElementById('chatCreditsLine');
      if (creditsLine) creditsLine.textContent = `Chat Credits: ${data.creditsRemaining}`;
    }
  } catch (err) {
    console.error('[Image] Upload failed:', err);
    showToast('Failed to share image', 'error');
  }
}

async function submitGif() {
  const file = document.getElementById('gifFile')?.files[0];
  const url = document.getElementById('gifUrl')?.value.trim();
  const caption = document.getElementById('gifCaption')?.value.trim();
  
  if (!file && !url) {
    showToast('Select a GIF or paste a URL', 'warning');
    return;
  }
  
  const formData = new FormData();
  formData.append('wallet', currentUser);
  if (caption) formData.append('caption', caption);
  if (file) {
    formData.append('gif', file);
  } else {
    formData.append('gifUrl', url);
  }
  
  try {
    const res = await fetch(`${API_URL}/api/chat/gif`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.error) {
      showToast(data.error, 'error');
      return;
    }
    showToast('GIF shared!', 'success');
    closeGifModal();
    if (data.creditsRemaining !== undefined) {
      const creditsLine = document.getElementById('chatCreditsLine');
      if (creditsLine) creditsLine.textContent = `Chat Credits: ${data.creditsRemaining}`;
    }
  } catch (err) {
    console.error('[GIF] Upload failed:', err);
    showToast('Failed to share GIF', 'error');
  }
}

function openEmojiHelper() {
  const helper = document.getElementById('emojiHelper');
  if (helper) helper.style.display = 'block';
}

function closeEmojiHelper() {
  const helper = document.getElementById('emojiHelper');
  if (helper) helper.style.display = 'none';
}

function insertEmoji(emoji) {
  const input = document.getElementById('chatInput');
  if (input) {
    input.value += emoji;
    input.focus();
    closeEmojiHelper();
  }
}

// Premium message event listeners
document.addEventListener('DOMContentLoaded', () => {
  // Style modal
  document.getElementById('cancelStyleBtn')?.addEventListener('click', closeStyleModal);
  document.getElementById('submitStyleBtn')?.addEventListener('click', submitStyleMessage);
  document.getElementById('styleModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'styleModal') closeStyleModal();
  });
  
  // Style live preview
  const styleMessage = document.getElementById('styleMessage');
  const styleFont = document.getElementById('styleFont');
  const styleColor = document.getElementById('styleColor');
  const styleEffect = document.getElementById('styleEffect');
  
  function updateStylePreview() {
    const preview = document.getElementById('stylePreview');
    if (!preview) return;
    let text = styleMessage?.value || 'Your styled message will appear here';
    const font = styleFont?.value;
    const color = styleColor?.value;
    const effect = styleEffect?.value;
    const transform = styleTransform?.value;
    const spacing = styleSpacing?.value;
    
    // Apply text transform
    text = applyTextTransform(text, transform);
    
    // Build CSS classes
    let classes = ['styled-message'];
    if (font) classes.push(`font-${font}`);
    if (effect) classes.push(effect);
    if (color === 'rainbow') classes.push('rainbow');
    if (spacing) classes.push(`spacing-${spacing}`);
    
    // Build inline styles
    let styles = [];
    if (color && color !== 'rainbow') styles.push(`color: ${color}`);
    
    preview.textContent = text;
    preview.className = classes.join(' ');
    preview.style = styles.join('; ');
  }
  
  styleMessage?.addEventListener('input', updateStylePreview);
  styleFont?.addEventListener('change', updateStylePreview);
  styleColor?.addEventListener('change', updateStylePreview);
  styleEffect?.addEventListener('change', updateStylePreview);
  styleTransform?.addEventListener('change', updateStylePreview);
  styleSpacing?.addEventListener('change', updateStylePreview);
  
  // Image modal
  document.getElementById('cancelImageBtn')?.addEventListener('click', closeImageModal);
  document.getElementById('submitImageBtn')?.addEventListener('click', submitImage);
  document.getElementById('imageModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'imageModal') closeImageModal();
  });
  
  // Image drag & drop
  const imageDropZone = document.getElementById('imageDropZone');
  const imageFileInput = document.getElementById('imageFile');
  
  imageDropZone?.addEventListener('click', () => imageFileInput?.click());
  
  imageDropZone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    imageDropZone.style.borderColor = 'var(--aqua)';
    imageDropZone.style.background = 'rgba(0, 200, 216, 0.1)';
  });
  
  imageDropZone?.addEventListener('dragleave', (e) => {
    e.preventDefault();
    imageDropZone.style.borderColor = '#1e3a6a';
    imageDropZone.style.background = '#0f2040';
  });
  
  imageDropZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    imageDropZone.style.borderColor = '#1e3a6a';
    imageDropZone.style.background = '#0f2040';
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      imageFileInput.files = files;
      // Trigger preview
      const file = files[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        document.getElementById('imagePreviewImg').src = ev.target.result;
        document.getElementById('imagePreview').style.display = 'block';
      };
      reader.readAsDataURL(file);
    }
  });
  
  imageFileInput?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        document.getElementById('imagePreviewImg').src = ev.target.result;
        document.getElementById('imagePreview').style.display = 'block';
      };
      reader.readAsDataURL(file);
    }
  });
  
  // GIF modal
  document.getElementById('cancelGifBtn')?.addEventListener('click', closeGifModal);
  document.getElementById('submitGifBtn')?.addEventListener('click', submitGif);
  document.getElementById('gifModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'gifModal') closeGifModal();
  });
  document.getElementById('selectGifBtn')?.addEventListener('click', () => {
    document.getElementById('gifFile')?.click();
  });
  document.getElementById('gifFile')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        document.getElementById('gifPreviewImg').src = ev.target.result;
        document.getElementById('gifPreview').style.display = 'block';
      };
      reader.readAsDataURL(file);
    }
  });
});
