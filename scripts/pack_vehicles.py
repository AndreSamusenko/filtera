"""Package the vehicle index as sixteen independently downloadable static shards."""
import gzip
import json
from pathlib import Path
data = Path(__file__).resolve().parents[1] / "data"
buckets = [{} for _ in range(16)]
for path in sorted(data.glob("*.json")):
    models = json.loads(path.read_text())
    for _, _, variants in models:
        for variant in variants:
            variant[1] = variant[1].replace(" – 9999-12", " – н. в.")
    buckets[int(path.stem) % len(buckets)][path.stem] = models
for index, bucket in enumerate(buckets):
    raw = json.dumps(bucket, ensure_ascii=False,separators=(",",":")).encode()
    (data / f"vehicles-{index}.gz").write_bytes(gzip.compress(raw,mtime=0))
