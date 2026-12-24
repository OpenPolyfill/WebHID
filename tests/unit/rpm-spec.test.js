import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writeRpmSpec } from '../../scripts/build-package.mjs'

// Returns the body lines of one scriptlet section (e.g. '%post'), up to the next section header.
function scriptletBody(lines, header) {
  const start = lines.indexOf(header)
  assert.notEqual(start, -1, `spec is missing ${header}`)
  const body = []
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].startsWith('%')) break
    body.push(lines[i])
  }
  return body
}

test('rpm spec scriptlets use systemctl instead of systemd macros', () => {
  const root = mkdtempSync(join(tmpdir(), 'webhid-rpm-spec-'))
  try {
    mkdirSync(join(root, 'SPECS'), { recursive: true })
    writeRpmSpec(root, '0.0.0-test', join(root, 'bin'))
    const spec = readFileSync(join(root, 'SPECS/webhid.spec'), 'utf-8')
    const lines = spec.split('\n')

    // Systemd scriptlet macros are only defined when systemd-rpm-macros is installed.
    assert.ok(!spec.includes('%systemd_'), 'spec must not reference %systemd_* macros')

    // Each systemd-aware scriptlet must call systemctl directly.
    assert.ok(
      scriptletBody(lines, '%post').some((l) => l.includes('systemctl preset webhid-daemon.service')),
      '%post must preset the unit via systemctl'
    )
    assert.ok(
      scriptletBody(lines, '%preun').some((l) =>
        l.includes('systemctl --no-reload disable --now webhid-daemon.service')
      ),
      '%preun must disable and stop the unit via systemctl on final removal'
    )
    const postun = scriptletBody(lines, '%postun')
    assert.ok(
      postun.some((l) => l.includes('systemctl daemon-reload')),
      '%postun must reload systemd units'
    )
    assert.ok(
      postun.some((l) => l.includes('systemctl try-restart webhid-daemon.service')),
      '%postun must try-restart the unit on upgrade'
    )

    // Scriptlets must not leak unexpanded macro lines into the shell.
    for (const header of ['%post', '%preun', '%postun']) {
      for (const line of scriptletBody(lines, header)) {
        assert.ok(!line.trimStart().startsWith('%'), `${header} contains a macro line: ${line}`)
      }
    }

    // systemd remains a declared dependency for the scriptlets' systemctl calls.
    assert.ok(lines.includes('Requires(post): systemd'))
    assert.ok(lines.includes('Requires(preun): systemd'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
