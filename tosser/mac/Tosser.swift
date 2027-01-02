// Tosser on the MacBook. macOS runs it every hour. It asks Tosser when the
// listed events were, finds photos taken at them, and sends only those.
// It only ever reads the photo library.
import CoreLocation
import Foundation
import ImageIO
import Photos
import UniformTypeIdentifiers

let lookBackDays = 30
let home = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Tosser")

func log(_ line: String) {
    let text = "\(ISO8601DateFormatter().string(from: Date())) \(line)\n"
    print(text, terminator: "")
    fflush(stdout)
    let file = home.appendingPathComponent("tosser.log")
    if let size = try? FileManager.default.attributesOfItem(atPath: file.path)[.size] as? Int, size > 1_000_000 {
        try? FileManager.default.removeItem(at: file)
    }
    if !FileManager.default.fileExists(atPath: file.path) { FileManager.default.createFile(atPath: file.path, contents: nil) }
    if let handle = try? FileHandle(forWritingTo: file) {
        handle.seekToEndOfFile()
        handle.write(text.data(using: .utf8)!)
        try? handle.close()
    }
}

func stop(_ why: String) -> Never {
    log("Stopped: \(why)")
    exit(1)
}

struct Config: Codable { let url: String; let key: String }
struct Window: Codable { let from: Double; let to: Double; let lat: Double?; let lon: Double? }
struct Windows: Codable { let windows: [Window] }
struct Answer: Codable { let result: String }

guard let configData = try? Data(contentsOf: home.appendingPathComponent("config.json")),
      let config = try? JSONDecoder().decode(Config.self, from: configData),
      let base = URL(string: config.url) else { stop("config.json is missing. Run the installer again.") }

func ask(_ path: String, body: Data? = nil, headers: [String: String] = [:]) -> (Int, Data) {
    var request = URLRequest(url: URL(string: path, relativeTo: base)!, timeoutInterval: 180)
    request.setValue(config.key, forHTTPHeaderField: "x-photo-key")
    for (name, value) in headers { request.setValue(value, forHTTPHeaderField: name) }
    if let body = body { request.httpMethod = "POST"; request.httpBody = body }
    let done = DispatchSemaphore(value: 0)
    var answer = (0, Data())
    URLSession.shared.dataTask(with: request) { data, response, _ in
        answer = ((response as? HTTPURLResponse)?.statusCode ?? 0, data ?? Data())
        done.signal()
    }.resume()
    done.wait()
    return answer
}

// Photos already dealt with, so they are not looked at every hour.
let doneFile = home.appendingPathComponent("done.json")
var finished = (try? JSONDecoder().decode([String: Double].self, from: Data(contentsOf: doneFile))) ?? [:]
func remember(_ id: String) {
    finished[id] = Date().timeIntervalSince1970
    try? JSONEncoder().encode(finished).write(to: doneFile, options: .atomic)
}

enum Fetched { case photo(Data), notCamera, unavailable }

/// A JPEG small enough to send, or the reason there isn't one.
func jpeg(for asset: PHAsset) -> Fetched {
    let options = PHImageRequestOptions()
    options.isNetworkAccessAllowed = true // the original may only be in iCloud
    options.deliveryMode = .highQualityFormat
    options.version = .current
    options.isSynchronous = true
    var found: Data?
    PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) { data, _, _, _ in found = data }
    guard let data = found, let source = CGImageSourceCreateWithData(data as CFData, nil) else { return .unavailable }
    // Only real photos: pictures saved from WhatsApp or the web don't name a camera.
    let details = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    let camera = (details?[kCGImagePropertyTIFFDictionary] as? [CFString: Any])?[kCGImagePropertyTIFFMake] as? String
    guard let make = camera, !make.isEmpty else { return .notCamera }
    for (side, quality) in [(3000, 0.88), (2400, 0.8), (1800, 0.7)] {
        let shape: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: side,
        ]
        let out = NSMutableData()
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, shape as CFDictionary),
              let writer = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { return .unavailable }
        CGImageDestinationAddImage(writer, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        if CGImageDestinationFinalize(writer), out.length < 4_000_000 { return .photo(out as Data) }
    }
    return .unavailable
}

// ---- One run ----

var access = PHPhotoLibrary.authorizationStatus(for: .readWrite)
if access == .notDetermined {
    log("Waiting for permission to see your photos")
    let answered = DispatchSemaphore(value: 0)
    PHPhotoLibrary.requestAuthorization(for: .readWrite) { access = $0; answered.signal() }
    answered.wait()
}
guard access == .authorized else {
    stop("Tosser needs Full Access in System Settings > Privacy & Security > Photos")
}

let (status, body) = ask("/api/auto?days=\(lookBackDays)")
if status == 401 { stop("the key was not accepted") }
if status == 0 { stop("no internet, will try again within the hour") }
guard status == 200, let windows = try? JSONDecoder().decode(Windows.self, from: body).windows else {
    stop("could not read the diary (\(status)), will try again within the hour")
}

let search = PHFetchOptions()
search.predicate = NSPredicate(format: "creationDate > %@", Date(timeIntervalSinceNow: -Double(lookBackDays) * 86400) as NSDate)
search.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: true)]
let assets = PHAsset.fetchAssets(with: .image, options: search)

var wanted: [PHAsset] = []
assets.enumerateObjects { asset, _, _ in
    guard let taken = asset.creationDate, !asset.mediaSubtypes.contains(.photoScreenshot),
          finished[asset.localIdentifier] == nil else { return }
    let ms = taken.timeIntervalSince1970 * 1000
    let fits = windows.contains { w in
        guard ms >= w.from && ms <= w.to else { return false }
        guard let here = asset.location, let lat = w.lat, let lon = w.lon else { return true }
        return here.distance(from: CLLocation(latitude: lat, longitude: lon)) <= 5000
    }
    if fits { wanted.append(asset) }
}

var kept = 0, later = 0
for asset in wanted {
    autoreleasepool {
        switch jpeg(for: asset) {
        case .notCamera: remember(asset.localIdentifier)
        case .unavailable: later += 1
        case .photo(let photo):
            var headers = [
                "content-type": "image/jpeg", "x-ref": asset.localIdentifier,
                "x-taken-ms": String(Int(asset.creationDate!.timeIntervalSince1970 * 1000)),
            ]
            if let c = asset.location?.coordinate { headers["x-gps"] = "\(c.latitude),\(c.longitude)" }
            let (code, data) = ask("/api/auto", body: photo, headers: headers)
            let result = code == 200 ? (try? JSONDecoder().decode(Answer.self, from: data))?.result : nil
            if result == "kept" || result == "already" { remember(asset.localIdentifier); kept += 1 }
            else if result == nil { later += 1 }
        }
    }
}

var newest = "none"
if let last = assets.lastObject?.creationDate {
    newest = DateFormatter.localizedString(from: last, dateStyle: .medium, timeStyle: .short)
}
log("Done. \(assets.count) photos in the last \(lookBackDays) days (newest: \(newest)), \(kept) sent, \(later) to try again")
// Only a run where nothing failed counts as "I'm fine".
if later == 0 {
    _ = ask("/api/status", body: #"{"from":"mac"}"#.data(using: .utf8), headers: ["content-type": "application/json"])
}
exit(later == 0 ? 0 : 2)
