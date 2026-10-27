#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata and creates the commercial-entity use case's data in a
# single sObject tree import: a holding-company Account (empty spread, plus
# a linked Opportunity via Related_Opportunity__c) and 3 subsidiary Accounts,
# each with its own Business spread, 2 matching-label periods (FY2024/
# FY2025), and a full Income Statement + Balance Sheet data set.
#
# This use case does NOT call the app's consolidateSpread mutation itself —
# that's a UI action you take afterward (see README's "What to check in the
# app"). The 3 subsidiaries' periods deliberately share the same
# Period_Label__c/Period_End_Date__c so the workbench's "Generate
# Consolidation" action can match them onto the parent.
#
# Safe to re-run the deploy steps if you've already done them this session.
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DATA_FILE="${SCRIPT_DIR}/commercial-entity.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

sf data import tree --files "${DATA_FILE}"
