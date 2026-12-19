import unittest
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from youtube import parse_feed, unavailable
C="UC95R9lT2fOMIePGS2FTS0rA"
V="VvXm-tC58yU"
NOW=datetime(2026,12,3,20,tzinfo=timezone.utc)
def feed(channel=C,entry_channel=C,date="2026-12-03T13:10:13+00:00",video=V):
    return f'<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/"><yt:channelId>{channel[2:]}</yt:channelId><entry><yt:channelId>{entry_channel}</yt:channelId><yt:videoId>{video}</yt:videoId><title>Video</title><published>{date}</published><media:group><media:description>Description</media:description><media:thumbnail url="https://i3.ytimg.com/vi/{video}/hqdefault.jpg"/></media:group></entry></feed>'.encode()
class YouTubeTests(unittest.TestCase):
    def test_public(self):
        videos=parse_feed(feed(),C,NOW)
        self.assertEqual(len(videos),1)
        self.assertEqual(videos[0]["url"],"https://www.youtube.com/watch?v="+V)
        self.assertEqual(videos[0]["description"],"Description")
    def test_future(self):
        self.assertEqual(parse_feed(feed(date="2026-12-04T23:00:00Z"),C,NOW),[])
    def test_wrong_channel(self):
        with self.assertRaises(ValueError):parse_feed(feed(entry_channel="UC"+"X"*22),C,NOW)
    def test_bad_id(self):
        with self.assertRaises(ValueError):parse_feed(feed(video="invalid"),C,NOW)
    def test_bad_xml(self):
        with self.assertRaises(ValueError):parse_feed(b"<html/>",C,NOW)
    def test_outage_is_soft(self):
        self.assertTrue(unavailable(HTTPError("u",503,"Service Unavailable",{},None)))
        self.assertTrue(unavailable(URLError("timeout")))
        self.assertFalse(unavailable(HTTPError("u",404,"Not Found",{},None)))
if __name__=="__main__":unittest.main()
