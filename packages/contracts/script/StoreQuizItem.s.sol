// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {QuizQuestionSet} from "../src/QuizQuestionSet.sol";

/// @dev Stores ONE item into a QuizQuestionSet that is ALREADY deployed and
///      published, then proves the commitment it wrote matches the preimage.
///      Polygon PoS mainnet (chainId 137) only.
///
///      Why this exists next to DeployQuizQuestionSet: that script always
///      creates a NEW registry, so re-running it to store the item would pay
///      for another deployment (≈1M gas) on top of the 1.68M-gas item. When the
///      first run runs out of POL after `publishSet`, the registry is already
///      on chain and only the item is missing — this script finishes that job
///      against the existing address.
///
///      Safety rails (all checked BEFORE broadcasting, so a mistake costs no gas):
///        - the data file's setId must equal QUIZ_SET_ID;
///        - the on-chain set must be published with the data file's bankRoot;
///        - if the item is already stored the script stops (idempotent rerun);
///        - every field is checked against the contract's byte caps.
///
///      Env — required:
///        PRIVATE_KEY        owner key (the one that deployed the registry).
///        QUIZ_REGISTRY      address printed by DeployQuizQuestionSet.
///        QUIZ_ANSWER_INDEX  the committed choice (0..3).
///        QUIZ_ANSWER_SALT   32-byte secret salt used for the commitment.
///      Env — optional:
///        QUIZ_SET_ID        default 1.
///        QUIZ_SET_FILE      default `data/quiz-set-1.json` (public text only).
contract StoreQuizItem is Script {
    uint256 public constant MAINNET_CHAIN_ID = 137;

    function run() external {
        require(block.chainid == MAINNET_CHAIN_ID, "Mainnet only");

        uint256 key = vm.envUint("PRIVATE_KEY");
        address registryAddress = vm.envAddress("QUIZ_REGISTRY");
        uint256 setId = vm.envOr("QUIZ_SET_ID", uint256(1));
        uint8 answerIndex = uint8(vm.envUint("QUIZ_ANSWER_INDEX"));
        require(answerIndex < QuizQuestionSet(registryAddress).OPTION_COUNT(), "QUIZ_ANSWER_INDEX must be 0..3");
        bytes32 salt = bytes32(vm.envUint("QUIZ_ANSWER_SALT"));
        require(salt != bytes32(0), "QUIZ_ANSWER_SALT required");

        string memory json = vm.readFile(vm.envOr("QUIZ_SET_FILE", string("data/quiz-set-1.json")));
        uint256 fileSetId = vm.parseJsonUint(json, ".setId");
        require(fileSetId == setId, "setId mismatch between QUIZ_SET_ID and the data file");
        bytes32 bankRoot = vm.parseJsonBytes32(json, ".bankRoot");

        QuizQuestionSet registry = QuizQuestionSet(registryAddress);

        // Fail closed when the registry does not hold this exact set: storing an
        // item into a set published with a different root would be meaningless.
        QuizQuestionSet.QuestionSet memory onchainSet = registry.getSet(setId);
        require(onchainSet.published, "set not published on chain");
        require(onchainSet.bankRoot == bankRoot, "on-chain bankRoot differs from the data file");

        QuizQuestionSet.ItemInput memory item = _readItem(json);
        _requireWithinCaps(registry, item);

        // The commitment is recomputed here, never read from a file: the whole
        // point of commit-reveal is that the salt only exists off chain.
        item.answerCommit = keccak256(abi.encode(setId, item.itemId, answerIndex, salt));

        if (registry.isStored(setId, item.itemId)) {
            console2.log("already stored - nothing to do:", item.itemId);
            _report(registry, setId, item, answerIndex, salt, bankRoot, false);
            return;
        }

        console2.log("storing item:", item.itemId);
        vm.startBroadcast(key);
        registry.storeItem(setId, item);
        vm.stopBroadcast();
        _report(registry, setId, item, answerIndex, salt, bankRoot, true);
    }

    /// @dev Echoes what the write produced, so the run is auditable from its log.
    ///      Local script state only — the authoritative read-back is a separate
    ///      `cast call` against the RPC after the tx confirms.
    function _report(
        QuizQuestionSet registry,
        uint256 setId,
        QuizQuestionSet.ItemInput memory item,
        uint8 answerIndex,
        bytes32 salt,
        bytes32 bankRoot,
        bool broadcast
    ) private view {
        console2.log("broadcast:", broadcast);
        console2.log("registry:", address(registry));
        console2.log("setId:", setId);
        console2.log("bankRoot:");
        console2.logBytes32(bankRoot);
        console2.log("stored locally:", registry.isStored(setId, item.itemId));
        console2.log("commitment:");
        console2.logBytes32(item.answerCommit);
        console2.log("recomputed commitFor == stored:");
        console2.log(registry.commitFor(setId, item.itemId, answerIndex, salt) == item.answerCommit);
        console2.log("next: QUIZ_REGISTRY=<address> forge script script/RevealQuizAnswer.s.sol --broadcast");
    }

    /// @dev Mirrors the contract's requireText caps so an oversized item stops
    ///      here with a readable message instead of reverting mid-broadcast.
    function _requireWithinCaps(QuizQuestionSet registry, QuizQuestionSet.ItemInput memory item) private view {
        require(bytes(item.itemId).length <= registry.MAX_ID_BYTES(), "itemId too long");
        require(bytes(item.promptTh).length <= registry.MAX_PROMPT_BYTES(), "promptTh too long");
        require(bytes(item.promptEn).length <= registry.MAX_PROMPT_BYTES(), "promptEn too long");
        for (uint256 i; i < 4; ++i) {
            require(bytes(item.optionsTh[i]).length <= registry.MAX_OPTION_BYTES(), "optionsTh too long");
            require(bytes(item.optionsEn[i]).length <= registry.MAX_OPTION_BYTES(), "optionsEn too long");
        }
        require(item.sourceHash != bytes32(0), "sourceHash missing");
    }

    /// @dev Reads the public item text out of the generated JSON. The answer is
    ///      intentionally absent from that file (see packages/contracts/README).
    function _readItem(string memory json) internal pure returns (QuizQuestionSet.ItemInput memory item) {
        item.itemId = vm.parseJsonString(json, ".item.itemId");
        item.sourceHash = vm.parseJsonBytes32(json, ".item.sourceHash");
        item.promptTh = vm.parseJsonString(json, ".item.prompt.th");
        item.promptEn = vm.parseJsonString(json, ".item.prompt.en");
        for (uint256 i; i < 4; ++i) {
            item.optionsTh[i] = vm.parseJsonString(json, _path(".item.options.th[", i));
            item.optionsEn[i] = vm.parseJsonString(json, _path(".item.options.en[", i));
        }
    }

    function _path(string memory prefix, uint256 index) internal pure returns (string memory) {
        return string.concat(prefix, vm.toString(index), "]");
    }
}
