#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata and creates the Leveraged Buyout use case's data
# (Account, Financial_Spread__c, entry/exit Financial_Period__c records, and
# all 28 Financial_Line_Value__c records across LBO Cash Flow, LBO Debt
# Schedule, and LBO Returns Waterfall) in a single sObject tree import.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DATA_FILE="${SCRIPT_DIR}/lbo-spread.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

sf data import tree --files "${DATA_FILE}"
