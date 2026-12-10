#!/bin/bash
# Runs every test file. The live tests change data, so each gets a freshly seeded backend.
# Needs: PostgreSQL running with the backend migrated, the backend dependencies installed, and
#   test-fixtures/e2e-server.js copied into the backend's scripts/ folder. Set BACKEND_DIR to the backend folder.
# The live tests read the database with `su postgres -c psql` (Linux); change sql() in the test files on other systems.
BE="${BACKEND_DIR:?Set BACKEND_DIR to the backend folder}"
cd "$(dirname "$0")"
NO_COLOR=1 npx vitest run tests/admin-payments.test.ts 2>&1 | grep -E "Tests |Test Files|×|→"
for f in admin-payments.int.test.ts admin-payments-ui.int.test.tsx paypal-connect-ui.int.test.tsx customer-partner-regression.int.test.ts; do
  pkill -f "scripts/e2e-server" 2>/dev/null; sleep 1
  rm -f /tmp/e2e.json; (cd "$BE" && node scripts/e2e-server.js > /tmp/e2e-server.log 2>&1 &)
  for i in $(seq 1 40); do [ -f /tmp/e2e.json ] && break; sleep 1; done
  echo "== $f"; NO_COLOR=1 npx vitest run "tests/integration/$f" 2>&1 | grep -E "Tests |×|→"
done
pkill -f "scripts/e2e-server" 2>/dev/null
