// Crop a head-and-shoulders portrait out of a full-body cutout (a transparent
// PNG from cutout.swift). The head is found from the alpha channel: the top of
// the figure, and the middle of the opaque pixels just below it.
//
//   swift scripts/portrait.swift <cutout.png> <output.png> [size=512] [span=0.3]
//
// `span` is the side of the square crop as a fraction of the figure's height.
// Usually run through scripts/prepare-art.sh.

import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write(("portrait: " + msg + "\n").data(using: .utf8)!)
  exit(1)
}

let args = CommandLine.arguments
guard args.count >= 3 else { fail("usage: portrait.swift <cutout.png> <output.png> [size] [span]") }
let size = args.count > 3 ? (Int(args[3]) ?? 512) : 512
let span = args.count > 4 ? (Double(args[4]) ?? 0.3) : 0.3

guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: args[1]) as CFURL, nil),
  let image = CGImageSourceCreateImageAtIndex(src, 0, nil)
else { fail("can't read \(args[1])") }

// Draw into a known RGBA8 buffer so the alpha can be read directly.
let w = image.width
let h = image.height
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
var px = [UInt8](repeating: 0, count: w * h * 4)
guard let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: srgb,
  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
else { fail("no bitmap context") }
ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
// Row 0 of the buffer is the top of the image.
func alpha(_ x: Int, _ y: Int) -> Int { Int(px[(y * w + x) * 4 + 3]) }

var top = 0
search: for y in 0..<h { for x in 0..<w where alpha(x, y) > 128 { top = y; break search } }
var bottom = h - 1
searchUp: for y in stride(from: h - 1, through: 0, by: -1) { for x in 0..<w where alpha(x, y) > 128 { bottom = y; break searchUp } }
let figure = Double(bottom - top)

// Head centre: alpha-weighted mean x over a band starting a little below the top
// (skips spiky hair and hats that lean to one side).
let bandTop = top + Int(figure * 0.03)
let bandBottom = top + Int(figure * 0.11)
var sum = 0.0
var weight = 0.0
for y in bandTop..<bandBottom { for x in 0..<w { let a = Double(alpha(x, y)); sum += a * Double(x); weight += a } }
let cx = weight > 0 ? sum / weight : Double(w) / 2

let side = figure * span
let crop = CGRect(x: cx - side / 2, y: Double(top) - side * 0.06, width: side, height: side)

// Draw the crop onto a transparent square, so crops that reach past the image edge are padded.
guard let out = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: srgb,
  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
else { fail("no output context") }
out.interpolationQuality = .high
let s = Double(size) / side
// CG's origin is bottom-left: flip the crop's y.
let flippedY = Double(h) - crop.maxY
out.draw(image, in: CGRect(x: -crop.minX * s, y: -flippedY * s, width: Double(w) * s, height: Double(h) * s))
guard let result = out.makeImage(),
  let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: args[2]) as CFURL, UTType.png.identifier as CFString, 1, nil)
else { fail("can't write \(args[2])") }
CGImageDestinationAddImage(dest, result, nil)
guard CGImageDestinationFinalize(dest) else { fail("can't write \(args[2])") }
print("\(URL(fileURLWithPath: args[1]).lastPathComponent) -> \(args[2]) (head at x=\(Int(cx)), \(size)x\(size))")
