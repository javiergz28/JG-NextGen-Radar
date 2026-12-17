import unittest
from datetime import datetime, timedelta, timezone

from article import fragments, quoted
from cloud import rotate


class RecoveryTests(unittest.TestCase):
    def test_quote_ignores_typography_only(self):
        source = "The team’s new agent — built for developers — ships today."
        self.assertTrue(quoted("The team's new agent - built for developers", source))
        self.assertFalse(quoted("The team's old agent - built for developers", source))

    def test_fragments_are_literal(self):
        source = "Short one.\nThis sentence has clearly more than six words in it."
        found = fragments(source, 6, 18)
        self.assertEqual(len(found), 1)
        self.assertTrue(quoted(found[0], source))

    def test_rotation_changes_candidates_each_hour(self):
        items = list(range(100))
        now = datetime(2026, 12, 16, 12, tzinfo=timezone.utc)
        first = rotate(items, now)
        later = rotate(items, now + timedelta(hours=1))
        self.assertNotEqual(first[:3], later[:3])
        self.assertEqual(sorted(first), items)
        self.assertEqual(rotate([], now), [])


if __name__ == "__main__":
    unittest.main()
