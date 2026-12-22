import unittest
from datetime import datetime, timezone
from health import missing_days, snapshot_matches, youtube_check
from test_youtube import C,V,NOW,feed
from youtube import parse_feed
class HealthTests(unittest.TestCase):
    def setUp(self):
        self.config={"editorial":{"timezone":"America/Montevideo","dailyMinimums":{"news":1},"monitoring":{"startDate":"2026-12-03"}}}
        self.data={"news":[{"publishedAt":"2026-12-04T01:00:00Z"}],"repositories":[],"videos":[]}
    def test_previous_day_uy(self):
        now=datetime(2026,12,4,15,tzinfo=timezone.utc)
        self.assertEqual(missing_days(self.config,self.data,now),[])
    def test_recovered_edition_does_not_change_publication_time(self):
        now=datetime(2026,12,11,13,tzinfo=timezone.utc)
        item={"publishedAt":"2026-12-11T12:30:00Z"}
        self.assertEqual(missing_days(self.config,{"news":[item]},now),["2026-12-10"])
        self.assertEqual(missing_days(self.config,{"news":[{**item,"editionDate":"2026-12-10"}]},now),[])
    def test_missing_end_of_day(self):
        now=datetime(2026,12,5,2,45,tzinfo=timezone.utc)
        self.assertEqual(missing_days(self.config,self.data,now),["2026-12-04"])
    def test_previous_quiet_day_with_missing_repo_is_not_missing_news(self):
        now=datetime(2026,12,5,15,tzinfo=timezone.utc)
        state={"days":{"2026-12-04":{"newsStatus":"no_verified_news","noNewsStreak":1,
                                   "repoStatus":"not_found","executionStatus":"incomplete"}}}
        self.assertEqual(missing_days(self.config,{"news":[]},now,state),[])
        state["days"]["2026-12-04"]["newsStatus"]="source_unavailable"
        self.assertEqual(missing_days(self.config,{"news":[]},now,state),["2026-12-04"])
    def test_before_start(self):
        self.assertEqual(missing_days(self.config,{"news":[]},datetime(2026,12,3,12,tzinfo=timezone.utc)),[])
    def test_snapshot(self):
        self.assertTrue(snapshot_matches(self.data,dict(self.data)))
        self.assertFalse(snapshot_matches(self.data,{**self.data,"videos":[{}]}))
    def test_youtube_health_detects_missing(self):
        cfg={"youtube":{"channelId":C}}
        result=youtube_check(cfg,{"videos":[]},NOW,lambda _:feed())
        self.assertTrue(result["available"])
        self.assertFalse(result["matches"])
        self.assertEqual(result["missingIds"],[V])
    def test_youtube_health_matches(self):
        cfg={"youtube":{"channelId":C}}
        result=youtube_check(cfg,{"videos":parse_feed(feed(),C,NOW)},NOW,lambda _:feed())
        self.assertTrue(result["matches"])
    def test_youtube_health_failure_preserves_snapshot(self):
        cfg={"youtube":{"channelId":C}}
        data={"videos":parse_feed(feed(),C,NOW)}
        result=youtube_check(cfg,data,NOW,lambda _:b"<html/>")
        self.assertFalse(result["available"])
        self.assertEqual(len(data["videos"]),1)
if __name__=="__main__":unittest.main()
