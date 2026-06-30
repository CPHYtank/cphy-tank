// Badge Catalog for Frontend
// SVG artwork + thresholds + state logic

const BADGE_CATALOG = {
  // Milestones
  first_fish: {
    id: 'first_fish',
    name: 'First Fish',
    description: 'Bought your first fish',
    type: 'milestone',
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="eggGrad" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stop-color="#FFE66D"/>
          <stop offset="100%" stop-color="#FFD93D"/>
        </radialGradient>
      </defs>
      <ellipse cx="30" cy="35" rx="18" ry="22" fill="url(#eggGrad)" stroke="#F4A261" stroke-width="2"/>
      <path d="M22 28 L26 28" stroke="#F4A261" stroke-width="2" stroke-linecap="round"/>
      <path d="M34 28 L38 28" stroke="#F4A261" stroke-width="2" stroke-linecap="round"/>
      <path d="M28 34 Q30 36 32 34" stroke="#F4A261" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <path d="M25 22 Q30 15 35 22" fill="#2A9D8F" opacity="0.9"/>
      <circle cx="28" cy="24" r="1.5" fill="#264653"/>
      <circle cx="32" cy="24" r="1.5" fill="#264653"/>
    </svg>`,
    track: 'fishBought',
    threshold: 1
  },
  founding_member: {
    id: 'founding_member',
    name: 'Founding Fish',
    description: 'One of the first 100 fish owners',
    type: 'milestone',
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="starGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFD700"/>
          <stop offset="100%" stop-color="#FFA500"/>
        </linearGradient>
      </defs>
      <polygon points="30,5 36,22 54,22 40,33 46,50 30,40 14,50 20,33 6,22 24,22" fill="url(#starGrad)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="30" y="31" text-anchor="middle" font-size="11" font-weight="bold" fill="#5D3A1A" font-family="sans-serif">100</text>
    </svg>`,
    track: 'fishBought',
    threshold: 1
  },
  whale_come_aboard: {
    id: 'whale_come_aboard',
    name: 'Whale Come Aboard',
    description: 'First to buy the biggest fish',
    type: 'milestone',
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="whaleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#6A4C93"/>
          <stop offset="100%" stop-color="#4A2C7A"/>
        </linearGradient>
      </defs>
      <ellipse cx="30" cy="32" rx="22" ry="16" fill="url(#whaleGrad)"/>
      <path d="M12 32 Q8 28 8 32 Q8 36 12 32" fill="#6A4C93"/>
      <circle cx="22" cy="28" r="2" fill="white"/>
      <circle cx="22.5" cy="28" r="1" fill="#1A1A2E"/>
      <path d="M30 16 L30 24" stroke="#6A4C93" stroke-width="2" stroke-linecap="round"/>
      <path d="M26 16 Q30 10 34 16" fill="none" stroke="#6A4C93" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    track: 'biggestFishBought',
    threshold: 1
  },
  icebreaker: {
    id: 'icebreaker',
    name: 'Icebreaker',
    description: 'First message in chat',
    type: 'milestone',
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="iceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#A8DADC"/>
          <stop offset="100%" stop-color="#457B9D"/>
        </linearGradient>
      </defs>
      <rect x="8" y="14" width="44" height="28" rx="8" fill="url(#iceGrad)" stroke="#1D3557" stroke-width="1.5"/>
      <path d="M15 42 L22 50 L22 42" fill="url(#iceGrad)" stroke="#1D3557" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M18 24 L42 24" stroke="white" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
      <path d="M18 32 L36 32" stroke="white" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
      <path d="M12 18 L18 12" stroke="#E63946" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M16 20 L22 14" stroke="#E63946" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    track: 'messages',
    threshold: 1
  },
  lead_janitor: {
    id: 'lead_janitor',
    name: 'Lead Janitor',
    description: 'First person to clean the tank',
    type: 'milestone',
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="broomGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#2A9D8F"/>
          <stop offset="100%" stop-color="#264653"/>
        </linearGradient>
      </defs>
      <rect x="28" y="8" width="4" height="32" rx="2" fill="#8B4513"/>
      <path d="M18 40 L42 40 L38 55 L22 55 Z" fill="url(#broomGrad)"/>
      <line x1="22" y1="44" x2="22" y2="55" stroke="#1A1A2E" stroke-width="1" opacity="0.3"/>
      <line x1="26" y1="44" x2="26" y2="55" stroke="#1A1A2E" stroke-width="1" opacity="0.3"/>
      <line x1="30" y1="44" x2="30" y2="55" stroke="#1A1A2E" stroke-width="1" opacity="0.3"/>
      <line x1="34" y1="44" x2="34" y2="55" stroke="#1A1A2E" stroke-width="1" opacity="0.3"/>
      <circle cx="45" cy="48" r="3" fill="#A8DADC" opacity="0.6"/>
      <circle cx="50" cy="52" r="2" fill="#A8DADC" opacity="0.4"/>
      <circle cx="15" cy="50" r="2.5" fill="#A8DADC" opacity="0.5"/>
    </svg>`,
    track: 'cleanSeconds',
    threshold: 1
  },

  // Tiered: Well Fed
  feeder_1: {
    id: 'feeder_1',
    name: 'Well Fed I',
    description: 'Fed your fish 1 time',
    type: 'tier',
    tier: 1,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fishGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F4A261"/>
          <stop offset="100%" stop-color="#E76F51"/>
        </linearGradient>
      </defs>
      <ellipse cx="28" cy="30" rx="16" ry="10" fill="url(#fishGrad1)"/>
      <path d="M12 30 L6 24 L6 36 Z" fill="url(#fishGrad1)"/>
      <circle cx="20" cy="28" r="2" fill="white"/>
      <circle cx="20.5" cy="28" r="1" fill="#1A1A2E"/>
      <ellipse cx="40" cy="38" rx="8" ry="5" fill="#E9C46A" opacity="0.8"/>
      <circle cx="38" cy="38" r="1.5" fill="#D4A373"/>
      <circle cx="42" cy="38" r="1.5" fill="#D4A373"/>
    </svg>`,
    track: 'feeds',
    threshold: 1
  },
  feeder_2: {
    id: 'feeder_2',
    name: 'Well Fed II',
    description: 'Fed your fish 10 times',
    type: 'tier',
    tier: 2,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fishGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#A8DADC"/>
          <stop offset="100%" stop-color="#457B9D"/>
        </linearGradient>
      </defs>
      <ellipse cx="28" cy="30" rx="16" ry="10" fill="url(#fishGrad2)"/>
      <path d="M12 30 L6 24 L6 36 Z" fill="url(#fishGrad2)"/>
      <circle cx="20" cy="28" r="2" fill="white"/>
      <circle cx="20.5" cy="28" r="1" fill="#1A1A2E"/>
      <ellipse cx="40" cy="38" rx="8" ry="5" fill="#E9C46A" opacity="0.8"/>
      <circle cx="38" cy="38" r="1.5" fill="#D4A373"/>
      <circle cx="42" cy="38" r="1.5" fill="#D4A373"/>
      <circle cx="44" cy="38" r="1.5" fill="#D4A373"/>
    </svg>`,
    track: 'feeds',
    threshold: 10
  },
  feeder_3: {
    id: 'feeder_3',
    name: 'Well Fed III',
    description: 'Fed your fish 100 times',
    type: 'tier',
    tier: 3,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fishGrad3" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFD700"/>
          <stop offset="50%" stop-color="#FFA500"/>
          <stop offset="100%" stop-color="#FF6347"/>
        </linearGradient>
      </defs>
      <ellipse cx="28" cy="30" rx="16" ry="10" fill="url(#fishGrad3)"/>
      <path d="M12 30 L6 24 L6 36 Z" fill="url(#fishGrad3)"/>
      <circle cx="20" cy="28" r="2" fill="white"/>
      <circle cx="20.5" cy="28" r="1" fill="#1A1A2E"/>
      <ellipse cx="40" cy="38" rx="10" ry="6" fill="#E9C46A" opacity="0.8"/>
      <circle cx="37" cy="38" r="1.5" fill="#D4A373"/>
      <circle cx="41" cy="38" r="1.5" fill="#D4A373"/>
      <circle cx="45" cy="38" r="1.5" fill="#D4A373"/>
      <circle cx="38" cy="42" r="1.2" fill="#D4A373"/>
      <circle cx="42" cy="42" r="1.2" fill="#D4A373"/>
    </svg>`,
    track: 'feeds',
    threshold: 100
  },

  // Tiered: Gossip Guppy
  chatter_1: {
    id: 'chatter_1',
    name: 'Gossip Guppy I',
    description: 'Sent 100 messages',
    type: 'tier',
    tier: 1,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="12" width="28" height="18" rx="6" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5"/>
      <path d="M12 30 L12 38 L18 30" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="26" y="26" width="28" height="18" rx="6" fill="#F4A261" stroke="#E76F51" stroke-width="1.5"/>
      <path d="M32 44 L32 52 L38 44" fill="#F4A261" stroke="#E76F51" stroke-width="1.5" stroke-linejoin="round"/>
      <text x="20" y="24" text-anchor="middle" font-size="8" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">...</text>
      <text x="40" y="38" text-anchor="middle" font-size="8" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">100</text>
    </svg>`,
    track: 'messages',
    threshold: 100
  },
  chatter_2: {
    id: 'chatter_2',
    name: 'Gossip Guppy II',
    description: 'Sent 1,000 messages',
    type: 'tier',
    tier: 2,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="28" height="18" rx="6" fill="#A8DADC" stroke="#457B9D" stroke-width="1.5"/>
      <path d="M12 26 L12 34 L18 26" fill="#A8DADC" stroke="#457B9D" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="26" y="22" width="28" height="18" rx="6" fill="#C0C0C0" stroke="#A0A0A0" stroke-width="1.5"/>
      <path d="M32 40 L32 48 L38 40" fill="#C0C0C0" stroke="#A0A0A0" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="14" y="36" width="28" height="18" rx="6" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5"/>
      <path d="M20 54 L20 58 L26 54" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5" stroke-linejoin="round"/>
      <text x="40" y="34" text-anchor="middle" font-size="7" fill="#1A1A2E" font-family="sans-serif" font-weight="bold">1K</text>
    </svg>`,
    track: 'messages',
    threshold: 1000
  },
  chatter_3: {
    id: 'chatter_3',
    name: 'Gossip Guppy III',
    description: 'Sent 10,000 messages',
    type: 'tier',
    tier: 3,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="chatGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFD700"/>
          <stop offset="100%" stop-color="#FFA500"/>
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="28" height="16" rx="6" fill="url(#chatGrad)" stroke="#DAA520" stroke-width="1.5"/>
      <path d="M10 22 L10 30 L16 22" fill="url(#chatGrad)" stroke="#DAA520" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="24" y="18" width="28" height="16" rx="6" fill="url(#chatGrad)" stroke="#DAA520" stroke-width="1.5"/>
      <path d="M30 34 L30 42 L36 34" fill="url(#chatGrad)" stroke="#DAA520" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="12" y="32" width="28" height="16" rx="6" fill="url(#chatGrad)" stroke="#DAA520" stroke-width="1.5"/>
      <path d="M18 48 L18 56 L24 48" fill="url(#chatGrad)" stroke="#DAA520" stroke-width="1.5" stroke-linejoin="round"/>
      <text x="38" y="30" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">10K</text>
      <circle cx="50" cy="12" r="4" fill="#E63946" opacity="0.8"/>
      <text x="50" y="14" text-anchor="middle" font-size="5" fill="white" font-family="sans-serif" font-weight="bold">!</text>
    </svg>`,
    track: 'messages',
    threshold: 10000
  },

  // Tiered: Feeder of the Deep
  feeder_deep_1: {
    id: 'feeder_deep_1',
    name: 'Feeder of the Deep I',
    description: 'Gave 100 food to community bowl',
    type: 'tier',
    tier: 1,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 45 Q15 35 30 42 Q45 35 60 45 L60 60 L0 60 Z" fill="#2A9D8F" opacity="0.6"/>
      <path d="M0 50 Q15 40 30 47 Q45 40 60 50 L60 60 L0 60 Z" fill="#264653" opacity="0.8"/>
      <ellipse cx="30" cy="30" rx="14" ry="8" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5"/>
      <ellipse cx="22" cy="28" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="28" cy="32" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="34" cy="28" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="38" cy="32" rx="3" ry="2" fill="#F4A261"/>
      <path d="M28 22 Q30 18 32 22" stroke="#2A9D8F" stroke-width="1.5" fill="none" opacity="0.6"/>
    </svg>`,
    track: 'communityFood',
    threshold: 100
  },
  feeder_deep_2: {
    id: 'feeder_deep_2',
    name: 'Feeder of the Deep II',
    description: 'Gave 10,000 food to community bowl',
    type: 'tier',
    tier: 2,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 42 Q15 32 30 39 Q45 32 60 42 L60 60 L0 60 Z" fill="#457B9D" opacity="0.6"/>
      <path d="M0 48 Q15 38 30 45 Q45 38 60 48 L60 60 L0 60 Z" fill="#1D3557" opacity="0.8"/>
      <ellipse cx="30" cy="28" rx="16" ry="9" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5"/>
      <ellipse cx="20" cy="26" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="26" cy="30" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="32" cy="26" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="38" cy="30" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="24" cy="22" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="36" cy="22" rx="3" ry="2" fill="#F4A261"/>
      <path d="M26 18 Q30 14 34 18" stroke="#A8DADC" stroke-width="1.5" fill="none" opacity="0.6"/>
    </svg>`,
    track: 'communityFood',
    threshold: 10000
  },
  feeder_deep_3: {
    id: 'feeder_deep_3',
    name: 'Feeder of the Deep III',
    description: 'Gave 100,000 food to community bowl',
    type: 'tier',
    tier: 3,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="waveGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFD700"/>
          <stop offset="100%" stop-color="#FFA500"/>
        </linearGradient>
      </defs>
      <path d="M0 40 Q15 30 30 37 Q45 30 60 40 L60 60 L0 60 Z" fill="url(#waveGrad)" opacity="0.4"/>
      <path d="M0 46 Q15 36 30 43 Q45 36 60 46 L60 60 L0 60 Z" fill="url(#waveGrad)" opacity="0.6"/>
      <ellipse cx="30" cy="26" rx="18" ry="10" fill="#E9C46A" stroke="#DAA520" stroke-width="2"/>
      <ellipse cx="18" cy="24" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="24" cy="28" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="30" cy="24" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="36" cy="28" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="42" cy="24" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="22" cy="20" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="34" cy="20" rx="3" ry="2" fill="#F4A261"/>
      <ellipse cx="28" cy="16" rx="3" ry="2" fill="#F4A261"/>
      <circle cx="50" cy="14" r="5" fill="#FFD700" opacity="0.8"/>
      <text x="50" y="16" text-anchor="middle" font-size="5" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">!</text>
    </svg>`,
    track: 'communityFood',
    threshold: 100000
  },

  // Tiered: Still Swimming
  survivor_1: {
    id: 'survivor_1',
    name: 'Still Swimming I',
    description: 'Kept fish off ghost state for 7 days',
    type: 'tier',
    tier: 1,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="28" cy="32" rx="14" ry="9" fill="#2A9D8F"/>
      <path d="M14 32 L8 28 L8 36 Z" fill="#2A9D8F"/>
      <circle cx="22" cy="30" r="1.5" fill="white"/>
      <circle cx="22.5" cy="30" r="0.8" fill="#1A1A2E"/>
      <rect x="40" y="20" width="14" height="16" rx="2" fill="#E9C46A" stroke="#D4A373" stroke-width="1.5"/>
      <text x="47" y="30" text-anchor="middle" font-size="8" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">7</text>
      <path d="M42 24 L44 24 M42 28 L44 28 M50 24 L52 24 M50 28 L52 28" stroke="#D4A373" stroke-width="1" stroke-linecap="round"/>
    </svg>`,
    track: 'aliveStreakDays',
    threshold: 7
  },
  survivor_2: {
    id: 'survivor_2',
    name: 'Still Swimming II',
    description: 'Kept fish off ghost state for 30 days',
    type: 'tier',
    tier: 2,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="28" cy="32" rx="14" ry="9" fill="#457B9D"/>
      <path d="M14 32 L8 28 L8 36 Z" fill="#457B9D"/>
      <circle cx="22" cy="30" r="1.5" fill="white"/>
      <circle cx="22.5" cy="30" r="0.8" fill="#1A1A2E"/>
      <rect x="40" y="18" width="16" height="18" rx="2" fill="#C0C0C0" stroke="#A0A0A0" stroke-width="1.5"/>
      <text x="48" y="30" text-anchor="middle" font-size="7" fill="#1A1A2E" font-family="sans-serif" font-weight="bold">30</text>
      <path d="M42 24 L44 24 M42 28 L44 28 M52 24 L54 24 M52 28 L54 28" stroke="#A0A0A0" stroke-width="1" stroke-linecap="round"/>
      <path d="M44 22 L48 22 M44 34 L48 34" stroke="#A0A0A0" stroke-width="1" stroke-linecap="round"/>
    </svg>`,
    track: 'aliveStreakDays',
    threshold: 30
  },
  survivor_3: {
    id: 'survivor_3',
    name: 'Still Swimming III',
    description: 'Kept fish off ghost state for 90 days',
    type: 'tier',
    tier: 3,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="survivorGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFD700"/>
          <stop offset="100%" stop-color="#FF6347"/>
        </linearGradient>
      </defs>
      <ellipse cx="28" cy="32" rx="14" ry="9" fill="url(#survivorGrad)"/>
      <path d="M14 32 L8 28 L8 36 Z" fill="url(#survivorGrad)"/>
      <circle cx="22" cy="30" r="1.5" fill="white"/>
      <circle cx="22.5" cy="30" r="0.8" fill="#1A1A2E"/>
      <rect x="38" y="16" width="18" height="20" rx="2" fill="#FFD700" stroke="#DAA520" stroke-width="2"/>
      <text x="47" y="29" text-anchor="middle" font-size="7" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">90</text>
      <path d="M40 22 L42 22 M40 26 L42 26 M40 30 L42 30 M52 22 L54 22 M52 26 L54 26 M52 30 L54 30" stroke="#DAA520" stroke-width="1" stroke-linecap="round"/>
      <path d="M42 20 L46 20 M42 32 L46 32 M50 20 L54 20 M50 32 L54 32" stroke="#DAA520" stroke-width="1" stroke-linecap="round"/>
      <circle cx="48" cy="14" r="3" fill="#E63946" opacity="0.8"/>
    </svg>`,
    track: 'aliveStreakDays',
    threshold: 90
  },

  // Tiered: Algae Assassin
  algae_1: {
    id: 'algae_1',
    name: 'Algae Assassin I',
    description: 'Cleaned the tank for 1 minute',
    type: 'tier',
    tier: 1,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="14" width="44" height="28" rx="4" fill="#2A9D8F" opacity="0.3"/>
      <rect x="10" y="16" width="40" height="24" rx="3" fill="#264653" opacity="0.5"/>
      <path d="M14 20 Q18 18 22 20 Q26 18 30 20 Q34 18 38 20 Q42 18 46 20" stroke="#2A9D8F" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M16 26 Q20 24 24 26 Q28 24 32 26 Q36 24 40 26 Q44 24 48 26" stroke="#2A9D8F" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M12 32 Q16 30 20 32 Q24 30 28 32 Q32 30 36 32 Q40 30 44 32" stroke="#2A9D8F" stroke-width="1.5" fill="none" opacity="0.6"/>
      <rect x="24" y="8" width="12" height="28" rx="2" fill="#8B4513"/>
      <path d="M18 36 L42 36 L38 48 L22 48 Z" fill="#2A9D8F" opacity="0.9"/>
      <line x1="22" y1="40" x2="22" y2="48" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="26" y1="40" x2="26" y2="48" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="30" y1="40" x2="30" y2="48" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="34" y1="40" x2="34" y2="48" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="38" y1="40" x2="38" y2="48" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
    </svg>`,
    track: 'cleanSeconds',
    threshold: 60
  },
  algae_2: {
    id: 'algae_2',
    name: 'Algae Assassin II',
    description: 'Cleaned the tank for 10 minutes',
    type: 'tier',
    tier: 2,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="12" width="48" height="32" rx="4" fill="#457B9D" opacity="0.3"/>
      <rect x="8" y="14" width="44" height="28" rx="3" fill="#1D3557" opacity="0.5"/>
      <path d="M12 18 Q16 16 20 18 Q24 16 28 18 Q32 16 36 18 Q40 16 44 18 Q48 16 52 18" stroke="#A8DADC" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M10 24 Q14 22 18 24 Q22 22 26 24 Q30 22 34 24 Q38 22 42 24 Q46 22 50 24" stroke="#A8DADC" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M14 30 Q18 28 22 30 Q26 28 30 30 Q34 28 38 30 Q42 28 46 30" stroke="#A8DADC" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M12 36 Q16 34 20 36 Q24 34 28 36 Q32 34 36 36 Q40 34 44 36" stroke="#A8DADC" stroke-width="1.5" fill="none" opacity="0.6"/>
      <rect x="22" y="6" width="16" height="32" rx="2" fill="#C0C0C0"/>
      <path d="M16 38 L44 38 L40 52 L20 52 Z" fill="#A8DADC" opacity="0.9"/>
      <line x1="22" y1="42" x2="22" y2="52" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="26" y1="42" x2="26" y2="52" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="30" y1="42" x2="30" y2="52" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="34" y1="42" x2="34" y2="52" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <line x1="38" y1="42" x2="38" y2="52" stroke="#1A1A2E" stroke-width="0.5" opacity="0.3"/>
      <circle cx="48" cy="44" r="4" fill="#E63946" opacity="0.8"/>
      <text x="48" y="46" text-anchor="middle" font-size="5" fill="white" font-family="sans-serif" font-weight="bold">!</text>
    </svg>`,
    track: 'cleanSeconds',
    threshold: 600
  },
  algae_3: {
    id: 'algae_3',
    name: 'Algae Assassin III',
    description: 'Cleaned the tank for 100 minutes',
    type: 'tier',
    tier: 3,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="tankGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFD700" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#FFA500" stop-opacity="0.5"/>
        </linearGradient>
      </defs>
      <rect x="4" y="10" width="52" height="36" rx="4" fill="url(#tankGrad)"/>
      <rect x="6" y="12" width="48" height="32" rx="3" fill="#1A1A2E" opacity="0.6"/>
      <path d="M10 16 Q14 14 18 16 Q22 14 26 16 Q30 14 34 16 Q38 14 42 16 Q46 14 50 16" stroke="#FFD700" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M8 22 Q12 20 16 22 Q20 20 24 22 Q28 20 32 22 Q36 20 40 22 Q44 20 48 22 Q52 20 56 22" stroke="#FFD700" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M12 28 Q16 26 20 28 Q24 26 28 28 Q32 26 36 28 Q40 26 44 28" stroke="#FFD700" stroke-width="1.5" fill="none" opacity="0.6"/>
      <path d="M10 34 Q14 32 18 34 Q22 32 26 34 Q30 32 34 34 Q38 32 42 34 Q46 32 50 34" stroke="#FFD700" stroke-width="1.5" fill="none" opacity="0.6"/>
      <rect x="20" y="4" width="20" height="36" rx="2" fill="#FFD700" stroke="#DAA520" stroke-width="1.5"/>
      <path d="M14 40 L46 40 L42 56 L18 56 Z" fill="#FFD700" opacity="0.9" stroke="#DAA520" stroke-width="1"/>
      <line x1="20" y1="44" x2="20" y2="56" stroke="#DAA520" stroke-width="0.5" opacity="0.5"/>
      <line x1="24" y1="44" x2="24" y2="56" stroke="#DAA520" stroke-width="0.5" opacity="0.5"/>
      <line x1="28" y1="44" x2="28" y2="56" stroke="#DAA520" stroke-width="0.5" opacity="0.5"/>
      <line x1="32" y1="44" x2="32" y2="56" stroke="#DAA520" stroke-width="0.5" opacity="0.5"/>
      <line x1="36" y1="44" x2="36" y2="56" stroke="#DAA520" stroke-width="0.5" opacity="0.5"/>
      <circle cx="50" cy="46" r="5" fill="#FFD700" opacity="0.9"/>
      <text x="50" y="48" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">!</text>
    </svg>`,
    track: 'cleanSeconds',
    threshold: 6000
  },

  // Tiered: Tank Tycoon
  tycoon_1: {
    id: 'tycoon_1',
    name: 'Tank Tycoon I',
    description: 'Spent 10,000 CPHY total',
    type: 'tier',
    tier: 1,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="coinGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#E9C46A"/>
          <stop offset="100%" stop-color="#D4A373"/>
        </linearGradient>
      </defs>
      <ellipse cx="22" cy="38" rx="12" ry="8" fill="url(#coinGrad1)" stroke="#B07D46" stroke-width="1.5"/>
      <text x="22" y="41" text-anchor="middle" font-size="8" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">CP</text>
      <ellipse cx="38" cy="32" rx="12" ry="8" fill="url(#coinGrad1)" stroke="#B07D46" stroke-width="1.5"/>
      <text x="38" y="35" text-anchor="middle" font-size="8" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">HY</text>
      <ellipse cx="30" cy="24" rx="12" ry="8" fill="url(#coinGrad1)" stroke="#B07D46" stroke-width="1.5"/>
      <text x="30" y="27" text-anchor="middle" font-size="8" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
    </svg>`,
    track: 'totalSpent',
    threshold: 10000
  },
  tycoon_2: {
    id: 'tycoon_2',
    name: 'Tank Tycoon II',
    description: 'Spent 100,000 CPHY total',
    type: 'tier',
    tier: 2,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="coinGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#C0C0C0"/>
          <stop offset="100%" stop-color="#A0A0A0"/>
        </linearGradient>
      </defs>
      <ellipse cx="20" cy="40" rx="11" ry="7" fill="url(#coinGrad2)" stroke="#808080" stroke-width="1.5"/>
      <text x="20" y="43" text-anchor="middle" font-size="7" fill="#4A4A4A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="30" cy="34" rx="11" ry="7" fill="url(#coinGrad2)" stroke="#808080" stroke-width="1.5"/>
      <text x="30" y="37" text-anchor="middle" font-size="7" fill="#4A4A4A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="40" cy="28" rx="11" ry="7" fill="url(#coinGrad2)" stroke="#808080" stroke-width="1.5"/>
      <text x="40" y="31" text-anchor="middle" font-size="7" fill="#4A4A4A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="26" cy="26" rx="11" ry="7" fill="url(#coinGrad2)" stroke="#808080" stroke-width="1.5"/>
      <text x="26" y="29" text-anchor="middle" font-size="7" fill="#4A4A4A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="36" cy="20" rx="11" ry="7" fill="url(#coinGrad2)" stroke="#808080" stroke-width="1.5"/>
      <text x="36" y="23" text-anchor="middle" font-size="7" fill="#4A4A4A" font-family="sans-serif" font-weight="bold">$</text>
    </svg>`,
    track: 'totalSpent',
    threshold: 100000
  },
  tycoon_3: {
    id: 'tycoon_3',
    name: 'Tank Tycoon III',
    description: 'Spent 1,000,000 CPHY total',
    type: 'tier',
    tier: 3,
    svg: `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="coinGrad3" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFD700"/>
          <stop offset="100%" stop-color="#FFA500"/>
        </linearGradient>
      </defs>
      <ellipse cx="18" cy="42" rx="10" ry="7" fill="url(#coinGrad3)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="18" y="45" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="28" cy="36" rx="10" ry="7" fill="url(#coinGrad3)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="28" y="39" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="38" cy="30" rx="10" ry="7" fill="url(#coinGrad3)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="38" y="33" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="24" cy="28" rx="10" ry="7" fill="url(#coinGrad3)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="24" y="31" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="34" cy="22" rx="10" ry="7" fill="url(#coinGrad3)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="34" y="25" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
      <ellipse cx="30" cy="16" rx="10" ry="7" fill="url(#coinGrad3)" stroke="#DAA520" stroke-width="1.5"/>
      <text x="30" y="19" text-anchor="middle" font-size="6" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">$</text>
      <circle cx="48" cy="16" r="5" fill="#FFD700" opacity="0.9"/>
      <text x="48" y="18" text-anchor="middle" font-size="5" fill="#5D3A1A" font-family="sans-serif" font-weight="bold">!</text>
    </svg>`,
    track: 'totalSpent',
    threshold: 1000000
  }
};

// Helper to get badge state
function getBadgeState(badgeId, stats) {
  const badge = BADGE_CATALOG[badgeId];
  if (!badge) return 'hidden';

  const statValue = stats[badge.track] || 0;
  const threshold = badge.threshold;

  // Milestones are secret - only show if actually earned (checked separately)
  if (badge.type === 'milestone') {
    return statValue >= threshold ? 'earned' : 'hidden';
  }

  if (statValue >= threshold) return 'earned';
  if (statValue > 0) return 'in-progress';
  return 'hidden';
}

function getBadgeProgress(badgeId, stats) {
  const badge = BADGE_CATALOG[badgeId];
  if (!badge) return null;
  
  const statValue = stats[badge.track] || 0;
  const threshold = badge.threshold;
  
  return {
    current: statValue,
    needed: threshold,
    percent: Math.min(100, (statValue / threshold) * 100)
  };
}

// Export for app.js
if (typeof window !== 'undefined') {
  window.BADGE_CATALOG = BADGE_CATALOG;
  window.getBadgeState = getBadgeState;
  window.getBadgeProgress = getBadgeProgress;
}
