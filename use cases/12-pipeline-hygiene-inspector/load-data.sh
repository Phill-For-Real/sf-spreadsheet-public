#!/usr/bin/env bash
set -euo pipefail

# Loads the Pipeline Hygiene Inspector use case's Opportunity data via sf data import tree.
# This script assumes the operator has already deployed metadata and built the UI Bundle.
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/pipeline-hygiene-opportunities.json"

sf data import tree --files "${DATA_FILE}"
