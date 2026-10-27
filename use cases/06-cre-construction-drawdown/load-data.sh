#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata and creates the CRE Construction Drawdown use case's
# data (Location, Financial_Spread__c, Draw #1 and Draw #2
# Financial_Period__c records, and all 26 Financial_Line_Value__c records)
# in a single sObject tree import.
#
# Both draws are loaded together; see the README's "What to check in the
# app" section for why the Draw #1-then-Draw #2 verification walkthrough
# still makes sense done entirely after the load.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DATA_FILE="${SCRIPT_DIR}/cre-construction-spread.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

sf data import tree --files "${DATA_FILE}"
