#!/usr/bin/env bash
set -euo pipefail

# Loads the Contract and Renewal Review use case's sample data via sObject tree import.
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/renewal-contracts.json"

sf data import tree --files "${DATA_FILE}"
