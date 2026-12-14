#!/bin/sh
# Ensure the data volume is writable by the unprivileged `node` user, then
# drop privileges and exec the server. Runs as root only for the chown.
set -eu

DATA_DIR="${DATA_DIR:-/data}"

mkdir -p "$DATA_DIR/uploads"
chown -R node:node "$DATA_DIR"

exec su-exec node "$@"
