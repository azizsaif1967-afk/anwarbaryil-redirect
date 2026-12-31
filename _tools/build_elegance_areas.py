#!/usr/bin/env python3
"""Elegance Limit area pages, service pages (SERVICES) and the Arabic page: /elegance/<slug>/.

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
 ('al-zahia', 'Al Zahia', 'ZAH', 1.5, 'Al Zahia is next door, and the shop is behind City Centre Al Zahia. Residents of the Al Zahia community reach the shop in a few minutes, so a fade or beard tidy fits into an evening errand.', ['city-centre-al-zahia', 'muwaileh', 'aljada']),
 ('city-centre-al-zahia', 'City Centre Al Zahia', 'CCZ', 1.2, 'Shopping at City Centre Al Zahia? The saloon is behind the mall, about a kilometre away in Muwaileh Commercial. Park once at home, or drop in before or after the mall. We stay open until midnight.', ['al-zahia', 'muwaileh', 'aljada']),
 ('aljada', 'Aljada', 'ALJ', 2.6, 'Aljada residents are about two and a half kilometres from the shop. It is one of the closest walk-in barbers to Aljada that stays open until midnight.', ['muwaileh', 'al-zahia', 'university-city']),
 ('university-city', 'University City Sharjah', 'UNI', 3.1, 'Students and staff at University of Sharjah and American University of Sharjah can come after classes. We are open until midnight every day and walk-ins are welcome.', ['muwaileh', 'aljada', 'samnan']),
 ('al-jurainah', 'Al Jurainah', 'JUR', 3.8, 'Al Jurainah families come for kids haircuts at AED 25 and quick beard tidies. Friday afternoons are the quietest time for boys.', ['muwaileh', 'university-city', 'al-tai']),
 ('al-nouf', 'Al Nouf', 'NOF', None, 'From Al Nouf, take the drive east to Muwaileh Commercial for a fair-priced cut. The shop is easy to reach from the E11 and Sheikh Mohammed Bin Zayed Road.', ['al-qasimia', 'al-majaz', 'industrial-area']),
 ('al-azra', 'Al Azra', 'AZR', 7.3, 'Al Azra is about seven kilometres north of the shop. Many customers combine a visit with errands in Muwaileh.', ['al-nahda', 'al-qasimia', 'muwaileh']),
 ('al-khezamia', 'Al Khezamia', 'KHZ', None, 'Al Khezamia residents can reach Muwaileh Commercial by car in a short drive. Open daily until midnight, so late cuts are easy.', ['al-qasimia', 'al-majaz', 'al-ghafia']),
 ('al-ghafia', 'Al Ghafia', 'GHF', None, 'From Al Ghafia, the shop is a drive east to Muwaileh. Haircut AED 40, beard AED 30, combos from AED 50.', ['al-majaz', 'al-qasimia', 'al-khezamia']),
 ('industrial-area', 'Sharjah Industrial Area', 'IND', None, 'Working in the Sharjah Industrial Area? Come after your shift. We are open until 12 AM, and a haircut + beard + D-Tan combo is AED 50.', ['muwaileh', 'al-nouf', 'university-city']),
 ('al-qasimia', 'Al Qasimia', 'QAS', 7.1, 'Al Qasimia is about seven kilometres west of the shop. Customers drive over for the AED 50 combos and late opening.', ['al-majaz', 'al-nouf', 'al-nahda']),
 ('al-majaz', 'Al Majaz', 'MAJ', 8.5, 'From Al Majaz it is about eight and a half kilometres in a straight line to Muwaileh Commercial. Worth it for a careful fade and a hot-towel shave at fair prices.', ['al-qasimia', 'al-ghafia', 'al-nahda']),
 ('al-nahda', 'Al Nahda, Sharjah', 'NAH', 8.1, 'Al Nahda Sharjah residents can drive to Muwaileh Commercial for walk-in cuts until midnight, every day of the week.', ['al-qasimia', 'al-azra', 'al-majaz']),
 ('al-rahmaniya', 'Al Rahmaniya', 'RAH', 13.0, 'Al Rahmaniya is about 13 kilometres east, just past our 10 km radius, yet many customers still drive in for the AED 50 combos.', ['al-tai', 'muwaileh', 'al-zahia']),
 ('al-tai', 'Al Tai', 'TAI', None, 'From Al Tai, head west towards Muwaileh. The shop is on Sheikh Khalifa Bin Zayed Al Nahyan Street, near Umm Ayman Mosque.', ['al-rahmaniya', 'al-jurainah', 'muwaileh']),
 ('samnan', 'Samnan', 'SAM', 4.5, 'Samnan is on the University City Road side of Sharjah, about four and a half kilometres from the shop. Open until midnight, so a cut after dinner is no problem.', ['halwan', 'city-centre-al-zahia', 'university-city']),
 ('halwan', 'Halwan', 'HAL', 5.8, 'From Halwan, head towards City Centre Al Zahia. The shop is behind the mall in Muwaileh Commercial.', ['samnan', 'city-centre-al-zahia', 'industrial-area']),
 ('sharjah-airport', 'Sharjah International Airport', 'AIR', 7.0, 'Working at Sharjah International Airport, or landing late? The shop is about seven kilometres away and open until midnight every day.', ['university-city', 'al-jurainah', 'muwaileh']),
 ('abu-shagara', 'Abu Shagara', 'ABS', 6.9, 'Abu Shagara is about seven kilometres west of the shop. Message on WhatsApp before you set off and ask how long the wait is.', ['al-qasimia', 'al-majaz', 'industrial-area']),
]
# slug, name (used in title, H1 and WhatsApp message), ref code, title, description, quick answer, [(q, a)]
SERVICES = [
 ('kids-haircut', 'Kids haircut', 'KID', 'Kids Haircut in Muwaileh, Sharjah, AED 25 | Elegance Limit',
  'Kids and boys haircut AED 25 at Elegance Limit gents saloon, Muwaileh, Sharjah, behind City Centre Al Zahia. Walk in or WhatsApp +971 52 500 3482.',
  'a kids haircut at Elegance Limit is AED 25. Boys of all ages are welcome, no appointment needed.',
  [('How much is a kids haircut in Muwaileh?', 'AED 25 at Elegance Limit Gents Saloon, Muwaileh Commercial, Sharjah.'),
   ('Can father and son come together?', 'Yes. The shop has six chairs. A men\'s haircut is AED 40 and a kids haircut is AED 25, so AED 65 for both.')]),
 ('beard-shave', 'Beard shave and trim', 'BRD', 'Beard Shave and Trim in Muwaileh, Sharjah, AED 30',
  'Beard shaving and shaping AED 30, beard dye AED 25 at Elegance Limit, Muwaileh, Sharjah, behind City Centre Al Zahia. Open till midnight. +971 52 500 3482.',
  'beard shaving at Elegance Limit is AED 30 and beard dye is AED 25. Haircut + beard or shave + face and neck D-Tan together is AED 50.',
  [('How much is a beard trim or shave in Muwaileh?', 'AED 30 at Elegance Limit Gents Saloon. Beard dye is AED 25.'),
   ('Is it cheaper to take haircut and beard together?', 'Yes. Haircut is AED 40 and beard is AED 30, but the combo with a face and neck D-Tan is AED 50.')]),
 ('haircut-beard-combo', 'AED 50 haircut and beard combo', 'CMB', 'Haircut and Beard Combo AED 50 in Sharjah | Elegance Limit',
  'Haircut + beard + D-Tan AED 50 at Elegance Limit gents saloon, Muwaileh, Sharjah, behind City Centre Al Zahia. Open till midnight. +971 52 500 3482.',
  'haircut + beard or shave + face and neck D-Tan is AED 50. The same price gets haircut + beard or shave + hot-oil head treatment and wash.',
  [('What is in the AED 50 combo?', 'Choose one: haircut + beard or shave + face and neck D-Tan; haircut + beard or shave + hot-oil head treatment and wash; or haircut + dandruff treatment + wash.'),
   ('Is there a combo with hair colour?', 'Yes. Haircut + hair colour + wash and blow dry is AED 70.')]),
 ('mens-facial', 'Men\'s facial', 'FAC', 'Men\'s Facial in Muwaileh, Sharjah, from AED 30',
  'Men\'s facial AED 30, steam AED 50, mask AED 70, hydra facial AED 150 at Elegance Limit, Muwaileh, Sharjah, behind City Centre Al Zahia. +971 52 500 3482.',
  'a men\'s facial is AED 30, facial steam AED 50, mask facial AED 70 and hydra facial AED 150.',
  [('How much is a hydra facial for men in Sharjah?', 'AED 150 at Elegance Limit Gents Saloon in Muwaileh Commercial.'),
   ('Do I need to book a facial?', 'Walk-ins are welcome. For a facial, send a WhatsApp to +971 52 500 3482 first so you know the wait.')]),
 ('late-night-barber', 'Late night barber', 'LTE', 'Late Night Barber in Sharjah, Open till 12 AM | Elegance Limit',
  'Barber open late in Sharjah: Elegance Limit, Muwaileh, behind City Centre Al Zahia, open till 12 AM every day. Haircut AED 40. Call +971 52 500 3482.',
  'Elegance Limit is open until 12 AM every day. Saturday to Thursday from 10 AM, Friday from 2 PM.',
  [('Which barber is open late near City Centre Al Zahia?', 'Elegance Limit Gents Saloon, behind the mall in Muwaileh Commercial, is open until midnight seven days a week.'),
   ('Can I walk in at 11 PM?', 'Yes, late walk-ins are fine. Call or WhatsApp +971 52 500 3482 first to check the wait.')]),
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
        (f'How do I book from {name}?', 'Call or WhatsApp +971 52 500 3482, or just walk in. Card and cash are accepted.'),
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
    title = 'Gents Saloon behind City Centre Al Zahia | Haircut AED 40' if slug == 'city-centre-al-zahia' else f'Gents Saloon near {e(name)} | Haircut AED 40'
    links = ' · '.join(f'<a href="/elegance/{n}/">{e(NAME[n])}</a>' for n in near)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="Gents saloon near {e(name)}, behind City Centre Al Zahia. Haircut AED 40, beard AED 30, open till midnight. Call or WhatsApp +971 52 500 3482.">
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
        <a class="btn" href="https://wa.me/971525003482">WhatsApp Azeem: +971 52 500 3482</a>
        <a class="btn alt" href="{dirs}" target="_blank" rel="noopener">Directions from {e(name)}</a>
        <a class="btn alt" href="tel:+971525003482">Call Azeem</a>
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
{grab(src, r'<a class="call-float".*?</a>')}
{grab(src, r'<a class="wa-float".*?</a>')}
<script src="/assets/elegance-wa.js" data-area="{code}" data-place="{e(name)}" defer></script>
</body>
</html>
'''


def service_page(s, src, salon):
    slug, name, code, title, desc, answer, faq = s
    e = html.escape
    url = BASE + slug + '/'
    ld = {'@context': 'https://schema.org', '@graph': [
        salon,
        {'@type': 'WebPage', '@id': url + '#page', 'url': url, 'name': title, 'about': {'@id': salon['@id']}, 'inLanguage': 'en'},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Elegance Limit', 'item': BASE},
            {'@type': 'ListItem', 'position': 2, 'name': name, 'item': url}]},
        {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': t}} for q, t in faq]},
    ]}
    others = ' · '.join(f'<a href="/elegance/{x[0]}/">{e(x[1])}</a>' for x in SERVICES if x[0] != slug)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(title)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://anwarbaryil.com/elegance/img/chairs-wide.jpg">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
{grab(src, r'<style>.*?</style>')}
</head>
<body>
<main id="main" class="wrap">
  <p><a href="/elegance/">Elegance Limit Gents Saloon</a> › {e(name)}</p>
  <div class="hero">
    <div>
      <div class="kicker">Behind City Centre Al Zahia · Muwaileh · Sharjah</div>
      <h1>{e(name)} in Muwaileh, Sharjah</h1>
      <p class="answer"><strong>Quick answer:</strong> {e(answer)}</p>
      <div class="cta">
        <a class="btn" href="https://wa.me/971525003482">WhatsApp Azeem: +971 52 500 3482</a>
        <a class="btn alt" href="tel:+971525003482">Call Azeem</a>
        <a class="btn alt" href="https://www.google.com/maps/dir/?api=1&amp;destination={SHOP}" target="_blank" rel="noopener">Get directions</a>
      </div>
    </div>
    <img src="/elegance/img/lounge-mirrors.jpg" alt="Barber stations at Elegance Limit Gents Saloon, Muwaileh, Sharjah" width="900" height="1200">
  </div>
  <section id="faq">
    <h2>Common questions</h2>
    {''.join(f'<details open><summary>{e(q)}</summary><p>{e(t)}</p></details>' for q, t in faq)}
  </section>
  {grab(src, r'<section id="prices">.*?</section>')}
  {grab(src, r'<section id="hours">.*?</section>')}
  {grab(src, r'<section id="location">.*?</section>')}
  <p>Also at the shop: {others} · <a href="/elegance/#areas">areas we serve</a></p>
</main>
<footer><div class="wrap"><p><strong>Elegance Limit Gents Saloon</strong> · Muwaileh Commercial, Sharjah · <a href="tel:+971525003482">+971 52 500 3482</a></p></div></footer>
{grab(src, r'<a class="call-float".*?</a>')}
{grab(src, r'<a class="wa-float".*?</a>')}
<script src="/assets/elegance-wa.js" data-area="{code}" data-place="{e(name)}" defer></script>
</body>
</html>
'''


def arabic_page(src, salon):
    url = BASE + 'ar/'
    title = 'صالون رجالي في مويلح خلف سيتي سنتر الزاهية | حلاقة 40 درهم'
    faq = [
        ('أين يوجد صالون رجالي قريب من سيتي سنتر الزاهية؟', 'صالون إليجانس ليمت للرجال يقع خلف سيتي سنتر الزاهية، على بعد حوالي 1.2 كم، في شارع الشيخ خليفة بن زايد آل نهيان، مويلح التجارية، الشارقة، بالقرب من مسجد أم أيمن.'),
        ('كم سعر حلاقة الشعر للرجال؟', 'حلاقة الشعر للرجال 40 درهماً، وحلاقة اللحية 30 درهماً، وحلاقة الأطفال 25 درهماً.'),
        ('ما هي مواعيد العمل؟', 'من السبت إلى الخميس من 10 صباحاً حتى 12 منتصف الليل، والجمعة من 2 ظهراً حتى 12 منتصف الليل.'),
        ('هل أحتاج إلى موعد مسبق؟', 'لا، يمكنك الحضور مباشرة. للسؤال عن وقت الانتظار اتصل أو أرسل واتساب على الرقم ‎+971 52 500 3482.'),
    ]
    rows = [('حلاقة شعر للرجال', '40'), ('حلاقة اللحية', '30'), ('حلاقة شعر للأطفال', '25'), ('صبغة اللحية', '25'), ('تنظيف البشرة', '30'), ('هيدرا فيشل', '150'), ('مساج القدم', '50'),
            ('عرض: حلاقة شعر + لحية + إزالة السمرة للوجه والرقبة', '50'), ('عرض: حلاقة شعر + لحية + حمام زيت ساخن وغسيل', '50'), ('عرض: حلاقة شعر + علاج القشرة + غسيل', '50'), ('عرض: حلاقة شعر + صبغة + غسيل وتجفيف', '70')]
    ld = {'@context': 'https://schema.org', '@graph': [
        salon,
        {'@type': 'WebPage', '@id': url + '#page', 'url': url, 'name': title, 'about': {'@id': salon['@id']}, 'inLanguage': 'ar'},
        {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': t}} for q, t in faq]},
    ]}
    return f'''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="صالون إليجانس ليمت للرجال في مويلح، الشارقة، خلف سيتي سنتر الزاهية. حلاقة شعر 40 درهماً، لحية 30، أطفال 25. مفتوح حتى منتصف الليل. واتساب 0525003482.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="en" href="{BASE}">
<link rel="alternate" hreflang="ar" href="{url}">
<meta property="og:title" content="{title}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://anwarbaryil.com/elegance/img/chairs-wide.jpg">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
{grab(src, r'<style>.*?</style>')}
<style>.menu td:last-child{{text-align:left}}.answer{{border-left:0;border-right:4px solid var(--wine)}}</style>
</head>
<body>
<main id="main" class="wrap">
  <p><a href="/elegance/" lang="en">English</a></p>
  <div class="hero">
    <div>
      <h1>صالون رجالي في مويلح، الشارقة، خلف سيتي سنتر الزاهية</h1>
      <p class="answer">صالون إليجانس ليمت للرجال: حلاقة شعر 40 درهماً، لحية 30 درهماً، أطفال 25 درهماً. مفتوح يومياً حتى منتصف الليل، ولا حاجة لموعد مسبق.</p>
      <div class="cta">
        <a class="btn" href="https://wa.me/971525003482">راسل الحلاق عظيم: <span dir="ltr">+971 52 500 3482</span></a>
        <a class="btn alt" href="tel:+971525003482">اتصل بعظيم</a>
        <a class="btn alt" href="https://www.google.com/maps/dir/?api=1&amp;destination={SHOP}" target="_blank" rel="noopener">الاتجاهات</a>
      </div>
    </div>
    <img src="/elegance/img/chairs-wide.jpg" alt="كراسي الحلاقة في صالون إليجانس ليمت، مويلح، الشارقة" width="900" height="1200">
  </div>
  <section><h2>الأسعار</h2><div class="menu"><table>{''.join(f'<tr><td>{n}</td><td>{p} درهم</td></tr>' for n, p in rows)}</table></div></section>
  <section><h2>أسئلة شائعة</h2>{''.join(f'<details open><summary>{q}</summary><p>{t}</p></details>' for q, t in faq)}</section>
  <section><h2>الموقع</h2>{grab(src, r'<iframe class="map".*?</iframe>').replace('Map to Elegance Limit Gents Saloon', 'خريطة صالون إليجانس ليمت')}</section>
</main>
<a class="call-float" href="tel:+971525003482">📞 اتصل بعظيم</a>
<a class="wa-float" href="https://wa.me/971525003482">💬 واتساب عظيم</a>
<script src="/assets/elegance-wa.js" data-area="ARB" data-place="Arabic page" data-text="مرحباً إليجانس ليمت، وجدتكم عبر الإنترنت وأرغب في الحجز." defer></script>
</body>
</html>
'''


def main():
    p = os.path.join(ROOT, 'elegance', 'index.html')
    src = open(p, encoding='utf-8').read()
    graph = json.loads(grab(src, r'(?<=<script type="application/ld\+json">).*?(?=</script>)'))['@graph']
    salon = next(n for n in graph if n.get('@type') == 'HairSalon')
    pages = {a[0]: page(a, src, salon) for a in AREAS}
    pages.update({s[0]: service_page(s, src, salon) for s in SERVICES}, ar=arabic_page(src, salon))
    for slug, out in pages.items():
        d = os.path.join(ROOT, 'elegance', slug)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(out)
    # main page: area list as links
    lis = ''.join(f'<li><a href="/elegance/{a[0]}/">{html.escape(a[1])}</a></li>' for a in AREAS)
    src = re.sub(r'(<ul class="areas">\s*).*?(\s*</ul>)', lambda m: m.group(1) + lis + m.group(2), src, count=1, flags=re.S)
    lis = ''.join(f'<li><a href="/elegance/{s[0]}/">{html.escape(s[1])}</a></li>' for s in SERVICES) + '<li><a href="/elegance/ar/" lang="ar">الصفحة العربية</a></li>'
    src = re.sub(r'(<ul class="areas services">).*?(</ul>)', lambda m: m.group(1) + lis + m.group(2), src, count=1, flags=re.S)
    open(p, 'w', encoding='utf-8').write(src)
    # sitemap
    sp = os.path.join(ROOT, 'sitemap.xml')
    sm = open(sp, encoding='utf-8').read()
    sm = re.sub(r'  <url><loc>' + re.escape(BASE) + r'[^\n]*\n', '', sm)
    add = ''
    for u in [BASE] + [BASE + s + '/' for s in pages]:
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
    print(len(pages), 'pages')


if __name__ == '__main__':
    main()
