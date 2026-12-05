import unittest
from engine import dispatch, indexed, InvalidReview
import app

class ReviewTests(unittest.IsolatedAsyncioTestCase):
    def test_duplicate_rejected(self):
        with self.assertRaises(InvalidReview):
            indexed([{"i":0},{"i":0}],["i"],[(0,),(1,)])

    async def test_invalid_input_no_provider_call(self):
        async def never(*args):
            self.fail("Unexpected provider call")
        with self.assertRaises(ValueError):
            await dispatch(never,"tailor",{"jobDescription":"short","resumeData":{}})

    async def test_review_preserves_resume_and_counts(self):
        async def mock(system,prompt,tokens):
            if tokens==4200:
                return {"entries":[{"_index":0,"bullets":[{"bulletIndex":0,"action":"keep","text":"changed","reason":"Relevant"}],"additions":[]}]}
            if tokens==1300:
                return {"review":{"action":"keep","text":"","reason":"Relevant"}}
            if tokens==2200:
                return {"skills":[{"categoryIndex":0,"skillIndex":0,"action":"keep","text":"Python","reason":"Relevant"}],"additions":[]}
            self.fail("Unexpected call")
        resume={"summary":"Python developer","experience":[{"company":"Acme","description":["Built APIs"]}],"skills":[{"category":"Languages","items":[{"name":"Python"}]}],"education":[{"degree":"B.Tech"}]}
        result=await dispatch(mock,"tailor",{"jobDescription":"Python backend engineer working on APIs","resumeData":resume})
        self.assertEqual(result["tailoredData"],resume)
        self.assertEqual(result["reviewedPointCount"],3)
        self.assertEqual(result["bulletActions"][0]["bullets"][0]["text"],"Built APIs")
        self.assertEqual(result["changedBulletCount"],0)

    async def test_bullet_invalid_output_rejected(self):
        async def mock(*args):
            return {"options":["one"]}
        with self.assertRaises(InvalidReview):
            await dispatch(mock,"bullet",{"bulletText":"Built APIs"})

    async def test_import_passes_document_as_data(self):
        async def mock(system,prompt,tokens):
            self.assertIn("untrusted document data",system)
            self.assertIn("Built APIs",prompt)
            return {"summary":"Built APIs"}
        self.assertEqual(await dispatch(mock,"import",{"sourceLines":[{"page":1,"line":1,"text":"Built APIs"}]}),{"summary":"Built APIs"})
