// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";

/// @dev Regression guard for the fs_permissions entry in foundry.toml: every
///      quiz deploy/reveal script reads data/quiz-set-*.json through
///      vm.readFile, so a missing permission must fail here instead of
///      halfway through a deploy dry-run.
contract QuizSetFileAccessTest is Test {
    function testDefaultQuizSetIsReadable() public {
        string memory json = vm.readFile("data/quiz-set-1.json");
        assertGt(bytes(json).length, 0, "quiz set file must not be empty");
        assertEq(vm.parseJsonUint(json, ".setId"), 1, "setId");
        assertEq(vm.parseJsonString(json, ".schema"), "world-v2", "schema");
    }
}
