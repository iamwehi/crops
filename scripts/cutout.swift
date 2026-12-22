// Cut the subject out of an image (transparent background) and trim to it,
// using macOS's built-in Vision subject lifting. No downloads or models needed;
// requires macOS 14+.
//
//   swift scripts/cutout.swift <input image> <output.png> [height=1024] [padding=0.03]
//
// The result is trimmed to the figure's bounding box plus `padding` (a fraction
// of the figure's height) on every side, then scaled so it is `height` px tall.
// No longer used for the characters (scripts/cutout-characters.sh uses rembg's anime model
// and scripts/trim.swift); kept for one-off cutouts of things that are not drawn figures.

import CoreImage
import Foundation
import Vision

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write(("cutout: " + msg + "\n").data(using: .utf8)!)
  exit(1)
}

let args = CommandLine.arguments
guard args.count >= 3 else { fail("usage: cutout.swift <input> <output.png> [height] [padding]") }
let input = URL(fileURLWithPath: args[1])
let output = URL(fileURLWithPath: args[2])
let targetHeight = args.count > 3 ? (Double(args[3]) ?? 1024) : 1024
let padding = args.count > 4 ? (Double(args[4]) ?? 0.03) : 0.03

guard let source = CIImage(contentsOf: input, options: [.applyOrientationProperty: true]) else {
  fail("can't read \(input.path)")
}

let handler = VNImageRequestHandler(ciImage: source)
let request = VNGenerateForegroundInstanceMaskRequest()
do { try handler.perform([request]) } catch { fail("Vision failed: \(error)") }
guard let result = request.results?.first, !result.allInstances.isEmpty else {
  fail("no subject found in \(input.lastPathComponent)")
}

let masked: CVPixelBuffer
do {
  masked = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
} catch { fail("masking failed: \(error)") }

// Pad the trimmed figure with transparency, then scale to the target height.
var image = CIImage(cvPixelBuffer: masked)
let fig = image.extent
let pad = (fig.height * padding).rounded()
image = image.transformed(by: CGAffineTransform(translationX: -fig.minX + pad, y: -fig.minY + pad))
let canvas = CGRect(x: 0, y: 0, width: fig.width + 2 * pad, height: fig.height + 2 * pad)
image = image.composited(over: CIImage(color: .clear).cropped(to: canvas)).cropped(to: canvas)
let scale = targetHeight / canvas.height
image = image.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: scale, kCIInputAspectRatioKey: 1])
image = image.cropped(to: CGRect(x: 0, y: 0, width: (canvas.width * scale).rounded(), height: targetHeight.rounded()))

let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
do {
  try CIContext().writePNGRepresentation(of: image, to: output, format: .RGBA8, colorSpace: srgb)
} catch { fail("can't write \(output.path): \(error)") }
print("\(input.lastPathComponent) -> \(output.path) (\(Int(image.extent.width))x\(Int(image.extent.height)))")
