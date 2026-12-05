def format_inr(paise: int) -> str:
    """Format integer paise into Indian Rupee display string."""
    rupees = paise / 100
    if rupees.is_integer():
        return f"₹{int(rupees):,}"
    return f"₹{rupees:,.2f}"
