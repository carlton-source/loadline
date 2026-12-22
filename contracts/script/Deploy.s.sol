// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script} from "forge-std/Script.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {Loadline} from "../src/Loadline.sol";

/// @notice Deploys Loadline on BSC testnet with Zama's cUSDCMock.
contract Deploy is Script {
    error WrongChain(uint256 id);

    function run() external returns (Loadline book) {
        if (block.chainid != 97) revert WrongChain(block.chainid);
        vm.startBroadcast();
        book = new Loadline(IERC7984(0xbD875FBC6048461f703691793049Da082CeF9e78));
        vm.stopBroadcast();
    }
}
