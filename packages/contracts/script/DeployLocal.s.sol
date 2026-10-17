// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script} from "forge-std/Script.sol";
import {NexToken} from "../src/NexToken.sol";
import {NexusMining} from "../src/NexusMining.sol";
import {console2} from "forge-std/console2.sol";
import {ImpactTreasury} from "../src/ImpactTreasury.sol";
import {TeamVesting} from "../src/TeamVesting.sol";

/// @dev Local testing only (Anvil chainId 31337)
contract DeployLocal is Script {
    uint256 public constant LOCAL_CHAIN_ID = 31337;

    function run() external {
        require(block.chainid == LOCAL_CHAIN_ID, "Local only");
        uint256 key = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(key);
        address team = vm.envAddress("TEAM_ADDRESS");
        vm.startBroadcast(key);
        NexToken token = new NexToken(owner);
        ImpactTreasury impact = new ImpactTreasury(owner, address(token));
        NexusMining mining = new NexusMining(owner, address(token), address(impact));
        TeamVesting vesting = new TeamVesting(owner, address(token), team, block.timestamp);
        bytes32 minterRole = token.MINTER_ROLE();
        token.grantRole(minterRole, address(mining));
        mining.fundTeamVesting(address(vesting));
        vm.stopBroadcast();
        
        console2.log("NexToken:", address(token));
        console2.log("NexusMining:", address(mining));
        console2.log("ImpactTreasury:", address(impact));
        console2.log("TeamVesting:", address(vesting));
        console2.log("Owner:", owner);
    }
}