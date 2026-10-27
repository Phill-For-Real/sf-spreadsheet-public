#!/usr/bin/env bash
set -euo pipefail

# Imports sample Account and Task data for the Customer Onboarding Tracker
# use case as a single sObject tree import — Tasks are nested under their
# parent Account via the "Tasks" child-relationship name, so every Task's
# WhatId genuinely points at its real parent Account (rather than two
# separate imports with no real link between them). No metadata deploy or
# build required — Account, Task, and their fields are standard Salesforce
# objects. Usage: ./load-data.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_FILE="${SCRIPT_DIR}/onboarding-accounts-tasks.json"

sf data import tree --files "${DATA_FILE}"
