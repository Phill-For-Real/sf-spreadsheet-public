#!/bin/bash

set -e

echo "Phase 1: Importing duplicate Account candidates..."
ACCOUNT_IMPORT_OUTPUT=$(sf data import tree --files duplicate-accounts.json --json)
echo "$ACCOUNT_IMPORT_OUTPUT"

echo ""
echo "Parsing Account IDs from import output..."
ACCOUNT_1_ID=$(echo "$ACCOUNT_IMPORT_OUTPUT" | jq -r '.result[] | select(.refId == "acme_corp_1") | .id')
ACCOUNT_2_ID=$(echo "$ACCOUNT_IMPORT_OUTPUT" | jq -r '.result[] | select(.refId == "acme_corp_2") | .id')

echo "Account 1 ID: $ACCOUNT_1_ID"
echo "Account 2 ID: $ACCOUNT_2_ID"

if [ -z "$ACCOUNT_1_ID" ] || [ -z "$ACCOUNT_2_ID" ]; then
  echo "Error: Failed to extract Account IDs from import output"
  exit 1
fi

echo ""
echo "Phase 2: Creating DuplicateRecordSet with DuplicateRecordItems referencing the real Account IDs..."

# Query for the Account DuplicateRule ID
echo "Finding Account DuplicateRule..."
RULE_QUERY=$(sf data query --query "SELECT Id FROM DuplicateRule WHERE SobjectType = 'Account' LIMIT 1" --json)
DUPLICATE_RULE_ID=$(echo "$RULE_QUERY" | jq -r '.result.records[0].Id')

if [ -z "$DUPLICATE_RULE_ID" ]; then
  echo "Error: Could not find a DuplicateRule for Account"
  exit 1
fi

echo "DuplicateRule ID: $DUPLICATE_RULE_ID"

# Substitute the Account IDs and DuplicateRule ID into the template
sed -e "s|__ACCOUNT_1_ID__|$ACCOUNT_1_ID|g" \
    -e "s|__ACCOUNT_2_ID__|$ACCOUNT_2_ID|g" \
    -e "s|__DUPLICATE_RULE_ID__|$DUPLICATE_RULE_ID|g" \
    duplicate-record-sets.template.json > duplicate-record-sets.json

echo "Importing DuplicateRecordSet and DuplicateRecordItems..."
DUP_SET_IMPORT_OUTPUT=$(sf data import tree --files duplicate-record-sets.json --json)
echo "$DUP_SET_IMPORT_OUTPUT"

echo ""
echo "Verifying DuplicateRecordItem.RecordId values point to the created Accounts..."
echo "Querying DuplicateRecordItem records..."
DUP_ITEM_QUERY=$(sf data query --query "SELECT Id, RecordId FROM DuplicateRecordItem ORDER BY CreatedDate DESC LIMIT 2" --json)
echo "$DUP_ITEM_QUERY"

echo ""
echo "Load complete. Duplicate candidate data has been imported."
