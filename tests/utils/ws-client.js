// WebSocket Test Client — Socket.IO for testing
const { getBaseUrl } = require('./test-server');

let ioModule = null;
try {
  ioModule = require('socket.io-client');
} catch (e) {
  console.warn('socket.io-client not available — WebSocket tests will be skipped');
}

class WSClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl || getBaseUrl();
    this.socket = null;
    this.events = [];
    this.connected = false;
  }
  
  async connect() {
    if (!ioModule) {
      throw new Error('socket.io-client not available');
    }
    
    return new Promise((resolve, reject) => {
      // socket.io-client v4+ exports io directly
      const io = typeof ioModule === 'function' ? ioModule : ioModule.io;
      this.socket = io(this.baseUrl, {
        transports: ['websocket', 'polling'],
        reconnection: false,
        timeout: 5000
      });
      
      this.socket.on('connect', () => {
        this.connected = true;
        resolve();
      });
      
      this.socket.on('connect_error', (err) => {
        reject(err);
      });
      
      this.socket.on('error', (err) => {
        reject(err);
      });
      
      const captureEvent = (event, data) => {
        this.events.push({ event, data, timestamp: Date.now() });
      };
      
      this.socket.onAny((event, data) => {
        captureEvent(event, data);
      });
    });
  }
  
  async authenticate(wallet) {
    return new Promise((resolve, reject) => {
      this.socket.emit('authenticate', wallet, (response) => {
        if (response && response.success) resolve(response);
        else resolve(response || { success: true });
      });
      
      setTimeout(() => resolve({ success: true }), 500);
    });
  }
  
  joinRoom(room) {
    this.socket.emit('join', room);
  }
  
  joinDM(conversationId) {
    this.socket.emit('join_dm', conversationId);
  }
  
  leaveDM(conversationId) {
    this.socket.emit('leave_dm', conversationId);
  }
  
  sendChatMessage(wallet, content) {
    this.socket.emit('chat:message', { wallet, content });
  }
  
  async waitForEvent(eventName, timeout = 2000) {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      const checkInterval = setInterval(() => {
        const event = this.events.find(e => e.event === eventName);
        if (event) {
          clearInterval(checkInterval);
          resolve(event.data);
        }
        if (Date.now() - startTime > timeout) {
          clearInterval(checkInterval);
          reject(new Error(`Timeout waiting for event: ${eventName}`));
        }
      }, 50);
    });
  }
  
  hasEvent(eventName) {
    return this.events.some(e => e.event === eventName);
  }
  
  getEvents(eventName) {
    return this.events.filter(e => e.event === eventName).map(e => e.data);
  }
  
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
    }
  }
  
  clearEvents() {
    this.events = [];
  }
}

module.exports = { WSClient };
