import AppKit
let frame = NSRect(x: 0, y: 0, width: 1024, height: 1024)
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
let logo = NSImage(contentsOfFile: "brand/Icon.svg")!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let shadow = NSShadow()
shadow.shadowBlurRadius = 23
shadow.shadowOffset = NSSize(width: 0, height: -13)
shadow.shadowColor = NSColor.black.withAlphaComponent(0.3)
shadow.set()
logo.draw(in: frame)
NSGraphicsContext.restoreGraphicsState()
try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "Logo.png"))
