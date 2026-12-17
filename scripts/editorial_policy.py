"""Shared editorial decisions for the writer, incident reporter and monitor."""
from datetime import date, timedelta


def healthy_news_collection(payload, sources):
    primary = {source["id"] for source in sources if source.get("type") == "primary"}
    return any(report.get("state") == "ok" and report.get("sourceId") in primary
               for report in payload.get("sources", []))


def quiet_streak_before(day, days):
    cursor = date.fromisoformat(day) - timedelta(days=1)
    streak = 0
    while days.get(str(cursor), {}).get("newsStatus") == "no_verified_news":
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def news_outcome(day, days, published, collected, reserve_only=False):
    if published:
        return "news_published", 0
    if collected or (reserve_only and days.get(day, {}).get("newsStatus") == "no_verified_news"):
        return "no_verified_news", quiet_streak_before(day, days) + 1
    return "search_not_run" if reserve_only else "source_unavailable", 0


def recovery_targets(status, today, repo_target):
    return [
        kind for kind, missing in (
            ("news", not status["newsMinimumMet"] and today.get("newsStatus") != "no_verified_news"),
            ("repositories", status["counts"]["repositories"] < repo_target),
        ) if missing
    ]


def priority_streak_start(day, today):
    streak = today.get("noNewsStreak", 0)
    if today.get("newsStatus") == "no_verified_news" and streak >= 4:
        return str(date.fromisoformat(day) - timedelta(days=streak - 1))
    return None
