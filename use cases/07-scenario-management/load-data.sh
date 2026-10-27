#!/usr/bin/env bash
set -euo pipefail

# Option B only (see README) — creates a Downside scenario's FY2024/FY2025
# Financial_Period__c records (and all 22 Financial_Line_Value__c records)
# on an EXISTING Financial_Spread__c, e.g. the one created by the Business
# use case's load-data.sh.
#
# sObject tree import can only link a new child record to a pre-existing
# parent by inlining the parent's real Id as a plain lookup value — it can't
# nest under a parent that already exists. So this script takes that Id as
# an argument and substitutes it into downside-scenario.template.json before
# importing, rather than being a static JSON file.
#
# Usage: ./load-data.sh <SPREAD_ID>
#   <SPREAD_ID> is the Id of the Business use case's Financial_Spread__c
#   (use cases/01-business) whose FY2024/FY2025 Base periods you want a
#   Downside scenario for. Find it with, e.g.:
#     sf data query --query "SELECT Id FROM Financial_Spread__c WHERE Spread_Label__c = 'Granite Manufacturing - FY24-FY25'"

if [[ $# -ne 1 ]]; then
	echo "Usage: $0 <SPREAD_ID>" >&2
	exit 1
fi

SPREAD_ID="$1"
if [[ ! "${SPREAD_ID}" =~ ^[A-Za-z0-9]{15}$|^[A-Za-z0-9]{18}$ ]]; then
	echo "Warning: '${SPREAD_ID}' doesn't look like a 15- or 18-character Salesforce Id. Continuing anyway." >&2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
UI_BUNDLE_DIR="${REPO_ROOT}/force-app/main/default/uiBundles/sfspreadsheet"
TEMPLATE_FILE="${SCRIPT_DIR}/downside-scenario.template.json"

# One-time prerequisite: Scenario__c must be deployed (and the UI Bundle
# rebuilt against it) before this will work. Skip if already done this
# session.
sf project deploy start --source-dir "${REPO_ROOT}/force-app/main/default/objects/Financial_Period__c/fields/Scenario__c.field-meta.xml"
npm --prefix "${UI_BUNDLE_DIR}" run graphql:schema
npm --prefix "${UI_BUNDLE_DIR}" run graphql:codegen
npm --prefix "${UI_BUNDLE_DIR}" run build
sf project deploy start --source-dir "${REPO_ROOT}/force-app"
sf org assign permset --name Spreadsheet_Workbench_Access

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT
OUTPUT_FILE="${TMP_DIR}/downside-scenario.json"

sed "s/__SPREAD_ID__/${SPREAD_ID}/g" "${TEMPLATE_FILE}" > "${OUTPUT_FILE}"

sf data import tree --files "${OUTPUT_FILE}"
