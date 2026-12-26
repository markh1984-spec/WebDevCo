# Gives the app its own name and identity.
import glob, json, os, plistlib, sys
app = sys.argv[1]; p = app + '/Contents/Info.plist'
v = json.load(open(app + '/Contents/Resources/app/package.json'))['version']
d = plistlib.load(open(p, 'rb'))
d.update(CFBundleName='Stem Decks', CFBundleDisplayName='Stem Decks', CFBundleIdentifier='local.stemdecks.app',
         CFBundleShortVersionString=v, CFBundleVersion=v, LSApplicationCategoryType='public.app-category.music')
d.pop('ElectronAsarIntegrity', None)
for k in ('NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSBluetoothAlwaysUsageDescription', 'NSBluetoothPeripheralUsageDescription'):
    d.pop(k, None)
plistlib.dump(d, open(p, 'wb'))
# Electron's helpers don't name their main program, and unnamed ones are left out of the app's signature.
for h in glob.glob(app + '/Contents/Frameworks/*.app'):
    q = h + '/Contents/Info.plist'; e = plistlib.load(open(q, 'rb'))
    e['CFBundleExecutable'] = os.path.basename(h)[:-4]
    assert os.path.exists(h + '/Contents/MacOS/' + e['CFBundleExecutable'])
    plistlib.dump(e, open(q, 'wb'))
print('Runs on macOS', d.get('LSMinimumSystemVersion'), 'or later')
