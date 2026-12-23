# The website: the built app and a small web server. The workflow puts the built app in fly/dist first.
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY dist /srv
