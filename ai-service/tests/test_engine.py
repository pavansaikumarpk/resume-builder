import json
import unittest
from engine import dispatch, indexed, InvalidReview
from review import inventory, duplicate, numeric_safe, skill_key, assess_requirements
import app

JD="Required Python and REST APIs. Preferred Kubernetes experience."

def result_mock(override=None, verify=None):
    async def mock(system,prompt,tokens):
        payload=json.loads(prompt)
        if tokens==1800:
            return {"requirements":[{"quote":"Python","priority":"required","kind":"skill"},{"quote":"REST APIs","priority":"required","kind":"skill"},{"quote":"Kubernetes","priority":"preferred","kind":"skill"},{"quote":"Invented requirement","priority":"required","kind":"skill"}]}
        if tokens==3000:
            return {"assessments":[{"id":r["id"],"status":"unclear","reason":"No explicit example selected.","evidence":[]} for r in payload["requirements"]]}
        if tokens==3800:
            assert payload["jobDescription"]==JD
            points=payload["points"]
            if override:
                value=override(points)
                if value is not None:return {"decisions":value}
            return {"decisions":[{"id":p["id"],"action":"keep","text":"","reason":"Retain the existing evidence.","requirementIds":["R1"]} for p in points]}
        if tokens==2200:
            assert payload["jobDescription"]==JD and "otherProposedChanges" in payload
            return {"verdicts":[{"id":p["id"],"approved":verify(p) if verify else True,"reason":"Checked against source and target.","impact":"high"} for p in payload["proposals"]]}
        raise AssertionError("Unexpected call")
    return mock

class ReviewTests(unittest.IsolatedAsyncioTestCase):
    def test_duplicate_rejected(self):
        with self.assertRaises(InvalidReview):
            indexed([{"i":0},{"i":0}],["i"],[(0,),(1,)])

    async def test_invalid_input_no_provider_call(self):
        async def never(*args): self.fail("Unexpected provider call")
        with self.assertRaises(ValueError):
            await dispatch(never,"tailor",{"jobDescription":"short","resumeData":{}})

    async def test_full_coverage_preserves_raw_indexes_and_private_content(self):
        resume={"summary":"Python developer","experience":[{"company":"Acme","description":["Built REST APIs","","• Used Python",{"text":"Tested services"}]}],"projects":[{"name":"App","description":"Wrote tests\n\nShipped a demo"}],"skills":[{"category":"Languages","items":[{"name":"Python"},""]}],"education":[{"degree":"B.Tech"}],"personalInfo":{"email":"private@example.org"},"custom_1":[{"date":"2025","text":"Mentored peers"}],"sections":[{"key":"summary"},{"key":"experience"},{"key":"projects"},{"key":"skills"},{"key":"education"},{"key":"custom_1","isCustom":True,"type":"bullets","title":"Activities"}]}
        mock=result_mock()
        async def checked(system,prompt,tokens):
            self.assertNotIn("private@example.org",prompt)
            return await mock(system,prompt,tokens)
        result=await dispatch(checked,"tailor",{"jobDescription":JD,"resumeData":resume})
        self.assertEqual(result["tailoredData"],resume)
        self.assertEqual(result["reviewedBulletCount"],6)
        self.assertEqual(result["reviewedPointCount"],8)
        self.assertEqual([b["bulletIndex"] for b in result["bulletActions"][0]["bullets"]],[0,2,3])
        self.assertEqual([r["quote"] for r in result["requirements"]],["Python","REST APIs","Kubernetes"])

    async def test_omitted_ids_are_retried_then_rejected(self):
        count=0
        def omit(points):
            nonlocal count
            count+=1
            return []
        with self.assertRaises(InvalidReview):
            await dispatch(result_mock(omit),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Python"}})
        self.assertEqual(count,2)

    async def test_unsupported_metrics_and_tools_withheld(self):
        def rewrite(points):
            return [{"id":p["id"],"action":"modify","text":"Built REST APIs using Kubernetes for 500 users","reason":"Target role","requirementIds":["R2"]} if p["kind"]=="bullet" else {"id":p["id"],"action":"keep","reason":"Keep","requirementIds":[]} for p in points]
        r=await dispatch(result_mock(rewrite),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Built REST APIs for 20 users"]}]}})
        d=r["bulletActions"][0]["bullets"][0]
        self.assertEqual(d["action"],"keep")
        self.assertEqual(d["qualityStatus"],"withheld")

    async def test_duplicate_rewrite_across_projects_and_experience_withheld(self):
        def rewrite(points):
            return [{"id":p["id"],"action":"modify","text":"Built and tested REST APIs with Python","reason":"Matches APIs","requirementIds":["R2"]} if p["kind"]=="bullet" and p["source"]=="Wrote REST APIs with Python" else {"id":p["id"],"action":"keep","reason":"Keep","requirementIds":[]} for p in points]
        r=await dispatch(result_mock(rewrite),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Wrote REST APIs with Python"]}],"projects":[{"description":["Built and tested REST APIs with Python"]}]}})
        self.assertEqual(r["bulletActions"][0]["bullets"][0]["qualityStatus"],"withheld")
        self.assertIn("duplicate",r["bulletActions"][0]["bullets"][0]["reason"])

    async def test_independent_verifier_can_reject(self):
        def rewrite(points):
            return [{"id":p["id"],"action":"modify","text":"Implemented REST APIs with Python","reason":"Relevant","requirementIds":["R1"]} if p["kind"]=="bullet" else {"id":p["id"],"action":"keep","reason":"Keep","requirementIds":[]} for p in points]
        r=await dispatch(result_mock(rewrite,lambda p:False),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Built REST APIs with Python"]}]}})
        self.assertEqual(r["bulletActions"][0]["bullets"][0]["action"],"keep")

    async def test_jd_only_skill_not_added(self):
        r=await dispatch(result_mock(),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Built Python scripts"]}]}})
        self.assertNotIn("Kubernetes",[s["name"] for s in r["skillAdditions"]])
        self.assertIn("Python",[s["name"] for s in r["skillAdditions"]])

    async def test_remove_all_points_is_not_recommended(self):
        def remove(points):
            return [{"id":p["id"],"action":"remove" if p["kind"]=="bullet" else "keep","reason":"Low relevance","requirementIds":[]} for p in points]
        r=await dispatch(result_mock(remove),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Tested software","Wrote notes"]}]}})
        self.assertEqual([b["action"] for b in r["bulletActions"][0]["bullets"]],["keep","remove"])

    async def test_bullet_variations_reject_unsupported_numbers_and_duplicates(self):
        async def mock(system,prompt,tokens):
            if tokens==1200:
                return {"options":["Implemented REST APIs for 20 users","Implemented REST APIs for 20 users","Implemented REST APIs for 900 users"]}
            return {"verdicts":[{"id":"V1","approved":True,"reason":"Preserves the source fact."}]}
        result=await dispatch(mock,"bullet",{"bulletText":"Built REST APIs for 20 users"})
        self.assertEqual(result["options"],["Implemented REST APIs for 20 users"])

    async def test_import_passes_document_as_data(self):
        async def mock(system,prompt,tokens):
            self.assertIn("untrusted document data",system)
            self.assertIn("Built APIs",prompt)
            return {"summary":"Built APIs"}
        self.assertEqual(await dispatch(mock,"import",{"sourceLines":[{"page":1,"line":1,"text":"Built APIs"}]}),{"summary":"Built APIs"})


    async def test_missing_decisions_repaired_without_dropping_points(self):
        attempts=0
        def repair(points):
            nonlocal attempts
            attempts+=1
            if attempts==1:
                return []
            return None
        r=await dispatch(result_mock(repair),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Python developer"}})
        self.assertEqual(attempts,2)
        self.assertEqual(r["reviewedPointCount"],1)

    async def test_new_bullet_requires_distinct_same_entry_evidence(self):
        r=await dispatch(result_mock(),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","projects":[{"name":"App","description":["Built REST APIs"],"additionalEvidence":["Tested Python scripts with fixtures","Built REST APIs"]}]}})
        additions=r["bulletActions"][0]["additions"]
        self.assertEqual(len(additions),1)
        self.assertEqual(additions[0]["text"],"Tested Python scripts with fixtures")

    async def test_aliases_prevent_duplicate_skills(self):
        r=await dispatch(result_mock(),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","projects":[{"description":["Built REST APIs"]}],"skills":[{"category":"Backend","items":[{"name":"REST API"}]}]}})
        self.assertEqual(r["skillAdditions"],[])
        self.assertNotEqual(skill_key("Java"),skill_key("JavaScript"))
        self.assertNotEqual(skill_key("C++"),skill_key("C#"))

    async def test_single_bullet_verifier_rejects_fabricated_skill(self):
        async def mock(system,prompt,tokens):
            if tokens==1200:
                return {"options":["Implemented APIs with Kubernetes"]}
            return {"verdicts":[{"id":"V1","approved":False,"reason":"Kubernetes not in source."}]}
        r=await dispatch(mock,"bullet",{"bulletText":"Built APIs","jobDescription":JD})
        self.assertEqual(r["options"],[])


    async def test_hidden_sections_not_sent_to_model(self):
        resume={"summary":"Hidden summary","experience":[{"description":["Hidden achievement"]}],"projects":[{"name":"Visible","description":["Built Python scripts"]}],"sections":[{"key":"projects"}]}
        mock=result_mock()
        async def checked(system,prompt,tokens):
            self.assertNotIn("Hidden achievement",prompt)
            self.assertNotIn("Hidden summary",prompt)
            return await mock(system,prompt,tokens)
        r=await dispatch(checked,"tailor",{"jobDescription":JD,"resumeData":resume})
        self.assertEqual(r["reviewedPointCount"],1)
        self.assertEqual(r["skillAdditions"],[])
        self.assertEqual(r["sectionReviews"],[])

    async def test_fit_source_must_be_real_and_listing_is_not_demonstration(self):
        requirements=[{"id":"R1","quote":"Python"},{"id":"R2","quote":"Kubernetes"}]
        context=[{"id":"P1","kind":"skill","source":"Python","category":"Languages"}]
        async def mock(*args):
            return {"assessments":[{"id":"R1","status":"demonstrated","reason":"Python skill listed","evidence":[{"sourceId":"P1","quote":"Python"}]},{"id":"R2","status":"demonstrated","reason":"Invented","evidence":[{"sourceId":"P1","quote":"Managed Kubernetes"}]}]}
        r=await assess_requirements(mock,requirements,context,JD)
        self.assertEqual(r["R1"]["status"],"listed")
        self.assertEqual(r["R2"]["status"],"unclear")
        self.assertEqual(r["R2"]["evidence"],[])

    async def test_existing_duplicate_is_reviewed_for_removal(self):
        resume={"summary":"Python developer","experience":[{"description":["Built Python scripts","Built Python scripts"]}],"skills":[{"category":"Languages","items":["Python"]}]}
        r=await dispatch(result_mock(),"tailor",{"jobDescription":JD,"resumeData":resume})
        self.assertEqual([b["action"] for b in r["bulletActions"][0]["bullets"]],["keep","remove"])

    async def test_low_impact_rewrites_withheld(self):
        def rewrite(points):
            return [{"id":p["id"],"action":"modify","text":"Implemented Python scripts","reason":"Word choice","requirementIds":["R1"]} if p["kind"]=="bullet" else {"id":p["id"],"action":"keep","reason":"Keep","requirementIds":[]} for p in points]
        mock=result_mock(rewrite)
        async def low(system,prompt,tokens):
            r=await mock(system,prompt,tokens)
            if tokens==2200:
                for v in r["verdicts"]:v["impact"]="low"
            return r
        r=await dispatch(low,"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Built Python scripts"]}],"skills":[{"category":"Languages","items":["Python"]}]}})
        self.assertEqual(r["bulletActions"][0]["bullets"][0]["qualityStatus"],"withheld")
        self.assertEqual(r["changedBulletCount"],0)


    async def test_high_impact_required_addition_is_prioritized(self):
        r=await dispatch(result_mock(),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","projects":[{"description":["Built REST APIs"],"additionalEvidence":["Tested Python scripts with fixtures"]}]}})
        self.assertEqual(r["bulletActions"][0]["additions"][0]["priority"],"high")

    async def test_unavailable_fit_assessment_does_not_drop_point_review(self):
        base=result_mock()
        async def mock(system,prompt,tokens):
            if tokens==3000: return {"assessments":[]}
            return await base(system,prompt,tokens)
        r=await dispatch(mock,"tailor",{"jobDescription":JD,"resumeData":{"summary":"Python developer"}})
        self.assertEqual(r["reviewedPointCount"],1)
        self.assertFalse(r["quality"]["fitAssessmentAvailable"])


    async def test_one_click_draft_skips_unused_fit_report(self):
        calls=[]
        mock=result_mock()
        async def checked(system,prompt,tokens):
            calls.append(tokens)
            return await mock(system,prompt,tokens)
        r=await dispatch(checked,"tailor",{"jobDescription":JD,"mode":"draft","resumeData":{"summary":"Python developer"}})
        self.assertEqual(r["reviewedPointCount"],1)
        self.assertNotIn(3000,calls)
        self.assertIn(1800,calls)
        self.assertIn(3800,calls)
