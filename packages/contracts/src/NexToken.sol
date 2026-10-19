// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Capped} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import {ERC20Pausable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title NEX token with mining-only inflation
/// @dev `pause()` freezes every transfer, mint and burn: `_update` enforces
///      `whenNotPaused` through {ERC20Pausable}, so the kill switch actually
///      stops token movement instead of being a no-op.
///      MAINNET ONLY: constructor and every `_update` refuses any chain but
///      Polygon Mainnet (137).
contract NexToken is ERC20Capped, AccessControl, Ownable2Step, ERC20Pausable, ReentrancyGuard {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    uint256 public constant CAP = 21_000_000 ether;
    uint256 public constant POLYGON_MAINNET_CHAIN_ID = 137;

    /// @notice Chain id this token is bound to (immutably Mainnet).
    uint256 public immutable chainIdBound;

    constructor(address initialOwner)
        ERC20("Nexus Architect", "NEX")
        ERC20Capped(21_000_000 ether)
        Ownable(initialOwner)
    {
        chainIdBound = block.chainid;
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);
    }

    /// @notice Mints newly mined NEX. The permanent minter role belongs to NexusMining.
    function mint(address to, uint256 amount) external onlyRole(MINTER_ROLE) whenNotPaused nonReentrant {
        if (to == address(0)) revert InvalidReceiver();
        if (totalSupply() + amount > CAP) revert CapExceeded();
        _mint(to, amount);
    }

    /// @notice Pauses all token transfers and minting.
    function pause() external onlyOwner {
        if (block.chainid != chainIdBound) revert ChainMismatch();
        _pause();
    }

    /// @notice Resumes all token transfers and minting.
    function unpause() external onlyOwner {
        if (block.chainid != chainIdBound) revert ChainMismatch();
        _unpause();
    }

    /// @dev Wires the pausable kill switch and the cap into the single
    ///      transfer/mint/burn hook (OZ v5 pattern).
    function _update(address from, address to, uint256 value)
        internal
        override(ERC20Capped, ERC20Pausable)
    {
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        super._update(from, to, value);
    }

    error InvalidReceiver();
    error CapExceeded();
    error ChainMismatch();
}
