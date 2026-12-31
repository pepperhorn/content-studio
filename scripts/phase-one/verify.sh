#!/bin/sh
set -eu
test "$(node --version)" = v26.13.1
playwright install chromium --only-shell
npm run lint
npm run typecheck
npm run build
node --test tests/phase-one/migration.test.ts
npm audit
secretlint 'apps/web/{src/**/*,public/*.js,public/*.webmanifest,*.ts,*.json,*.mjs}' 'packages/**/*' 'tests/phase-one/**/*' \
  'tests/fixtures/phase-one/**/*' 'scripts/phase-one/**/*' '.github/workflows/phase-one.yml' \
  'package*.json' 'tsconfig*.json' 'docs/phase-1/**/*' 'docs/handoffs/*-0002-t[12]-*.md'
node --test tests/phase-one/uploads.test.ts tests/phase-one/api.test.ts tests/phase-one/access.test.ts
node --test tests/phase-one/browser.test.ts tests/phase-one/pwa.test.ts
