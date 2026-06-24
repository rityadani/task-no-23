
class ReplayCache {
  constructor(maxSize = 1000, ttl = 60000) {
    this.cache = new Map();
    this.maxSize = maxSize;
    this.ttl = ttl;
  }

  has(nonce) {
    const entry = this.cache.get(nonce);
    if (!entry) return false;
    
    if (Date.now() > entry.expiry) {
      this.cache.delete(nonce);
      return false;
    }
    
    return true;
  }

  add(nonce) {
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    
    this.cache.set(nonce, {
      expiry: Date.now() + this.ttl
    });
  }
}

module.exports = ReplayCache;
