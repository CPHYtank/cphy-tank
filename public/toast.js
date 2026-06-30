/* Toast Notification System */
(function() {
  'use strict';

  // Create toast container
  const toastContainer = document.createElement('div');
  toastContainer.id = 'toast-container';
  toastContainer.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 100000;
    display: flex;
    flex-direction: column;
    gap: 10px;
    pointer-events: none;
  `;
  document.body.appendChild(toastContainer);

  window.showToast = function(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    
    // Color schemes
    const colors = {
      info:    { bg: 'rgba(79, 172, 254, 0.95)',   icon: 'ℹ️' },
      success: { bg: 'rgba(50, 205, 50, 0.95)',    icon: '✅' },
      warning: { bg: 'rgba(255, 165, 0, 0.95)',    icon: '⚠️' },
      error:   { bg: 'rgba(255, 68, 68, 0.95)',    icon: '❌' },
      economy: { bg: 'rgba(255, 215, 0, 0.95)',    icon: '💰' },
      state:   { bg: 'rgba(135, 206, 235, 0.95)',  icon: '🐟' },
      event:   { bg: 'rgba(255, 105, 180, 0.95)',  icon: '🎉' },
      chat:    { bg: 'rgba(147, 112, 219, 0.95)',  icon: '💬' }
    };
    
    const style = colors[type] || colors.info;
    
    toast.style.cssText = `
      background: ${style.bg};
      color: white;
      padding: 12px 24px;
      border-radius: 25px;
      font-weight: bold;
      font-size: 14px;
      box-shadow: 0 4px 15px rgba(0,0,0,0.3);
      animation: toastSlideIn 0.3s ease-out;
      display: flex;
      align-items: center;
      gap: 8px;
      pointer-events: auto;
      cursor: pointer;
      min-width: 200px;
      justify-content: center;
    `;
    
    toast.innerHTML = `${style.icon} ${message}`;
    
    // Click to dismiss
    toast.addEventListener('click', () => {
      toast.style.animation = 'toastSlideOut 0.3s ease-in forwards';
      setTimeout(() => toast.remove(), 300);
    });
    
    toastContainer.appendChild(toast);
    
    // Auto dismiss
    setTimeout(() => {
      if (toast.parentElement) {
        toast.style.animation = 'toastSlideOut 0.3s ease-in forwards';
        setTimeout(() => toast.remove(), 300);
      }
    }, duration);
  };

  // Add CSS animations
  const style = document.createElement('style');
  style.textContent = `
    @keyframes toastSlideIn {
      from { transform: translateY(-100px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    @keyframes toastSlideOut {
      from { transform: translateY(0); opacity: 1; }
      to { transform: translateY(-100px); opacity: 0; }
    }
  `;
  document.head.appendChild(style);

  console.log('[Toast] System initialized');
})();
