#!/usr/bin/env bash
set -euo pipefail

# Creates the Lead Qualification Review use case's sample data (6 standalone
# Lead records) via sObject tree import. Unlike the Business spread use case,
# this does not deploy/build anything — just imports the data.
#
# Safe to re-run the import if you've already done it this session.
# Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/lead-qualification-leads.json"

sf data import tree --files "${DATA_FILE}"
