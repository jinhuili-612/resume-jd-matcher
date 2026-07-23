#!/bin/bash

cd "$(dirname "$0")" || exit 1
open "http://localhost:3000"
node server/index.js
