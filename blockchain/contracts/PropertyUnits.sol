// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title PropertyUnits
 * @notice Educational ERC-1155 contract representing fictional fractional commercial property units.
 * Tokens are demo investment units and do not confer legal ownership of underlying real estate.
 */
contract PropertyUnits is ERC1155, AccessControl, Pausable {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    mapping(uint256 => uint256) public maxSupply;
    mapping(uint256 => uint256) public minted;

    event PropertySchemeCreated(uint256 indexed tokenId, uint256 cap);
    event UnitsIssued(address indexed investor, uint256 indexed tokenId, uint256 amount);

    constructor(string memory baseUri, address admin) ERC1155(baseUri) {
        require(admin != address(0), "zero admin");
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ISSUER_ROLE, admin);
    }

    function createScheme(uint256 tokenId, uint256 cap)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        require(cap > 0, "cap must be positive");
        require(maxSupply[tokenId] == 0, "scheme exists");
        maxSupply[tokenId] = cap;
        emit PropertySchemeCreated(tokenId, cap);
    }

    function issue(address investor, uint256 tokenId, uint256 amount)
        external
        onlyRole(ISSUER_ROLE)
        whenNotPaused
    {
        require(investor != address(0), "zero investor");
        require(amount > 0, "zero amount");
        require(maxSupply[tokenId] > 0, "unknown scheme");
        require(minted[tokenId] + amount <= maxSupply[tokenId], "cap exceeded");

        minted[tokenId] += amount;
        _mint(investor, tokenId, amount, "");
        emit UnitsIssued(investor, tokenId, amount);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    function _update(
        address from,
        address to,
        uint256[] memory ids,
        uint256[] memory values
    ) internal override {
        require(!paused(), "transfers paused");
        super._update(from, to, ids, values);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC1155, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
