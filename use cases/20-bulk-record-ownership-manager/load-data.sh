#!/usr/bin/env bash
set -euo pipefail

# Loads sample Account, Opportunity, and Case data for the Bulk Record
# Ownership Manager use case. Creates one Account root with 3 Opportunities
# and 2 Cases nested under it in a single sObject tree import.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/ownership-records.json"

sf data import tree --files "${DATA_FILE}"
