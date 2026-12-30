#!/usr/bin/env python3
"""Elegance Limit area pages: /elegance/<slug>/ for each area within ~10 km of the shop.

Prices, hours, styles and shop schema are copied from elegance/index.html at build time,
so fix a price there and re-run. Also links the areas from /elegance/, adds sitemap + llms.txt
entries. Idempotent. Usage: python3 _tools/build_elegance_areas.py
Distances are straight-line from OpenStreetMap Nominatim centroids (23 Dec 2026); None = not
reliably geocoded, so no number is printed.
"""
import html, json, os, re, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://anwarbaryil.com/elegance/'
SHOP = '25.305705,55.454985'
TODAY = datetime.date.today().isoformat()

# slug, name, ref code, km (straight line) or None, unique intro line, nearby slugs
AREAS = [
 ('muwaileh', 'Muwaileh', 'MUW', 0.5, 'The shop is inside Muwaileh Commercial, on Sheikh Khalifa Bin Zayed Al Nahyan Street near Umm Ayman Mosque. For most Muwaileh residents it is a short walk or a two-minute drive.', ['al-zahia', 'aljada', 'university-city']),
 ('al-zahia', 'Al Zahia', 'ZAH', 1.5, 'Al Zahia is next door. Residents of the Al Zahia community reach the shop in a few minutes, so a fade or beard tidy fits into an evening errand.', ['city-centre-al-zahia', 'muwaileh', 'aljada']),
 ('city-centre-al-zahia', 'City Centre Al Zahia', 'CCZ', 1.2, 'Shopping at City Centre Al Zahia? The saloon is about a kilometre away in Muwaileh Commercial. Park once at home, or drop in before or after the mall. We stay open until midnight.', ['al-zahia', 'muwaileh', 'aljada']),
 ('aljada', 'Aljada', 'ALJ', 2.6, 'Aljada residents are about two and a half kilometres from the shop. It is one of the closest walk-in barbers to Aljada that stays open until midnight.', ['muwaileh', 'al-zahia', 'university-city']),
 ('university-city', 'University City Sharjah', 'UNI', None, 'Students and staff at University of Sharjah and American University of Sharjah can come after classes. We are open until midnight every day and walk-ins are welcome.', ['muwaileh', 'aljada', 'al-zahia']),
 ('al-jurainah', 'Al Jurainah', 'JUR', None, 'Al Jurainah families come for kids haircuts at AED 25 and quick beard tidies. Friday afternoons are the quietest time for boys.', ['muwaileh', 'university-city', 'al-tai']),
 ('al-nouf', 'Al Nouf', 'NOF', None, 'From Al Nouf, take the drive east to Muwaileh Commercial for a fair-priced cut. The shop is easy to reach from the E11 and Sheikh Mohammed Bin Zayed Road.', ['al-qasimia', 'al-majaz', 'industrial-area']),
 ('al-azra', 'Al Azra', 'AZR', 7.3, 'Al Azra is about seven kilometres north of the shop. Many customers combine a visit with errands in Muwaileh.', ['al-nahda', 'al-qasimia', 'muwaileh']),
 ('al-khezamia', 'Al Khezamia', 'KHZ', None, 'Al Khezamia residents can reach Muwaileh Commercial by car in a short drive. Open daily until midnight, so late cuts are easy.', ['al-qasimia', 'al-majaz', 'al-ghafia']),
 ('al-ghafia', 'Al Ghafia', 'GHF', None, 'From Al Ghafia, the shop is a drive east to Muwaileh. Haircut AED 40, beard AED 30, combos from AED 50.', ['al-majaz', 'al-qasimia', 'al-khezamia']),
 ('industrial-area', 'Sharjah Industrial Area', 'IND', None, 'Working in the Sharjah Industrial Area? Come after your shift. We are open until 12 AM, and a haircut + beard + D-Tan combo is AED 50.', ['muwaileh', 'al-nouf', 'university-city']),
 ('al-qasimia', 'Al Qasimia', 'QAS', 7.1, 'Al Qasimia is about seven kilometres west of the shop. Customers drive over for the AED 50 combos and late opening.', ['al-majaz', 'al-nouf', 'al-nahda']),
 ('al-majaz', 'Al Majaz', 'MAJ', 8.5, 'From Al Majaz it is about eight and a half kilometres in a straight line to Muwaileh Commercial. Worth it for a careful fade and a hot-towel shave at fair prices.', ['al-qasimia', 'al-ghafia', 'al-nahda']),
 ('al-nahda', 'Al Nahda, Sharjah', 'NAH', None, 'Al Nahda Sharjah residents can drive to Muwaileh Commercial for walk-in cuts until midnight, every day of the week.', ['al-qasimia', 'al-azra', 'al-majaz']),
 ('al-rahmaniya', 'Al Rahmaniya', 'RAH', 13.0, 'Al Rahmaniya is about 13 kilometres east, just past our 10 km radius, yet many customers still drive in for the AED 50 combos.', ['al-tai', 'muwaileh', 'al-zahia']),
 ('al-tai', 'Al Tai', 'TAI', None, 'From Al Tai, head west towards Muwaileh. The shop is on Sheikh Khalifa Bin Zayed Al Nahyan Street, near Umm Ayman Mosque.', ['al-rahmaniya', 'al-jurainah', 'muwaileh']),
]
NAME = {a[0]: a[1] for a in AREAS}


def grab(src, rx):
    m = re.search(rx, src, re.S)
    assert m, rx
    return m.group(0)


def page(a, src, salon):
    slug, name, code, km, intro, near = a
    e = html.escape
    url = BASE + slug + '/'
    dist = f'about {km:g} km from {name} in a straight line' if km else f'a short drive from {name}'
    dirs = 'https://www.google.com/maps/dir/?api=1&origin=' + e(name.replace(' ', '+') + ',+Sharjah') + '&destination=' + SHOP
    faq = [
        (f'Is there a gents saloon near {name}?', f'Yes. Elegance Limit Gents Saloon is in Muwaileh Commercial, Sharjah, {dist}. Walk-ins are welcome every day until midnight.'),
        (f'How much is a men\'s haircut near {name}?', 'A men\'s haircut is AED 40, beard shaving AED 30 and a kids haircut AED 25. Haircut + beard or shave + face and neck D-Tan is AED 50.'),
        ('What are the opening hours?', 'Saturday to Thursday 10 AM to 12 AM. Friday 2 PM to 12 AM.'),
        (f'How do I book from {name}?', 'Tap WhatsApp on this page to message +971 52 500 3482, or just walk in. Card and cash are accepted.'),
    ]
    if slug == 'university-city':
        faq.append(('Is there a barber for University of Sharjah and AUS students?', 'Yes. Elegance Limit is in Muwaileh Commercial, a short drive from University City. Men\'s haircut AED 40, beard AED 30, open Saturday to Thursday 10 AM to 12 AM and Friday 2 PM to 12 AM. Walk-ins welcome; WhatsApp +971 52 500 3482 to check the wait.'))
    node = dict(salon)
    node['areaServed'] = [{'@type': 'Place', 'name': name + ', Sharjah'}] + [x for x in salon.get('areaServed', []) if isinstance(x, dict)]
    ld = {'@context': 'https://schema.org', '@graph': [
        node,
        {'@type': 'WebPage', '@id': url + '#page', 'url': url, 'name': f'Gents saloon near {name}', 'about': {'@id': salon['@id']}, 'inLanguage': 'en'},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Elegance Limit', 'item': BASE},
            {'@type': 'ListItem', 'position': 2, 'name': name, 'item': url}]},
        {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': t}} for q, t in faq]},
    ]}
    links = ' · '.join(f'<a href="/elegance/{n}/">{e(NAME[n])}</a>' for n in near)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Gents Saloon near {e(name)} | Elegance Limit, Haircut AED 40</title>
<meta name="description" content="Barber shop near {e(name)}, Sharjah: Elegance Limit in Muwaileh Commercial, {e(dist)}. Haircut AED 40, beard AED 30, open till midnight. WhatsApp +971 52 500 3482.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<meta name="geo.region" content="AE-SH">
<meta name="geo.placename" content="Muwaileh, Sharjah">
<meta name="geo.position" content="25.305705;55.454985">
<meta property="og:type" content="website">
<meta property="og:title" content="Gents saloon near {e(name)} · Elegance Limit">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://anwarbaryil.com/elegance/img/chairs-wide.jpg">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
{grab(src, r'<style>.*?</style>')}
</head>
<body>
<main id="main" class="wrap">
  <p><a href="/elegance/">Elegance Limit Gents Saloon</a> › {e(name)}</p>
  <div class="hero" style="grid-template-columns:1fr">
    <div>
      <div class="kicker">Gents saloon near {e(name)} · Sharjah</div>
      <h1>Gents saloon near {e(name)}, Sharjah</h1>
      <p class="answer"><strong>Quick answer:</strong> the nearest Elegance Limit Gents Saloon is in Muwaileh Commercial, {e(dist)}. Haircut AED 40, beard AED 30, kids AED 25. Open until midnight every day.</p>
      <p>{e(intro)}</p>
      <div class="cta">
        <a class="btn" href="https://wa.me/971525003482">Book on WhatsApp</a>
        <a class="btn alt" href="{dirs}" target="_blank" rel="noopener">Directions from {e(name)}</a>
        <a class="btn alt" href="tel:+971525003482">Call +971 52 500 3482</a>
      </div>
    </div>
  </div>
  {grab(src, r'<section id="prices">.*?</section>')}
  {grab(src, r'<section id="hours">.*?</section>')}
  {grab(src, r'<section id="location">.*?</section>')}
  <section id="faq">
    <h2>Questions from {e(name)}</h2>
    {''.join(f'<details><summary>{e(q)}</summary><p>{e(t)}</p></details>' for q, t in faq)}
  </section>
  <p>Nearby: {links} · <a href="/elegance/#areas">all areas</a></p>
</main>
<footer><div class="wrap"><p><strong>Elegance Limit Gents Saloon</strong> · Muwaileh Commercial, Sharjah · <a href="tel:+971525003482">+971 52 500 3482</a></p></div></footer>
<a class="wa-float" href="https://wa.me/971525003482" aria-label="Book on WhatsApp">💬 Book</a>
<script src="/assets/elegance-wa.js" data-area="{code}" data-place="{e(name)}" defer></script>
</body>
</html>
'''


def main():
    p = os.path.join(ROOT, 'elegance', 'index.html')
    src = open(p, encoding='utf-8').read()
    graph = json.loads(grab(src, r'(?<=<script type="application/ld\+json">).*?(?=</script>)'))['@graph']
    salon = next(n for n in graph if n.get('@type') == 'HairSalon')
    for a in AREAS:
        d = os.path.join(ROOT, 'elegance', a[0])
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(page(a, src, salon))
    # main page: area list as links
    lis = ''.join(f'<li><a href="/elegance/{a[0]}/">{html.escape(a[1])}</a></li>' for a in AREAS)
    src = re.sub(r'(<ul class="areas">\s*).*?(\s*</ul>)', lambda m: m.group(1) + lis + m.group(2), src, count=1, flags=re.S)
    open(p, 'w', encoding='utf-8').write(src)
    # sitemap
    sp = os.path.join(ROOT, 'sitemap.xml')
    sm = open(sp, encoding='utf-8').read()
    add = ''
    for u in [BASE] + [BASE + a[0] + '/' for a in AREAS]:
        if f'<loc>{u}</loc>' not in sm:
            add += f'  <url><loc>{u}</loc><lastmod>{TODAY}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>\n'
    open(sp, 'w', encoding='utf-8').write(sm.replace('</urlset>', add + '</urlset>'))
    # llms.txt: one line under the Elegance section
    lp = os.path.join(ROOT, 'llms.txt')
    ll = open(lp, encoding='utf-8').read()
    line = '- Elegance Limit area pages (gents saloon near each Sharjah area): ' + ', '.join(f'[{a[1]}]({BASE}{a[0]}/)' for a in AREAS) + '\n'
    ll = re.sub(r'- Elegance Limit area pages.*\n', '', ll)
    m = re.search(r'- \[Elegance Limit Gents Saloon\]\(https://anwarbaryil.com/elegance/\).*\n', ll)
    assert m
    open(lp, 'w', encoding='utf-8').write(ll[:m.end()] + line + ll[m.end():])
    print(len(AREAS), 'area pages')


if __name__ == '__main__':
    main()
