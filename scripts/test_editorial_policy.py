import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import cloud
import incident
from editorial_policy import priority_streak_start, recovery_targets
from validate import validate_editorial_status

DAY = "2026-12-17"
NOW = datetime(2026, 12, 17, 19, tzinfo=timezone.utc)
SOURCE = {"id": "official", "type": "primary"}
CONFIG = {"sources": [SOURCE], "editorial": {"timezone":"America/Montevideo",
          "cloud":{"billingAllowed":False},"dailyTargets":{"news":1,"repositories":1},
          "dailyMinimums":{"news":1}}}
METRIC={"date":DAY,"newsMinimumMet":False,"counts":{"news":0,"repositories":1}}
QUIET={"newsStatus":"no_verified_news","noNewsStreak":1,"repoStatus":"recommended","executionStatus":"success"}
WORKFLOW=(Path(__file__).parents[1]/".github/workflows/health.yml").read_text()
MONITOR=textwrap.dedent(WORKFLOW.split("python - <<'PY'\n",1)[1].rsplit("\n          PY",1)[0])

class EditorialPolicyTests(unittest.TestCase):
    def cloud_result(self, source_state, days=None, *, published=False, reserve_only=False, repo_present=True, repositories_only=False, recover_repo=False):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            for folder in ("site/data", ".cache", "config"):
                (root/folder).mkdir(parents=True)
            item={"publishedAt":"2026-12-17T18:00:00Z"}
            data={"news":[item] if published else [],"repositories":[item] if repo_present else []}
            for path, value in (("config/sources.json",CONFIG),("site/data/radar.json",data),
                                ("site/data/editorial-status.json",{"schemaVersion":1,"days":days or {}})):
                (root/path).write_text(json.dumps(value))
            def collector(args, **kwargs):
                if 'discover' in args:
                    (root/".cache/repositories.json").write_text("[]")
                    return subprocess.CompletedProcess(args,0)
                if repositories_only:
                    self.fail("Repository-only recovery ran news collection")
                (root/".cache/candidates.json").write_text(json.dumps({
                    "sources":[{"sourceId":"official","state":source_state}],"candidates":[]}))
                return subprocess.CompletedProcess(args,0 if source_state=="ok" else 1)
            def recover(data, config, now, kind, *args):
                if repositories_only:
                    self.assertEqual(kind,"repositories")
                if kind=="repositories" and recover_repo:
                    data["repositories"].append(item)
                    return True
                return False
            with patch.object(cloud,"ROOT",root), patch.object(cloud,"datetime") as clock, \
                 patch.object(cloud.subprocess,"run",side_effect=collector), \
                 patch.object(cloud,"recover",side_effect=recover), patch.object(cloud,"validate"), patch.object(cloud,"inventory",return_value={}), \
                 contextlib.redirect_stdout(io.StringIO()):
                clock.now.return_value=NOW
                rc=cloud.run(reserve_only=reserve_only,repositories_only=repositories_only)
            state=json.loads((root/"site/data/editorial-status.json").read_text())
            self.assertTrue(validate_editorial_status(state))
            today=state["days"][DAY]
            return rc,today

    def test_cloud_healthy_zero_news_is_success(self):
        rc,s=self.cloud_result("ok")
        self.assertEqual((rc,s["newsStatus"],s["noNewsStreak"],s["executionStatus"]),(0,"no_verified_news",1,"success"))
        self.assertEqual(recovery_targets(METRIC,s,1),[])

    def test_cloud_outage_does_not_get_counted_as_quiet(self):
        rc,s=self.cloud_result("error")
        self.assertEqual((rc,s["newsStatus"],s["noNewsStreak"],s["executionStatus"]),(1,"source_unavailable",0,"technical_incident"))
        self.assertEqual(recovery_targets(METRIC,s,1),["news"])

    def test_reserve_only_does_not_fake_full_search(self):
        rc,s=self.cloud_result("ok",reserve_only=True)
        self.assertEqual((rc,s["newsStatus"]),(1,"search_not_run"))
        rc,s=self.cloud_result("error",{DAY:QUIET},reserve_only=True)
        self.assertEqual((rc,s["newsStatus"],s["noNewsStreak"]),(0,"no_verified_news",1))

    def test_fourth_day_reset_and_same_day_rerun(self):
        days={day:QUIET for day in ("2026-12-14","2026-12-15","2026-12-16",DAY)}
        self.assertIsNone(priority_streak_start("2026-12-16",{**QUIET,"noNewsStreak":3}))
        rc,s=self.cloud_result("ok",days)
        self.assertEqual((rc,s["noNewsStreak"]),(0,4))
        self.assertEqual(priority_streak_start(DAY,s),"2026-12-14")
        self.assertEqual(priority_streak_start("2026-12-18",{**s,"noNewsStreak":5}),"2026-12-14")
        _,s=self.cloud_result("ok",days,published=True)
        self.assertEqual(s["noNewsStreak"],0)
        self.assertIsNone(priority_streak_start(DAY,s))

    def test_quiet_day_with_repo_miss_is_persisted_and_recoverable(self):
        # Regression: December 22 Cloud and Health failed to commit this state.
        rc,s=self.cloud_result("ok",repo_present=False)
        self.assertEqual((rc,s["newsStatus"],s["noNewsStreak"],s["repoStatus"],s["executionStatus"]),
                         (1,"no_verified_news",1,"not_found","incomplete"))
        metric={**METRIC,"counts":{"news":0,"repositories":0}}
        self.assertEqual(recovery_targets(metric,s,1),["repositories"])
        rc,again=self.cloud_result("error",{DAY:s},repo_present=False,repositories_only=True, recover_repo=True)
        self.assertEqual((rc,again["newsStatus"],again["noNewsStreak"],again["repoStatus"],again["executionStatus"]),
                         (0,"no_verified_news",1,"recommended","success"))

    def test_repo_only_without_news_evidence_cannot_fake_quiet_day(self):
        rc,s=self.cloud_result("error",repo_present=False,repositories_only=True,recover_repo=True)
        self.assertEqual((rc,s["newsStatus"],s["noNewsStreak"],s["executionStatus"]),(1,"search_not_run",0,"incomplete"))
        self.assertEqual(recovery_targets(METRIC,s,1),["news"])

    def test_validator_rejects_incomplete_as_success(self):
        state={"schemaVersion":1,"days":{DAY:{**QUIET,"repoStatus":"not_found","executionStatus":"success"}}}
        with self.assertRaises(ValueError):
            validate_editorial_status(state)

    def test_repo_target_is_still_required(self):
        self.assertEqual(recovery_targets(METRIC,QUIET,2),["repositories"])

    def test_incident_report_does_not_open_issue_for_quiet_day(self):
        root=Path(__file__).parent
        with patch.object(Path,"exists",return_value=True), patch.object(incident,"ROOT",root), \
             patch.object(incident,"read_json",side_effect=[CONFIG,{},{"days":{DAY:QUIET}}]), \
             patch.object(incident,"daily_status",return_value=METRIC), \
             patch.dict(os.environ,{"JOB_STATUS":"success"}), patch.object(incident,"gh",return_value="[]") as gh:
            incident.main()
        self.assertEqual([call.args[:2] for call in gh.call_args_list],[("issue","list")])

    def test_monitor_does_not_dispatch_for_quiet_day_and_deduplicates_alert(self):
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/"radar-health.json"
            result={"recoveryTargets":[],"priorityEditorialStreakStart":"2026-12-14",
                    "missingDays":[],"recoveredDays":[],"reserve":{"news":2,"repositories":2},
                    "youtube":{"available":True,"matches":True},"publicMatches":True}
            path.write_text(json.dumps(result))
            title="Radar: alerta editorial prioritaria — racha iniciada 2026-12-14"
            def gh(args, **kwargs):
                if "--state" in args and args[args.index("--state")+1]=="all":
                    return json.dumps([{"number":1,"title":title}])
                return "[]"
            with patch.dict(os.environ,{"RUNNER_TEMP":temp,"DRY_RUN":"false"}), \
                 patch.object(subprocess,"check_output",side_effect=gh) as command:
                exec(compile(MONITOR,"health.yml","exec"),{})
                self.assertFalse(any(c.args[0][1:3] in (["workflow","run"],["issue","create"]) for c in command.call_args_list))
                command.reset_mock()
                result["recoveryTargets"]=["news"]
                result["priorityEditorialStreakStart"]=None
                path.write_text(json.dumps(result))
                exec(compile(MONITOR,"health.yml","exec"),{})
                self.assertTrue(any(c.args[0][1:4]==["workflow","run","cloud.yml"] for c in command.call_args_list))
                command.reset_mock()
                result["recoveryTargets"]=["repositories"]
                path.write_text(json.dumps(result))
                exec(compile(MONITOR,"health.yml","exec"),{})
                self.assertTrue(any(c.args[0][1:4]==["workflow","run","cloud.yml"] and "repositories_only=true" in c.args[0] for c in command.call_args_list))

if __name__ == "__main__":
    unittest.main()
