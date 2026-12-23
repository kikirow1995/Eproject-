# Tidies up what was typed into GitHub's secrets, for both workflows: a phone puts in capitals and spaces
# by itself, and people paste a whole address where only a name was wanted. Run with bash, from a workflow.
# Hands on APP, SITE, PROJECT and TOKEN.
bad() { echo "::error::$1"; exit 1; }
hand() { [ -z "$2" ] || echo "::add-mask::$2"; echo "$1=$2" >> "$GITHUB_ENV"; }
low() { printf %s "$1" | tr -d '\r\n\t' | tr '[:upper:]' '[:lower:]'; }

app=$(low "$FLY_APP" | sed -E 's#^ *(https?://)?##; s#/* *$##; s#\.fly\.dev$##; s#[ _]+#-#g')
if [ -n "$app" ] && ! printf %s "$app" | grep -qE '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'; then
  bad "FLY_APP can only have letters, numbers and dashes in it, up to 63 of them"
fi

site=$(low "$APP_URL" | sed -E 's#^ +##; s#[/ ]+$##')
[ -n "$site" ] || site=${app:+https://$app.fly.dev}
if [ -n "$site" ] && ! printf %s "$site" | grep -qE '^https://[a-z0-9.-]+$'; then
  bad "APP_URL has to be the app's address, starting with https://"
fi

# the project's ID, or any address with it in
project=
if [ -n "$SUPABASE_PROJECT" ]; then
  project=$(low "$SUPABASE_PROJECT" | grep -oE '(^|[^a-z0-9])[a-z0-9]{20}($|[^a-z0-9])' | head -1 | tr -cd 'a-z0-9')
  [ -n "$project" ] || bad "SUPABASE_PROJECT does not look like a project ID, which is 20 letters. It is in Supabase, in the project's settings"
fi

token=$(printf %s "$SUPABASE_ACCESS_TOKEN" | tr -d '[:space:]')
if [ -n "$token" ] && [ "${token#sbp_}" = "$token" ]; then
  bad "SUPABASE_ACCESS_TOKEN does not look like an access token, which starts with sbp_. It comes from your own account menu in Supabase, not from the project"
fi

hand APP "$app"; hand SITE "$site"; hand PROJECT "$project"; hand TOKEN "$token"
