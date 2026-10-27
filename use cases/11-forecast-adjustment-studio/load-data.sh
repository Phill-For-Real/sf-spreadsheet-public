#!/usr/bin/env bash
set -euo pipefail

# Loads demo Opportunities for the Forecast Adjustment Studio use case.
# This script only imports the demo data via sf data import tree — all
# required metadata, permissions, and UI Bundle builds are already handled
# by the operator prior to running this script.
#
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/forecast-opportunities.json"

sf data import tree --files "${DATA_FILE}"
