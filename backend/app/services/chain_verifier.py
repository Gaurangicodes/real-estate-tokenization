from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException, status
from web3 import Web3

from app.core.config import get_settings

ERC1155_TRANSFER_ABI = [
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "operator", "type": "address"},
            {"indexed": True, "name": "from", "type": "address"},
            {"indexed": True, "name": "to", "type": "address"},
            {"indexed": False, "name": "id", "type": "uint256"},
            {"indexed": False, "name": "value", "type": "uint256"},
        ],
        "name": "TransferSingle",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "operator", "type": "address"},
            {"indexed": True, "name": "from", "type": "address"},
            {"indexed": True, "name": "to", "type": "address"},
            {"indexed": False, "name": "ids", "type": "uint256[]"},
            {"indexed": False, "name": "values", "type": "uint256[]"},
        ],
        "name": "TransferBatch",
        "type": "event",
    },
]

DIVIDEND_CLAIM_ABI = [
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "distributionId", "type": "uint256"},
            {"indexed": True, "name": "investor", "type": "address"},
            {"indexed": False, "name": "amount", "type": "uint256"},
        ],
        "name": "DividendClaimed",
        "type": "event",
    }
]

MARKETPLACE_ABI = [
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "listingId", "type": "uint256"},
            {"indexed": True, "name": "seller", "type": "address"},
            {"indexed": True, "name": "tokenId", "type": "uint256"},
            {"indexed": False, "name": "quantity", "type": "uint256"},
            {"indexed": False, "name": "pricePerToken", "type": "uint256"},
        ],
        "name": "ListingCreated",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "listingId", "type": "uint256"},
            {"indexed": True, "name": "buyer", "type": "address"},
            {"indexed": True, "name": "seller", "type": "address"},
            {"indexed": False, "name": "quantity", "type": "uint256"},
            {"indexed": False, "name": "totalPrice", "type": "uint256"},
            {"indexed": False, "name": "status", "type": "uint8"},
        ],
        "name": "ListingFilled",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "listingId", "type": "uint256"},
            {"indexed": True, "name": "seller", "type": "address"},
            {"indexed": False, "name": "returnedQuantity", "type": "uint256"},
        ],
        "name": "ListingCancelled",
        "type": "event",
    },
]


@dataclass
class VerifiedReceipt:
    tx_hash: str
    block_number: int
    chain_id: int
    extra: dict[str, Any] | None = None


class ChainVerifier:
    """Independently fetches and validates EVM transaction receipts via JSON-RPC."""

    def __init__(self, rpc_url: str | None = None, chain_id: int | None = None):
        settings = get_settings()
        self.rpc_url = rpc_url or settings.RPC_URL
        self.chain_id = chain_id if chain_id is not None else settings.CHAIN_ID

    def _get_web3(self) -> Web3:
        if not self.rpc_url:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Blockchain RPC_URL is not configured on backend",
            )
        w3 = Web3(Web3.HTTPProvider(self.rpc_url, request_kwargs={"timeout": 10}))
        try:
            rpc_chain_id = w3.eth.chain_id
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Unable to reach blockchain RPC node: {exc}",
            ) from exc

        if rpc_chain_id != self.chain_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"RPC chain ID mismatch: expected {self.chain_id}, got {rpc_chain_id}",
            )
        return w3

    def _fetch_successful_receipt(self, w3: Web3, tx_hash: str) -> Any:
        try:
            receipt = w3.eth.get_transaction_receipt(tx_hash)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Transaction receipt not found for {tx_hash}",
            ) from exc

        if receipt is None or receipt.get("status") != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Transaction failed or has not succeeded on-chain",
            )
        return receipt

    def verify_erc1155_mint(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_recipient: str,
        expected_token_id: int,
        expected_amount: int,
        expected_chain_id: int,
    ) -> VerifiedReceipt:
        if expected_chain_id != self.chain_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Configured chain ID mismatch",
            )
        if not contract_address:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Property token contract address is not configured",
            )

        w3 = self._get_web3()
        receipt = self._fetch_successful_receipt(w3, tx_hash)

        target_contract = contract_address.lower()
        receipt_to = (receipt.get("to") or "").lower()
        if receipt_to and receipt_to != target_contract:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Receipt interacted with unexpected contract address",
            )

        contract = w3.eth.contract(
            address=Web3.to_checksum_address(contract_address),
            abi=ERC1155_TRANSFER_ABI,
        )

        matched = False
        for event in contract.events.TransferSingle().process_receipt(receipt):
            args = event["args"]
            if (
                args["to"].lower() == expected_recipient.lower()
                and int(args["id"]) == expected_token_id
                and int(args["value"]) == expected_amount
            ):
                matched = True
                break

        if not matched:
            for event in contract.events.TransferBatch().process_receipt(receipt):
                args = event["args"]
                if args["to"].lower() == expected_recipient.lower():
                    for tid, val in zip(args["ids"], args["values"]):
                        if int(tid) == expected_token_id and int(val) == expected_amount:
                            matched = True
                            break
                if matched:
                    break

        if not matched:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Expected ERC-1155 TransferSingle/TransferBatch event with matching "
                    "recipient, token ID, and quantity was not found in receipt"
                ),
            )

        return VerifiedReceipt(
            tx_hash=tx_hash,
            block_number=int(receipt["blockNumber"]),
            chain_id=self.chain_id,
        )

    def verify_dividend_claim(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_distribution_id: int,
        expected_investor: str,
        expected_amount: int,
    ) -> VerifiedReceipt:
        if not contract_address:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Dividend distributor contract address is not configured",
            )
        w3 = self._get_web3()
        receipt = self._fetch_successful_receipt(w3, tx_hash)

        contract = w3.eth.contract(
            address=Web3.to_checksum_address(contract_address),
            abi=DIVIDEND_CLAIM_ABI,
        )
        matched = False
        for event in contract.events.DividendClaimed().process_receipt(receipt):
            args = event["args"]
            if (
                int(args["distributionId"]) == expected_distribution_id
                and args["investor"].lower() == expected_investor.lower()
                and int(args["amount"]) == expected_amount
            ):
                matched = True
                break

        if not matched:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Matching DividendClaimed event not found in transaction receipt",
            )

        return VerifiedReceipt(
            tx_hash=tx_hash,
            block_number=int(receipt["blockNumber"]),
            chain_id=self.chain_id,
        )

    def verify_marketplace_listing_created(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_seller: str,
        expected_token_id: int,
        expected_quantity: int,
        expected_price_per_token: int,
    ) -> VerifiedReceipt:
        w3 = self._get_web3()
        receipt = self._fetch_successful_receipt(w3, tx_hash)
        contract = w3.eth.contract(
            address=Web3.to_checksum_address(contract_address),
            abi=MARKETPLACE_ABI,
        )
        for event in contract.events.ListingCreated().process_receipt(receipt):
            args = event["args"]
            if (
                args["seller"].lower() == expected_seller.lower()
                and int(args["tokenId"]) == expected_token_id
                and int(args["quantity"]) == expected_quantity
                and int(args["pricePerToken"]) == expected_price_per_token
            ):
                return VerifiedReceipt(
                    tx_hash=tx_hash,
                    block_number=int(receipt["blockNumber"]),
                    chain_id=self.chain_id,
                    extra={"onchain_listing_id": int(args["listingId"])},
                )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Matching ListingCreated event not found in transaction receipt",
        )

    def verify_marketplace_fill(
        self,
        *,
        tx_hash: str,
        contract_address: str,
        expected_listing_id: int,
        expected_buyer: str,
        expected_quantity: int,
        expected_total_price: int,
    ) -> VerifiedReceipt:
        w3 = self._get_web3()
        receipt = self._fetch_successful_receipt(w3, tx_hash)
        contract = w3.eth.contract(
            address=Web3.to_checksum_address(contract_address),
            abi=MARKETPLACE_ABI,
        )
        for event in contract.events.ListingFilled().process_receipt(receipt):
            args = event["args"]
            if (
                int(args["listingId"]) == expected_listing_id
                and args["buyer"].lower() == expected_buyer.lower()
                and int(args["quantity"]) == expected_quantity
                and int(args["totalPrice"]) == expected_total_price
            ):
                return VerifiedReceipt(
                    tx_hash=tx_hash,
                    block_number=int(receipt["blockNumber"]),
                    chain_id=self.chain_id,
                )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Matching ListingFilled event not found in transaction receipt",
        )


def get_chain_verifier() -> ChainVerifier:
    return ChainVerifier()
