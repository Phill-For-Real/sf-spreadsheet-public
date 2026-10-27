#!/usr/bin/env bash
set -euo pipefail

# Imports sample data for the Subscription Usage Validation use case: one
# Account, then a UsageEntitlementAccount nested tree (-> UsageEntitlementBucket
# -> 6 UsageEntitlementEntry records) demonstrating duplicate detection
# (entries 5 and 6 share the same TransactionDate + TransactionQuantity
# under the same bucket).
#
# UsageEntitlementAccount.AccountId and .GrantBindingTargetId are both
# REQUIRED at create time, and GrantBindingTargetId cannot be set via a
# sObject-tree "@referenceId" (it's not a direct parent-child relationship
# in the tree being built, so the importer rejects it as a malformed ID) —
# so this script creates the Account FIRST as a standalone record, then
# substitutes its real Id into BOTH fields (binding the usage grant to the
# SAME customer Account the subscription itself belongs to, not a second,
# unrelated Account) before importing the UsageEntitlementAccount tree.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_FILE="${SCRIPT_DIR}/usage-entries.json"

ACCOUNT_RESULT=$(sf data create record --sobject Account --values "Name='Acme Usage Account'" --json)
ACCOUNT_ID=$(echo "${ACCOUNT_RESULT}" | jq -r '.result.id')
echo "Created Account: ${ACCOUNT_ID}"

TEMP_JSON=$(mktemp -t usage-entries).json
trap 'rm -f "${TEMP_JSON}"' EXIT
sed "s|__ACCOUNT_ID__|${ACCOUNT_ID}|g" "${TEMPLATE_FILE}" > "${TEMP_JSON}"

sf data import tree --files "${TEMP_JSON}" --json
