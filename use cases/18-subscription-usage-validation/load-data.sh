#!/usr/bin/env bash
set -euo pipefail

# Imports sample data for the Subscription Usage Validation use case.
# Creates an Account with nested UsageEntitlementAccount -> UsageEntitlementBucket
# -> UsageEntitlementEntry records that demonstrate variance detection and
# duplicate detection.
#
# This script uses a two-phase approach:
# 1. Create a fresh Account and capture its ID
# 2. Update the JSON with the real Account ID and import the entitlements
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/usage-entries.json"
TEMPLATE_FILE="${SCRIPT_DIR}/usage-entries.json"

echo "Step 1: Creating Account..."
ACCT_RESULT=$(sf data create record --sobject Account --values "Name='Acme Usage Account'" --json)
ACCT_ID=$(echo "${ACCT_RESULT}" | jq -r '.result.id')
echo "Account created: ${ACCT_ID}"

echo ""
echo "Step 2: Importing Usage Entitlements..."

# Create a temporary JSON with the real Account ID
TEMP_JSON=$(mktemp)
trap "rm -f ${TEMP_JSON}" EXIT

# Replace the hardcoded Account ID with the real one
sed "s|\"GrantBindingTargetId\": \"__ACCOUNT_ID__\"|\"GrantBindingTargetId\": \"${ACCT_ID}\"|g" "${TEMPLATE_FILE}" > "${TEMP_JSON}"

IMPORT_RESULT=$(sf data import tree --files "${TEMP_JSON}" --json)

# Print formatted result
echo "${IMPORT_RESULT}" | jq .

echo ""
echo "Import complete. Created records:"
echo "${IMPORT_RESULT}" | jq '.result[] | "\(.refId) -> \(.id) (\(.type))"'
