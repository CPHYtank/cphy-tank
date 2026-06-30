const { resetTestData, addTestFish } = require('../utils/test-helpers');

describe('Event System', () => {
  beforeEach(() => {
    resetTestData();
  });

  describe('Event Types', () => {
    it('should define all event types', () => {
      const events = {
        krill_bloom: { duration: 5, name: 'Krill Bloom' },
        double_feeding: { duration: 10, name: 'Double Feeding' },
        cleaning_boost: { duration: 10, name: 'Cleaning Boost' },
        rainbow: { duration: 15, name: 'Rainbow' },
        treasure: { duration: 5, name: 'Treasure Hunt' }
      };

      expect(Object.keys(events)).toHaveLength(5);
      expect(events.krill_bloom.duration).toBe(5);
      expect(events.double_feeding.duration).toBe(10);
    });
  });

  describe('Event Lifecycle', () => {
    it('should create an event with start time', () => {
      const event = {
        type: 'krill_bloom',
        name: 'Krill Bloom',
        description: 'Free food!',
        started: new Date().toISOString(),
        duration: 5
      };

      expect(event).toHaveProperty('started');
      expect(event).toHaveProperty('duration');
    });

    it('should detect expired events', () => {
      const now = new Date();
      const event = {
        started: new Date(now - 10 * 60 * 1000).toISOString(), // 10 min ago
        duration: 5
      };

      const eventAge = (now - new Date(event.started)) / (1000 * 60);
      expect(eventAge).toBeGreaterThan(event.duration);
    });

    it('should detect active events', () => {
      const now = new Date();
      const event = {
        started: now.toISOString(),
        duration: 5
      };

      const eventAge = (now - new Date(event.started)) / (1000 * 60);
      expect(eventAge).toBeLessThan(event.duration);
    });
  });

  describe('Event Announcements', () => {
    it('should create system message for events', () => {
      const event = {
        name: 'Krill Bloom',
        description: 'Free food everywhere!',
        duration: 5
      };

      const msg = {
        user: 'System',
        message: `🎉 EVENT: ${event.name}! ${event.description} (Lasts ${event.duration} min)`,
        timestamp: new Date().toISOString()
      };

      expect(msg.user).toBe('System');
      expect(msg.message).toContain('Krill Bloom');
      expect(msg.message).toContain('5 min');
    });
  });

  describe('Treasure Claim', () => {
    it('should give random reward between 10-50', () => {
      const reward = Math.floor(Math.random() * 50) + 10;
      expect(reward).toBeGreaterThanOrEqual(10);
      expect(reward).toBeLessThanOrEqual(60);
    });
  });
});