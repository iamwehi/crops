// Trim an already cut-out image (transparent background) to its subject, pad it and scale it.
//
//   swift scripts/trim.swift <input.png> <output.png> [height=1024] [padding=0.03]
//
// The result is the subject's bounding box plus `padding` (a fraction of its height) on every
// side, scaled so it is `height` px tall. Used after rembg by scripts/cutout-characters.sh.

import CoreImage
import Foundation

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write(("trim: " + msg + "\n").data(using: .utf8)!)
  exit(1)
}

let args = CommandLine.arguments
guard args.count >= 3 else { fail("usage: trim.swift <input.png> <output.png> [height] [padding]") }
let input = URL(fileURLWithPath: args[1])
let output = URL(fileURLWithPath: args[2])
let targetHeight = args.count > 3 ? (Double(args[3]) ?? 1024) : 1024
let padding = args.count > 4 ? (Double(args[4]) ?? 0.03) : 0.03

guard let source = CIImage(contentsOf: input) else { fail("can't read \(input.path)") }
let W = Int(source.extent.width), H = Int(source.extent.height)
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CIContext()
var px = [UInt8](repeating: 0, count: W * H * 4)
ctx.render(source, toBitmap: &px, rowBytes: W * 4, bounds: source.extent, format: .RGBA8, colorSpace: srgb)

// Faint leftovers (a floor shadow, a smudge) do not count as subject.
var minX = W, minY = H, maxX = -1, maxY = -1
for y in 0..<H { for x in 0..<W where px[(y * W + x) * 4 + 3] > 96 {
  if x < minX { minX = x }; if x > maxX { maxX = x }; if y < minY { minY = y }; if y > maxY { maxY = y }
} }
guard maxX >= 0 else { fail("nothing opaque in \(input.lastPathComponent)") }

// CIImage's origin is at the bottom left; the bitmap's is at the top left.
let fig = CGRect(x: minX, y: H - 1 - maxY, width: maxX - minX + 1, height: maxY - minY + 1)
let pad = (fig.height * padding).rounded()
var image = source.cropped(to: fig).transformed(by: CGAffineTransform(translationX: -fig.minX + pad, y: -fig.minY + pad))
let canvas = CGRect(x: 0, y: 0, width: fig.width + 2 * pad, height: fig.height + 2 * pad)
image = image.composited(over: CIImage(color: .clear).cropped(to: canvas)).cropped(to: canvas)
let scale = targetHeight / canvas.height
image = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1])
image = image.cropped(to: CGRect(x: 0, y: 0, width: (canvas.width * scale).rounded(), height: targetHeight.rounded()))
do {
  try ctx.writePNGRepresentation(of: image, to: output, format: .RGBA8, colorSpace: srgb)
} catch { fail("can't write \(output.path): \(error)") }
print("\(input.lastPathComponent) -> \(output.path) (\(Int(image.extent.width))x\(Int(image.extent.height)))")
