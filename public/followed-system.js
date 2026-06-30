// Followed Threads System
// Track and display bookmarked chat threads

const FOLLOWED_STORAGE_KEY = 'cphy-followed-threads';
let followedThreads = new Map(); // messageId -> { addedAt, message }

// Load from localStorage on init
function loadFollowedFromStorage() {
  try {
    const stored = localStorage.getItem(FOLLOWED_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      Object.entries(parsed).forEach(([id, data]) => {
        followedThreads.set(parseInt(id), data);
      });
    }
  } catch (err) {
    console.error('[Followed] Failed to load from storage:', err);
  }
}

// Save to localStorage
function saveFollowedToStorage() {
  try {
    const obj = {};
    followedThreads.forEach((data, id) => {
      obj[id] = data;
    });
    localStorage.setItem(FOLLOWED_STORAGE_KEY, JSON.stringify(obj));
  } catch (err) {
    console.error('[Followed] Failed to save to storage:', err);
  }
}

function isFollowed(messageId) {
  return followedThreads.has(messageId);
}

function toggleFollow(messageId) {
  if (isFollowed(messageId)) {
    // Show confirmation
    if (!confirm('Remove this thread from Followed?')) return;
    removeFollowedThread(messageId);
  } else {
    addFollowedThread(messageId);
  }
}

function addFollowedThread(messageId) {
  // Find the full message data from the current chat messages
  fetch(`${API_URL}/api/chat`)
    .then(r => r.json())
    .then(data => {
      const allMessages = data.messages || [];
      const msg = allMessages.find(m => m.id === messageId);
      if (!msg) return;
      
      // Recursively collect ALL replies in the thread (levels 1 and 2)
      const threadReplies = collectThreadReplies(allMessages, messageId);
      
      followedThreads.set(messageId, {
        addedAt: Date.now(),
        message: msg,
        replies: threadReplies
      });
      
      saveFollowedToStorage();
      renderFollowedTab();
      updateStarButton(messageId, true);
      
      // Switch to followed tab
      const followedTab = document.querySelector('[data-tab="followed"]');
      if (followedTab) followedTab.click();
    })
    .catch(err => console.error('[Followed] Add failed:', err));
}

// Recursively collect all replies in a thread (up to 2 levels deep)
function collectThreadReplies(allMessages, parentId, depth = 0) {
  const directReplies = allMessages.filter(m => m.reply_to_id === parentId);
  let allReplies = [...directReplies];
  
  // Collect replies to replies (level 2)
  if (depth < 1) {
    directReplies.forEach(reply => {
      const nestedReplies = allMessages.filter(m => m.reply_to_id === reply.id);
      allReplies.push(...nestedReplies);
    });
  }
  
  return allReplies;
}

function removeFollowedThread(messageId) {
  followedThreads.delete(messageId);
  saveFollowedToStorage();
  renderFollowedTab();
  updateStarButton(messageId, false);
}

function clearAllFollowed() {
  if (!confirm('Remove all followed threads?')) return;
  followedThreads.forEach((_, id) => updateStarButton(id, false));
  followedThreads.clear();
  saveFollowedToStorage();
  renderFollowedTab();
}

function updateStarButton(messageId, isActive) {
  const msgEl = document.querySelector(`[data-msg-id="${messageId}"]`);
  if (!msgEl) return;
  
  const btn = msgEl.querySelector('[data-testid="msg-follow-btn"]');
  if (btn) {
    btn.textContent = isActive ? '★' : '⭐';
    btn.style.opacity = isActive ? '1' : '0.5';
  }
}

function renderFollowedTab() {
  const container = document.getElementById('followedMessages');
  if (!container) return;
  
  if (followedThreads.size === 0) {
    container.innerHTML = '<p class="empty-state">No followed threads yet. Click ⭐ on any message to follow it.</p>';
    return;
  }
  
  // Sort by added date (oldest first, matching main chat order)
  const sorted = Array.from(followedThreads.entries())
    .sort((a, b) => a[1].addedAt - b[1].addedAt);
  
  container.innerHTML = sorted.map(([msgId, data]) => {
    return renderFollowedThread(msgId, data.message);
  }).join('');
}

function renderFollowedThread(parentId, parentMsg) {
  // Get stored replies
  const data = followedThreads.get(parentId);
  const allReplies = data?.replies || [];
  
  console.log('[Followed] renderFollowedThread:', parentId, 'total replies:', allReplies.length);
  
  // Build children map for nesting
  const childrenMap = {};
  allReplies.forEach(msg => {
    if (msg.reply_to_id) {
      if (!childrenMap[msg.reply_to_id]) childrenMap[msg.reply_to_id] = [];
      childrenMap[msg.reply_to_id].push(msg);
    }
  });
  
  // Reuse the same renderChatMessage function for the parent
  let html = renderChatMessage(parentMsg);
  
  // Render direct replies (level 1)
  const directReplies = allReplies.filter(m => m.reply_to_id === parentId);
  const replyCount = directReplies.length;
  
  console.log('[Followed] direct replies:', replyCount, 'childrenMap keys:', Object.keys(childrenMap));
  
  if (replyCount > 0) {
    html += `
      <button class="reply-toggle-btn" onclick="toggleReplies(${parentId})" data-count="${replyCount}">
        💬 ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}
      </button>
      <div class="replies-container" id="followed-replies-${parentId}">
    `;
    
    directReplies.forEach(reply => {
      html += renderChatMessage(reply, 1);
      
      // Render nested replies (level 2) under each level 1 reply
      const nestedReplies = childrenMap[reply.id] || [];
      console.log('[Followed] nested replies for', reply.id, ':', nestedReplies.length);
      if (nestedReplies.length > 0) {
        nestedReplies.forEach(nested => {
          html += renderChatMessage(nested, 2);
        });
      }
    });
    
    html += '</div>';
  } else {
    // Empty container for future replies
    html += `
      <div class="replies-container" id="followed-replies-${parentId}"></div>
    `;
  }
  
  return html;
}

// Handle new replies for followed threads
function handleFollowedReply(msg) {
  if (!msg.reply_to_id) return;
  
  // Find if this reply belongs to a followed thread (check entire chain)
  const threadId = getFollowedAncestorId(msg);
  if (!threadId) return;
  
  // Add to stored replies
  const data = followedThreads.get(threadId);
  if (data) {
    data.replies = data.replies || [];
    data.replies.push(msg);
    saveFollowedToStorage();
  }
  
  // Determine if this is a level 1 or level 2 reply
  const isReplyToMain = (msg.reply_to_id === threadId);
  
  if (isReplyToMain) {
    // Level 1 reply — goes under the toggle button in the followed tab
    const followedContainer = document.getElementById(`followed-replies-${threadId}`);
    if (!followedContainer) return;
    
    // If this is the first reply, create the toggle button
    const toggleBtn = followedContainer.previousElementSibling;
    if (!toggleBtn || !toggleBtn.classList.contains('reply-toggle-btn')) {
      const newCount = 1;
      const toggleHTML = `
        <button class="reply-toggle-btn" onclick="toggleReplies(${threadId})" data-count="${newCount}">
          💬 ${newCount} reply
        </button>
      `;
      followedContainer.insertAdjacentHTML('beforebegin', toggleHTML);
    } else if (toggleBtn) {
      const currentCount = parseInt(toggleBtn.dataset.count) || 0;
      const newCount = currentCount + 1;
      toggleBtn.dataset.count = newCount;
      if (followedContainer.classList.contains('expanded')) {
        toggleBtn.textContent = `🔼 Hide ${newCount} ${newCount === 1 ? 'reply' : 'replies'}`;
      } else {
        toggleBtn.textContent = `💬 ${newCount} ${newCount === 1 ? 'reply' : 'replies'}`;
      }
    }
    
    // Append the reply at level 1
    followedContainer.insertAdjacentHTML('beforeend', renderChatMessage(msg, 1));
    
    // Auto-expand
    if (!followedContainer.classList.contains('expanded')) {
      followedContainer.classList.add('expanded');
      expandedReplies.add(threadId);
      const btn = followedContainer.previousElementSibling;
      if (btn && btn.classList.contains('reply-toggle-btn')) {
        const count = btn.dataset.count || 1;
        btn.textContent = `🔼 Hide ${count} ${count === '1' ? 'reply' : 'replies'}`;
      }
    }
  } else {
    // Level 2 reply — goes under the specific level 1 message in the followed tab
    const parentEl = document.getElementById('followedMessages')?.querySelector(`[data-msg-id="${msg.reply_to_id}"]`);
    if (!parentEl) return;
    
    // Insert after the level 1 message (and any existing level 2 replies under it)
    let insertAfter = parentEl;
    let nextEl = parentEl.nextElementSibling;
    while (nextEl && nextEl.classList.contains('reply-nested')) {
      insertAfter = nextEl;
      nextEl = nextEl.nextElementSibling;
    }
    
    insertAfter.insertAdjacentHTML('afterend', renderChatMessage(msg, 2));
  }
}

// Find if a message belongs to a followed thread (check entire reply chain)
function getFollowedAncestorId(msg) {
  // Check if direct reply to a followed message
  if (isFollowed(msg.reply_to_id)) return msg.reply_to_id;
  
  // Check if reply to a message that is in a followed thread
  for (const [threadId, data] of followedThreads) {
    if (data.replies?.some(r => r.id === msg.reply_to_id)) return threadId;
  }
  
  return null;
}

// Update star buttons when messages are rendered
function updateAllStarButtons() {
  followedThreads.forEach((_, id) => updateStarButton(id, true));
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  loadFollowedFromStorage();
  
  // Update stars after initial chat render
  setTimeout(() => {
    updateAllStarButtons();
    if (followedThreads.size > 0) {
      renderFollowedTab();
    }
  }, 1000);
});

// Hook into appendChatMessage for followed replies
// This runs after app.js defines appendChatMessage
(function hookFollowed() {
  const _orig = window.appendChatMessage;
  if (!_orig) return;
  
  window.appendChatMessage = function(msg) {
    _orig(msg);
    
    // Handle followed replies
    if (msg.reply_to_id) {
      handleFollowedReply(msg);
    }
    
    // Update star button for newly appended messages
    if (isFollowed(msg.id)) {
      updateStarButton(msg.id, true);
    }
  };
})();
