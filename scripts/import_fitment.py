"""Build a static vehicle index from the application tables in the FILTRON catalog."""
import concurrent.futures
import html
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import unquote, parse_qs

root = Path(__file__).resolve().parents[1]
cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
catalog = json.loads((root / "catalog.json").read_text())
url = "https://filtron.eu/ru/catalog/search-results/product.html/"
pattern = re.compile(rb'data-g-binding-params="([^"]+)"[^>]*data-g-binding-application-link')
def collect(row):
    key = row[2]
    file = cache / (key.replace("/", "_") + ".json")
    if file.exists():
        return
    page = subprocess.check_output(["curl","-fsSL","--retry","3","--retry-all-errors","--max-time","70","--compressed",url+key+".html"])
    if b"</html>" not in page or key.encode() not in page.lower():
        raise ValueError("Incomplete product page for "+key)
    fit = {}
    for entry in set(pattern.findall(page)):
        query = parse_qs(unquote(html.unescape(entry.decode())).lstrip("?"))
        def val(name):
            return query.get(name, [""])[0].strip()
        brand, model, engine = val("vehicleMakeId"), val("vehicleModelId"), val("vehicleTypeId")
        if not (brand and model and engine):
            continue
        power = val("bhp")
        dates = " – ".join(x[:7] for x in (val("vehicleManufacturedFrom"),val("vehicleManufacturedTo")) if x and x!="-")
        label = " · ".join(x for x in (val("vehicleName"),val("modelCode"),val("engineCode"),power+" л.с." if power and power!="-" else "",dates) if x and x!="-")
        fit[(brand,model,engine)] = (brand,val("vehicleMake"),model,val("vehicleModel"),engine,label)
    tmp=file.with_suffix(".tmp")
    tmp.write_text(json.dumps(list(fit.values()),ensure_ascii=False))
    tmp.replace(file)
def save(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":")))
def build():
    brands,models,engines,parts={},{},{},{}
    for idx,(_,_,key) in enumerate(catalog):
        rows=json.loads((cache/(key.replace("/","_")+".json")).read_text())
        for bid,brand,mid,model,eid,engine in rows:
            brands[bid]=brand
            models.setdefault(bid,{})[mid]=model
            engines.setdefault((bid,mid),{})[eid]=engine
            parts.setdefault((bid,mid,eid),[]).append(key)
    for bid in brands:
        data=[]
        for mid,model in sorted(models[bid].items(),key=lambda pair:pair[1]):
            variants=[[eid,label,parts[bid,mid,eid]] for eid,label in sorted(engines[bid,mid].items(),key=lambda pair:pair[1])]
            data.append([mid,model,variants])
        save(root/"data"/(bid+".json"),data)
    save(root/"brands.json",sorted(brands.items(),key=lambda pair:pair[1]))
    print("Brands:",len(brands),"engines:",len(parts),"applications:",sum(map(len,parts.values())),flush=True)
if __name__=="__main__":
    errors=[]
    with concurrent.futures.ThreadPoolExecutor(10) as pool:
        tasks={pool.submit(collect,row):row[2] for row in catalog}
        for n,f in enumerate(concurrent.futures.as_completed(tasks),1):
            try:f.result()
            except Exception as e:errors.append((tasks[f],str(e)))
            if n%200==0:print(n,"/",len(catalog),"errors",len(errors),flush=True)
    if errors:
        print(errors[:15]);sys.exit(1)
    build()
