from pathlib import Path
import json, plistlib, re, shutil, subprocess, sys
from PIL import Image

root = Path(__file__).resolve().parent
platform = sys.argv[1]
icon = Image.open(root.parent / "docs" / "app-icon.png").convert("RGBA")
background = (255, 255, 255)

def render_icon(dest, size, inset=0):
    image = Image.new("RGBA", (size, size), background + (255,))
    width = size - 2 * inset
    artwork = icon.resize((width, width), Image.Resampling.LANCZOS)
    image.alpha_composite(artwork, (inset, inset))
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.convert("RGB").save(dest)

if platform == "android":
    app = root / "android" / "app"
    package = app / "src/main/java/com/sebylo/app"
    for source in (root / "native/android").glob("*.java"):
        shutil.copy2(source, package / source.name)
    res = app / "src/main/res"
    for image in res.glob("mipmap*/ic_launcher*.png"):
        size = Image.open(image).width
        render_icon(image, size, size // 12 if "foreground" in image.name else 0)
    drawable = res / "drawable" / "sebylo_launcher.png"
    render_icon(drawable, 432, 80)
    for adaptive in res.glob("mipmap*/ic_launcher*.xml"):
        text = adaptive.read_text()
        if "<adaptive-icon" in text:
            text = re.sub(r'(<foreground[^>]*android:drawable=)"[^"]+"', r'\1"@drawable/sebylo_launcher"', text)
            adaptive.write_text(text)
    test_package = app / "src/test/java/com/sebylo/app"
    test_package.mkdir(parents=True, exist_ok=True)
    for source in (root / "native/android-tests").glob("*.java"):
        shutil.copy2(source, test_package / source.name)
    gradle = app / "build.gradle"
    text = gradle.read_text()
    text = re.sub(r'versionCode\s*=?\s*\d+', 'versionCode = 30012', text)
    text = re.sub(r'versionName\s*=?\s*"[^"]+"', 'versionName = "3.0.0-review.12"', text)
    gradle.write_text(text)
elif platform == "ios":
    app = root / "ios" / "App" / "App"
    icons = app / "Assets.xcassets" / "AppIcon.appiconset"
    manifest = json.loads((icons / "Contents.json").read_text())
    for item in manifest["images"]:
        if not item.get("filename"):
            continue
        size = int(float(item.get("size", "1024x1024").split("x")[0]) * float(item.get("scale", "1x").rstrip("x")))
        render_icon(icons / item["filename"], size)
    info = app / "Info.plist"
    data = plistlib.loads(info.read_bytes())
    data.update(CFBundleDisplayName="Sebylo", NSPhotoLibraryUsageDescription="Choose original HEIC images to convert privately on your device.", NSPhotoLibraryAddUsageDescription="Save converted images to your photo library when you choose to.")
    info.write_bytes(plistlib.dumps(data))
    shutil.copy2(root / "native/ios/PrivacyInfo.xcprivacy", app / "PrivacyInfo.xcprivacy")
    # Add the manifest to the Xcode application target so it is included in the archive.
    subprocess.run(["ruby", "-e", """
require 'xcodeproj'
project = Xcodeproj::Project.open('App.xcodeproj')
target = project.targets.find { |t| t.name == 'App' }
group = project.main_group.find_subpath('App', true)
ref = group.files.find { |f| f.path == 'PrivacyInfo.xcprivacy' } || group.new_file('PrivacyInfo.xcprivacy')
target.resources_build_phase.add_file_reference(ref, true)
target.build_configurations.each do |config|
  config.build_settings['MARKETING_VERSION'] = '3.0.0'
  config.build_settings['CURRENT_PROJECT_VERSION'] = '30012'
end
project.save
"""], cwd=root / "ios" / "App", check=True)
else:
    raise SystemExit("Choose android or ios")
