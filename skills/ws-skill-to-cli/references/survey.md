## §1 Survey script — rank skills by shell lines

```bash
cd .claude/skills && python3 - <<'PY'
import os,re,glob
rows=[]
for d in sorted(os.listdir('.')):
    n=0
    for f in glob.glob(d+'/**/*.md',recursive=True):
        for m in re.finditer(r'```(?:bash|sh|shell)\n(.*?)```',open(f).read(),re.S):
            n+=len([l for l in m.group(1).splitlines() if l.strip() and not l.strip().startswith('#')])
    if n: rows.append((n,d))
for n,d in sorted(rows,reverse=True)[:30]: print(n,d)
PY
em --help      # an `em` command may already do it: replace the recipe, write no code
```
