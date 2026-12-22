"""Rewrites the props of one overlay on one plate. Usage in Python: from place import put; put('a', 'elections', [{...}])
Keeps the file's one-line-per-overlay layout."""
import json, re
def put(plate, oid, placements):
    p = f'src/v2/content/plates/{plate}.json'
    s = open(p).read()
    line = f'    "{oid}": ' + json.dumps(placements, separators=(',', ':'))
    pat = re.compile(r'^    "' + re.escape(oid) + r'": \[.*\](,?)$', re.M)
    m = pat.search(s)
    if placements is None:
        assert m, (plate, oid)
        s = s[:m.start()] + s[m.end() + 1:]
    elif m:
        s = s[:m.start()] + line + m.group(1) + s[m.end():]
    else:
        # append as the last prop
        i = s.rindex('\n  }')
        s = s[:i] + ',\n' + line + s[i:]
    s = re.sub(r',(\s*\n  \})', r'\1', s)
    json.loads(s)
    open(p, 'w').write(s)
def anchor(plate, name, at, stand=None):
    p = f'src/v2/content/plates/{plate}.json'
    s = open(p).read()
    pat = re.compile(r'"' + re.escape(name) + r'": \{ "at": \[[^\]]*\](, "stand": \[[^\]]*\])? \}')
    m = pat.search(s); assert m, (plate, name)
    new = f'"{name}": {{ "at": [{at[0]},{at[1]}]' + (f', "stand": [{stand[0]},{stand[1]}]' if stand else '') + ' }'
    s = s[:m.start()] + new + s[m.end():]
    json.loads(s); open(p, 'w').write(s)
