function openPinModal(messageId) {
  const modal = document.getElementById('pinModal');
  const preview = document.getElementById('pinMessagePreview');
  if (!modal) return;
  
  const msgEl = document.querySelector(`[data-msg-id="${messageId}"]`);
  const content = msgEl?.querySelector('.text')?.textContent || 'Message';
  if (preview) preview.textContent = content.slice(0, 100) + (content.length > 100 ? '...' : '');
  
  modal.dataset.messageId = messageId;
  delete modal.dataset.newContent;
  modal.style.display = 'flex';
}

function openPinModalForNewMessage(content) {
  const modal = document.getElementById('pinModal');
  const preview = document.getElementById('pinMessagePreview');
  if (!modal) return;
  
  if (preview) preview.textContent = content.slice(0, 100) + (content.length > 100 ? '...' : '');
  
  modal.dataset.newContent = content;
  delete modal.dataset.messageId;
  modal.style.display = 'flex';
}

function initPinModal() {
  const modal = document.getElementById('pinModal');
  const standardBtn = document.getElementById('pinStandardBtn');
  const premiumBtn = document.getElementById('pinPremiumBtn');
  const cancelBtn = document.getElementById('cancelPinBtn');
  const treasury = '0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3';
  
  cancelBtn?.addEventListener('click', () => {
    modal.style.display = 'none';
  });
  
  async function doPin(tier, cost) {
    if (!window.WalletAPI || !window.WalletAPI.transfer) {
      showToast('Wallet not connected', 'error');
      return;
    }
    
    const messageId = modal?.dataset?.messageId;
    const newContent = modal?.dataset?.newContent;
    
    if (!messageId && !newContent) {
      showToast('No message selected', 'error');
      return;
    }
    
    try {
      const result = await window.WalletAPI.transfer(cost, treasury);
      if (!result.success) {
        showToast('Transfer failed: ' + result.error, 'error');
        return;
      }
      
      let targetMessageId = messageId;
      
      if (newContent) {
        const sendRes = await fetch(`${API_URL}/api/chat/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: currentUser, message: newContent })
        });
        const sendData = await sendRes.json();
        if (!sendData.success) {
          showToast(sendData.error || 'Failed to send message', 'error');
          return;
        }
        targetMessageId = sendData.id;
      }
      
      const pinRes = await fetch(`${API_URL}/api/chat/pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wallet: currentUser,
          messageId: parseInt(targetMessageId),
          tier: tier,
          txHash: result.hash,
          amount: cost
        })
      });
      const pinData = await pinRes.json();
      
      if (pinData.success) {
        showToast(`Pinned! (${tier})`, 'success');
        modal.style.display = 'none';
        loadChatMessages();
        if (window.updateBalance) window.updateBalance();
      } else {
        showToast(pinData.error || 'Pin failed', 'error');
      }
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    }
  }
  
  standardBtn?.addEventListener('click', () => doPin('standard', 100));
  premiumBtn?.addEventListener('click', () => doPin('premium', 1000));
}
