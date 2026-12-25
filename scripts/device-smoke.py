"""Walks the real app on a connected Android device or emulator, taking a picture at each step.
Usage: python3 scripts/device-smoke.py dist/IronPulse-v*.apk   (pictures land in build/device/)
Anything saved in the app on that device is erased first."""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

PKG = 'com.kakashimoto.ironpulse'
OUT = 'build/device'
os.makedirs(OUT, exist_ok=True)


# TEMPORARY: pictures in the log
def pic(name):
    import base64, struct, zlib
    d = adb('exec-out', 'screencap', binary=True)
    w, h = struct.unpack('<II', d[:8]); d = d[len(d) - w * h * 4:]; k = 4; rows = b''
    for y in range(0, h - k, k):
        r = d[y * w * 4:(y + 1) * w * 4]; px = bytearray((w // k) * 3)
        for c in range(3): px[c::3] = r[c::4 * k][:w // k]
        rows += b'\0' + bytes(px)
    def ch(t, b): return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
    png = b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w // k, len(range(0, h - k, k)), 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(rows, 9)) + ch(b'IEND', b'')
    print('PIC', name + '.png', base64.b64encode(png).decode(), flush=True)


def adb(*args, binary=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=180)
    return r.stdout if binary else r.stdout.decode(errors='replace')


def shot(name):
    with open(f'{OUT}/{name}.png', 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p', binary=True))
    pic(name)


def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    xml = adb('exec-out', 'cat', '/sdcard/ui.xml')
    try:
        return [n.attrib for n in ET.fromstring(xml).iter('node')]
    except ET.ParseError:
        return []


def find(pattern, wait=40, must=True, instead=None):
    end = time.time() + wait
    while True:
        seen = nodes()
        for n in seen:
            if instead and re.fullmatch(instead, n.get('text') or n.get('content-desc') or '', re.S):
                return None
            if re.fullmatch(pattern, n.get('text') or n.get('content-desc') or '', re.S):
                return n
        if time.time() > end:
            if not must:
                return None
            shot('failed')
            words = [n.get('text') or n.get('content-desc') for n in seen]
            sys.exit(f'Never saw "{pattern}". On screen: {[w for w in words if w][:40]}')
        time.sleep(1)


def tap(pattern, then, wait=40):
    """Taps, then waits for what should come next. Slow emulators drop touches, so it tries three times."""
    for left in (2, 1, 0):
        button = find(pattern, wait, instead=None if left == 2 else then)
        if not button:
            return
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', button['bounds']))
        adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
        print('tapped', pattern, (x1, y1, x2, y2), flush=True)
        if find(then, 45 if left else wait, must=not left):
            return


print(adb('install', '-r', sys.argv[1]).strip())
adb('shell', 'pm', 'clear', PKG)
adb('logcat', '-c')
adb('shell', 'am', 'start', '-n', f'{PKG}/.MainActivity')

find('Build my plan', 120); time.sleep(4); shot('1-welcome')
tap('Look around first', 'Start mine'); time.sleep(4); shot('2-today')
tap('Start mine', 'Build my plan')
tap('Build my plan', 'What do you want most.*')
tap('Build muscle.*', 'Next'); tap('Next', 'How long have you been.*')
tap('A while.*', 'Next'); tap('Next', 'What can you train with.*')
tap('Next', 'Which days.*'); tap('Next', 'Anything to bring up.*'); tap('Next', 'A few numbers.*')
tap('Build my plan', 'Coming up.*'); shot('3-plan')

# Saved data has to survive a restart
adb('shell', 'am', 'force-stop', PKG)
adb('shell', 'am', 'start', '-n', f'{PKG}/.MainActivity')
find('Start', 90)

# Body check: camera permission, live picture and the on-device detector
tap('Progress', 'Take my first photos'); tap('Take my first photos', 'Open the camera')
tap('Open the camera', '(?i)while using the app')
tap('(?i)while using the app', 'Getting ready|Step into the frame|Step back.*|Come closer|Stand in the middle|Face the phone|Hold still|Arms.*|Level.*', 60)
find('Step into the frame|Step back.*|Come closer|Stand in the middle|Face the phone|Hold still|Arms.*|Level.*', 90)
time.sleep(2); shot('4-body-check')

crashes = [l for l in adb('logcat', '-d').splitlines() if 'FATAL EXCEPTION' in l or ('chromium' in l and 'Uncaught' in l)]
if crashes:
    sys.exit('\n'.join(crashes))
print('The app works on this device')
