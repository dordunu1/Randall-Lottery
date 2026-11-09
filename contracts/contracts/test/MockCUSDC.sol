// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @notice Local-only ERC-7984 stand-in for Sepolia cUSDC.
contract MockCUSDC is ZamaEthereumConfig, ERC7984 {
    constructor() ERC7984("Confidential USDC (Mock)", "cUSDC", "ipfs://randall/local-cusdc") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint64 amount) external {
        _mint(to, FHE.asEuint64(amount));
    }
}
