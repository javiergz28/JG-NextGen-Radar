import unittest
from cloud import eligible, title_match, choose_free
class CloudTests(unittest.TestCase):
    def test_title(self):
        self.assertTrue(title_match("New AI model","New AI model | Company"))
        self.assertFalse(title_match("New AI model","Privacy policy"))
    def test_no_key(self):
        self.assertIsNone(choose_free([{"id":"one"}],None))
    def test_sources(self):
        base={"id":"a","url":"https://example.com/a","title":"New AI model","sourceType":"primary","publishedAt":"2026-12-03"}
        data={"news":[]}
        self.assertEqual(eligible([base],data),[base])
        self.assertEqual(eligible([{**base,"sourceType":"preprint"}],data),[])
        self.assertEqual(eligible([base],{"news":[{"url":base["url"]}]}),[])
if __name__=="__main__":unittest.main()
