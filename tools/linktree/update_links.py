#!/usr/bin/env python3
"""Build the Greenerhealthlinktree page from every live GitHub Pages site you own.

It finds sites two ways:
  1. Each of your repos (not forks) with GitHub Pages turned on.
  2. Each top-level folder inside those repos that has its own index.html
     (for example Worldcup/recall/ and Worldcup/8ball/).
Each candidate is fetched. Live pages (HTTP 200, not a redirect stub) are listed with their
<title> and meta description, unless sites.json overrides them. New sites go under "New sites".

Usage:
  python3 update_links.py --out DIR [--config sites.json] [--repos name1,name2] [--dry-run]
    --repos  skip the GitHub repo listing and use these repo names (for local testing)
Writes DIR/index.html and DIR/sites-found.json. Prints what was added or removed.
Set GITHUB_TOKEN to raise the API rate limit (GitHub Actions provides one).
Standard library only. Exit code 1 if the repo listing fails, so the page isn't emptied.
"""
import argparse
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (compatible; greenerhealthlinktree/1.0)"
COUNTER = "https://greenerhealthwny-crypto.github.io/Worldcup/counter.js"


def http_get(url, token=None, timeout=25):
    """Return (status, text). Network errors return (0, '')."""
    headers = {"User-Agent": UA, "Accept": "*/*"}
    if token and url.startswith("https://api.github.com/"):
        headers["Authorization"] = "Bearer " + token
        headers["Accept"] = "application/vnd.github+json"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except (urllib.error.URLError, OSError, ValueError):
        return 0, ""


def list_repos(owner, token):
    status, body = http_get(f"https://api.github.com/users/{owner}/repos?per_page=100&type=owner", token)
    if status != 200:
        raise RuntimeError(f"GitHub repo listing failed (HTTP {status})")
    return [r for r in json.loads(body) if not r.get("fork") and r.get("has_pages")]


def repo_info(owner, name, token):
    status, body = http_get(f"https://api.github.com/repos/{owner}/{name}", token)
    return json.loads(body) if status == 200 else {"name": name, "default_branch": "main", "has_pages": True}


def site_folders(owner, repo, token, skip):
    """Top-level folders with their own index.html, from the default branch."""
    status, body = http_get(f"https://api.github.com/repos/{owner}/{repo['name']}/git/trees/{repo.get('default_branch', 'main')}?recursive=1", token)
    if status != 200:
        return []
    out = []
    for entry in json.loads(body).get("tree", []):
        m = re.fullmatch(r"([^/]+)/index\.html", entry.get("path", ""))
        if m and not m.group(1).startswith(".") and m.group(1) not in skip:
            out.append(m.group(1))
    return sorted(out)


def page_meta(text):
    def find(rx):
        m = re.search(rx, text, re.I | re.S)
        return html.unescape(re.sub(r"\s+", " ", m.group(1))).strip() if m else ""
    title = find(r"<title[^>]*>(.*?)</title>")
    desc = find(r'<meta\s+name=["\']description["\']\s+content=["\'](.*?)["\']') or \
        find(r'<meta\s+property=["\']og:description["\']\s+content=["\'](.*?)["\']')
    redirect = bool(re.search(r'http-equiv=["\']refresh["\']', text, re.I))
    return title, desc, redirect


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40] or "site"


def discover(cfg, repos_arg, token):
    owner = cfg["owner"]
    if repos_arg:
        repos = [repo_info(owner, n.strip(), token) for n in repos_arg.split(",") if n.strip()]
    else:
        repos = list_repos(owner, token)
    candidates = []
    for repo in repos:
        name = repo["name"]
        base = f"https://{owner}.github.io/" if name.lower() == f"{owner}.github.io" else f"https://{owner}.github.io/{name}/"
        candidates.append((name, base))
        for folder in site_folders(owner, repo, token, set(cfg.get("skip_folders", []))):
            candidates.append((f"{name}/{folder}", base + folder + "/"))
    return candidates


def build(cfg, candidates, previous):
    over = {k.lower(): v for k, v in cfg.get("overrides", {}).items()}  # repo names are case-insensitive
    prev = {s["key"]: s for s in previous}
    sites, notes = [], []
    for key, url in candidates:
        o = over.get(key.lower(), {})
        if o.get("hide"):
            continue
        status, text = http_get(url)
        if status == 200:
            title, desc, redirect = page_meta(text)
            if redirect:
                continue
        elif status in (404, 410):
            continue  # not a live page
        elif key in prev:
            sites.append(prev[key])  # temporary error: keep last known entry
            notes.append(f"kept {key} (HTTP {status or 'no response'} this run)")
            continue
        else:
            continue
        sites.append({
            "key": key, "url": url,
            "title": o.get("title") or title or key,
            "desc": o.get("desc") or desc,
            "icon": o.get("icon", "🌐"),
            "section": o.get("section", "New sites"),
            "order": o.get("order", 99),
            "track": o.get("track") or "link-" + slug(key.split("/")[-1]),
        })
    for x in cfg.get("extra", []):
        sites.append({"key": x["key"], "url": x["url"], "title": x["title"], "desc": x.get("desc", ""),
                      "icon": x.get("icon", "🔗"), "section": x.get("section", "New sites"),
                      "order": x.get("order", 99), "track": x.get("track") or "link-" + slug(x["key"])})
    return sites, notes


def render(cfg, sites):
    e = html.escape
    order = {s: i for i, s in enumerate(cfg["sections"])}
    groups = {}
    for s in sites:
        groups.setdefault(s["section"], []).append(s)
    body = []
    for sec in sorted(groups, key=lambda x: order.get(x, 99)):
        body.append(f"<h2>{e(sec)}</h2>")
        for s in sorted(groups[sec], key=lambda x: (x["order"], x["title"].lower())):
            body.append(
                f'<a class="link" data-track="{e(s["track"])}" href="{e(s["url"])}">\n'
                f'  <span class="icon" aria-hidden="true">{e(s["icon"])}</span>\n'
                f'  <span class="txt"><b>{e(s["title"])}</b><span>{e(s["desc"])}</span></span>\n'
                f'  <span class="arrow" aria-hidden="true">›</span></a>')
    t = e(cfg["page_title"])
    return TEMPLATE.replace("{{TITLE}}", t).replace("{{TAGLINE}}", e(cfg["tagline"])) \
        .replace("{{COUNTER}}", COUNTER).replace("{{LINKS}}", "\n".join(body)) \
        .replace("{{COUNT}}", str(len(sites)))


TEMPLATE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{TITLE}}</title>
<meta name="description" content="Every site Steven Jeanty has built: food recalls, farm data, games and trackers.">
<meta property="og:title" content="{{TITLE}}">
<meta property="og:description" content="Food recalls, farm data, games and trackers, all in one place.">
<!-- Generated by tools/linktree/update_links.py. Edit sites.json, not this file. -->
<style>
:root{--bg:#f4f5ef;--card:#fff;--ink:#1b1f1a;--mute:#5f675c;--line:#dfe3d6;--accent:#2f6b3a;--on-accent:#fff;--chip:#e7eedf}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#121510;--card:#1b1f19;--ink:#eaeee4;--mute:#a2ab9c;--line:#30372c;--accent:#8fcf8f;--on-accent:#10140f;--chip:#253021}}
:root[data-theme=dark]{--bg:#121510;--card:#1b1f19;--ink:#eaeee4;--mute:#a2ab9c;--line:#30372c;--accent:#8fcf8f;--on-accent:#10140f;--chip:#253021}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding:36px 16px 56px}
header{text-align:center}
.logo{width:72px;height:72px;border-radius:50%;margin:0 auto 12px;display:grid;place-items:center;background:var(--accent);color:var(--on-accent);font-size:2rem}
h1{font-size:1.45rem;margin:0;overflow-wrap:anywhere}
header p{margin:.3rem 0 0;color:var(--mute)}
h2{font-size:.78rem;text-transform:uppercase;letter-spacing:.08em;color:var(--accent);margin:28px 0 8px}
a.link{display:flex;gap:14px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-top:10px;color:var(--ink);text-decoration:none;transition:transform .12s ease,border-color .12s ease}
a.link:hover{transform:translateY(-2px);border-color:var(--accent)}
a.link:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.icon{flex:0 0 44px;height:44px;border-radius:12px;background:var(--chip);display:grid;place-items:center;font-size:1.4rem}
.txt b{display:block;font-size:1.02rem}
.txt span{color:var(--mute);font-size:.88rem}
.arrow{margin-left:auto;color:var(--mute);font-size:1.2rem}
footer{margin-top:36px;text-align:center;color:var(--mute);font-size:.8rem}
@media (prefers-reduced-motion:reduce){a.link{transition:none}a.link:hover{transform:none}}
</style>
<script src="{{COUNTER}}" defer></script>
</head>
<body>
<main>
<header>
<div class="logo" aria-hidden="true">🌱</div>
<h1>{{TITLE}}</h1>
<p>{{TAGLINE}}</p>
</header>

{{LINKS}}

<footer>{{COUNT}} links · updates itself when a new site goes live on GitHub Pages.</footer>
</main>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", required=True, help="folder to write index.html and sites-found.json into")
    ap.add_argument("--config", default=os.path.join(HERE, "sites.json"))
    ap.add_argument("--repos", help="comma-separated repo names instead of listing them from GitHub")
    ap.add_argument("--dry-run", action="store_true", help="print the result without writing files")
    a = ap.parse_args()

    try:
        with open(a.config, encoding="utf-8") as f:
            cfg = json.load(f)
    except (OSError, ValueError) as e:
        sys.exit(f"could not read {a.config}: {e}")
    found_path = os.path.join(a.out, "sites-found.json")
    try:
        with open(found_path, encoding="utf-8") as f:
            prev_file = json.load(f)
        previous = prev_file.get("sites", [])
    except (OSError, ValueError, AttributeError):
        prev_file, previous = {}, []

    token = os.environ.get("GITHUB_TOKEN")
    try:
        candidates = discover(cfg, a.repos, token)
    except (RuntimeError, ValueError) as e:
        sys.exit(f"stopping without changes: {e}")
    sites, notes = build(cfg, candidates, previous)
    if not sites:
        sys.exit("stopping without changes: no live sites found, which looks like an error")

    old, new = {s["key"] for s in previous}, {s["key"] for s in sites}
    for k in sorted(new - old):
        print("added:", k)
    for k in sorted(old - new):
        print("removed:", k)
    for n in notes:
        print(n)
    print(f"{len(sites)} links")
    if a.dry_run:
        for s in sites:
            print(f"  [{s['section']}] {s['title']} -> {s['url']} ({s['track']})")
        return

    page = render(cfg, sites)
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    # "checked" moves once a day (one small commit a day keeps the scheduled job active);
    # "changed" moves only when the list of sites changes.
    changed = prev_file.get("changed") if sites == previous and prev_file.get("changed") else now.isoformat()
    found = {"checked": now.date().isoformat(), "changed": changed, "sites": sites}
    try:
        os.makedirs(a.out, exist_ok=True)
        for path, content in ((os.path.join(a.out, "index.html"), page),
                              (found_path, json.dumps(found, indent=1, ensure_ascii=False) + "\n")):
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(content)
            os.replace(tmp, path)
    except OSError as e:
        sys.exit(f"could not write output: {e}")


if __name__ == "__main__":
    main()
