# CPHY Quarterly Lock Contract — Design Specification

## Table of Contents

1. Overview & Architecture
2. Contract Specification
3. Data Structures
4. Functions
5. Events
6. Error Handling
7. Security Considerations
8. Integration with CPHY Tank
9. Testing Plan
10. Deployment Plan

---

## 1. Overview & Architecture

### Purpose

The `QuarterlyLock` contract is a token sink that receives CPHY from the CPHY Tank community game. It:

1. **Splits incoming tokens:** 10% to treasury, 90% to a time-locked vault
2. **Organizes by calendar quarter:** Q3 2026, Q4 2026, Q1 2027, etc.
3. **Enforces a 1-year lock:** Deposits made in Q3 2026 unlock Q3 2027
4. **Releases to DAO:** After 1 year, anyone can trigger the release to send that quarter's tokens to the DAO

### Design Philosophy

- **Transparent:** Anyone can view locked amounts per quarter
- **Permissionless:** Anyone can trigger a release after the lock period
- **Simple:** One contract, minimal external calls, no complex math
- **Upgradeable:** No proxy pattern (not needed). If changes are needed, deploy a new contract and migrate

### Token Flow Diagram

```
User Action in Tank (buy fish, feed, tip, upgrade)
        ↓
Backend instructs user to send CPHY to QuarterlyLock
        ↓
User sends N CPHY to QuarterlyLock.deposit(N)
        ↓
Contract instantly:
  ├── 10% of N → treasury wallet
  └── 90% of N → held in contract for that quarter
        ↓
1 year passes
        ↓
Anyone calls QuarterlyLock.release(quarterNumber)
        ↓
90% tokens → DAO address
  event Released(quarter, amount, daoAddress)
```

### Why One Contract?

- **Treasury split is instant:** No need for a separate treasury contract
- **Locking is the same contract:** The contract holds tokens until release
- **Release is permissionless:** No admin action needed after deployment
- **Gas efficient:** One external call per deposit, no cross-contract calls

---

## 2. Contract Specification

### Solidity Version

`pragma solidity ^0.8.20;`

### Dependencies (OpenZeppelin v5.0+)

| Import | Purpose |
|--------|---------|
| `@openzeppelin/contracts/token/ERC20/IERC20.sol` | Standard ERC20 interface |
| `@openzeppelin/contracts/access/Ownable2Step.sol` | Two-step ownership transfer |
| `@openzeppelin/contracts/utils/Pausable.sol` | Emergency pause for deposits |
| `@openzeppelin/contracts/utils/ReentrancyGuard.sol` | Protect deposit/release from reentrancy |

### Inheritance

```solidity
contract QuarterlyLock is Ownable2Step, Pausable, ReentrancyGuard {
    // ... implementation
}
```

### State Variables

```solidity
// Core addresses
address public treasury;          // 10% goes here (operational costs)
address public daoAddress;          // 90% goes here after lock
IERC20 public cphyToken;           // CPHY token contract address

// Quarter tracking (uint256 format: 20263 = Q3 2026, 20264 = Q4 2026, etc.)
mapping(uint256 => uint256) public lockedAmount;  // quarter => amount in wei
mapping(uint256 => bool) public released;          // quarter => has been released

// Quarter metadata (for frontend display)
mapping(uint256 => uint256) public totalDeposited;    // quarter => total deposited (before split)
mapping(uint256 => uint256) public treasuryCollected;   // quarter => 10% collected

// Constants
uint256 public constant TREASURY_SPLIT = 10;    // 10%
uint256 public constant LOCK_SPLIT = 90;       // 90%
uint256 public constant RELEASE_DELAY = 365 days; // 1 year lock
```

---

## 3. Data Structures

### Quarter Number Format

A quarter is encoded as a uint256: `YYYYQ` where `Q` is the quarter number (1-4).

| Quarter | Number | Date Range |
|---------|--------|------------|
| Q3 2026 | 20263 | Jul 1, 2026 - Sep 30, 2026 |
| Q4 2026 | 20264 | Oct 1, 2026 - Dec 31, 2026 |
| Q1 2027 | 20271 | Jan 1, 2027 - Mar 31, 2027 |
| Q2 2027 | 20272 | Apr 1, 2027 - Jun 30, 2027 |
| Q3 2027 | 20273 | Jul 1, 2027 - Sep 30, 2027 |
| ... | ... | ... |

**Helper function to calculate current quarter from block timestamp:**

```solidity
function getCurrentQuarter() public view returns (uint256) {
    uint256 timestamp = block.timestamp;
    uint256 year = (timestamp / 365 days) + 1970; // Approximate, use a more precise method
    uint256 month = (timestamp % 365 days) / 30 days; // Approximate
    
    uint256 quarter;
    if (month <= 2) quarter = 1;      // Jan-Mar
    else if (month <= 5) quarter = 2; // Apr-Jun
    else if (month <= 8) quarter = 3; // Jul-Sep
    else quarter = 4;                 // Oct-Dec
    
    return year * 10 + quarter;
}
```

**Note:** For production, use a more precise timestamp-to-quarter calculation or hardcode quarter boundaries.

### Release Schedule

```solidity
function getReleaseTimestamp(uint256 quarter) public pure returns (uint256) {
    // Q3 2026 (20263) unlocks on Oct 1, 2027
    // Q4 2026 (20264) unlocks on Jan 1, 2028
    // etc.
    
    uint256 year = quarter / 10;
    uint256 q = quarter % 10;
    
    // Unlock is 1 year after quarter end
    // Q3 ends Sep 30, unlocks Oct 1 of next year
    // Q4 ends Dec 31, unlocks Jan 1 of next year (year+2)
    
    if (q == 1) return timestampFromDate(year + 1, 4, 1);  // Apr 1
    if (q == 2) return timestampFromDate(year + 1, 7, 1);  // Jul 1
    if (q == 3) return timestampFromDate(year + 1, 10, 1); // Oct 1
    if (q == 4) return timestampFromDate(year + 2, 1, 1);  // Jan 1
    
    revert InvalidQuarter(quarter);
}
```

---

## 4. Functions

### Constructor

```solidity
constructor(
    address _cphyToken,
    address _treasury,
    address _daoAddress
) Ownable(msg.sender) {
    require(_cphyToken != address(0), "Zero address: CPHY token");
    require(_treasury != address(0), "Zero address: treasury");
    require(_daoAddress != address(0), "Zero address: DAO");
    
    cphyToken = IERC20(_cphyToken);
    treasury = _treasury;
    daoAddress = _daoAddress;
}
```

### Core Functions

#### `deposit(uint256 amount)`

**Purpose:** Receive tokens from a user and split between treasury and lock.

**Access:** Public (anyone can call)

**Modifiers:** `whenNotPaused`, `nonReentrant`

**Logic:**
```solidity
function deposit(uint256 amount) external whenNotPaused nonReentrant {
    require(amount > 0, "Amount must be > 0");
    
    uint256 quarter = getCurrentQuarter();
    
    // Calculate split
    uint256 toTreasury = (amount * TREASURY_SPLIT) / 100;
    uint256 toLock = amount - toTreasury;
    
    // Transfer tokens from user to contract
    require(
        cphyToken.transferFrom(msg.sender, address(this), amount),
        "Transfer failed"
    );
    
    // Send 10% to treasury immediately
    if (toTreasury > 0) {
        require(cphyToken.transfer(treasury, toTreasury), "Treasury transfer failed");
    }
    
    // Record lock
    lockedAmount[quarter] += toLock;
    totalDeposited[quarter] += amount;
    treasuryCollected[quarter] += toTreasury;
    
    emit Deposited(quarter, msg.sender, amount, toTreasury, toLock);
}
```

**Why `transferFrom`:** The user must approve the QuarterlyLock contract to spend their CPHY. This is standard ERC20.

**Why `nonReentrant`:** Even though the contract only does `transferFrom` and `transfer`, it's good practice to guard against reentrancy if a malicious token is ever used.

---

#### `release(uint256 quarter)`

**Purpose:** Release a quarter's locked tokens to the DAO after the 1-year lock period.

**Access:** Public (anyone can call)

**Modifiers:** `nonReentrant`

**Logic:**
```solidity
function release(uint256 quarter) external nonReentrant {
    require(!released[quarter], "Already released");
    require(lockedAmount[quarter] > 0, "Nothing to release");
    require(
        block.timestamp >= getReleaseTimestamp(quarter),
        "Lock period not over"
    );
    
    uint256 amount = lockedAmount[quarter];
    released[quarter] = true;
    
    require(cphyToken.transfer(daoAddress, amount), "DAO transfer failed");
    
    emit Released(quarter, amount, daoAddress);
}
```

**Why anyone can call:** This is a key design decision. Making it permissionless:
- Prevents admin key risk (no single point of failure)
- Creates a transparent, trustless mechanism
- Anyone can be the "hero" who triggers the release
- Incentivizes the community to monitor and trigger releases

**Gas considerations:** `release()` costs ~50k gas. The caller pays gas but gets nothing in return. This is fine for a community member or a bot that monitors and triggers releases automatically.

---

#### `canRelease(uint256 quarter)`

**Purpose:** View function to check if a quarter is ready for release.

```solidity
function canRelease(uint256 quarter) external view returns (bool) {
    if (released[quarter]) return false;
    if (lockedAmount[quarter] == 0) return false;
    return block.timestamp >= getReleaseTimestamp(quarter);
}
```

---

#### `getQuarterInfo(uint256 quarter)`

**Purpose:** View function to get all data about a quarter for frontend display.

```solidity
function getQuarterInfo(uint256 quarter) external view returns (
    uint256 totalDepositedAmount,
    uint256 treasuryAmount,
    uint256 lockedAmount,
    uint256 releaseTimestamp,
    bool isReleased,
    bool canReleaseNow
) {
    return (
        totalDeposited[quarter],
        treasuryCollected[quarter],
        lockedAmount[quarter],
        getReleaseTimestamp(quarter),
        released[quarter],
        canRelease(quarter)
    );
}
```

---

### Admin Functions (Owner Only)

#### `setTreasury(address newTreasury)`

```solidity
function setTreasury(address newTreasury) external onlyOwner {
    require(newTreasury != address(0), "Zero address");
    address oldTreasury = treasury;
    treasury = newTreasury;
    emit TreasuryUpdated(oldTreasury, newTreasury);
}
```

**Use case:** If the treasury wallet is compromised or needs to change.

---

#### `setDaoAddress(address newDaoAddress)`

```solidity
function setDaoAddress(address newDaoAddress) external onlyOwner {
    require(newDaoAddress != address(0), "Zero address");
    address oldDao = daoAddress;
    daoAddress = newDaoAddress;
    emit DaoAddressUpdated(oldDao, newDaoAddress);
}
```

**Use case:** If the DAO address changes (e.g., new DAO deployment, migration).

**Note:** This only affects future releases. Already released quarters sent to the old DAO. This is intentional — the DAO can't be retroactively changed.

---

#### `pause()` / `unpause()`

```solidity
function pause() external onlyOwner {
    _pause();
}

function unpause() external onlyOwner {
    _unpause();
}
```

**Use case:** Emergency pause if a bug is discovered. `deposit()` is blocked while paused. `release()` remains callable (since it doesn't accept new tokens, just sends locked ones out).

---

#### `recoverERC20(address token, uint256 amount)`

```solidity
function recoverERC20(address token, uint256 amount) external onlyOwner {
    require(token != address(cphyToken), "Cannot recover CPHY");
    IERC20(token).transfer(owner(), amount);
}
```

**Use case:** If someone accidentally sends a different ERC20 to the contract, the owner can recover it. Cannot recover CPHY (would break the lock accounting).

---

## 5. Events

```solidity
event Deposited(
    uint256 indexed quarter,
    address indexed sender,
    uint256 totalAmount,
    uint256 toTreasury,
    uint256 toLock
);

event Released(
    uint256 indexed quarter,
    uint256 amount,
    address indexed daoAddress
);

event TreasuryUpdated(
    address indexed oldTreasury,
    address indexed newTreasury
);

event DaoAddressUpdated(
    address indexed oldDao,
    address indexed newDao
);
```

**Why `indexed`:**
- `quarter`: Frontend can filter all events for a specific quarter
- `sender`: Frontend can show user's deposit history
- `daoAddress`: Verifies the correct DAO received the tokens

**Event monitoring:**
- Frontend subscribes to `Deposited` events to show real-time stats
- Backend monitors `Released` events to track DAO funding
- Analytics tools use `Deposited` to build spending dashboards

---

## 6. Error Handling

### Custom Errors (Solidity 0.8.4+)

```solidity
error InvalidQuarter(uint256 quarter);
error LockNotExpired(uint256 quarter, uint256 currentTime, uint256 releaseTime);
error AlreadyReleased(uint256 quarter);
error NothingToRelease(uint256 quarter);
error TransferFailed(address from, address to, uint256 amount);
error ZeroAddress(string param);
```

**Why custom errors:** Cheaper gas than `require` strings. In production, use custom errors.

### Legacy `require` Messages (for readability)

```solidity
require(amount > 0, "Amount must be > 0");
require(!released[quarter], "Already released");
require(block.timestamp >= getReleaseTimestamp(quarter), "Lock not expired");
require(cphyToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
```

**Recommendation:** Use custom errors for production. Use `require` strings for initial testnet deployment (easier debugging).

---

## 7. Security Considerations

### Threat Model

| Threat | Risk | Mitigation |
|--------|------|------------|
| Owner steals locked funds | Medium | Two-step ownership transfer; no direct withdraw function |
| Owner changes DAO address to self | Medium | Two-step ownership; can only change future DAO, not past |
| Reentrancy in deposit | Low | `nonReentrant` modifier; token is known (CPHY) |
| Reentrancy in release | Low | `nonReentrant` modifier; token is known |
| User sends wrong token | Low | `transferFrom` only works for CPHY; other tokens are ignored |
| DOS by calling release repeatedly | Very Low | `released[quarter]` flag prevents re-execution |
| Gas griefing (sending tiny amounts) | Very Low | No minimum deposit; gas costs are on user |

### Owner Privileges (Key Risk)

**What the owner CAN do:**
- Change treasury address (affects future deposits)
- Change DAO address (affects future releases)
- Pause/unpause deposits
- Recover non-CPHY tokens
- Transfer ownership (two-step)

**What the owner CANNOT do:**
- Withdraw locked tokens (no function exists)
- Release early (timestamp check)
- Change the split percentage (hardcoded constants)
- Retroactively change DAO for released quarters

### Recommended Owner Setup

- Use a **multisig wallet** (e.g., Gnosis Safe) for the owner
- 2-of-3 or 3-of-5 signers
- Include yourself and 2 trusted community members

### Renounce Ownership?

After the contract is fully configured and verified:
```solidity
function renounceOwnership() public override onlyOwner {
    super.renounceOwnership();
}
```

**Pros:** No more admin risk, fully immutable.

**Cons:** Can't update treasury/DAO if they change. Can't recover accidentally sent tokens.

**Recommendation:** Don't renounce until the tank is mature and the DAO is stable. The owner privileges are minimal and useful.

---

## 8. Integration with CPHY Tank

### Backend Changes Required

#### 1. Update `.env`

```bash
# Old: Treasury wallet receives everything
# TREASURY_WALLET=0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3

# New: QuarterlyLock contract receives deposits
QUARTERLY_LOCK_CONTRACT=0x...
TREASURY_WALLET=0x8cF0deeB7F4AA0254343650dD4854A4b97B53DA3
```

#### 2. Update Transaction Flow

**Current flow (backend):**
```
User wants to buy fish →
Backend says "send 1,000 CPHY to TREASURY_WALLET" →
User sends tx →
Backend verifies tx on-chain →
Backend records in DB
```

**New flow:**
```
User wants to buy fish →
Backend says "send 1,000 CPHY to QUARTERLY_LOCK_CONTRACT" →
User sends tx →
Backend verifies tx on-chain →
Backend records in DB
Contract automatically splits 10/90
```

#### 3. Update Frontend Instructions

When user clicks "Buy Fish":
- Frontend shows: "Send 1,000 CPHY to [QuarterlyLock Address]"
- User sends via wallet
- Frontend polls for tx confirmation
- Backend verifies the tx was to QuarterlyLock (not just any address)

#### 4. Frontend Stats Display

New frontend features to add:
- **Total Locked:** Sum of all `lockedAmount` across all quarters
- **Next Unlock:** Shows the next quarter that will unlock and how much
- **Your Contribution:** Sum of user's deposits per quarter
- **Quarterly Breakdown:** Table showing deposits, lock amounts, release dates

### Frontend API Integration

New frontend endpoints to call:

```javascript
// Get total locked across all quarters
const totalLocked = await fetch(`${API_URL}/api/lock/total-locked`);

// Get next unlock
const nextUnlock = await fetch(`${API_URL}/api/lock/next-unlock`);

// Get user's deposits
const userDeposits = await fetch(`${API_URL}/api/lock/user-deposits?wallet=${currentUser}`);

// Get all quarters info
const quarters = await fetch(`${API_URL}/api/lock/quarters`);
```

### Backend API Routes (New)

```javascript
// Get total locked CPHY
app.get('/api/lock/total-locked', (req, res) => {
  const totalLocked = // call contract.lockedAmount(quarter) for all quarters
  res.json({ totalLocked });
});

// Get next upcoming unlock
app.get('/api/lock/next-unlock', (req, res) => {
  const nextQuarter = // find first quarter where !released and canRelease
  res.json({ 
    quarter: nextQuarter,
    amount: // lockedAmount[nextQuarter],
    releaseDate: // getReleaseTimestamp(nextQuarter),
    daysUntil: // calculate days
  });
});

// Get all quarters with info
app.get('/api/lock/quarters', (req, res) => {
  const quarters = // fetch all quarters from contract
  res.json({ quarters });
});
```

---

## 9. Testing Plan

### Unit Tests (Foundry)

| Test | Description | Expected |
|------|-------------|----------|
| `testDeposit` | Deposit 1000 CPHY | 100 to treasury, 900 locked |
| `testDepositPaused` | Deposit while paused | Revert with `EnforcedPause` |
| `testReleaseEarly` | Release Q3 2026 before 1 year | Revert with `LockNotExpired` |
| `testReleaseOnTime` | Release after 1 year | 900 to DAO, `Released` event |
| `testReleaseTwice` | Release same quarter twice | Revert with `AlreadyReleased` |
| `testSetTreasury` | Owner changes treasury | New treasury set, event emitted |
| `testSetTreasuryNotOwner` | Non-owner changes treasury | Revert with `OwnableUnauthorizedAccount` |
| `testQuarterCalculation` | Verify getCurrentQuarter() | Matches current date |
| `testZeroAmount` | Deposit 0 | Revert with `Amount must be > 0` |
| `testZeroAddress` | Deploy with zero address | Revert with `Zero address` |

### Integration Tests (Base Sepolia)

1. **Deploy contract** with test CPHY token
2. **Deposit from test wallet** → verify 10/90 split
3. **Fast-forward time** (Foundry cheatcode: `vm.warp`) to 1 year
4. **Release quarter** → verify DAO receives tokens
5. **Frontend integration** → verify stats display correctly

### Mainnet Fork Testing

1. Fork Base mainnet at recent block
2. Deploy contract using real CPHY token address
3. Test with real CPHY (using a whale account or minting)
4. Verify gas costs and event emission
5. Run all unit tests on forked chain

---

## 10. Deployment Plan

### Phase 1: Testnet (Base Sepolia)

**Week 1: Contract Development**
- Write contract
- Write unit tests (Foundry)
- Run test suite locally
- Fix any bugs

**Week 2: Testnet Deployment**
- Deploy `QuarterlyLock` to Base Sepolia
- Deploy with:
  - `cphyToken`: tCPHY address (0xC5B4f6a56a734CBA957312bd4C30359Eae3246e4)
  - `treasury`: Your testnet wallet
  - `daoAddress`: Any testnet wallet (placeholder)
- Integrate with tank on testnet
- Test full flow: buy fish → deposit → release

**Week 3: Community Testing**
- Invite beta testers
- Monitor deposits and events
- Collect feedback on gas costs, UX
- Verify release mechanics work

### Phase 2: Mainnet (Base)

**Week 4: Pre-deployment**
- Audit contract (or self-audit with checklist)
- Deploy to mainnet with:
  - `cphyToken`: Real CPHY token address
  - `treasury`: Your mainnet treasury wallet
  - `daoAddress`: DAO mainnet address (or placeholder if DAO not ready)
- Set up event monitoring (e.g., Tenderly, Alchemy webhooks)
- Set up frontend integration

**Week 5: Launch**
- Announce to community
- Monitor deposits and gas usage
- Monitor for any issues
- Be ready to pause if needed

### Deployment Checklist

- [ ] Contract written and reviewed
- [ ] Unit tests pass (100% coverage)
- [ ] Testnet deployment successful
- [ ] Integration tests pass
- [ ] Gas estimates calculated
- [ ] Mainnet deployment parameters ready
- [ ] Frontend integration ready
- [ ] Monitoring setup (events, alerts)
- [ ] Emergency pause plan (multisig owner)
- [ ] Community communication ready

---

## Appendix: Gas Estimates

| Function | Gas Cost (approx) | Notes |
|----------|-------------------|-------|
| `deposit()` | ~70,000 | Two ERC20 transfers + storage writes |
| `release()` | ~50,000 | One ERC20 transfer + storage update |
| `setTreasury()` | ~30,000 | Single storage write |
| `setDaoAddress()` | ~30,000 | Single storage write |
| `pause()` | ~30,000 | Single storage write |
| `getQuarterInfo()` | ~5,000 | View function (no state change) |
| `canRelease()` | ~3,000 | View function (no state change) |

**Total contract deployment:** ~1,200,000 gas

**At 0.1 gwei on Base:** ~$0.12 per deposit, ~$0.08 per release, ~$2.40 to deploy.

---

## Appendix: Full Contract Interface

```solidity
interface IQuarterlyLock {
    // Events
    event Deposited(uint256 indexed quarter, address indexed sender, uint256 totalAmount, uint256 toTreasury, uint256 toLock);
    event Released(uint256 indexed quarter, uint256 amount, address indexed daoAddress);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event DaoAddressUpdated(address indexed oldDao, address indexed newDao);
    
    // View functions
    function cphyToken() external view returns (address);
    function treasury() external view returns (address);
    function daoAddress() external view returns (address);
    function lockedAmount(uint256 quarter) external view returns (uint256);
    function released(uint256 quarter) external view returns (bool);
    function totalDeposited(uint256 quarter) external view returns (uint256);
    function treasuryCollected(uint256 quarter) external view returns (uint256);
    function getCurrentQuarter() external view returns (uint256);
    function getReleaseTimestamp(uint256 quarter) external view returns (uint256);
    function canRelease(uint256 quarter) external view returns (bool);
    function getQuarterInfo(uint256 quarter) external view returns (uint256, uint256, uint256, uint256, bool, bool);
    
    // Core functions
    function deposit(uint256 amount) external;
    function release(uint256 quarter) external;
    
    // Admin functions
    function setTreasury(address newTreasury) external;
    function setDaoAddress(address newDaoAddress) external;
    function pause() external;
    function unpause() external;
    function recoverERC20(address token, uint256 amount) external;
}
```

---

## Next Steps

1. **Review this design** — Make sure it matches your vision
2. **Decide on DAO address** — What address to use for the DAO (can be placeholder for now)
3. **Write the contract** — Based on this spec
4. **Test on Sepolia** — Deploy with tCPHY and test with the tank
5. **Deploy to mainnet** — When ready for production

This document is the complete blueprint. When you're ready to write the actual Solidity code, this spec is all you need.
