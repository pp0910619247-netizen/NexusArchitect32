// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface INexMintable {
    function mint(address to, uint256 amount) external;
}

/// @title Commit/reveal miner coordination and Genesis Era rewards.
/// @dev Anti-front-running contract:
///      - the owner stores `keccak256(abi.encode(height, answerPlain, salt))` as
///        the problem commitment; the secret salt keeps the answer hidden,
///      - miners commit `keccak256(abi.encode(height, msg.sender, answerPlain,
///        minerSalt))` — seeded with their own secret salt, so neither the
///        answer nor the commitment can be copied, brute-forced, or replayed
///        across heights, and
///      - {closeBlock} reveals the plaintext + salt and re-derives every
///        commitment on-chain, so nobody — including the owner — can pick a
///        winner who never committed to the correct answer.
contract NexusMining is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    uint256 public constant GENESIS_START = 1;
    uint256 public constant GENESIS_END = 10_000;
    uint256 public constant HALVING_INTERVAL = 1_000;
    uint256 public constant INITIAL_REWARD = 1_051 ether;
    uint256 public constant GENESIS_CAP = 2_100_000 ether;
    uint256 public constant BPS = 10_000;
    uint256 public constant IMPACT_BPS = 1_000;
    uint256 public constant WINNER_BPS = 4_000;
    uint256 public constant POLYGON_MAINNET_CHAIN_ID = 137;
    INexMintable public immutable mintable;
    IERC20 public immutable paymentToken;
    address public immutable treasury;

    /// @notice Chain id this deployment is bound to (immutably Mainnet).
    uint256 public immutable chainIdBound;

    struct Problem {
        bytes32 answerCommitHash;
        bool committed;
        bool closed;
        bytes32 answerHash;
        bytes32 salt;
    }

    struct RewardSplit {
        uint256 impactFirst;
        uint256 winnerAmount;
        uint256 minersPool;
    }
    mapping(uint256 => Problem) public problems;
    mapping(uint256 => mapping(address => bytes32)) public answers;
    mapping(uint256 => mapping(address => uint64)) public answerTimestamps;
    bool public teamVestingFunded;
    uint256 public totalMiningMinted;

    constructor(address initialOwner, address tokenAddress, address treasuryAddress) Ownable(initialOwner) {
        if (tokenAddress == address(0) || treasuryAddress == address(0)) revert InvalidAddress();
        chainIdBound = block.chainid;
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        mintable = INexMintable(tokenAddress);
        paymentToken = IERC20(tokenAddress);
        treasury = treasuryAddress;
    }

    /// @notice Canonical problem commitment: keccak256(abi.encode(height, answerPlain, salt)).
    /// @dev Public and pure so any observer can verify the reveal. Never commit
    ///      a raw answer hash without the salt — the salt is what hides the answer.
    function commitFor(uint256 height, string memory answerPlain, bytes32 salt) public pure returns (bytes32) {
        return keccak256(abi.encode(height, answerPlain, salt));
    }

    /// @notice Canonical miner commitment: keccak256(abi.encode(height, miner, answerPlain, minerSalt)).
    /// @dev `minerSalt` is chosen by the miner and stays secret until close; it
    ///      stops observers from brute-forcing the answer out of a submission.
    function minerCommitFor(uint256 height, address miner, string memory answerPlain, bytes32 minerSalt)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(height, miner, answerPlain, minerSalt));
    }

    /// @notice Stores the problem commitment for an upcoming block. `answerCommitHash`
    ///         must be `commitFor(height, answerPlain, salt)` computed off-chain.
    function commitProblem(uint256 height, bytes32 answerCommitHash) external onlyOwner whenNotPaused {
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        if (height < GENESIS_START || height > GENESIS_END || answerCommitHash == bytes32(0)) revert InvalidProblem();
        Problem storage problem = problems[height];
        if (problem.committed) revert AlreadyCommitted();
        problem.answerCommitHash = answerCommitHash;
        problem.committed = true;
        emit ProblemCommitted(height, answerCommitHash);
    }

    /// @notice Commits a hidden solution to the open problem.
    /// @dev Submit `minerCommitFor(height, msg.sender, answerPlain, minerSalt)`.
    ///      The contract cannot verify it before close by design — verification
    ///      happens on reveal, and the binding stops copied submissions cold.
    function submitAnswer(uint256 height, bytes32 minerCommit) external whenNotPaused {
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        Problem storage problem = problems[height];
        if (!problem.committed || problem.closed) revert ProblemUnavailable();
        if (minerCommit == bytes32(0)) revert AnswerMismatch();
        if (answers[height][msg.sender] != bytes32(0)) revert AlreadySubmitted();
        answers[height][msg.sender] = minerCommit;
        answerTimestamps[height][msg.sender] = uint64(block.timestamp);
        emit AnswerSubmitted(height, msg.sender, minerCommit, uint64(block.timestamp));
    }

    /// @notice Funds the fixed team allocation once, without consuming the Genesis mining cap.
    function fundTeamVesting(address vesting) external onlyOwner nonReentrant {
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        if (vesting == address(0)) revert InvalidDistribution();
        if (teamVestingFunded) revert AlreadyFunded();
        teamVestingFunded = true;
        mintable.mint(vesting, 4_200_000 ether);
    }

    /// @notice Reveals the answer and pays the winner + miners.
    /// @dev Re-derives the problem commitment and every listed miner commitment
    ///      (including the winner's) from the revealed plaintext and salts.
    ///      Any mismatch reverts, so rewards can only go to provable solvers.
    function closeBlock(
        uint256 height,
        string calldata answerPlain,
        bytes32 salt,
        address winner,
        address[] calldata miners,
        uint256[] calldata weights,
        bytes32[] calldata minerSalts
    ) external onlyOwner nonReentrant whenNotPaused {
        if (block.chainid != POLYGON_MAINNET_CHAIN_ID) revert ChainMismatch();
        Problem storage problem = problems[height];
        if (!problem.committed || problem.closed || salt == bytes32(0) || winner == address(0)) revert InvalidClose();
        if (miners.length == 0 || miners.length != weights.length || miners.length != minerSalts.length) {
            revert InvalidDistribution();
        }
        if (commitFor(height, answerPlain, salt) != problem.answerCommitHash) revert AnswerMismatch();
        uint256 totalWeight;
        bool winnerVerified;
        for (uint256 i; i < miners.length; ++i) {
            address miner = miners[i];
            if (miner == address(0) || weights[i] == 0) revert InvalidDistribution();
            bytes32 submitted = answers[height][miner];
            if (submitted == bytes32(0) || submitted != minerCommitFor(height, miner, answerPlain, minerSalts[i])) {
                revert InvalidDistribution();
            }
            for (uint256 j; j < i; ++j) {
                if (miners[j] == miner) revert DuplicateMiner();
            }
            if (miner == winner) winnerVerified = true;
            totalWeight += weights[i];
        }
        if (totalWeight == 0) revert InvalidDistribution();
        if (!winnerVerified) revert WinnerHasNoCorrectAnswer();
        uint256 reward = blockReward(height);
        RewardSplit memory split = _splitReward(reward);
        problem.closed = true;
        problem.answerHash = problem.answerCommitHash;
        problem.salt = salt;
        if (totalMiningMinted + reward > GENESIS_CAP) revert GenesisCapExceeded();
        totalMiningMinted += reward;
        mintable.mint(address(this), reward);
        uint256 distributed = _payMiners(miners, weights, totalWeight, split.minersPool);
        uint256 impactAmount = split.impactFirst + (split.minersPool - distributed);
        paymentToken.safeTransfer(treasury, impactAmount);
        paymentToken.safeTransfer(winner, split.winnerAmount);
        emit AnswerRevealed(height, answerPlain, salt);
        emit BlockClosed(height, winner, split.winnerAmount, split.minersPool, impactAmount);
    }

    function rewardSplit(uint256 height) external pure returns (RewardSplit memory split) {
        return _splitReward(blockReward(height));
    }

    function _splitReward(uint256 reward) private pure returns (RewardSplit memory split) {
        split.impactFirst = (reward * IMPACT_BPS) / BPS;
        uint256 remaining = reward - split.impactFirst;
        split.winnerAmount = (remaining * WINNER_BPS) / BPS;
        split.minersPool = remaining - split.winnerAmount;
    }

    function _payMiners(address[] calldata miners, uint256[] calldata weights, uint256 totalWeight, uint256 pool)
        private
        returns (uint256 distributed)
    {
        for (uint256 i; i < miners.length; ++i) {
            uint256 amount = (pool * weights[i]) / totalWeight;
            distributed += amount;
            paymentToken.safeTransfer(miners[i], amount);
        }
    }

    /// @notice Bounded halving schedule; no loop and Genesis heights only.
    function blockReward(uint256 height) public pure returns (uint256) {
        if (height < GENESIS_START || height > GENESIS_END) revert InvalidBlock();
        uint256 era = (height - 1) / HALVING_INTERVAL;
        uint256 reward = INITIAL_REWARD >> era;
        if (era == 0) return reward;
        return reward + ((INITIAL_REWARD >> (era - 1)) & 1);
    }

    function pause() external onlyOwner {
        if (block.chainid != chainIdBound) revert ChainMismatch();
        _pause();
    }

    function unpause() external onlyOwner {
        if (block.chainid != chainIdBound) revert ChainMismatch();
        _unpause();
    }
    event ProblemCommitted(uint256 indexed height, bytes32 answerCommitHash);
    event AnswerSubmitted(uint256 indexed height, address indexed miner, bytes32 minerCommit, uint64 timestamp);
    event AnswerRevealed(uint256 indexed height, string answerPlain, bytes32 salt);
    event BlockClosed(
        uint256 indexed height, address indexed winner, uint256 winnerAmount, uint256 minersTotal, uint256 impactAmount
    );
    error InvalidProblem();
    error AlreadyCommitted();
    error ProblemUnavailable();
    error AnswerMismatch();
    error AlreadySubmitted();
    error InvalidClose();
    error InvalidDistribution();
    error WinnerHasNoCorrectAnswer();
    error DuplicateMiner();
    error InvalidBlock();
    error AlreadyFunded();
    error GenesisCapExceeded();
    error ChainMismatch();
    error InvalidAddress();
}
