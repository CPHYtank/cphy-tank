// API Client — HTTP wrapper for test requests
const http = require('http');
const { getBaseUrl } = require('./test-server');

class ApiClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl || getBaseUrl();
  }
  
  /**
   * GET request
   */
  async get(endpoint, query = {}) {
    const url = new URL(endpoint, this.baseUrl);
    Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
    
    return new Promise((resolve, reject) => {
      http.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, body: data });
          }
        });
      }).on('error', reject);
    });
  }
  
  /**
   * POST request
   */
  async post(endpoint, body = {}) {
    const url = new URL(endpoint, this.baseUrl);
    const bodyStr = JSON.stringify(body);
    
    return new Promise((resolve, reject) => {
      const req = http.request(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr)
        }
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, body: data });
          }
        });
      });
      req.on('error', reject);
      req.write(bodyStr);
      req.end();
    });
  }
  
  /**
   * HEAD request (for rate limit headers)
   */
  async head(endpoint) {
    const url = new URL(endpoint, this.baseUrl);
    
    return new Promise((resolve, reject) => {
      http.request(url, { method: 'HEAD' }, (res) => {
        resolve({ status: res.statusCode, headers: res.headers });
      }).on('error', reject).end();
    });
  }
  
  /**
   * POST with raw JSON (no parsing)
   */
  async postRaw(endpoint, body = {}) {
    const url = new URL(endpoint, this.baseUrl);
    const bodyStr = JSON.stringify(body);
    
    return new Promise((resolve, reject) => {
      const req = http.request(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr)
        }
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        });
      });
      req.on('error', reject);
      req.write(bodyStr);
      req.end();
    });
  }
}

module.exports = { ApiClient };
