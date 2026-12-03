import unittest
from datetime import datetime, timezone
from editorial import news_record, repo_record, add_unique, daily_status

class EditorialTests(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,3,21,tzinfo=timezone.utc)
        self.config={"sources":[{"id":"a","name":"A","type":"primary","url":"https://example.com/"}],"editorial":{"timezone":"America/Montevideo","dailyMinimums":{"news":1}}}
        self.c={"id":"a1","sourceId":"a","url":"https://example.com/post","publishedAt":"2026-12-03T10:00:00Z"}
        self.review={"candidateId":"a1","decision":"approved","basis":"primary_announcement","title":"Título","summary":"Resumen","impact":"Impacto","category":"IA","reviewNote":"Fuente leída","sources":[{"id":"a","url":self.c["url"],"supports":"Anuncio"}]}
    def test_pending_rejected(self):
        with self.assertRaises(ValueError):news_record({**self.review,"decision":"pending"},self.c,self.config,self.now)
    def test_missing_original(self):
        with self.assertRaises(ValueError):news_record({**self.review,"sources":[]},self.c,self.config,self.now)
    def test_unsubstantiated_independent(self):
        with self.assertRaises(ValueError):news_record({**self.review,"basis":"independent_corroboration"},self.c,self.config,self.now)
    def test_daily_and_duplicates(self):
        record=news_record(self.review,self.c,self.config,self.now)
        data={"news":[],"repositories":[]}
        self.assertFalse(daily_status(data,self.config,self.now)["newsMinimumMet"])
        self.assertTrue(add_unique(data,"news",record))
        self.assertFalse(add_unique(data,"news",record))
        self.assertTrue(daily_status(data,self.config,self.now)["newsMinimumMet"])
        self.assertNotEqual(record["sourcePublishedAt"],record["publishedAt"])
    def test_repo_review_required(self):
        with self.assertRaises(ValueError):repo_record({"decision":"pending"},{},self.now)

if __name__=="__main__":
    unittest.main()
