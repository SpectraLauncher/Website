#!/bin/sh
# certbot deploy hook: hands a new certificate to nginx and the relay, which rereads it by itself.
set -eu
to=/opt/mailcow-dockerized/data/conf/nginx/relay-cert
install -d -m 700 "$to"
install -m 600 "$RENEWED_LINEAGE/fullchain.pem" "$to/cert.pem"
install -m 600 "$RENEWED_LINEAGE/privkey.pem" "$to/key.pem"
docker exec "$(docker ps -qf name=nginx-mailcow)" nginx -s reload
