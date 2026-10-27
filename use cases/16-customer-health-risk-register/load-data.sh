#!/usr/bin/env bash
set -euo pipefail

# Loads the Customer Health Risk Register use case data (5 test Accounts)
# into Salesforce via a single sObject tree import.
#
# No metadata deploy, schema rebuild, or codegen required — this use case
# uses only real Account fields and all risk/health/action fields are
# synthetic (computed and staged purely in the browser).
#
# Safe to re-run. Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/health-register-accounts.json"

sf data import tree --files "${DATA_FILE}"
