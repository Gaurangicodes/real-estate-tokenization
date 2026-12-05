// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/**
 * @title DividendDistributor
 * @notice Educational Merkle-proof rental distribution contract for simulated payouts.
 */
contract DividendDistributor is AccessControl, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Distribution {
        uint256 propertyTokenId;
        uint256 snapshotBlock;
        uint256 totalAmount;
        uint256 claimedAmount;
        bytes32 merkleRoot;
        bool exists;
    }

    IERC20 public immutable payoutToken;
    mapping(uint256 => Distribution) public distributions;
    mapping(uint256 => mapping(address => bool)) public hasClaimed;

    event DistributionCreated(
        uint256 indexed distributionId,
        uint256 indexed propertyTokenId,
        uint256 snapshotBlock,
        uint256 totalAmount,
        bytes32 merkleRoot
    );
    event DistributionFunded(uint256 indexed distributionId, uint256 amount);
    event DividendClaimed(
        uint256 indexed distributionId,
        address indexed investor,
        uint256 amount
    );

    constructor(address payoutTokenAddress, address admin) {
        require(payoutTokenAddress != address(0), "zero token");
        require(admin != address(0), "zero admin");
        payoutToken = IERC20(payoutTokenAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function createDistribution(
        uint256 distributionId,
        uint256 propertyTokenId,
        uint256 snapshotBlock,
        uint256 totalAmount,
        bytes32 merkleRoot
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(!distributions[distributionId].exists, "distribution exists");
        require(totalAmount > 0, "zero total amount");
        require(merkleRoot != bytes32(0), "empty merkle root");

        distributions[distributionId] = Distribution({
            propertyTokenId: propertyTokenId,
            snapshotBlock: snapshotBlock,
            totalAmount: totalAmount,
            claimedAmount: 0,
            merkleRoot: merkleRoot,
            exists: true
        });

        emit DistributionCreated(
            distributionId,
            propertyTokenId,
            snapshotBlock,
            totalAmount,
            merkleRoot
        );
    }

    function fundDistribution(uint256 distributionId, uint256 amount)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        require(distributions[distributionId].exists, "unknown distribution");
        require(amount > 0, "zero amount");
        payoutToken.safeTransferFrom(msg.sender, address(this), amount);
        emit DistributionFunded(distributionId, amount);
    }

    function claim(
        uint256 distributionId,
        uint256 amount,
        bytes32[] calldata proof
    ) external whenNotPaused nonReentrant {
        Distribution storage dist = distributions[distributionId];
        require(dist.exists, "unknown distribution");
        require(amount > 0, "zero amount");
        require(!hasClaimed[distributionId][msg.sender], "already claimed");
        require(dist.claimedAmount + amount <= dist.totalAmount, "exceeds distribution");

        bytes32 leaf = keccak256(
            bytes.concat(keccak256(abi.encode(distributionId, msg.sender, amount)))
        );
        require(MerkleProof.verify(proof, dist.merkleRoot, leaf), "invalid proof");
        require(
            payoutToken.balanceOf(address(this)) >= amount,
            "insufficient distributor balance"
        );

        hasClaimed[distributionId][msg.sender] = true;
        dist.claimedAmount += amount;

        payoutToken.safeTransfer(msg.sender, amount);
        emit DividendClaimed(distributionId, msg.sender, amount);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
