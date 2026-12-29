// 実行: node --test .claude/hooks/guard-write.test.mjs
// どの例も文字列として調べるだけで、コマンドは実行しない。
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { check, MEMORY } from './guard-write.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const skip = process.platform !== 'win32' && 'Windows のパスを使う例';
const run = (tool_name, command, cwd = ROOT) => check({ tool_name, cwd, tool_input: { command } });
const file = (file_path) => check({ tool_name: 'Write', cwd: ROOT, tool_input: { file_path } });
const DEEP = join(ROOT, '40_Develop/design-system-builder');
const R = ROOT.replaceAll('\\', '/');
const M = MEMORY.replaceAll('\\', '/');

const stop = {
  Bash: [
    'ls > /tmp/a.txt',
    '(node --test x.ts > /tmp/m1.log 2>&1 & node --test y.ts > /tmp/m2.log 2>&1 & wait)',
    'x=/tmp/a; echo 1 >> "$x"',
    'for f in /tmp/a /tmp/b; do rm -f "$f"; done',
    'mkdir -p /c/tests/x',
    'rm -rf /c/tests',
    'cd /c && mkdir tests',
    'cd ../.. && touch x.txt',
    '(cd .. && echo 1 > x.txt)',
    'echo a | tee "$TEMP/a.log"',
    'cp README.md ~/x.md',
    'mv README.md /c/x.md',
    'd=$(mktemp -d); echo 1 > "$d/a"',
    'echo 1 > "$UNSET_NAME/a"',
    'bash -c "echo 1 > /tmp/x"',
    'echo $(echo 1 > /tmp/x)',
    "sed -i 's/a/b/' /c/x.txt",
    'curl -s http://localhost -o /tmp/x',
    'git worktree add ../other',
    'git clone https://example.com/a.git /c/a',
    'find /c/tests -delete',
    'npm install -g x',
    "python - <<'E'\nopen('C:/x.txt','w').write('a')\nE",
    "python - <<'E'\np='C:/x.txt'\nopen(p,'w').write('a')\nE",
    "node -e \"require('fs').writeFileSync('/tmp/x','a')\"",
    "node --input-type=module <<'E'\nimport {tmpdir} from 'node:os'\nconsole.log(tmpdir())\nE",
    "node --input-type=module <<'E'\nawait launch(resolve('../../../tests/dse-ops'+process.pid))\nE",
  ],
  PowerShell: [
    "Remove-Item -LiteralPath 'C:\\tests' -Recurse -Force",
    'New-Item -ItemType Directory C:\\tests',
    '"a" > C:\\x.txt',
    '"a" | Out-File -FilePath "$env:TEMP\\x.txt"',
    "$p = 'C:\\x.txt'; Set-Content $p 'a'",
    "foreach($f in 'C:\\a','C:\\b'){ Remove-Item $f }",
    'Copy-Item README.md -Destination C:\\x.md',
    "[IO.File]::WriteAllText('C:\\x.txt','a')",
    'Set-ItemProperty -Path HKCU:\\Software\\X -Name a -Value 1',
    'Invoke-WebRequest http://localhost -OutFile C:\\x',
  ],
};
const pass = {
  Bash: [
    'ls -la /tmp /c > /dev/null 2>&1',
    'cat /c/Windows/win.ini | head -3 2>/dev/null',
    'mkdir -p .crdd-tmp/tmp/a && echo 1 > .crdd-tmp/tmp/a/x.log',
    `cd ${R}/40_Develop && echo 1 > ../.crdd-tmp/tmp/x`,
    'd=.crdd-tmp/tmp/a; for i in 1 2; do echo $i > "$d/$i.log"; done',
    'cp /c/Windows/win.ini .crdd-tmp/tmp/win.ini',
    "sed -e '/^import/d' x.ts | grep '>' | awk '$1 > 3'",
    'git log --format="%h > %s" | head',
    'GIT_OPTIONAL_LOCKS=0 git diff --cached --raw | sha256sum',
    `cat > ${M}/x.md <<'E'\nrm -rf /c/tests > /tmp/x\nE`,
    `python - <<'E'\nopen('.crdd-tmp/tmp/x','w').write('/tmp/a')\nprint(open('C:/x.txt').read())\nE`,
    'find . -name "*.ts" | xargs grep -l "x => y"',
    '(cd ..; ls); echo 1 > .crdd-tmp/tmp/x',
    'cd .crdd-tmp; cd -; echo 1 > .crdd-tmp/tmp/x',
    "python - <<'E'\nopen('.crdd-tmp/tmp/x','w').write('''join('../../../..')''')\nE",
    'npm run check 2>&1 | grep -E "error|✖" | sort -u',
    "node --input-type=module <<'E'\nawait launch(resolve('../../.crdd-tmp/tests/x'))\nE",
  ],
  PowerShell: [
    'Get-ChildItem C:\\ -Force 2>$null | Select-Object Name',
    "Set-Content -Path .crdd-tmp\\tmp\\x.txt -Value 'C:\\tests' -Encoding utf8",
    "Copy-Item -LiteralPath 'C:\\Windows\\win.ini' -Destination .crdd-tmp\\tmp\\w.ini",
    'Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -gt 1 }',
    'git status; if ($?) { npm run check }',
  ],
};

for (const [name, list, expected] of [['止める', stop, true], ['通す', pass, false]])
  for (const [tool, commands] of Object.entries(list))
    for (const command of commands)
      test(`${name} ${tool}: ${command.split('\n').slice(0, 2).join(' ⏎ ')}`, { skip }, () => {
        const reason = run(tool, command, /resolve\('\.\./.test(command) ? DEEP : ROOT);
        assert.equal(reason !== null, expected, reason ?? '止まりませんでした');
        assert.ok(!reason?.includes('検査に失敗'), reason);
      });

test('ファイルの書込みは、リポジトリと記憶用フォルダーだけを通す', { skip }, () => {
  assert.equal(file(join(ROOT, 'README.md')), null);
  assert.equal(file('README.md'), null);
  assert.equal(file(join(MEMORY, 'MEMORY.md')), null);
  for (const path of ['C:\\x.txt', `${ROOT}-other\\x`, join(ROOT, '..\\x'), join(MEMORY, '..\\x'), join(homedir(), '.claude\\settings.json')])
    assert.notEqual(file(path), null, path);
});
