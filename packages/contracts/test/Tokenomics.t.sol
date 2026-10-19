// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {NexToken} from "../src/NexToken.sol";
import {NexusMining} from "../src/NexusMining.sol";
import {ImpactTreasury} from "../src/ImpactTreasury.sol";

/// @dev Property/fuzz coverage for AGENTS.md §4 tokenomics.
///      - the Genesis Era is 1..10,000 and the reward halves every 1,000 blocks;
///      - the sum of every Genesis reward never exceeds 2,100,000 NEX;
///      - each block splits 10% to the treasury first, then 40% winner / 60%
///        cohort, and every rounding dust wei lands in the treasury.
contract TokenomicsFuzzTest is Test {
    uint256 internal constant MAINNET = 137;

    address internal owner = address(0xA11CE);
    address internal alice = address(0xA11CE2);
    address internal bob = address(0xB0B);
    address internal carol = address(0xCA401);

    NexToken internal token;
    NexusMining internal mining;
    ImpactTreasury internal treasury;

    function setUp() public {
        vm.chainId(MAINNET);
        token = new NexToken(owner);
        treasury = new ImpactTreasury(owner, address(token));
        mining = new NexusMining(owner, address(token), address(treasury));
        bytes32 minterRole = token.MINTER_ROLE();
        vm.prank(owner);
        token.grantRole(minterRole, address(mining));
    }

    /* ------------------------------------------------------------------ */
    /*                    halving schedule (every 1,000)                  */
    /* ------------------------------------------------------------------ */

    function testFuzzBlockRewardFollowsHalvingSchedule(uint256 height) public view {
        height = bound(height, 1, 10_000);
        uint256 era = (height - 1) / mining.HALVING_INTERVAL();
        uint256 expected = mining.INITIAL_REWARD() >> era;
        if (era != 0) expected += (mining.INITIAL_REWARD() >> (era - 1)) & 1;

        assertEq(mining.blockReward(height), expected, "reward must follow the halving schedule");

        // Every height inside one era pays exactly the same amount.
        uint256 firstOfEra = era * mining.HALVING_INTERVAL() + 1;
        assertEq(mining.blockReward(height), mining.blockReward(firstOfEra), "reward constant inside an era");
    }

    function testFuzzHalvingOnlyAtThousandBlockBoundary(uint256 height) public view {
        height = bound(height, 1, 9_999);
        if (height % 1_000 == 0) {
            // The next block opens a new era; it can never pay more than before.
            assertLe(mining.blockReward(height + 1), mining.blockReward(height), "halving must not increase");
        } else {
            assertEq(mining.blockReward(height + 1), mining.blockReward(height), "no halving mid-era");
        }
    }

    function testFuzzEachEraPaysHalfOfThePrevious(uint256 eraIndex) public view {
        eraIndex = bound(eraIndex, 1, 9);
        uint256 boundary = eraIndex * 1_000;

        uint256 lastOfPreviousEra = mining.blockReward(boundary);
        uint256 firstOfNewEra = mining.blockReward(boundary + 1);

        assertEq(
            lastOfPreviousEra,
            (mining.INITIAL_REWARD() >> (eraIndex - 1))
                + (eraIndex == 1 ? 0 : ((mining.INITIAL_REWARD() >> (eraIndex - 2)) & 1)),
            "previous era reward"
        );
        assertEq(
            firstOfNewEra,
            (mining.INITIAL_REWARD() >> eraIndex) + ((mining.INITIAL_REWARD() >> (eraIndex - 1)) & 1),
            "new era reward"
        );
        assertLe(firstOfNewEra, lastOfPreviousEra, "halving must not increase");
    }

    /* ------------------------------------------------------------------ */
    /*                  Genesis Era total <= 2,100,000 NEX                */
    /* ------------------------------------------------------------------ */

    function testGenesisEraTotalNeverExceedsCap() public view {
        uint256 total;
        for (uint256 height = 1; height <= 10_000; ++height) {
            total += mining.blockReward(height);
        }

        assertEq(mining.GENESIS_CAP(), 2_100_000 ether, "cap is fixed by AGENTS.md");
        assertLe(total, mining.GENESIS_CAP(), "Genesis must never mint above the cap");
        assertGt(total, 2_099_000 ether, "Genesis should use almost the whole cap");
    }

    function testFuzzCumulativeGenesisRewardNeverExceedsCap(uint256 height) public view {
        height = bound(height, 1, 10_000);
        uint256 total;
        for (uint256 h = 1; h <= height; ++h) {
            total += mining.blockReward(h);
        }
        assertLe(total, mining.GENESIS_CAP(), "prefix sum must stay under the Genesis cap");
    }

    /* ------------------------------------------------------------------ */
    /*              10% impact first, then 40% / 60% split                */
    /* ------------------------------------------------------------------ */

    function testFuzzRewardSplitOrderAndConservation(uint256 height) public view {
        height = bound(height, 1, 10_000);
        uint256 reward = mining.blockReward(height);
        NexusMining.RewardSplit memory split = mining.rewardSplit(height);

        uint256 expectedImpact = (reward * mining.IMPACT_BPS()) / mining.BPS();
        uint256 remaining = reward - expectedImpact;

        assertEq(split.impactFirst, expectedImpact, "10% impact is taken first");
        assertEq(split.winnerAmount, (remaining * mining.WINNER_BPS()) / mining.BPS(), "40% of the remainder");
        assertEq(split.minersPool, remaining - split.winnerAmount, "60% of the remainder");
        assertEq(split.impactFirst + split.winnerAmount + split.minersPool, reward, "every wei accounted for");
        assertEq(split.impactFirst, reward / 10, "treasury gets at least one tenth");
    }

    function testFuzzCloseBlockSendsRoundingDustToTreasury(uint256 height, uint256 w0, uint256 w1, uint256 w2)
        public
    {
        height = bound(height, 1, 10_000);
        w0 = bound(w0, 1, 1_000_000);
        w1 = bound(w1, 1, 1_000_000);
        w2 = bound(w2, 1, 1_000_000);

        bytes32 salt = keccak256(abi.encode("problem", height));
        bytes32 s0 = keccak256(abi.encode("miner-salt-0", height));
        bytes32 s1 = keccak256(abi.encode("miner-salt-1", height));
        bytes32 s2 = keccak256(abi.encode("miner-salt-2", height));
        string memory answer = "correct-answer";

        bytes32 problemCommit = mining.commitFor(height, answer, salt);
        vm.prank(owner);
        mining.commitProblem(height, problemCommit);

        address[3] memory minerList = [alice, bob, carol];
        bytes32[3] memory salts = [s0, s1, s2];
        for (uint256 i; i < 3; ++i) {
            bytes32 commit = mining.minerCommitFor(height, minerList[i], answer, salts[i]);
            vm.prank(minerList[i]);
            mining.submitAnswer(height, commit);
        }

        address[] memory miners = new address[](3);
        uint256[] memory weights = new uint256[](3);
        bytes32[] memory minerSalts = new bytes32[](3);
        for (uint256 i; i < 3; ++i) {
            miners[i] = minerList[i];
            minerSalts[i] = salts[i];
        }
        weights[0] = w0;
        weights[1] = w1;
        weights[2] = w2;

        uint256 treasuryBefore = token.balanceOf(address(treasury));
        uint256 aliceBefore = token.balanceOf(alice);
        uint256 bobBefore = token.balanceOf(bob);
        uint256 carolBefore = token.balanceOf(carol);

        vm.prank(owner);
        mining.closeBlock(height, answer, salt, alice, miners, weights, minerSalts);

        NexusMining.RewardSplit memory split = mining.rewardSplit(height);
        uint256 totalWeight = w0 + w1 + w2;
        uint256 share0 = (split.minersPool * w0) / totalWeight;
        uint256 share1 = (split.minersPool * w1) / totalWeight;
        uint256 share2 = (split.minersPool * w2) / totalWeight;
        uint256 dust = split.minersPool - (share0 + share1 + share2);

        assertEq(token.balanceOf(address(treasury)) - treasuryBefore, split.impactFirst + dust, "treasury gets 10% + dust");
        assertEq(token.balanceOf(alice) - aliceBefore, split.winnerAmount + share0, "winner gets 40% + own share");
        assertEq(token.balanceOf(bob) - bobBefore, share1, "cohort share 1");
        assertEq(token.balanceOf(carol) - carolBefore, share2, "cohort share 2");
        assertEq(token.balanceOf(address(mining)), 0, "mining holds no NEX after push payment");
        assertEq(mining.totalMiningMinted(), mining.blockReward(height), "minted exactly one block reward");
        assertEq(token.totalSupply(), mining.blockReward(height), "no extra mint beyond the block reward");
    }
}
