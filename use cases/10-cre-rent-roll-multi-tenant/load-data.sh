#!/usr/bin/env bash
set -euo pipefail

# Deploys all metadata (including the Financial_Detail_Item__c object this
# use case depends on) and creates the multi-tenant Rent Roll use case's
# data (Location, Financial_Spread__c, one Financial_Period__c, 14
# Financial_Line_Value__c records for everything except Gross Potential
# Rent, and 5 Financial_Detail_Item__c records — one per tenant — summing to
# the GPR total) in a single sObject tree import.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DATA_FILE="${SCRIPT_DIR}/cre-rent-roll-multi-tenant.json"

sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

sf data import tree --files "${DATA_FILE}"
