#!/usr/bin/env sh
set -eu

if git config --local --get user.name ||
   git config --local --get user.email ||
   git config --local --get http.https://github.com/.extraheader; then
  echo "Git configuration was not cleaned up"
  exit 1
fi
