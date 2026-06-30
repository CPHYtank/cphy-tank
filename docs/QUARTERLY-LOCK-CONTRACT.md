# CPHY Tank Quarterly Lock Contract Design

## Summary

You need **1 smart contract** for the MVP. Let's call it `QuarterlyLock`.

## What It Does

1. **Receives CPHY** from users when they buy fish, feed, tip, etc.
2. **Splits automatically:** 10% to your treasury, 90% held in lock
3. **Tracks by quarter** (Q3 2026, Q4 2026, etc.)
4. **Releases to DAO** after exactly 1 year (4 quarters later)
5. **Anyone can trigger release** — no admin needed, fully transparent

## Why Only 1 Contract?

The current flow:
```
User sends CPHY → Treasury Wallet → Backend verifies
```

New flow:
```
User sends CPHY → QuarterlyLock Contract → Splits 10/90 → 90% locked for 1 year
```

One contract handles everything. No need for a separate splitter or vault.

## Contract Spec

```solidity
contract QuarterlyLock {
    // Your treasury address (10% goes here)
    address public treasury;
    
    // DAO address (90% releases here after 1 year)
    address public daoAddress;
    
    // CPHY token contract
    IERC20 public token;
    
    // Track locked amounts by quarter
    // quarter is a uint: 20263 = Q3 2026, 20264 = Q4 2026, etc.
    mapping(uint256 => uint256) public lockedAmount;
    mapping(uint256 => bool) public released;
    
    // Events
    event Deposited(uint256 quarter, uint256 amount, uint256 toTreasury, uint256 toLock);
    event Released(uint256 quarter, uint256 amount, address toDao);
    
    // Deposit tokens for current quarter
    function deposit(uint256 amount) external;
    
    // Release a specific quarter's tokens (after 1 year)
    function release(uint256 quarter) external;
    
    // View: check if a quarter is eligible for release
    function canRelease(uint256 quarter) external view returns (bool);
    
    // Admin: update DAO address (emergency only)
    function setDaoAddress(address newDao) external onlyOwner;
    
    // Admin: update treasury address
    function setTreasury(address newTreasury) external onlyOwner;
}
```

## How Quarters Work

Each quarter is a number:
- `20263` = Q3 2026 (July-Sept)
- `20264` = Q4 2026 (Oct-Dec)
- `20271` = Q1 2027 (Jan-Mar)
- `20272` = Q2 2027 (Apr-Jun)
- etc.

The contract calculates the current quarter from `block.timestamp`.

## Release Timing

| Quarter | Deposited | Released To DAO | Can Release After |
|---------|-----------|-----------------|-------------------|
| Q3 2026 | Now | Oct 1, 2027 | `timestamp >= Oct 1, 2027` |
| Q4 2026 | Now | Jan 1, 2028 | `timestamp >= Jan 1, 2028` |
| Q1 2027 | Now | Apr 1, 2028 | `timestamp >= Apr 1, 2028` |

## User Flow

1. User buys fish in tank → backend says "send 1,000 CPHY to Lock Contract"
2. User sends 1,000 CPHY to `QuarterlyLock`
3. Contract instantly: sends 100 CPHY to your treasury, holds 900 CPHY
4. Contract records: `lockedAmount[20263] += 900`
5. 1 year later → anyone calls `release(20263)` → 900 CPHY sent to DAO

## Edge Cases Handled

- **What if DAO address changes?** → Admin can update (only owner)
- **What if no one calls release?** → Tokens stay locked, anyone can trigger it later
- **What if we want to pause?** → Add `Pausable` from OpenZeppelin
- **What about gas costs?** → `release()` is cheap (~50k gas). Anyone can call it.

## Optional: Add a Second Contract?

**Only if** you want to automate the backend further:

**Contract 2: TankTreasury** (simplified)
- Just a forwarding contract that holds nothing
- Receives CPHY → sends 10% to you → forwards 90% to `QuarterlyLock`

But honestly, the backend can just instruct users to send directly to `QuarterlyLock`. One contract is cleaner.

## My Recommendation

**1 contract for beta.** `QuarterlyLock`.

If the tank is successful, you can always add a second contract later (e.g., a staking contract, a rewards contract, etc.). But don't over-engineer before you know the demand.

## Next Steps

1. **You approve** this design
2. **I write the contract** (Solidity, ~200 lines)
3. **We test it** on Base Sepolia with the tank
4. **Deploy to Base mainnet** when ready

Want me to start writing it?
