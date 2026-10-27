#!/usr/bin/env bash
set -euo pipefail

# Imports sample Account and Task data for the Customer Onboarding Tracker
# use case via sObject tree imports (separate imports for Accounts and Tasks
# due to a limitation in the tree importer when mixing object types with
# non-overlapping fields). No metadata deploy or build required — Account,
# Task, and their fields are standard Salesforce objects.
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ACCOUNTS_FILE="${SCRIPT_DIR}/onboarding-accounts.json"
TASKS_FILE="${SCRIPT_DIR}/onboarding-tasks.json"

sf data import tree --files "${ACCOUNTS_FILE}"
sf data import tree --files "${TASKS_FILE}"
