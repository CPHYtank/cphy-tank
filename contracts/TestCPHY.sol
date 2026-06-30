// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title TestCPHY
 * @dev Test ERC20 token for CPHY Tank beta on Base Sepolia
 * 
 * Features:
 * - Mintable by owner (faucet wallet) for unlimited test supply
 * - Pausable: Emergency stop for minting
 * - Ownable2Step: Two-step ownership transfer prevents accidental lockout
 * - No burn: Not needed for testnet faucet token
 * 
 * Deployment:
 * 1. Deploy with deployer wallet
 * 2. Mint initial supply to deployer (10M tokens)
 * 3. Transfer ownership to faucet wallet (two-step: propose + accept)
 * 4. Faucet backend uses owner wallet to mint on demand
 */
contract TestCPHY is ERC20, Ownable2Step, Pausable {
    
    /// @notice Emitted when owner mints tokens
    /// @param to Recipient address
    /// @param amount Amount minted (in wei)
    event TokensMinted(address indexed to, uint256 amount);
    
    /// @notice Initial supply: 10 million tokens
    uint256 public constant INITIAL_SUPPLY = 10_000_000 * 10 ** 18;
    
    /**
     * @dev Constructor mints initial supply to deployer
     * Deployer becomes initial owner
     */
    constructor() ERC20("Test CPHY", "tCPHY") Ownable(msg.sender) {
        _mint(msg.sender, INITIAL_SUPPLY);
    }

    /**
     * @dev Mint tokens to a specific address. Only owner can call.
     * Requires contract to not be paused.
     * @param to Address to mint tokens to
     * @param amount Amount of tokens to mint (in wei, accounting for decimals)
     */
    function mint(address to, uint256 amount) external onlyOwner whenNotPaused {
        require(to != address(0), "TestCPHY: cannot mint to zero address");
        require(amount > 0, "TestCPHY: amount must be greater than zero");
        
        _mint(to, amount);
        emit TokensMinted(to, amount);
    }

    /**
     * @dev Get owner's token balance (faucet reserve)
     * @return uint256 Owner's balance in wei
     */
    function ownerBalance() external view returns (uint256) {
        return balanceOf(owner());
    }
    
    /**
     * @dev Get total supply information
     * @return current Current total supply
     * @return initial Initial supply at deployment
     */
    function supplyInfo() external view returns (uint256 current, uint256 initial) {
        return (totalSupply(), INITIAL_SUPPLY);
    }
    
    // ====================
    // EMERGENCY CONTROLS
    // ====================
    
    /**
     * @dev Pause all minting operations
     * Can only be called by owner
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    /**
     * @dev Unpause minting operations
     * Can only be called by owner
     */
    function unpause() external onlyOwner {
        _unpause();
    }
}