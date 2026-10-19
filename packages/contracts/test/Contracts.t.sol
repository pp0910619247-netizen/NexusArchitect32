// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {NexToken} from "../src/NexToken.sol";
import {NexusMining} from "../src/NexusMining.sol";
import {ImpactTreasury} from "../src/ImpactTreasury.sol";
import {TeamVesting} from "../src/TeamVesting.sol";

contract ReentrantReceiver {
    address public target;
    bytes public payload;
    bool public blocked;

    constructor(address target_) {
        target = target_;
    }

    receive() external payable {}

    fallback(bytes calldata data) external returns (bytes memory result) {
        (bool ok,) = target.call(data);
        blocked = ok;
        result = ok ? data : bytes("");
    }
}

contract ReentrantToken is ERC20 {
    NexusMining public mining;
    bytes public attackData;
    bool private attacking;
    constructor() ERC20("Reentrant", "R") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function arm(address target, bytes calldata data) external {
        mining = NexusMining(target);
        attackData = data;
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        if (!attacking) {
            attacking = true;
            (bool ok,) = address(mining).call(attackData);
            attacking = false;
            if (!ok) revert("reentry blocked");
        }
        return super.transfer(to, value);
    }
}

contract ContractsTest is Test {
    address owner = address(0xA11CE);
    address alice = address(0xA11CE2);
    address bob = address(0xB0B);
    bytes32 answer = keccak256("answer");
    NexToken token;
    NexusMining mining;
    ImpactTreasury treasury;

    function setUp() public {
        vm.chainId(137);
        token = new NexToken(owner);
        treasury = new ImpactTreasury(owner, address(token));
        mining = new NexusMining(owner, address(token), address(treasury));
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, address(mining));
    }

    function testRewardBoundariesAndTotal() public view {
        assertEq(mining.blockReward(1), 1051 ether);
        assertEq(mining.blockReward(1000), 1051 ether);
        assertEq(mining.blockReward(1001), 525.5 ether);
        assertEq(mining.blockReward(9999), 2.052734375 ether);
        assertEq(mining.blockReward(10000), 2.052734375 ether);
        uint256 total;
        for (uint256 h = 1; h <= 10000; ++h) {
            total += mining.blockReward(h);
        }
        assertLe(total, 2_100_000 ether);
    }

    function testCommitSubmitAndClose() public {
        bytes32 salt = keccak256("salt");
        bytes32 aliceSalt = keccak256("alice-salt");
        bytes32 bobSalt = keccak256("bob-salt");
        bytes32 problemCommit = mining.commitFor(1, "correct", salt);
        bytes32 aliceCommit = mining.minerCommitFor(1, alice, "correct", aliceSalt);
        bytes32 bobCommit = mining.minerCommitFor(1, bob, "correct", bobSalt);
        vm.prank(owner);
        mining.commitProblem(1, problemCommit);
        vm.prank(alice);
        mining.submitAnswer(1, aliceCommit);
        vm.prank(bob);
        mining.submitAnswer(1, bobCommit);
        address[] memory miners = new address[](2);
        uint256[] memory weights = new uint256[](2);
        bytes32[] memory minerSalts = new bytes32[](2);
        miners[0] = alice;
        miners[1] = bob;
        weights[0] = 1;
        weights[1] = 2;
        minerSalts[0] = aliceSalt;
        minerSalts[1] = bobSalt;
        vm.prank(owner);
        mining.closeBlock(1, "correct", salt, alice, miners, weights, minerSalts);
        (,, bool closed, bytes32 revealed, bytes32 storedSalt) = mining.problems(1);
        assertTrue(closed);
        assertEq(revealed, mining.commitFor(1, "correct", salt));
        assertEq(storedSalt, salt);
        assertEq(token.totalSupply(), 1051 ether);
        assertEq(token.balanceOf(address(treasury)), 105.1 ether);
        assertEq(token.balanceOf(alice), 567.54 ether);
        assertEq(token.balanceOf(bob), 378.36 ether);
    }

    function testRejectsBadAnswerDuplicateAndClose() public {
        bytes32 salt = keccak256("salt2");
        bytes32 aliceSalt = keccak256("alice-salt2");
        bytes32 problemCommit = mining.commitFor(2, "correct", salt);
        bytes32 aliceCommit = mining.minerCommitFor(2, alice, "correct", aliceSalt);
        vm.prank(owner);
        mining.commitProblem(2, problemCommit);
        vm.prank(alice);
        mining.submitAnswer(2, aliceCommit);
        vm.expectRevert(NexusMining.AlreadySubmitted.selector);
        vm.prank(alice);
        mining.submitAnswer(2, aliceCommit);
        address[] memory miners = new address[](1);
        uint256[] memory weights = new uint256[](1);
        bytes32[] memory minerSalts = new bytes32[](1);
        miners[0] = alice;
        weights[0] = 1;
        minerSalts[0] = aliceSalt;
        // Wrong reveal salt cannot reproduce the committed problem hash.
        vm.expectRevert(NexusMining.AnswerMismatch.selector);
        vm.prank(owner);
        mining.closeBlock(2, "correct", keccak256("wrong-salt"), alice, miners, weights, minerSalts);
        // Wrong plaintext cannot reproduce the committed problem hash either.
        vm.expectRevert(NexusMining.AnswerMismatch.selector);
        vm.prank(owner);
        mining.closeBlock(2, "wrong", salt, alice, miners, weights, minerSalts);
        // Wrong miner salt fails the per-miner reveal check.
        bytes32[] memory badSalts = new bytes32[](1);
        badSalts[0] = keccak256("not-alice-salt");
        vm.expectRevert(NexusMining.InvalidDistribution.selector);
        vm.prank(owner);
        mining.closeBlock(2, "correct", salt, alice, miners, weights, badSalts);
        // A miner who never submitted cannot be paid.
        address[] memory unsubmitted = new address[](1);
        unsubmitted[0] = bob;
        vm.expectRevert(NexusMining.InvalidDistribution.selector);
        vm.prank(owner);
        mining.closeBlock(2, "correct", salt, bob, unsubmitted, weights, minerSalts);
        // The winner must be one of the verified miners.
        vm.expectRevert(NexusMining.WinnerHasNoCorrectAnswer.selector);
        vm.prank(owner);
        mining.closeBlock(2, "correct", salt, bob, miners, weights, minerSalts);
        vm.prank(owner);
        mining.closeBlock(2, "correct", salt, alice, miners, weights, minerSalts);
        vm.expectRevert(NexusMining.InvalidClose.selector);
        vm.prank(owner);
        mining.closeBlock(2, "correct", salt, alice, miners, weights, minerSalts);
    }

    function testFrontRunByCopyingSubmissionIsUseless() public {
        bytes32 salt = keccak256("salt3");
        bytes32 aliceSalt = keccak256("alice-salt3");
        bytes32 problemCommit = mining.commitFor(3, "correct", salt);
        vm.prank(owner);
        mining.commitProblem(3, problemCommit);
        bytes32 aliceCommit = mining.minerCommitFor(3, alice, "correct", aliceSalt);
        vm.prank(alice);
        mining.submitAnswer(3, aliceCommit);
        // Bob copies alice's exact commitment — binding to msg.sender makes the
        // copy worthless: on reveal it can never re-derive under bob's address.
        vm.prank(bob);
        mining.submitAnswer(3, aliceCommit);
        address[] memory miners = new address[](1);
        uint256[] memory weights = new uint256[](1);
        bytes32[] memory minerSalts = new bytes32[](1);
        miners[0] = bob;
        weights[0] = 1;
        minerSalts[0] = aliceSalt;
        vm.expectRevert(NexusMining.InvalidDistribution.selector);
        vm.prank(owner);
        mining.closeBlock(3, "correct", salt, bob, miners, weights, minerSalts);
        // Bob cannot fabricate a commitment of his own without knowing the answer.
        minerSalts[0] = keccak256("bob-salt3");
        vm.expectRevert(NexusMining.InvalidDistribution.selector);
        vm.prank(owner);
        mining.closeBlock(3, "correct", salt, bob, miners, weights, minerSalts);
    }

    function testPauseBlocksTransfers() public {
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, owner);
        vm.prank(owner);
        token.mint(alice, 10 ether);
        vm.prank(owner);
        token.pause();
        vm.expectRevert(abi.encodeWithSelector(Pausable.EnforcedPause.selector));
        vm.prank(alice);
        token.transfer(bob, 1 ether);
        vm.prank(owner);
        token.unpause();
        vm.prank(alice);
        token.transfer(bob, 1 ether);
        assertEq(token.balanceOf(bob), 1 ether);
    }

    function testContractsRefuseNonMainnetDeployment() public {
        vm.chainId(1);
        vm.expectRevert(NexToken.ChainMismatch.selector);
        new NexToken(owner);
        vm.expectRevert(NexusMining.ChainMismatch.selector);
        new NexusMining(owner, address(token), address(treasury));
        vm.expectRevert(ImpactTreasury.ChainMismatch.selector);
        new ImpactTreasury(owner, address(token));
        vm.expectRevert(TeamVesting.ChainMismatch.selector);
        new TeamVesting(owner, address(token), bob, block.timestamp);
        vm.chainId(137);
    }

    /// @dev The WIP pause-path guard must stay in place: an operator signing on a
    ///      forked/foreign chain must not be able to flip the kill switch.
    function testPauseGuardsRejectForeignChain() public {
        TeamVesting vesting;
        vm.chainId(1);
        vm.startPrank(owner);
        vm.expectRevert(NexToken.ChainMismatch.selector);
        token.pause();
        vm.expectRevert(NexusMining.ChainMismatch.selector);
        mining.pause();
        vm.expectRevert(ImpactTreasury.ChainMismatch.selector);
        treasury.pause();
        vm.stopPrank();
        // The constructor already refuses chain 1, so deploy on 137 first.
        vm.chainId(137);
        vesting = new TeamVesting(owner, address(token), bob, block.timestamp);
        vm.chainId(1);
        vm.prank(owner);
        vm.expectRevert(TeamVesting.ChainMismatch.selector);
        vesting.pause();
    }

    function testZeroAddressConstructorsRevert() public {
        vm.expectRevert(NexusMining.InvalidAddress.selector);
        new NexusMining(owner, address(0), address(treasury));
        vm.expectRevert(NexusMining.InvalidAddress.selector);
        new NexusMining(owner, address(token), address(0));
        vm.expectRevert(ImpactTreasury.InvalidAddress.selector);
        new ImpactTreasury(owner, address(0));
        vm.expectRevert(TeamVesting.InvalidAddress.selector);
        new TeamVesting(owner, address(0), bob, block.timestamp);
        vm.expectRevert(TeamVesting.InvalidAddress.selector);
        new TeamVesting(owner, address(token), address(0), block.timestamp);
    }

    function testVoteEmitsEvent() public {
        uint256 id = treasury.createProposal(alice, 100 ether);
        vm.expectEmit(true, true, false, true, address(treasury));
        emit ImpactTreasury.VoteCast(id, alice, true, 1, 0);
        vm.prank(alice);
        treasury.vote(id, true);
    }

    function testTreasuryRoundAndVesting() public {
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, owner);
        vm.prank(owner);
        token.mint(address(this), 1000 ether);
        token.transfer(address(treasury), 1000 ether);
        treasury.createProposal(alice, 100 ether);
        vm.prank(alice);
        treasury.vote(1, true);
        vm.warp(block.timestamp + 30 days);
        treasury.closeRound(1);
        treasury.execute(1);
        assertEq(token.balanceOf(alice), 100 ether);
        assertEq(token.balanceOf(address(treasury)), 900 ether);
        TeamVesting vesting = new TeamVesting(owner, address(token), bob, block.timestamp);
        assertEq(vesting.vestedAmount(block.timestamp), vesting.ALLOCATION() / 13);
    }

    function testAllSplitsPreserveEveryWei() public view {
        for (uint256 height = 1; height <= 10000; ++height) {
            NexusMining.RewardSplit memory split = mining.rewardSplit(height);
            assertEq(split.impactFirst + split.winnerAmount + split.minersPool, mining.blockReward(height));
            assertGe(split.impactFirst, (mining.blockReward(height) * 1_000) / 10_000);
        }
    }

    function testTeamAllocationIsFundedOnce() public {
        TeamVesting vesting = new TeamVesting(owner, address(token), bob, block.timestamp);
        vm.prank(owner);
        mining.fundTeamVesting(address(vesting));
        assertEq(token.balanceOf(address(vesting)), 4_200_000 ether);
        assertEq(mining.totalMiningMinted(), 0);
        vm.expectRevert(NexusMining.AlreadyFunded.selector);
        vm.prank(owner);
        mining.fundTeamVesting(address(vesting));
        vm.expectRevert(NexusMining.InvalidDistribution.selector);
        vm.prank(owner);
        mining.fundTeamVesting(address(0));
    }

    function testTokenCapAndVestingRelease() public {
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, owner);
        uint256 cap = token.CAP();
        vm.prank(owner);
        vm.expectRevert();
        token.mint(owner, cap + 1);
        vm.prank(owner);
        token.mint(address(this), 4_200_000 ether);
        TeamVesting vesting = new TeamVesting(owner, address(token), bob, block.timestamp - 1);
        token.transfer(address(vesting), vesting.ALLOCATION());
        vm.prank(bob);
        vesting.release();
        assertEq(vesting.released(), vesting.ALLOCATION() / 13);
    }

    function testTreasuryWaitsForFunding() public {
        treasury.createProposal(alice, 100 ether);
        vm.prank(alice);
        treasury.vote(1, true);
        vm.warp(block.timestamp + 30 days);
        treasury.closeRound(1);
        vm.expectRevert(ImpactTreasury.InsufficientFunding.selector);
        treasury.execute(1);
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, owner);
        vm.prank(owner);
        token.mint(address(treasury), 100 ether);
        treasury.execute(1);
    }

    function testAccessAndInvalidInputsRevert() public {
        vm.prank(owner);
        token.pause();
        vm.expectRevert();
        mining.commitProblem(1, answer);
        vm.prank(owner);
        token.unpause();
        vm.prank(owner);
        mining.commitProblem(1, answer);
        vm.expectRevert(NexusMining.AlreadyCommitted.selector);
        vm.prank(owner);
        mining.commitProblem(1, answer);
        vm.expectRevert(NexusMining.InvalidBlock.selector);
        mining.blockReward(10001);
        vm.expectRevert(ImpactTreasury.InvalidProposal.selector);
        treasury.createProposal(address(0), 1);
    }

    function testReentrancyBlocked() public {
        ReentrantToken malicious = new ReentrantToken();
        ImpactTreasury maliciousTreasury = new ImpactTreasury(owner, address(malicious));
        NexusMining maliciousMining = new NexusMining(owner, address(malicious), address(maliciousTreasury));
        bytes32 salt = keccak256("salt");
        bytes32 aliceSalt = keccak256("alice-salt");
        bytes32 problemCommit = maliciousMining.commitFor(1, "safe", salt);
        bytes32 aliceCommit = maliciousMining.minerCommitFor(1, alice, "safe", aliceSalt);
        vm.prank(owner);
        maliciousMining.commitProblem(1, problemCommit);
        vm.prank(alice);
        maliciousMining.submitAnswer(1, aliceCommit);
        address[] memory miners = new address[](1);
        uint256[] memory weights = new uint256[](1);
        bytes32[] memory minerSalts = new bytes32[](1);
        miners[0] = alice;
        weights[0] = 1;
        minerSalts[0] = aliceSalt;
        bytes memory callData =
            abi.encodeCall(NexusMining.closeBlock, (1, "safe", salt, alice, miners, weights, minerSalts));
        malicious.arm(address(maliciousMining), callData);
        vm.expectRevert("reentry blocked");
        vm.prank(owner);
        maliciousMining.closeBlock(1, "safe", salt, alice, miners, weights, minerSalts);
    }

    function testTreasuryEdgeCasesAndPause() public {
        vm.expectRevert(ImpactTreasury.UnknownProposal.selector);
        treasury.vote(0, true);
        vm.expectRevert(ImpactTreasury.UnknownProposal.selector);
        treasury.getProposal(99);
        treasury.createProposal(alice, 1 ether);
        vm.prank(alice);
        treasury.vote(1, true);
        vm.expectRevert(ImpactTreasury.VoteClosed.selector);
        vm.prank(alice);
        treasury.vote(1, false);
        vm.expectRevert(ImpactTreasury.VotingStillActive.selector);
        treasury.closeRound(1);
        vm.warp(block.timestamp + 30 days);
        treasury.closeRound(1);
        vm.expectRevert(ImpactTreasury.AlreadyFinal.selector);
        treasury.closeRound(1);
        vm.expectRevert(ImpactTreasury.InsufficientFunding.selector);
        treasury.execute(1);
        vm.prank(owner);
        treasury.pause();
        vm.expectRevert();
        treasury.createProposal(bob, 1 ether);
        vm.prank(owner);
        treasury.unpause();
    }

    function testRejectedAndVestingEdgeCases() public {
        treasury.createProposal(alice, 1 ether);
        vm.expectRevert(ImpactTreasury.ProposalRejected.selector);
        vm.warp(block.timestamp + 30 days);
        treasury.closeRound(1);
        TeamVesting vesting = new TeamVesting(owner, address(token), bob, block.timestamp + 1 hours);
        vm.expectRevert(TeamVesting.NotBeneficiary.selector);
        vesting.release();
        vm.expectRevert(TeamVesting.NothingToRelease.selector);
        vm.prank(bob);
        vesting.release();
        vm.prank(owner);
        vesting.pause();
        vm.expectRevert();
        vm.prank(bob);
        vesting.release();
        vm.prank(owner);
        vesting.unpause();
        vm.warp(vesting.startTime() + 90 days);
        assertEq(vesting.vestedAmount(block.timestamp), (vesting.ALLOCATION() / 13) * 2);
    }

    function testTokenRoleAndPause() public {
        vm.expectRevert();
        vm.prank(alice);
        token.mint(alice, 1);
        vm.prank(owner);
        token.pause();
        vm.expectRevert();
        token.mint(alice, 1);
        vm.prank(owner);
        token.unpause();
    }

    function testRemainingValidationPaths() public {
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, owner);
        vm.prank(owner);
        token.mint(alice, 1 ether);
        assertEq(token.balanceOf(alice), 1 ether);
        vm.expectRevert(NexToken.InvalidReceiver.selector);
        vm.prank(owner);
        token.mint(address(0), 1);
        vm.expectRevert(ImpactTreasury.InvalidProposal.selector);
        treasury.createProposal(alice, 0);
        vm.expectRevert(ImpactTreasury.NotExecutable.selector);
        treasury.execute(999);
        vm.expectRevert(TeamVesting.InvalidAddress.selector);
        new TeamVesting(owner, address(token), address(0), block.timestamp);
        TeamVesting future = new TeamVesting(owner, address(token), bob, block.timestamp + 1 days);
        assertEq(future.vestedAmount(block.timestamp - 1), 0);
        assertEq(future.releasable(), 0);
        vm.warp(future.startTime() + 2_000 days);
        assertEq(future.vestedAmount(block.timestamp), future.ALLOCATION());
        vm.expectRevert();
        vm.prank(alice);
        mining.pause();
    }
}
