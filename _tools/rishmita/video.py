"""Narrated 1080p tour of the new site: real screenshots, slow pans, one voice line per scene."""
import asyncio, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import edge_tts
from playwright.async_api import async_playwright

W = os.path.dirname(os.path.abspath(__file__)) + '/../w/vid'
OUT = os.path.dirname(os.path.abspath(__file__)) + '/../redir/rishmita/video'
B = 'http://localhost:8791/rishmita/'
os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True)
S = [
    ('home', 'Dear Rishmita, this is a new look for your website. Your words, your pictures and your logo, in a calmer and clearer layout.'),
    ('services', 'Your services and your three Mumbai clinics are on one page, and each service has its own button to ask for an appointment.'),
    ('search', 'On every page there is an Ask A I bar. Visitors type a question, or one word such as anxiety, and the right page appears. It can also fill in the appointment form.'),
    ('talk', 'They can also talk. The assistant speaks English, Hindi, Marathi or Gujarati, asks five short questions, and fills in the form for them.'),
    ('slot', 'They choose the day and the time they prefer, in India time. You confirm it with them.'),
    ('ready', 'The green WhatsApp button is there from the start. Your number appears only when the form is complete, and one tap opens WhatsApp with the message ready. The website itself does not keep anything.'),
    ('interview', 'Your interview on Indian parenting has its own page, with a link to the ten chapters.'),
    ('groups', 'Group sessions have a page too. People can leave their name, even before you fix the dates.'),
    ('blog', 'There are twenty new article drafts from published research, each with its source, for you to check, change or remove.'),
    ('meditation', 'And there is a two minute breathing circle, for anyone who needs a quiet moment.'),
    ('foot', 'At the bottom of every page is a full site map, with a small picture for each page.'),
    ('end', 'Please open it, try everything, and tell me what you would like to change. With love, Aziz Mamu.'),
]


async def shots():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome')
        c = await b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1.5)

        async def tab(path):
            g = await c.new_page(); await g.goto(B + path, wait_until='networkidle')
            await g.evaluate("document.querySelectorAll('img').forEach(i => i.loading = 'eager')"); await g.wait_for_timeout(500)
            return g

        async def tall(name, path):
            g = await tab(path)
            await g.add_style_tag(content='.top{position:static!important}.azv-fab,.wa-f,.float{display:none!important}')
            h = min(2300, await g.evaluate('document.body.scrollHeight'))
            await g.screenshot(path=f'{W}/{name}.png', full_page=True, clip={'x': 0, 'y': 0, 'width': 1280, 'height': h})

        async def search():
            g = await tab(''); await g.click('.askb'); await g.fill('#q', 'anxiety'); await g.wait_for_selector('#hits>a'); await g.screenshot(path=W + '/search.png')

        async def talk():
            g = await tab(''); await g.evaluate("document.documentElement.style.scrollBehavior='auto';document.querySelector('#book').scrollIntoView()")
            await g.locator('#book [data-talk]').click(); await g.wait_for_timeout(300); await g.screenshot(path=W + '/talk.png')
            await g.keyboard.press('Escape')
            await g.evaluate("azvForm.fill({name:'Asha (sample)',mobile:'98200 00000',service:'Inner child work',place:'Khar West clinic'})")
            await g.locator('#days button').nth(3).click(); await g.locator('#slots button').nth(12).click(); await g.evaluate("document.activeElement.blur();document.querySelector('#book-form').scrollIntoView()"); await g.wait_for_timeout(300); await g.screenshot(path=W + '/slot.png'); await g.click('#f-next'); await g.evaluate("document.querySelector('#book-form').scrollIntoView()")
            await g.wait_for_timeout(300); await g.screenshot(path=W + '/ready.png')

        async def foot():
            g = await tab(''); await g.add_style_tag(content='.top,.azv-fab,.wa-f,.float{display:none!important}'); await g.locator('footer').screenshot(path=W + '/foot.png')

        async def med():
            g = await tab('meditation/'); await g.click('#breathe button'); await g.wait_for_timeout(3600); await g.screenshot(path=W + '/meditation.png')

        async def end():
            g = await tab(''); await g.screenshot(path=W + '/end.png')
        await asyncio.gather(*[tall(n, '' if n == 'home' else n + '/') for n in ('home', 'services', 'interview', 'groups', 'blog')], search(), talk(), med(), foot(), end())
        await b.close()


def run(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout


async def voice():
    await asyncio.gather(*[edge_tts.Communicate(t, 'en-IN-NeerjaNeural', rate='-4%').save(f'{W}/{n}.mp3') for n, t in S])


def clip(item):
    n = item[0]
    d = float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{W}/{n}.mp3')) + 0.7
    # hold 1.2 s, pan down smoothly, hold 0.8 s; short pictures stay still
    y = f"(ih-1080)*(0.5-0.5*cos(PI*clip((t-1.2)/{max(d - 2, 1):.2f},0,1)))"
    run('ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-t', f'{d:.2f}', '-i', f'{W}/{n}.png', '-i', f'{W}/{n}.mp3', '-filter_complex',
        f"[0:v]crop=1920:1080:0:'{y}',setsar=1,format=yuv420p[v];[1:a]aresample=48000,apad[a]", '-map', '[v]', '-map', '[a]', '-t', f'{d:.2f}',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', f'{W}/{n}.mp4')
    return d


async def main(): await asyncio.gather(shots(), voice())
asyncio.run(main())
with ThreadPoolExecutor(3) as ex: ds = list(ex.map(clip, S))
open(W + '/list.txt', 'w').write(''.join(f"file '{n}.mp4'\n" for n, _ in S))
run('ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', W + '/list.txt', '-c', 'copy', '-movflags', '+faststart', OUT + '/new-look.mp4')
run('ffmpeg', '-v', 'error', '-y', '-i', W + '/end.png', '-vf', 'scale=1280:-2', '-q:v', '4', OUT + '/poster.jpg')
run('ffmpeg', '-v', 'error', '-y', '-i', OUT + '/new-look.mp4', '-vf', 'fps=1/5,scale=480:-2,tile=4x4', '-frames:v', '1', '-update', '1', W + '/sheet.png')
print('seconds', round(sum(ds), 1), 'MB', round(os.path.getsize(OUT + '/new-look.mp4') / 1e6, 1))
