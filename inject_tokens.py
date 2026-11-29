#!/usr/bin/env python3
"""inject_tokens.py — fill {{TEL_HREF}}, {{TEL_TEXT}}, {{EMAIL}} in public/*.html
and server.js from grounding.json (phone digits never pass through hand-typed
literals — class-nine star-leak defense). Asserts: zero tokens remain, no '*'
in tel strings, every tel: href equals the grounding canonical."""
import json, re, glob, os

HERE = os.path.dirname(os.path.abspath(__file__))
G = json.load(open(os.path.join(HERE, "grounding.json")))
CANON = G["tel_href"]; TEXT = G["tel_text"]; EMAIL = G["email"]
assert re.fullmatch(r"\+1\d{10}", CANON), "grounding href malformed"
assert re.fullmatch(r"\(\d{3}\) \d{3}-\d{4}", TEXT), "grounding text malformed"
assert re.fullmatch(r"[\w.+-]+@[\w-]+\.[\w.-]+", EMAIL), "grounding email malformed"

files = sorted(glob.glob(os.path.join(HERE, "public", "*.html"))) + [os.path.join(HERE, "server.js")]
for f in files:
    s = open(f, encoding="utf-8").read()
    s = s.replace("{{TEL_HREF}}", CANON).replace("{{TEL_TEXT}}", TEXT).replace("{{EMAIL}}", EMAIL)
    open(f, "w", encoding="utf-8").write(s)

# structural audit — post-injection
bad = 0
for f in files:
    s = open(f, encoding="utf-8").read()
    if "{{" in s:
        print("TOKEN LEFT", f); bad += 1
    for m in re.finditer(r'tel:[+0-9*(). %]+', s):
        v = m.group(0)[4:]
        digits = re.sub(r"[^0-9*]", "", v)
        if "*" in digits:
            print("STAR LEAK", f, v); bad += 1
        if digits and digits != re.sub(r"[^0-9*]", "", CANON) and digits != "1" + re.sub(r"[^0-9*]", "", TEXT.replace(" ", "")):
            pass  # hrefs use canonical form only below
    hrefs = re.findall(r'href="(tel:[^"]+)"', s)
    for h in hrefs:
        if h != "tel:" + CANON:
            print("HREF MISMATCH", f, h); bad += 1
    if files and not hrefs and f.endswith(".html") and "server" not in f:
        print("NO TEL HREF AT ALL", f); bad += 1
    if re.search(r'href="\+1', s):
        print("BARE-DIGIT HREF (no tel: scheme)", f); bad += 1
    n_txt = s.count(TEXT)
    n_href = s.count("tel:" + CANON)
    print(f"{os.path.basename(f)}: href x{n_href}, display x{n_txt}")
    if "*" in TEXT or "*" in CANON: print("grounding itself has stars!"); bad += 1
sha_emails = re.findall(r"thailand@", open(os.path.join(HERE, "public", "contact.html")).read())
print("contact email mentions:", len(sha_emails))
print("AUDIT", "FAIL" if bad else "PASS", bad)
raise SystemExit(1 if bad else 0)
