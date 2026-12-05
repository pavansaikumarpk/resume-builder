import json
import unittest
from engine import dispatch, indexed, InvalidReview
from review import inventory, duplicate, numeric_safe
import app

JD="Required Python and REST APIs. Preferred Kubernetes experience."

def result_mock(override=None, verify=None):
    async def mock(system,prompt,tokens):
        payload=json.loads(prompt)
        if tokens==1800:
            return {"requirements":[{"quote":"Python","priority":"required","kind":"skill"},{"quote":"REST APIs","priority":"required","kind":"skill"},{"quote":"Kubernetes","priority":"preferred","kind":"skill"},{"quote":"Invented requirement","priority":"required","kind":"skill"}]}
        if tokens==3800:
            points=payload["points"]
            if override:
                value=override(points)
                if value is not None:return {"decisions":value}
            return {"decisions":[{"id":p["id"],"action":"keep","text":"","reason":"Retain the existing evidence.","requirementIds":["R1"]} for p in points]}
        if tokens==2200:
            return {"verdicts":[{"id":p["id"],"approved":verify(p) if verify else True,"reason":"Checked against source and target."} for p in payload["proposals"]]}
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
        resume={"summary":"Python developer","experience":[{"company":"Acme","description":["Built REST APIs","","• Used Python",{"text":"Tested services"}]}],"projects":[{"name":"App","description":"Wrote tests\n\nShipped a demo"}],"skills":[{"category":"Languages","items":[{"name":"Python"},""]}],"education":[{"degree":"B.Tech"}],"personalInfo":{"email":"private@example.org"},"custom_1":[{"date":"2025","text":"Mentored peers"}],"sections":[{"key":"custom_1","isCustom":True,"type":"bullets","title":"Activities"}]}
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
            return [{"id":p["id"],"action":"modify","text":"Built and tested REST APIs with Python","reason":"Matches APIs","requirementIds":["R2"]} if p["kind"]=="bullet" and p["source"]=="Wrote Python services" else {"id":p["id"],"action":"keep","reason":"Keep","requirementIds":[]} for p in points]
        r=await dispatch(result_mock(rewrite),"tailor",{"jobDescription":JD,"resumeData":{"summary":"Developer","experience":[{"description":["Wrote Python services"]}],"projects":[{"description":["Built and tested REST APIs with Python"]}]}})
        self.assertEqual(r["bulletActions"][0]["bullets"][0]["qualityStatus"],"withheld")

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
        async def mock(*args):
            return {"options":["Implemented REST APIs for 20 users","Implemented REST APIs for 20 users","Implemented REST APIs for 900 users"]}
        result=await dispatch(mock,"bullet",{"bulletText":"Built REST APIs for 20 users"})
        self.assertEqual(result["options"],["Implemented REST APIs for 20 users"])

    async def test_import_passes_document_as_data(self):
        async def mock(system,prompt,tokens):
            self.assertIn("untrusted document data",system)
            self.assertIn("Built APIs",prompt)
            return {"summary":"Built APIs"}
        self.assertEqual(await dispatch(mock,"import",{"sourceLines":[{"page":1,"line":1,"text":"Built APIs"}]}),{"summary":"Built APIs"})
