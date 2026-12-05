// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title PropertyMarketplace
 * @notice Simulated fixed-price secondary marketplace for ERC-1155 demo property units.
 * Educational prototype only; not a regulated exchange.
 */
contract PropertyMarketplace is AccessControl, Pausable, ReentrancyGuard, ERC1155Holder {
    using SafeERC20 for IERC20;

    enum ListingStatus {
        ACTIVE,
        PARTIAL,
        SOLD,
        CANCELLED
    }

    struct Listing {
        uint256 listingId;
        address seller;
        uint256 tokenId;
        uint256 totalQuantity;
        uint256 remainingQuantity;
        uint256 pricePerToken;
        ListingStatus status;
    }

    IERC1155 public immutable propertyToken;
    IERC20 public immutable paymentToken;
    uint256 public nextListingId = 1;
    mapping(uint256 => Listing) public listings;

    event ListingCreated(
        uint256 indexed listingId,
        address indexed seller,
        uint256 indexed tokenId,
        uint256 quantity,
        uint256 pricePerToken
    );
    event ListingFilled(
        uint256 indexed listingId,
        address indexed buyer,
        address indexed seller,
        uint256 quantity,
        uint256 totalPrice,
        ListingStatus status
    );
    event ListingCancelled(uint256 indexed listingId, address indexed seller, uint256 returnedQuantity);

    constructor(address propertyTokenAddress, address paymentTokenAddress, address admin) {
        require(propertyTokenAddress != address(0), "zero property token");
        require(paymentTokenAddress != address(0), "zero payment token");
        require(admin != address(0), "zero admin");
        propertyToken = IERC1155(propertyTokenAddress);
        paymentToken = IERC20(paymentTokenAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function createListing(uint256 tokenId, uint256 quantity, uint256 pricePerToken)
        external
        whenNotPaused
        nonReentrant
        returns (uint256 listingId)
    {
        require(quantity > 0, "zero quantity");
        require(pricePerToken > 0, "zero price");
        require(
            propertyToken.balanceOf(msg.sender, tokenId) >= quantity,
            "insufficient token balance"
        );

        listingId = nextListingId++;
        listings[listingId] = Listing({
            listingId: listingId,
            seller: msg.sender,
            tokenId: tokenId,
            totalQuantity: quantity,
            remainingQuantity: quantity,
            pricePerToken: pricePerToken,
            status: ListingStatus.ACTIVE
        });

        propertyToken.safeTransferFrom(msg.sender, address(this), tokenId, quantity, "");
        emit ListingCreated(listingId, msg.sender, tokenId, quantity, pricePerToken);
    }

    function buyListing(uint256 listingId, uint256 quantity)
        external
        whenNotPaused
        nonReentrant
    {
        Listing storage listing = listings[listingId];
        require(listing.seller != address(0), "unknown listing");
        require(
            listing.status == ListingStatus.ACTIVE || listing.status == ListingStatus.PARTIAL,
            "listing not active"
        );
        require(msg.sender != listing.seller, "cannot buy own listing");
        require(quantity > 0 && quantity <= listing.remainingQuantity, "invalid quantity");

        uint256 totalPrice = quantity * listing.pricePerToken;
        listing.remainingQuantity -= quantity;
        if (listing.remainingQuantity == 0) {
            listing.status = ListingStatus.SOLD;
        } else {
            listing.status = ListingStatus.PARTIAL;
        }

        paymentToken.safeTransferFrom(msg.sender, listing.seller, totalPrice);
        propertyToken.safeTransferFrom(address(this), msg.sender, listing.tokenId, quantity, "");

        emit ListingFilled(
            listingId,
            msg.sender,
            listing.seller,
            quantity,
            totalPrice,
            listing.status
        );
    }

    function cancelListing(uint256 listingId) external nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.seller != address(0), "unknown listing");
        require(
            msg.sender == listing.seller || hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
            "not authorized"
        );
        require(
            listing.status == ListingStatus.ACTIVE || listing.status == ListingStatus.PARTIAL,
            "listing not cancellable"
        );

        uint256 remaining = listing.remainingQuantity;
        listing.remainingQuantity = 0;
        listing.status = ListingStatus.CANCELLED;

        if (remaining > 0) {
            propertyToken.safeTransferFrom(
                address(this),
                listing.seller,
                listing.tokenId,
                remaining,
                ""
            );
        }

        emit ListingCancelled(listingId, listing.seller, remaining);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(AccessControl, ERC1155Holder)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
