import unittest,copy
from datetime import timedelta
from reserve import available,recover,inventory
from collect import ROOT,stamp
from editorial import read_json
from validate import validate

class ReserveTests(unittest.TestCase):
    def setUp(self):
        self.r=read_json(ROOT/"config/editorial-reserve.json")
        self.cfg=read_json(ROOT/"config/sources.json")
        self.data={"schemaVersion":1,"updatedAt":None,"news":[],"repositories":[],"videos":[]}
        self.now=stamp(self.r["news"][0]["reviewedAt"])+timedelta(minutes=1)
        self.n=self.r["news"][0]
    def test_expiration(self):
        self.assertEqual(available(self.r,self.data,"news",max(stamp(x["expiresAt"]) for x in self.r["news"])+timedelta(seconds=1)),[])
    def test_consumed_id_and_url(self):
        self.data["news"]=[self.n["candidate"]]
        self.assertEqual(len(available(self.r,self.data,"news",self.now)),1)
        self.data["news"][0]={**self.n["candidate"],"id":"other"}
        self.assertEqual(len(available(self.r,self.data,"news",self.now)),1)
    def test_invalid_evidence_fails_closed(self):
        self.assertFalse(recover(self.data,self.cfg,self.now,"news",lambda *a:"changed",None,None))
        self.assertEqual(self.data["news"],[])
    def test_next_candidate_after_rejection_and_replay(self):
        entries={x["candidate"]["id"]:x for x in self.r["news"]}
        def body(c,s):
            if c["id"]==self.n["candidate"]["id"]:return "changed"
            return " ".join(entries[c["id"]]["draft"]["evidence"])
        self.assertTrue(recover(self.data,self.cfg,self.now,"news",body,None,None))
        self.assertFalse(recover(self.data,self.cfg,self.now,"news",body,None,None))
        self.assertEqual(len(self.data["news"]),1)
        self.data["updatedAt"]=self.data["news"][0]["publishedAt"]
        validate(self.cfg,self.data)
    def test_changed_repo_license_rejected(self):
        self.assertFalse(recover(self.data,self.cfg,self.now,"repositories",None,
          lambda name:{"name":name,"id":"wrong","url":"https://github.com/"+name,"license":"changed"},lambda name:"unused"))
    def test_inventory(self):
        self.assertEqual(inventory(self.data,self.now),{"news":2,"repositories":2})
if __name__=="__main__":unittest.main()
