#!/bin/sh
set -eu
umask 077
test "$(uname -sm)" = 'Linux x86_64'
version=v1.3.1
cache="$HOME/.cache/content-studio/$version"
mkdir -p "$cache"
tmp=$(mktemp -d "$cache/install.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
if [ ! -f ../age.tar.gz ]; then
  curl -fsSL --retry 3 "https://github.com/FiloSottile/age/releases/download/$version/age-$version-linux-amd64.tar.gz" -o age.tar.gz
else
  cp ../age.tar.gz .
fi
echo 'bdc69c09cbdd6cf8b1f333d372a1f58247b3a33146406333e30c0f26e8f51377  age.tar.gz' | sha256sum -c - >&2
tar -xzf age.tar.gz age/age age/age-keygen
test "$(age/age --version)" = "$version"
mv age.tar.gz age/age age/age-keygen ../
echo "$cache"
