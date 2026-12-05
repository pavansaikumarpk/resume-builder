import json
import unittest
from engine import dispatch, InvalidReview

JD="Python backend engineer. Develop REST APIs, automate testing, and use Docker."
RESUME={"summary":"Developer","experience":[{"company":"Acme","description":["Worked on Python APIs for 20 users","","Automated endpoint tests","Wrote notes"],"additionalEvidence":["Maintained Python API documentation"]}],"skills":[{"category":"Languages","items":[{"name":"Python"}]}],"sections":[{"key":"summary"},{"key":"experience"},{"key":"skills"}],"personalInfo":{"email":"private@example.org"},"importedText":"PRIVATE PDF"}
def mock(decide,verify=None):
    async def call(system,prompt,tokens):
        p=json.loads(prompt)
        assert "private@example.org" not in prompt and "PRIVATE PDF" not in prompt
        if "points" in p:
            return {"decisions":[decide(x) or {"id":x["id"],"action":"keep","options":[],"reason":"Original is clear","jdQuote":""} for x in p["points"]]}
        return {"verdicts":[{"id":x["id"],"approved":verify(x) if verify else True,"impact":"high","reason":"Material improvement grounded in source"} for x in p["proposals"]]}
    return call

class RecommendationTests(unittest.IsolatedAsyncioTestCase):
    async def run_review(self,call):
        return await dispatch(call,"tailor",{"mode":"recommendations","resumeData":RESUME,"jobDescription":JD})

    async def test_two_options_and_stable_raw_indexes(self):
        def decide(p):
            if p["source"].startswith("Worked on"):
                return {"id":p["id"],"action":"modify","options":["Developed Python APIs supporting 20 users","Supported 20 users through Python API development"],"reason":"Clarifies technical work","jdQuote":"Develop REST APIs"}
            if p["source"]=="Wrote notes":
                return {"id":p["id"],"action":"remove","options":[],"reason":"Low relevance","jdQuote":""}
        r=await self.run_review(mock(decide))
        self.assertEqual(r["reviewVersion"],3)
        self.assertEqual(r["reviewedPointCount"],5)
        self.assertEqual(len(next(x for x in r["items"] if x.get("bulletIndex")==0)["options"]),2)
        self.assertEqual(next(x for x in r["items"] if x.get("bulletIndex")==2)["action"],"keep")
        self.assertEqual(next(x for x in r["items"] if x.get("bulletIndex")==3)["action"],"remove")

    async def test_new_point_requires_separate_evidence_and_user_choice(self):
        def decide(p):
            if p["kind"]=="bulletAdd":
                return {"id":p["id"],"action":"add","options":[p["source"]],"reason":"Useful documentation","jdQuote":"Develop REST APIs"}
        r=await self.run_review(mock(decide))
        self.assertEqual(next(x for x in r["items"] if x["kind"]=="bulletAdd")["options"][0]["text"],"Maintained Python API documentation")

    async def test_unsupported_metric_and_verifier_rejection(self):
        def decide(p):
            if p["source"].startswith("Worked on"):
                return {"id":p["id"],"action":"modify","options":["Developed Docker APIs for 90 users","Developed Python APIs supporting 20 users"],"reason":"Improve","jdQuote":""}
        r=await self.run_review(mock(decide,lambda p:False))
        self.assertEqual(r["changedPointCount"],0)

    async def test_missing_decisions_rejected(self):
        async def call(*args):return {"decisions":[]}
        with self.assertRaises(InvalidReview):await self.run_review(call)
