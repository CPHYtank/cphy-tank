// Reply functions
let currentReplyId = null;

function startReply(messageId) {
  const input = document.getElementById('chatInput');
  const msgEl = document.querySelector(`[data-msg-id="${messageId}"]`);
  const username = msgEl?.querySelector('.username')?.textContent || 'Unknown';
  
  currentReplyId = messageId;
  if (input) {
    input.dataset.replyToId = messageId;
    input.placeholder = `Replying to ${username}...`;
    input.focus();
  }
  
  // Show reply indicator
  showReplyIndicator(messageId, username);
  
  // If in Followed tab, show the input wrapper temporarily for this reply
  const activeTab = document.querySelector('.chat-panel .panel-tab.active');
  if (activeTab?.dataset.tab === 'followed') {
    const wrapper = document.getElementById('chatInputWrapper');
    if (wrapper) wrapper.classList.remove('hidden');
  }
}

function clearReply() {
  currentReplyId = null;
  const input = document.getElementById('chatInput');
  if (input) {
    delete input.dataset.replyToId;
    input.placeholder = 'Type a message...';
  }
  
  const indicator = document.getElementById('replyIndicator');
  if (indicator) indicator.remove();
  
  // If in Followed tab, hide the input wrapper again
  const activeTab = document.querySelector('.chat-panel .panel-tab.active');
  if (activeTab?.dataset.tab === 'followed') {
    const wrapper = document.getElementById('chatInputWrapper');
    if (wrapper) wrapper.classList.add('hidden');
  }
}

function showReplyIndicator(messageId, username) {
  const existing = document.getElementById('replyIndicator');
  if (existing) existing.remove();
  
  const chatInput = document.querySelector('.chat-input');
  if (!chatInput) return;
  
  const indicator = document.createElement('div');
  indicator.id = 'replyIndicator';
  indicator.className = 'reply-indicator-bar';
  indicator.innerHTML = `
    <span>↳ Replying to ${escapeHtml(username)}</span>
    <button onclick="clearReply()">✕</button>
  `;
  
  chatInput.insertBefore(indicator, chatInput.firstChild);
}

// Track which reply threads are expanded
const expandedReplies = new Set();

function toggleReplies(parentId) {
  const btn = event.target;
  const container = btn.nextElementSibling;
  if (!container || !container.classList.contains('replies-container')) return;
  
  const isHidden = !container.classList.contains('expanded');
  if (isHidden) {
    container.classList.add('expanded');
    expandedReplies.add(parentId);
  } else {
    container.classList.remove('expanded');
    expandedReplies.delete(parentId);
  }
  
  const count = btn.dataset.count || 0;
  btn.textContent = isHidden ? `🔼 Hide ${count} ${count === '1' ? 'reply' : 'replies'}` : `💬 ${count} ${count === '1' ? 'reply' : 'replies'}`;
}

// Override sendChatMessage to handle replies
const _originalSendChatMessage = window.sendChatMessage;
window.sendChatMessage = function() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  
  // Check for /pin slash command
  const pinCmdMatch = msg.match(/^\/(pin)\s+(.+)$/i);
  if (pinCmdMatch) {
    const content = pinCmdMatch[2].trim();
    if (content.length < 2) {
      showToast('Message too short', 'warning');
      return;
    }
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
  if (msg === '/poll' || msg.startsWith('/poll ')) {
    openPollModal();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /style command
  if (msg === '/style' || msg.startsWith('/style ')) {
    const messageText = msg.slice(6).trim();
    openStyleModal(messageText);
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /image command
  if (msg === '/image') {
    openImageModal();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /gif command
  if (msg === '/gif') {
    openGifModal();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /emoji command
  if (msg === '/emoji') {
    openEmojiHelper();
    input.value = '';
    document.getElementById('commandSuggestions').style.display = 'none';
    return;
  }
  
  // Check for /link command
  if (msg === '/link' || msg.startsWith('/link ')) {
    // Let server handle /link
    // (client doesn't intercept this one, server processes it)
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
    clearReply();
    document.getElementById('commandSuggestions').style.display = 'none';
    // Note: WebSocket push will append the new message — no need to reload here
    
    // Update credits display
    if (data.creditsRemaining !== undefined) {
      const creditsLine = document.getElementById('chatCreditsLine');
      if (creditsLine) creditsLine.textContent = `Chat Credits: ${data.creditsRemaining}`;
    }
    
    // Reload user data so badge progress updates
    setTimeout(() => loadUserData(), 500);
    
    if (data.newBadges && data.newBadges.length > 0) {
      showBadgeToast(data.newBadges);
    }
  })
  .catch(err => {
    showToast('Failed to send message', 'error');
  });
};

// Override loadChatMessages to render threaded replies
const _originalLoadChatMessages = window.loadChatMessages;
window.loadChatMessages = function() {
  fetch(`${API_URL}/api/chat`)
    .then(r => {
      if (!r.ok) throw new Error('Chat fetch failed: ' + r.status);
      return r.json();
    })
    .then(data => {
      const container = document.getElementById('chatMessages');
      const banner = document.getElementById('pinnedMessagesBanner');
      if (!container) return;
      
      const msgs = (data.messages || []).slice().reverse(); // server DESC → display ASC
      
      // Build parent lookup and children map
      const parentMap = {};
      const childrenMap = {}; // parentId → [childMessages]
      
      msgs.forEach(msg => {
        parentMap[msg.id] = msg;
        if (msg.reply_to_id) {
          if (!childrenMap[msg.reply_to_id]) childrenMap[msg.reply_to_id] = [];
          childrenMap[msg.reply_to_id].push(msg);
        }
      });
      
      // Attach parent data to replies for rendering
      msgs.forEach(msg => {
        if (msg.reply_to_id && parentMap[msg.reply_to_id]) {
          msg._replyParent = parentMap[msg.reply_to_id];
        }
      });
      
      // Render pinned messages
      if (data.pinned && data.pinned.length > 0) {
        renderPinnedBanner(data.pinned);
      } else if (banner) {
        banner.style.display = 'none';
      }
      
      // Only top-level messages in main flow (replies nested under parents)
      const topLevelMsgs = msgs.filter(msg => !msg.reply_to_id);
      
      container.innerHTML = topLevelMsgs.map(msg => {
        const replyCount = childrenMap[msg.id]?.length || 0;
        let html = renderChatMessage(msg);
        
        if (replyCount > 0) {
          // Replies are in reverse chronological order (newest first in childrenMap)
          // We want them in chronological order (oldest first) for reading
          const replies = childrenMap[msg.id].slice().reverse();
          
        html += `
            <button class="reply-toggle-btn" onclick="toggleReplies(${msg.id})" data-count="${replyCount}">
              💬 ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}
            </button>
            <div class="replies-container" id="replies-${msg.id}">
              ${replies.map(child => renderChatMessage(child, 1)).join('')}
            </div>
          `;
        }
        
        return html;
      }).join('');
      
      // Restore expanded reply threads after re-render
      expandedReplies.forEach(parentId => {
        const container = document.getElementById(`replies-${parentId}`);
        const btn = container?.previousElementSibling;
        if (container) {
          container.classList.add('expanded');
        }
        if (btn && btn.classList.contains('reply-toggle-btn')) {
          const count = btn.dataset.count || 0;
          btn.textContent = `🔼 Hide ${count} ${count === '1' ? 'reply' : 'replies'}`;
        }
      });
      
      // Initialize any polls in the rendered messages
      let pollCount = 0;
      msgs.forEach(msg => {
        if (msg.message_type === 'poll') pollCount++;
      });
      if (pollCount > 0 && typeof initPollsInContainer === 'function') {
        setTimeout(() => {
          initPollsInContainer('chatMessages');
        }, 100);
      }
    })
    .catch(err => console.error('[Chat] Load failed:', err));
};
