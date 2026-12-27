#!/usr/bin/env python3
# Fresh process per observation: resource usage is for this Node child only.
import json, resource, subprocess, sys, time
start=time.perf_counter()
r=subprocess.run(sys.argv[1:],capture_output=True,text=True,timeout=120)
wall=(time.perf_counter()-start)*1000
usage=resource.getrusage(resource.RUSAGE_CHILDREN)
print(json.dumps(dict(status=r.returncode,wallMs=wall,userMs=usage.ru_utime*1000,systemMs=usage.ru_stime*1000,maxRssKiB=usage.ru_maxrss,stdout=r.stdout,stderr=r.stderr)))
