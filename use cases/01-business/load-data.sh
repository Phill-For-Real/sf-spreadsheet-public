#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata, rebuilds the UI Bundle's GraphQL schema/codegen/build
# output, and then creates the Business use case's data (Account,
# Financial_Spread__c, FY2024/FY2025 Financial_Period__c records, and all 22
# Financial_Line_Value__c records) in a single sObject tree import.
#
# Safe to re-run the deploy/build steps if you've already done them this
# session — they're idempotent. Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
UI_BUNDLE_DIR="${REPO_ROOT}/force-app/main/default/uiBundles/sfspreadsheet"
DATA_FILE="${SCRIPT_DIR}/business-spread.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access
npm --prefix "${UI_BUNDLE_DIR}" run graphql:schema
npm --prefix "${UI_BUNDLE_DIR}" run graphql:codegen
npm --prefix "${UI_BUNDLE_DIR}" run build
# Second deploy picks up the rebuilt UI Bundle output.
sf project deploy start --source-dir "${REPO_ROOT}/force-app"

sf data import tree --files "${DATA_FILE}"
