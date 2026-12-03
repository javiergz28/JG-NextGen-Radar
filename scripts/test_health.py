import unittest
from datetime import datetime, timezone
from health import missing_days, snapshot_matches
class HealthTests(unittest.TestCase):
    def setUp(self):
        self.config={"editorial":{"timezone":"America/Montevideo","dailyMinimums":{"news":1},"monitoring":{"startDate":"2026-12-03"}}}
        self.data={"news":[{"publishedAt":"2026-12-04T01:00:00Z"}],"repositories":[],"videos":[]}
    def test_previous_day_uy(self):
        now=datetime(2026,12,4,15,tzinfo=timezone.utc)
        self.assertEqual(missing_days(self.config,self.data,now),[])
    def test_missing_end_of_day(self):
        now=datetime(2026,12,5,2,45,tzinfo=timezone.utc)
        self.assertEqual(missing_days(self.config,self.data,now),["2026-12-04"])
    def test_before_start(self):
        self.assertEqual(missing_days(self.config,{"news":[]},datetime(2026,12,3,12,tzinfo=timezone.utc)),[])
    def test_snapshot(self):
        self.assertTrue(snapshot_matches(self.data,dict(self.data)))
        self.assertFalse(snapshot_matches(self.data,{**self.data,"videos":[{}]}))
if __name__=="__main__":unittest.main()
