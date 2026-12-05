import json
import unittest
import httpx
from app import provider_call, MODELS, URL

class ProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_gpt_oss_request_contract(self):
        requests=[]
        def handler(request):
            payload=json.loads(request.content)
            requests.append(payload)
            self.assertEqual(str(request.url),URL)
            self.assertEqual(request.headers["Authorization"],"Bearer test-key")
            self.assertNotIn("reasoning_format",payload)
            self.assertIs(payload["include_reasoning"],False)
            self.assertIn(payload["reasoning_effort"],("low","medium","high"))
            self.assertEqual(payload["response_format"],{"type":"json_object"})
            return httpx.Response(200,json={"choices":[{"message":{"content":"{}"}}]})
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            for model in MODELS:
                result=await provider_call(client,"test-key",model,"System","Input",1800)
                self.assertEqual(result["choices"][0]["message"]["content"],"{}")
        self.assertEqual([p["model"] for p in requests],list(MODELS))

    async def test_provider_http_error_is_not_treated_as_valid_content(self):
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda r:httpx.Response(429,json={"error":"rate limit"}))) as client:
            with self.assertRaises(httpx.HTTPStatusError):
                await provider_call(client,"test-key",MODELS[0],"System","Input",1800)
