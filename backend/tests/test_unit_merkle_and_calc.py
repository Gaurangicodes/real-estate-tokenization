from eth_utils import keccak

from app.services.dividend_service import (
    allocate_pro_rata_floor,
    build_merkle_tree,
    hash_dividend_leaf,
)
from app.services.investment_service import calculate_investment_breakdown


def _verify_proof(leaf: bytes, proof: list[str], root_hex: str) -> bool:
    computed = leaf
    for sibling_hex in proof:
        sibling = bytes.fromhex(sibling_hex[2:])
        if computed <= sibling:
            computed = keccak(computed + sibling)
        else:
            computed = keccak(sibling + computed)
    return ("0x" + computed.hex()) == root_hex


def test_investment_breakdown_integer_paise():
    amount, bps = calculate_investment_breakdown(
        quantity=15, unit_price_paise=100_000, total_property_supply=10_000
    )
    assert amount == 1_500_000
    assert bps == 15  # 0.15%


def test_pro_rata_floor_and_merkle_proof_verification():
    balances = [
        ("u1", "0x1111111111111111111111111111111111111111", 1),
        ("u2", "0x2222222222222222222222222222222222222222", 2),
        ("u3", "0x3333333333333333333333333333333333333333", 0),
    ]
    allocations, remainder = allocate_pro_rata_floor(balances, 100)
    assert len(allocations) == 2
    assert allocations[0][3] == 33
    assert allocations[1][3] == 66
    assert remainder == 1
    assert sum(a[3] for a in allocations) + remainder == 100

    leaves = [
        hash_dividend_leaf(1, wallet, amt) for _, wallet, _, amt in allocations
    ]
    root, proofs = build_merkle_tree(leaves)
    assert _verify_proof(leaves[0], proofs[0], root)
    assert _verify_proof(leaves[1], proofs[1], root)
    assert not _verify_proof(leaves[0], proofs[1], root)
