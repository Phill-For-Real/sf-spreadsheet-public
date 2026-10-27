#!/usr/bin/env bash
set -euo pipefail

# Optional add-on to load-data.sh: creates a third, Projected FY2026 period
# plus a Financial_Assumption__c record on an EXISTING Financial_Spread__c
# (the one load-data.sh created), to exercise the Projected-period auto-fill.
#
# Usage: ./add-projection.sh <SPREAD_ID>
#   <SPREAD_ID> is the Id of the Financial_Spread__c record created by
#   load-data.sh. Find it with, e.g.:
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
TEMPLATE_FILE="${SCRIPT_DIR}/optional-projection.template.json"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT
OUTPUT_FILE="${TMP_DIR}/optional-projection.json"

sed "s/__SPREAD_ID__/${SPREAD_ID}/g" "${TEMPLATE_FILE}" > "${OUTPUT_FILE}"

sf data import tree --files "${OUTPUT_FILE}"
