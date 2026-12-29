"""Compare the four actual offline ordinary-runtime runs; retain geometry separately."""
import json
import gzip
import hashlib
from pathlib import Path
from itertools import combinations
from PIL import Image, ImageChops

def read(p):
    return json.loads(Path(p).read_text())
def sha(data):
    return hashlib.sha256(data).hexdigest()
def without_geometry(rows):
    return [{k:v for k,v in row.items() if k != "geometry"} for row in rows]

names = ["2.2.1-a","2.8.0-a","2.8.0-b","2.2.1-b"]
runs = [read("migration-"+name+".json") for name in names]
previous = read("weather-baseline.json")
for r in runs:
    assert len(r["checks"]) == 13 and r["failure"] is None
    assert r["requests"] == 10 and len(r["external"]) == 2
    assert all(s.startswith("declared-2.2.1-CDN-fulfilled-locally-with-") for s in r["external"])
    assert not r["errors"] and not r["fixtureHasPressureMsl"]
    assert all(s["geoAttempts"] == 0 for s in r["checks"])
    assert r["checks"][0]["currentWeather"][-3] == ["pressure","NaN hPa"]
    assert len(r["warnings"]) == 1 and "500" in r["warnings"][0]["text"]
    assert without_geometry(r["checks"]) == without_geometry(runs[0]["checks"])
    for prior, current in zip(previous["checks"],r["checks"]):
        assert prior == {k:current[k] for k in prior}
    assert r["sourceSha256"] == previous["sourceSha256"]
images = {}
for kind in ["natural","top"]:
    for name in names:
        p=Path(f"weather-migration-{name}-{kind}.png")
        image=Image.open(p).convert("RGB")
        assert image.size == (390,844)
        images[(kind,name)] = dict(file=p.name,sha256=sha(p.read_bytes()),pixelSha256=sha(image.tobytes()),size=list(image.size))
comparisons=[]
for kind in ["natural","top"]:
    for a,b in combinations(names,2):
        ia=Image.open(images[(kind,a)]["file"]).convert("RGB")
        ib=Image.open(images[(kind,b)]["file"]).convert("RGB")
        bbox=ImageChops.difference(ia,ib).getbbox()
        comparisons.append(dict(kind=kind,a=a,b=b,pixelIdentical=bbox is None,differentBounds=list(bbox) if bbox else None))
assert all(r["pixelIdentical"] for r in comparisons if r["kind"]=="top")
geometry=[dict(label=row["label"],runs=[dict(name=name,**r["checks"][i]["geometry"]) for name,r in zip(names,runs)]) for i,row in enumerate(runs[0]["checks"])]
summary=dict(
    revision=runs[0]["revision"],browser=runs[0]["browser"],runOrder=names,
    checkpointsPerRun=13,nonGeometryFieldsIdentical=True,previousBaselineFieldsIdentical=True,
    mockPressureMissing=True,observedPressure="NaN hPa",
    runtimeBytes={r["servedRuntimeVersion"]:r["runtimeBytes"] for r in runs},
    geometry=geometry,screenshots=list(images.values()),imageComparisons=comparisons,
    screenshotGeometry=[dict(name=name,**r["screenshotGeometry"]) for name,r in zip(names,runs)]
)
receipt=dict(summary=summary,runs=runs)
# Keep the first ordinary pair as a separate earlier observation; the final
# replay script adds geometry instrumentation, so those snapshots are not
# claimed to be reproducible byte-for-byte from the final harness.
if Path("migration-221.json").exists() and Path("migration-280.json").exists():
    receipt["initialPair"]=[read("migration-221.json"),read("migration-280.json")]
Path("weather-migration-summary.json").write_text(json.dumps(summary,indent=2)+"\n")
Path("weather-migration-receipt.json.gz").write_bytes(gzip.compress((json.dumps(receipt,indent=2)+"\n").encode(),compresslevel=9,mtime=0))
print(json.dumps(summary,indent=2))
