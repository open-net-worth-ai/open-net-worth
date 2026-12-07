"""The savings-rate card with no income says what to do, by where the income figure comes from."""

from backend.services.budget_engines.proportional_view import headline


def test_current_month_points_at_the_profiles_usual_income():
    card = headline(0.0, None, 0.0, None, "profile")
    assert card.status == "no_income"
    assert "usual monthly income" in card.help


def test_a_month_with_nothing_received_says_so():
    card = headline(0.0, None, 0.0, None, "actual")
    assert card.help == "No income came in this month."
