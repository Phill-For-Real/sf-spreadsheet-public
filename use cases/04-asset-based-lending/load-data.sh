#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata and creates the Asset-Based Lending use case's data
# (Account, Financial_Spread__c, one Financial_Period__c, and all 26
# Financial_Line_Value__c records across the Borrowing Base Certificate and
# ABL NOLV Waterfall) in a single sObject tree import.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DATA_FILE="${SCRIPT_DIR}/abl-spread.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

sf data import tree --files "${DATA_FILE}"
