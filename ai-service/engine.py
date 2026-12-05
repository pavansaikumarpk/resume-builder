"""Provider-independent resume review logic. Model output is untrusted."""
import asyncio
import json
import re
from pathlib import Path

PROMPTS = json.loads(Path(__file__).with_name("prompts.json").read_text())

class InvalidReview(ValueError):
    pass

def obj(value):
    return value if isinstance(value, dict) else {}

def arr(value):
    return value if isinstance(value, list) else []

def txt(value):
    return value.strip() if isinstance(value, str) else ""

def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

def indexed(items, keys, expected):
    if not isinstance(items, list):
        raise InvalidReview("Missing decisions")
    result = {}
    for item in items:
        if not isinstance(item, dict) or any(type(item.get(k)) is not int for k in keys):
            raise InvalidReview("Invalid index")
        key = tuple(item[k] for k in keys)
        if key in result:
            raise InvalidReview("Duplicate index")
        result[key] = item
    if set(result) != set(expected):
        raise InvalidReview("Missing or unexpected index")
    return result

async def tailor(call, body):
    from review import tailor as review_resume
    return await review_resume(call, body)

async def dispatch(call, operation, body):
    if operation=="tailor":
        if body.get("mode")=="recommendations":
            from recommendations import recommend
            return await recommend(call,body)
        return await tailor(call,body)
    if operation=="bullet":
        from review import optimize_bullet
        return await optimize_bullet(call,body)
    if operation=="skills":
        skills=body.get("skills")
        if not isinstance(skills,list) or len(dump(skills))>30000:
            raise ValueError("Invalid skills.")
        if not skills:
            return {"success":True,"skills":[]}
        data=await call("Group supplied skills by industry-standard categories; preserve skill IDs and names, never add or remove skills. Return JSON: {\"skills\":[{\"category\":\"\",\"items\":[{\"id\":\"\",\"name\":\"\"}]}]}.",dump({"skills":skills,"jobDescription":txt(body.get("jobDescription"))[:30000]}),1500)
        # Only accept regrouping of exactly the original names and IDs; otherwise keep the input.
        def identity(groups):
            result=[]
            for group in arr(groups):
                for skill in arr(obj(group).get("items")):
                    result.append((txt(obj(skill).get("id")),txt(obj(skill).get("name"))))
            return sorted(result)
        proposed=data.get("skills")
        if not isinstance(proposed,list) or not identity(skills) or identity(proposed)!=identity(skills):
            proposed=skills
        return {"success":True,"skills":proposed}
    if operation=="import":
        lines=body.get("sourceLines")
        if not isinstance(lines,list) or len(lines)>10000:
            raise ValueError("Invalid PDF text.")
        content="\n".join(f"[Page {obj(x).get('page')}, line {obj(x).get('line')}] {txt(obj(x).get('text'))}" for x in lines)
        if not content or len(content)>45000:
            raise ValueError("PDF text exceeds import limit.")
        return await call(PROMPTS["import"],"Parse every meaningful line below. Preserve original wording.\n\n"+content,7000)
    raise ValueError("Unknown operation")
