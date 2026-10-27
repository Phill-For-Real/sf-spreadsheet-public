#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata and creates the CRE Rent Roll / NOI use case's data
# (Location, Financial_Spread__c, one Financial_Period__c, and all 15
# Financial_Line_Value__c records) in a single sObject tree import.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DATA_FILE="${SCRIPT_DIR}/cre-noi-spread.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

sf data import tree --files "${DATA_FILE}"
