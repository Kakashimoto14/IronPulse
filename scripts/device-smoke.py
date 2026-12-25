"""Walks the real app on a connected Android device or emulator, taking a picture at each step.
Usage: python3 scripts/device-smoke.py dist/IronPulse-v*.apk   (pictures land in build/device/)
Anything saved in the app on that device is erased first."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

PKG = 'com.kakashimoto.ironpulse'
OUT = 'build/device'
os.makedirs(OUT, exist_ok=True)


def adb(*args, binary=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=180)
    return r.stdout if binary else r.stdout.decode(errors='replace')


def shot(name):
    with open(f'{OUT}/{name}.png', 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p', binary=True))


def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    xml = adb('exec-out', 'cat', '/sdcard/ui.xml')
    try:
        return [n.attrib for n in ET.fromstring(xml).iter('node')]
    except ET.ParseError:
        return []


def find(pattern, wait=40):
    end = time.time() + wait
    while True:
        seen = nodes()
        for n in seen:
            if re.fullmatch(pattern, n.get('text') or n.get('content-desc') or '', re.S):
                return n
        if time.time() > end:
            shot('failed')
            words = [n.get('text') or n.get('content-desc') for n in seen]
            sys.exit(f'Never saw "{pattern}". On screen: {[w for w in words if w][:40]}')
        time.sleep(1)


def tap(pattern, wait=40):
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', find(pattern, wait)['bounds']))
    adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
    time.sleep(1.5)
    print('tapped', pattern, flush=True)


print(adb('install', '-r', sys.argv[1]).strip())
adb('shell', 'pm', 'clear', PKG)
adb('logcat', '-c')
adb('shell', 'am', 'start', '-n', f'{PKG}/.MainActivity')

find('Build my plan', 120); time.sleep(4); shot('1-welcome')
tap('Look around first'); find('Start'); time.sleep(4); shot('2-today')
tap('Start mine'); tap('Build my plan')
tap('Build muscle.*'); tap('Next'); tap('A while.*'); tap('Next'); tap('Next'); tap('Next'); tap('Next')
tap('Build my plan'); find('Coming up.*'); shot('3-plan')

# Saved data has to survive a restart
adb('shell', 'am', 'force-stop', PKG)
adb('shell', 'am', 'start', '-n', f'{PKG}/.MainActivity')
find('Start', 90)

# Body check: camera permission, live picture and the on-device detector
tap('Progress'); tap('Take my first photos'); tap('Open the camera')
tap('While using the app|WHILE USING THE APP|Allow|ALLOW')
find('Step into the frame|Step back.*|Come closer|Stand in the middle|Face the phone|Hold still|Arms.*|Level.*', 90)
time.sleep(2); shot('4-body-check')

crashes = [l for l in adb('logcat', '-d').splitlines() if 'FATAL EXCEPTION' in l or ('chromium' in l and 'Uncaught' in l)]
if crashes:
    sys.exit('\n'.join(crashes))
print('The app works on this device')
