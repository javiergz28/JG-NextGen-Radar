import unittest
from datetime import datetime, timezone
from collect import parse, deduplicate, canonical

class CollectTests(unittest.TestCase):
    def setUp(self):
        self.source={"id":"test","name":"Test","type":"primary","allowedHosts":["example.com"]}
        self.now=datetime(2026,12,3,18,tzinfo=timezone.utc)
    def test_rss(self):
        xml=b'<rss><channel><item><title>Example</title><link>https://example.com/a?utm_source=rss</link><pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Future</title><link>https://example.com/b</link><pubDate>Fri, 04 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Other</title><link>https://fake.example.net/a</link><pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>'
        items,total=parse(xml,self.source,self.now,7)
        self.assertEqual(total,3)
        self.assertEqual(len(items),1)
        self.assertEqual(items[0]["url"],"https://example.com/a")
        self.assertEqual(items[0]["editorialStatus"],"pending")
        self.assertEqual(len(deduplicate(items+items)),1)
    def test_atom(self):
        xml=b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom</title><link href="https://example.com/a"/><published>2026-12-03T12:00:00Z</published></entry></feed>'
        self.assertEqual(len(parse(xml,self.source,self.now,7)[0]),1)
    def test_hosts(self):
        self.assertIsNone(canonical("https://example.com.evil.net/a",["example.com"]))
        self.assertIsNone(canonical("https://user@example.com/a",["example.com"]))
    def test_possible_duplicates(self):
        a={"id":"a","url":"https://example.com/a","publishedAt":"2026-12-03","sourceId":"test","titleKey":"same"}
        b={**a,"id":"b","url":"https://example.com/b"}
        out=deduplicate([a,b])
        self.assertEqual(len(out),2)
        self.assertTrue(all("possibleDuplicates" in x for x in out))

if __name__=="__main__":
    unittest.main()
