// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {MilestoneAnchor} from "../src/MilestoneAnchor.sol";

/// @dev Local testing only (Anvil chainId 31337)
contract DeployMilestoneAnchorLocal is Script {
    uint256 public constant LOCAL_CHAIN_ID = 31337;

    function run() external {
        require(block.chainid == LOCAL_CHAIN_ID, "Local only");
        uint256 key = vm.envUint("PRIVATE_KEY");
        address owner = vm.envOr("ANCHOR_OWNER", vm.addr(key));
        vm.startBroadcast(key);
        MilestoneAnchor anchor = new MilestoneAnchor(owner);
        vm.stopBroadcast();
        console2.log("MilestoneAnchor:", address(anchor));
        console2.log("Owner:", owner);
    }
}