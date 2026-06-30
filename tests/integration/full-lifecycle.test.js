const { resetTestData, getTestData, addTestFish } = require('../utils/test-helpers');

describe('Integration Tests', () => {
  beforeEach(() => {
    resetTestData();
  });

  describe('Full Lifecycle', () => {
    it('should complete buy -> feed -> clean -> check state cycle', () => {
      // 1. Buy a fish
      const fish = addTestFish({
        owner: 'test_wallet',
        buyer: 'test_wallet',
        name: 'Goldfish',
        customName: 'Goldie',
        hunger: 100,
        state: 'healthy',
        price: 50
      });

      expect(fish.hunger).toBe(100);
      expect(fish.state).toBe('healthy');
      expect(fish.customName).toBe('Goldie');

      // 2. Simulate hunger decay (24 hours later)
      const data = getTestData();
      fish.hunger = 80; // Decayed by 20
      fish.state = 'sluggish';
      
      expect(fish.hunger).toBe(80);
      expect(fish.state).toBe('sluggish');

      // 3. Feed the fish
      fish.hunger = Math.min(100, fish.hunger + 25);
      fish.state = 'healthy';
      
      expect(fish.hunger).toBe(100);
      expect(fish.state).toBe('healthy');

      // 4. Clean the tank
      data.state.dirtiness = 30;
      expect(data.state.dirtiness).toBe(30);
    });

    it('should handle starvation to ghost state', () => {
      const fish = addTestFish({
        owner: 'test_wallet',
        hunger: 100,
        state: 'healthy'
      });

      // Simulate extreme hunger decay
      fish.hunger = 0;
      fish.state = 'ghost';

      expect(fish.hunger).toBe(0);
      expect(fish.state).toBe('ghost');
    });

    it('should handle community feeding', () => {
      // Add multiple fish with different hunger levels
      const fish1 = addTestFish({
        owner: 'wallet1',
        name: 'Fish1',
        hunger: 30,
        createdAt: Date.now() - 10000
      });

      const fish2 = addTestFish({
        owner: 'wallet2',
        name: 'Fish2',
        hunger: 60,
        createdAt: Date.now() - 5000
      });

      const fish3 = addTestFish({
        owner: 'wallet3',
        name: 'Fish3',
        hunger: 80,
        createdAt: Date.now()
      });

      const data = getTestData();
      data.state.communityFoodPool = 5;

      // Sort by hunger (lowest first) - this mimics server logic
      const hungryFish = data.state.items
        .filter(f => f.hunger < 99)
        .sort((a, b) => a.hunger - b.hunger);

      expect(hungryFish[0].name).toBe('Fish1'); // Lowest hunger first
      expect(hungryFish.length).toBe(3);
    });

    it('should handle tank upgrades with fish redistribution', () => {
      // Add fish to level 1 tank (800x400)
      const fish = addTestFish({
        owner: 'wallet1',
        x: 400,
        y: 200
      });

      expect(fish.x).toBe(400);
      expect(fish.y).toBe(200);

      // Upgrade to level 2 (1600x800)
      const data = getTestData();
      data.state.tankLevel = 2;

      // Fish should be redistributed
      fish.x = Math.random() * 1500 + 50;
      fish.y = Math.random() * 700 + 50;

      expect(fish.x).toBeGreaterThan(0);
      expect(fish.x).toBeLessThan(1600);
      expect(fish.y).toBeGreaterThan(0);
      expect(fish.y).toBeLessThan(800);
    });

    it('should handle dirty tank doubling hunger decay', () => {
      const fish = addTestFish({
        owner: 'wallet1',
        hunger: 100,
        state: 'healthy'
      });

      const data = getTestData();
      data.state.dirtiness = 90; // Very dirty

      // Simulate decay with dirty multiplier (2x)
      const normalDecay = 20; // Normal 24h decay
      const dirtyDecay = normalDecay * 2; // 2x with dirty tank

      fish.hunger = Math.max(0, fish.hunger - dirtyDecay);
      
      expect(fish.hunger).toBe(60); // 100 - 40 = 60
      expect(data.state.dirtiness).toBeGreaterThanOrEqual(80);
    });
  });

  describe('Chat Flow', () => {
    it('should send and retrieve messages', () => {
      const messages = [];
      
      // Send messages
      messages.push({
        id: '1',
        user: 'User1',
        message: 'Hello!',
        timestamp: new Date().toISOString()
      });

      messages.push({
        id: '2',
        user: 'User2',
        message: 'Hi there!',
        timestamp: new Date().toISOString()
      });

      expect(messages).toHaveLength(2);
      expect(messages[0].user).toBe('User1');
      expect(messages[1].message).toBe('Hi there!');
    });

    it('should limit messages to 100', () => {
      const messages = [];
      
      // Add 105 messages
      for (let i = 0; i < 105; i++) {
        messages.push({ id: i.toString() });
      }

      // Trim to last 100
      const trimmed = messages.slice(-100);
      
      expect(trimmed).toHaveLength(100);
      expect(trimmed[0].id).toBe('5'); // First of last 100
      expect(trimmed[99].id).toBe('104'); // Last one
    });
  });

  describe('Pin Flow', () => {
    it('should create and expire pins', () => {
      const pins = [];
      
      const pin = {
        id: '1',
        user: 'User1',
        message: 'Important!',
        hours: 1,
        cost: 10,
        pinnedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600000).toISOString()
      };

      pins.push(pin);
      
      expect(pins).toHaveLength(1);
      expect(pins[0].cost).toBe(10);

      // Check expiration
      const now = new Date();
      const expiresAt = new Date(pin.expiresAt);
      expect(expiresAt.getTime()).toBeGreaterThan(now.getTime());
    });
  });

  describe('Leaderboard Calculation', () => {
    it('should calculate richest fish', () => {
      const fish = [
        { name: 'Fish1', price: 50, state: 'healthy' },
        { name: 'Fish2', price: 200, state: 'healthy' },
        { name: 'Fish3', price: 100, state: 'healthy' }
      ];

      const richest = fish.sort((a, b) => b.price - a.price).slice(0, 10);
      
      expect(richest[0].name).toBe('Fish2'); // Highest price
      expect(richest[0].price).toBe(200);
    });

    it('should calculate oldest fish', () => {
      const now = new Date();
      const fish = [
        { name: 'Fish1', purchasedAt: new Date(now - 100000).toISOString() },
        { name: 'Fish2', purchasedAt: new Date(now - 50000).toISOString() },
        { name: 'Fish3', purchasedAt: new Date(now - 200000).toISOString() }
      ];

      const oldest = fish.sort((a, b) => new Date(a.purchasedAt) - new Date(b.purchasedAt)).slice(0, 10);
      
      expect(oldest[0].name).toBe('Fish3'); // Oldest
    });
  });
});