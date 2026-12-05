"""Interactive two-option recommendations; never mutate candidate content."""
import json
from pathlib import Path
from engine import arr, txt, dump, InvalidReview
from review import inventory, compact, exact_ids, numeric_safe, duplicate, canonical, skill_key, norm, gather_jobs

PROMPTS=json.loads(Path(__file__).with_name("recommendationPrompts.json").read_text())

async def checked(call,system,payload,tokens,key,ids,check):
    for attempt in range(2):
        raw=await call(system,dump({**payload,"repair":bool(attempt)}),tokens)
        try:
            rows=exact_ids(raw.get(key),ids)
            if not all(check(row) for row in rows.values()):
                raise InvalidReview("Invalid review row")
            return rows
        except InvalidReview:
            if attempt:raise

async def limited(values,size,fn):
    batches=[values[i:i+size] for i in range(0,len(values),size)]
    result={}
    for batch in batches:
        result.update(await fn(batch))
    return result

async def recommend(call,body):
    data,jd=body.get("resumeData"),txt(body.get("jobDescription"))
    if not isinstance(data,dict) or not 20<=len(jd)<=30000 or len(dump(data))>180000:
        raise ValueError("Invalid resume or job description")
    points,groups,facts=inventory(data)
    if not points or len(points)>96 or not any(p["source"] for p in points) and not facts:
        raise ValueError("Add resume content or shorten your resume")
    originals=[p for p in points if p["kind"]=="bullet"]
    extras=[]
    for g in groups.values():
        if g["flat"]:continue
        for source in g["extras"]:
            if any(duplicate(source,p["source"]) for p in originals+extras):continue
            extras.append({"id":f"A{len(extras)+1}","kind":"bulletAdd","source":source,**{k:g[k] for k in ("sectionKey","sectionTitle","itemIndex","itemTitle")}})
            if len(extras)>=5:break
        if len(extras)>=5:break
    all_points=points+extras
    context=[compact(p) for p in points if p["source"]]
    fact_text=[f["source"] for f in facts]
    evidence="\n".join([p["source"] for p in context]+fact_text+[p["source"] for p in extras])
    if len(dump({"context":context,"facts":fact_text,"extras":extras}))>45000:raise ValueError("Resume evidence exceeds review limit")
    batch_size=36 if len(all_points)<=36 and len(dump([compact(p) for p in all_points]))<=13000 else 18
    async def draft(b):
        ids={p["id"] for p in b}
        return await checked(call,PROMPTS["draft"],{"jobDescription":jd,"candidateEvidence":[p for p in context if p["id"] not in ids],"facts":fact_text,"points":[compact(p) for p in b]},min(4200,900+len(b)*100),"decisions",[p["id"] for p in b],lambda r:r.get("action") in ("keep","modify","remove","add") and txt(r.get("reason")) and isinstance(r.get("options"),list))
    rows=await limited(all_points,batch_size,draft)
    def keep(p,reason):
        return {**p,"original":"" if p["kind"]=="bulletAdd" else p["source"],"action":"keep","options":[],"reason":txt(reason)[:260],"priority":"none"}
    decisions={};proposals=[]
    for p in all_points:
        row=rows[p["id"]];action=row["action"];source=p["source"];reason=txt(row["reason"]);quote=txt(row.get("jdQuote"))
        decisions[p["id"]]=keep(p,reason)
        valid=action=="add" if p["kind"]=="bulletAdd" else (action in ("modify","remove") and bool(source) or action=="add" and p["kind"]=="text" and not source)
        if not valid:continue
        quote=quote if quote and len(quote)<=240 and norm(quote) in norm(jd) else ""
        values=[""] if action=="remove" else [txt(x) for x in row["options"] if txt(x)]
        accepted=[]
        for value in values:
            if action!="remove":
                max_len=2000 if p["kind"]=="text" else 100 if p["kind"]=="skill" else 650
                if len(value)>max_len or (p["kind"]!="bulletAdd" and (value==source or (p["kind"]!="skill" and canonical(value)==canonical(source)))) or any(duplicate(value,x) for x in accepted):continue
                if p["kind"]=="skill" and skill_key(value)!=skill_key(source):continue
                if not numeric_safe(evidence if p["kind"]=="text" else source,value,preserve=p["kind"] in ("bullet","bulletAdd")):continue
            accepted.append(value)
            proposals.append({**compact(p),"id":p["id"]+":"+str(len(accepted)-1),"sourceId":p["id"],"action":action,"text":value,"reason":reason,"jdQuote":quote})
            if len(accepted)==2:break
    plan=[{k:v for k,v in p.items() if k in ("id","sourceId","kind","source","text","action","itemTitle")} for p in proposals]
    if len(dump(plan))>70000:raise InvalidReview("Too many proposed changes")
    async def verify(b):
        ids={p["id"] for p in b}
        sources={p["sourceId"] for p in b}
        return await checked(call,PROMPTS["verify"],{"jobDescription":jd,"candidateEvidence":[p for p in context if p["id"] not in sources],"facts":fact_text,"otherProposedChanges":[p for p in plan if p["id"] not in ids],"proposals":b},min(2800,600+len(b)*60),"verdicts",[p["id"] for p in b],lambda r:type(r.get("approved")) is bool and txt(r.get("reason")) and (not r["approved"] or r.get("impact") in ("high","medium","low")))
    verdicts=await limited(proposals,32,verify)
    accepted=[]
    for p in all_points:
        options=[];selected=None
        for v in [x for x in proposals if x["sourceId"]==p["id"]]:
            verdict=verdicts[v["id"]]
            if not verdict["approved"] or verdict["impact"]=="low":continue
            if v["action"]!="remove" and p["kind"] in ("bullet","bulletAdd") and (any(o["id"]!=p["id"] and duplicate(o["source"],v["text"]) for o in originals) or any(o["id"]!=p["id"] and duplicate(o["text"],v["text"]) for o in accepted)):continue
            if p["kind"]=="skill" and v["action"]=="modify" and any(o["kind"]=="skill" and o["id"]!=p["id"] and skill_key(o["source"])==skill_key(v["text"]) for o in points):continue
            if selected is None:selected=(v,verdict)
            if v["action"]!="remove":
                options.append({"text":v["text"],"reason":txt(verdict["reason"])[:260]})
                if p["kind"] in ("bullet","bulletAdd"):accepted.append({"id":p["id"],"text":v["text"]})
        if selected:
            v,verdict=selected
            decisions[p["id"]]={**p,"original":"" if p["kind"]=="bulletAdd" else p["source"],"action":v["action"],"options":options,"reason":v["reason"][:260],"jdQuote":v["jdQuote"],"priority":verdict["impact"],"qualityStatus":"verified"}
    byid={p["id"]:p for p in points}
    flat_sections={}
    for g in groups.values():
        ids=g["ids"]
        if g["flat"]:
            flat_sections.setdefault(g["sectionKey"],[]).extend(ids)
            continue
        if ids and all(decisions[i]["action"]=="remove" for i in ids):
            decisions[ids[0]]=keep(byid[ids[0]],"Retain at least one original achievement.")
    for ids in flat_sections.values():
        if ids and all(decisions[i]["action"]=="remove" for i in ids):
            decisions[ids[0]]=keep(byid[ids[0]],"Retain at least one original activity.")
    items=[decisions[p["id"]] for p in all_points if p["kind"]!="bulletAdd" or decisions[p["id"]]["action"]=="add"]
    return {"success":True,"reviewVersion":3,"engine":"python","reviewedPointCount":len(points),"items":items,"changedPointCount":sum(p["action"]!="keep" for p in items)}
