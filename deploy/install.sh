#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sudo -v
if ! command -v htpasswd >/dev/null; then
    sudo apt-get install -y apache2-utils
fi
npm ci
MY_STUDY_PUBLIC_PREFIX=/my-study/ npm run build
sudo install -d /opt/my-study/releases
release=$(sudo mktemp -d /opt/my-study/releases/release.XXXXXXXX)
sudo chmod 755 "$release"
sudo rsync -aR package.json package-lock.json node_modules apps/server/{package.json,dist,drizzle} apps/web/{package.json,dist} packages/shared/{package.json,dist} scripts/benchmark/prompt-final.txt deploy/backup.py "$release/"
for dir in apps/server apps/web packages/shared; do
    if [[ -d $dir/node_modules ]]; then
        sudo rsync -aR "$dir/node_modules" "$release/"
    fi
done
sudo chmod -R a+rX "$release"
if ! id my-study &>/dev/null; then
    sudo useradd --system --user-group --home-dir /var/lib/my-study --shell /usr/sbin/nologin my-study
fi
sudo install -d /opt/my-study /etc/my-study
sudo install -m 600 .env /etc/my-study/server.env
sudo ln -sfnT "$release" /opt/my-study/current
sudo install -d -o my-study -g my-study -m 700 /var/backups/my-study-auto
sudo install -m 644 deploy/my-study-backup.{service,timer} /etc/systemd/system/
sudo install -m 644 deploy/my-study.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable my-study
sudo systemctl restart my-study
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:3000/my-study/api/health
sudo systemctl enable --now my-study-backup.timer
password_file=/etc/nginx/my-study.htpasswd
if ! sudo test -e "$password_file"; then
    sudo htpasswd -cB "$password_file" study
fi
sudo chown root:www-data "$password_file"
sudo chmod 640 "$password_file"
sudo install -m 644 deploy/my-study.nginx.conf /etc/nginx/snippets/my-study.conf
site=/etc/nginx/sites-available/rajko-cloud.conf
if ! sudo grep -Fq 'include /etc/nginx/snippets/my-study.conf;' "$site"; then
    sudo grep -Fxq '    include /etc/nginx/snippets/ec.conf;' "$site"
    backup=$(sudo mktemp /etc/nginx/rajko-backup.XXXXXXXX)
    sudo cp -p "$site" "$backup"
    sudo sed -i '\|^    include /etc/nginx/snippets/ec.conf;$|a\    include /etc/nginx/snippets/my-study.conf;' "$site"
    if ! sudo nginx -t; then
        sudo cp -p "$backup" "$site"
        exit 1
    fi
fi
sudo nginx -t
sudo systemctl reload nginx
url=https://rajko.cloud/my-study/
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$url") == 401 ]]
curl -fsS -u study "${url}api/health"
