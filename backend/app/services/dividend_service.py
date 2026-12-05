from eth_abi import encode
from eth_utils import keccak, to_checksum_address


def hash_dividend_leaf(
    onchain_distribution_id: int, wallet_address: str, amount_paise: int
) -> bytes:
    """
    OpenZeppelin StandardMerkleTree compatible double-hashed leaf:
    keccak256(keccak256(abi.encode(distributionId, investor, amount))).
    """
    inner = keccak(
        encode(
            ["uint256", "address", "uint256"],
            [
                int(onchain_distribution_id),
                to_checksum_address(wallet_address),
                int(amount_paise),
            ],
        )
    )
    return keccak(inner)


def _hash_pair(left: bytes, right: bytes) -> bytes:
    if left <= right:
        return keccak(left + right)
    return keccak(right + left)


def build_merkle_tree(leaves: list[bytes]) -> tuple[str, list[list[str]]]:
    """
    Build a sorted-pair Merkle tree and return (hex_root, list_of_hex_proofs_per_leaf).
    """
    if not leaves:
        raise ValueError("Cannot build Merkle tree with zero leaves")

    indexed_leaves = list(enumerate(leaves))
    current_level: list[tuple[bytes, list[int]]] = [
        (leaf, [idx]) for idx, leaf in indexed_leaves
    ]
    proofs: list[list[str]] = [[] for _ in leaves]

    while len(current_level) > 1:
        next_level: list[tuple[bytes, list[int]]] = []
        for i in range(0, len(current_level), 2):
            if i + 1 < len(current_level):
                left_hash, left_indices = current_level[i]
                right_hash, right_indices = current_level[i + 1]
                for idx in left_indices:
                    proofs[idx].append("0x" + right_hash.hex())
                for idx in right_indices:
                    proofs[idx].append("0x" + left_hash.hex())
                parent = _hash_pair(left_hash, right_hash)
                next_level.append((parent, left_indices + right_indices))
            else:
                next_level.append(current_level[i])
        current_level = next_level

    root_hex = "0x" + current_level[0][0].hex()
    return root_hex, proofs


def allocate_pro_rata_floor(
    balances: list[tuple[str, str, int]],
    total_distribution_paise: int,
) -> tuple[list[tuple[str, str, int, int]], int]:
    """
    Allocate integer paise using floor division:
    investor_amount = (total_distribution_paise * eligible_units) // total_units.
    Any rounding remainder stays unclaimed in the distributor contract.
    """
    eligible = [(uid, wallet, bal) for uid, wallet, bal in balances if bal > 0]
    total_units = sum(bal for _, _, bal in eligible)
    if total_units <= 0:
        raise ValueError("No eligible token holders found for snapshot")

    allocations: list[tuple[str, str, int, int]] = []
    allocated_sum = 0
    for uid, wallet, bal in eligible:
        amount = (total_distribution_paise * bal) // total_units
        if amount > 0:
            allocations.append((uid, wallet, bal, amount))
            allocated_sum += amount

    remainder = total_distribution_paise - allocated_sum
    return allocations, remainder
