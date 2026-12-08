import glob, json, sys
rows = {}
for f in sorted(glob.glob('dict/*.txt')):
    for n, line in enumerate(open(f, encoding='utf-8'), 1):
        line = line.rstrip('\n')
        if not line.strip(): continue
        parts = line.split('|')
        if len(parts) != 4:
            sys.exit(f'{f}:{n}: expected 4 columns, got {len(parts)}: {line[:60]}')
        k, en, hi, kn = [p.strip() for p in parts]
        if not (en and hi and kn): sys.exit(f'{f}:{n}: empty translation for {k}')
        if k in rows: sys.exit(f'duplicate key {k}')
        rows[k] = [en, hi, kn]
out = '// GENERATED from dict/*.txt: key → [English, Hindi, Kannada]. Edit the text files and re-run build-dict.py.\nexport const D: Record<string, [string, string, string]> = ' + json.dumps(rows, ensure_ascii=False, indent=1) + ';\n'
open('lib/dict.ts', 'w', encoding='utf-8').write(out)
print(len(rows), 'keys')
