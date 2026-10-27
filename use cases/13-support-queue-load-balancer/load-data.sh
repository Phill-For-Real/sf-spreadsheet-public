#!/usr/bin/env bash
set -euo pipefail

# Loads the Support Queue Load Balancer use case data (Account and 8 sample Cases).
# This script only imports the data; it assumes the schema and UI Bundle are
# already deployed and the Spreadsheet_Workbench_Access permset is assigned.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/support-cases.json"

sf data import tree --files "${DATA_FILE}"
