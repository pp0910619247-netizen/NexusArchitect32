// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {MilestoneAnchor} from "../src/MilestoneAnchor.sol";

/// @dev Local dry-run only. Anvil must be started with `--chain-id 137` so the
///      mainnet-bound MilestoneAnchor accepts the deployment (same guard as
///      script/DeployMilestoneAnchor.s.sol).
contract DeployMilestoneAnchorLocal is Script {
    uint256 public constant MAINNET_CHAIN_ID = 137;

    function run() external {
        require(block.chainid == MAINNET_CHAIN_ID, "Mainnet only");
        uint256 key = vm.envUint("PRIVATE_KEY");
        address owner = vm.envOr("ANCHOR_OWNER", vm.addr(key));
        vm.startBroadcast(key);
        MilestoneAnchor anchor = new MilestoneAnchor(owner);
        vm.stopBroadcast();
        console2.log("MilestoneAnchor:", address(anchor));
        console2.log("Owner:", owner);
    }
}