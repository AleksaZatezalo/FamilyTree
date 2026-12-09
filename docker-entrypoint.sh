#!/bin/sh
set -eu

echo "Applying database migrations..."
node ../node_modules/prisma/build/index.js migrate deploy

exec "$@"
