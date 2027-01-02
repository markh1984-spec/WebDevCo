// Test only: puts four photos in the library. Exactly one should be sent.
import CoreLocation
import Foundation
import ImageIO
import Photos
import UniformTypeIdentifiers

func picture(camera: Bool) -> Data {
    let c = CGContext(data: nil, width: 4032, height: 3024, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpace(name: CGColorSpace.displayP3)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    for _ in 0..<4000 {
        c.setFillColor(red: .random(in: 0...1), green: .random(in: 0...1), blue: .random(in: 0...1), alpha: 1)
        c.fill(CGRect(x: Int.random(in: 0..<4032), y: Int.random(in: 0..<3024), width: 90, height: 90))
    }
    let out = NSMutableData()
    let w = CGImageDestinationCreateWithData(out, UTType.heic.identifier as CFString, 1, nil)
        ?? CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil)!
    let tiff: [CFString: Any] = camera ? [kCGImagePropertyTIFFMake: "Apple", kCGImagePropertyTIFFModel: "iPhone"] : [:]
    CGImageDestinationAddImage(w, c.makeImage()!, [kCGImagePropertyTIFFDictionary: tiff] as CFDictionary)
    guard CGImageDestinationFinalize(w) else { fatalError("could not make a picture") }
    return out as Data
}

let asked = DispatchSemaphore(value: 0)
PHPhotoLibrary.requestAuthorization(for: .readWrite) { print("access", $0.rawValue); asked.signal() }
if asked.wait(timeout: .now() + 60) == .timedOut { print("no answer about access"); exit(1) }

let event = Date(timeIntervalSinceNow: -2 * 86400)
let venue = CLLocation(latitude: 51.43, longitude: 0.37), faraway = CLLocation(latitude: 50.8, longitude: -1.1)
let photos: [(Date, CLLocation?, Bool)] = [
    (event, venue, true),                              // wanted
    (event.addingTimeInterval(60), nil, false),        // saved from a chat
    (event.addingTimeInterval(120), faraway, true),    // somewhere else
    (event.addingTimeInterval(-86400), venue, true),   // another day
]
for (when, place, camera) in photos {
    try PHPhotoLibrary.shared().performChangesAndWait {
        let r = PHAssetCreationRequest.forAsset()
        r.addResource(with: .photo, data: picture(camera: camera), options: nil)
        r.creationDate = when
        r.location = place
    }
}
print("planted", photos.count, "event", Int(event.timeIntervalSince1970 * 1000))
try String(Int(event.timeIntervalSince1970 * 1000)).write(toFile: CommandLine.arguments[1], atomically: true, encoding: .utf8)
