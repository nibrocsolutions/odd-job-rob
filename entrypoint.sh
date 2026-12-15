#!/bin/sh
set -e
mkdir -p /data
chown nobody:nogroup /data
exec runuser -u nobody -- uvicorn app.main:app --host 0.0.0.0 --port 8070
