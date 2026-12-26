# Gives the app its own name and identity.
import json, os, plistlib, sys
app = sys.argv[1]; p = app + '/Contents/Info.plist'
v = json.load(open(app + '/Contents/Resources/app/package.json'))['version']
d = plistlib.load(open(p, 'rb'))
d.update(CFBundleName='Stem Decks', CFBundleDisplayName='Stem Decks', CFBundleIdentifier='local.stemdecks.app',
         CFBundleShortVersionString=v, CFBundleVersion=v, LSApplicationCategoryType='public.app-category.music')
d.pop('ElectronAsarIntegrity', None)
for k in ('NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSBluetoothAlwaysUsageDescription', 'NSBluetoothPeripheralUsageDescription'):
    d.pop(k, None)
plistlib.dump(d, open(p, 'wb'))
print('Runs on macOS', d.get('LSMinimumSystemVersion'), 'or later')
