#!/usr/bin/env bash
set -euo pipefail

# Imports sample Account and Task data for the Customer Onboarding Tracker
# use case via sObject tree import. No metadata deploy or build required —
# Account, Task, and their fields are standard Salesforce objects.
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/onboarding-accounts-tasks.json"

sf data import tree --files "${DATA_FILE}"
