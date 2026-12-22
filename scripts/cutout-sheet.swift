// Cut every object out of a prop sheet (several objects on a plain background), one PNG each.
// macOS's Vision subject lifting (macOS 14+) says which pixels belong to which object; its
// edge is loose, so the sheet's background and soft shadows are then eaten away from the
// outside, stopping at the first sharp edge (the drawing's outline).
//
//   swiftc -O scripts/cutout-sheet.swift -o /tmp/cutout-sheet
//   cutout-sheet <sheet image> <out dir> [--holes a,b] [--box x,y,w,h]... [name1 name2 ...]
//
// Objects are numbered left to right, top row first; names are given in that order ("-" skips
// one). --holes lists the objects whose see-through gaps (between legs, under a rail) should
// be emptied too. Prints one line per object: name, x, y, width, height in sheet pixels.

import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write(("cutout-sheet: " + msg + "\n").data(using: .utf8)!)
  exit(1)
}

var rest = Array(CommandLine.arguments.dropFirst())
var holes = Set<String>()
if let i = rest.firstIndex(of: "--holes"), i + 1 < rest.count {
  holes = Set(rest[i + 1].split(separator: ",").map(String.init))
  rest.removeSubrange(i...(i + 1))
}
// --step n : how sharp an edge stops the eating-away (default 5; raise it when shadows are left behind).
var step = 5
if let i = rest.firstIndex(of: "--step"), i + 1 < rest.count { step = Int(rest[i + 1]) ?? 5; rest.removeSubrange(i...(i + 1)) }
// --box x,y,w,h : an object Vision did not find, given by hand (may be repeated).
var boxes: [(Int, Int, Int, Int)] = []
while let i = rest.firstIndex(of: "--box"), i + 1 < rest.count {
  let v = rest[i + 1].split(separator: ",").compactMap { Int($0) }
  if v.count == 4 { boxes.append((v[0], v[1], v[2], v[3])) }
  rest.removeSubrange(i...(i + 1))
}
guard rest.count >= 2 else { fail("usage: cutout-sheet <sheet> <out dir> [--holes a,b] [names...]") }
let input = URL(fileURLWithPath: rest[0])
let outDir = URL(fileURLWithPath: rest[1], isDirectory: true)
let names = Array(rest.dropFirst(2))
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

guard let source = CIImage(contentsOf: input, options: [.applyOrientationProperty: true]) else { fail("can't read \(input.path)") }
let W = Int(source.extent.width), H = Int(source.extent.height)
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CIContext()
var px = [UInt8](repeating: 0, count: W * H * 4)
ctx.render(source, toBitmap: &px, rowBytes: W * 4, bounds: source.extent, format: .RGBA8, colorSpace: srgb)

// The sheet's background: the median of its border.
var br: [Int] = [], bg: [Int] = [], bb: [Int] = []
for x in stride(from: 0, to: W, by: 7) { for y in [2, H - 3] { let i = (y * W + x) * 4; br.append(Int(px[i])); bg.append(Int(px[i + 1])); bb.append(Int(px[i + 2])) } }
br.sort(); bg.sort(); bb.sort()
let B = (br[br.count / 2], bg[bg.count / 2], bb[bb.count / 2])
let lumB = (B.0 * 299 + B.1 * 587 + B.2 * 114) / 1000

@inline(__always) func lum(_ i: Int) -> Int { (Int(px[i]) * 299 + Int(px[i + 1]) * 587 + Int(px[i + 2]) * 114) / 1000 }
/** Background, or a soft grey shadow on it. */
@inline(__always) func soft(_ i: Int) -> Bool {
  let r = Int(px[i]), g = Int(px[i + 1]), b = Int(px[i + 2])
  let l = (r * 299 + g * 587 + b * 114) / 1000
  return max(r, g, b) - min(r, g, b) <= 22 && l <= lumB + 4 && l >= lumB - 100
}
@inline(__always) func plain(_ i: Int) -> Bool {
  abs(Int(px[i]) - B.0) <= 7 && abs(Int(px[i + 1]) - B.1) <= 7 && abs(Int(px[i + 2]) - B.2) <= 7
}

let handler = VNImageRequestHandler(ciImage: source)
let request = VNGenerateForegroundInstanceMaskRequest()
do { try handler.perform([request]) } catch { fail("Vision failed: \(error)") }
guard let result = request.results?.first, !result.allInstances.isEmpty else { fail("no objects found") }

struct Piece { var alpha: [UInt8]; let x0: Int, y0: Int, w: Int, h: Int }
var pieces: [Piece] = []
for inst in result.allInstances {
  guard let buf = try? result.generateMaskedImage(ofInstances: IndexSet(integer: inst), from: handler, croppedToInstancesExtent: false) else { continue }
  CVPixelBufferLockBaseAddress(buf, .readOnly)
  let bw = CVPixelBufferGetWidth(buf), bh = CVPixelBufferGetHeight(buf), rowBytes = CVPixelBufferGetBytesPerRow(buf)
  guard bw == W, bh == H else { fail("mask size differs from the sheet") }
  let base = CVPixelBufferGetBaseAddress(buf)!.assumingMemoryBound(to: UInt8.self)
  var minX = W, minY = H, maxX = -1, maxY = -1
  for y in 0..<H {
    let row = base + y * rowBytes
    for x in 0..<W where row[x * 4 + 3] > 24 {
      if x < minX { minX = x }; if x > maxX { maxX = x }; if y < minY { minY = y }; if y > maxY { maxY = y }
    }
  }
  if maxX < 0 || (maxX - minX) * (maxY - minY) < 4000 { CVPixelBufferUnlockBaseAddress(buf, .readOnly); continue }
  let x0 = max(0, minX - 2), y0 = max(0, minY - 2), x1 = min(W - 1, maxX + 2), y1 = min(H - 1, maxY + 2)
  let w = x1 - x0 + 1, h = y1 - y0 + 1
  var a = [UInt8](repeating: 0, count: w * h)
  for y in 0..<h { let row = base + (y + y0) * rowBytes; for x in 0..<w { a[y * w + x] = row[(x + x0) * 4 + 3] > 24 ? 255 : 0 } }
  CVPixelBufferUnlockBaseAddress(buf, .readOnly)
  pieces.append(Piece(alpha: a, x0: x0, y0: y0, w: w, h: h))
}

for (bx, by, bw2, bh2) in boxes {
  let x0 = max(0, bx), y0 = max(0, by), w = min(W - x0, bw2), h = min(H - y0, bh2)
  var a = [UInt8](repeating: 255, count: w * h)
  // Open the box's edge wherever it lies on background, so the eating-away has somewhere to start.
  for x in 0..<w { for y in [0, h - 1] where soft(((y + y0) * W + x + x0) * 4) { a[y * w + x] = 0 } }
  for y in 0..<h { for x in [0, w - 1] where soft(((y + y0) * W + x + x0) * 4) { a[y * w + x] = 0 } }
  pieces.append(Piece(alpha: a, x0: x0, y0: y0, w: w, h: h))
}

let rowH = Double(H) * 0.3
pieces.sort { a, b in
  let ay = Double(a.y0) + Double(a.h) / 2, by = Double(b.y0) + Double(b.h) / 2
  if abs(ay - by) > rowH { return ay < by }
  return a.x0 < b.x0
}

for (n, piece) in pieces.enumerated() {
  let name = n < names.count ? names[n] : "object-\(n)"
  if name == "-" { continue }
  var p = piece
  let w = p.w, h = p.h
  @inline(__always) func src(_ x: Int, _ y: Int) -> Int { ((y + p.y0) * W + x + p.x0) * 4 }
  // Eat inwards from everything Vision left out, through background and shadow, never across a sharp step.
  var stack: [Int32] = []
  stack.reserveCapacity(w * h / 4)
  for y in 0..<h { for x in 0..<w where p.alpha[y * w + x] == 0 { stack.append(Int32(y * w + x)) } }
  if holes.contains(name) {
    // A gap is a large patch of untouched background inside the object; small patches are paint.
    var seen = [Bool](repeating: false, count: w * h)
    for y in 0..<h { for x in 0..<w where !seen[y * w + x] && p.alpha[y * w + x] != 0 && plain(src(x, y)) {
      var region: [Int32] = [Int32(y * w + x)]
      seen[y * w + x] = true
      var k = 0
      while k < region.count {
        let cx = Int(region[k]) % w, cy = Int(region[k]) / w
        k += 1
        for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
          let nx = cx + dx, ny = cy + dy
          if nx < 0 || ny < 0 || nx >= w || ny >= h { continue }
          let j = ny * w + nx
          if seen[j] || p.alpha[j] == 0 || !plain(src(nx, ny)) { continue }
          seen[j] = true
          region.append(Int32(j))
        }
      }
      if region.count >= 2500 { for j in region { p.alpha[Int(j)] = 0; stack.append(j) } }
    } }
  }
  while let top = stack.popLast() {
    let x = Int(top) % w, y = Int(top) / w
    let l = lum(src(x, y))
    for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
      let nx = x + dx, ny = y + dy
      if nx < 0 || ny < 0 || nx >= w || ny >= h { continue }
      let j = ny * w + nx
      if p.alpha[j] == 0 { continue }
      let s = src(nx, ny)
      if soft(s) && abs(lum(s) - l) <= step {
        p.alpha[j] = 0
        stack.append(Int32(j))
      }
    }
  }
  // One pixel in, then a soft edge: what is left of the fringe is a blend of line and background.
  var er = p.alpha
  for y in 0..<h { for x in 0..<w where p.alpha[y * w + x] != 0 {
    var keep = true
    for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)] {
      let nx = x + dx, ny = y + dy
      if nx < 0 || ny < 0 || nx >= w || ny >= h || p.alpha[ny * w + nx] == 0 { keep = false; break }
    }
    if !keep { er[y * w + x] = 0 }
  } }
  var out = [UInt8](repeating: 0, count: w * h * 4)
  var minX = w, minY = h, maxX = -1, maxY = -1
  for y in 0..<h { for x in 0..<w {
    var sum = 0, cnt = 0
    for dy in -1...1 { for dx in -1...1 {
      let nx = x + dx, ny = y + dy
      if nx < 0 || ny < 0 || nx >= w || ny >= h { cnt += 1; continue }
      sum += Int(er[ny * w + nx]); cnt += 1
    } }
    let a = er[y * w + x] == 0 ? min(sum / cnt, 90) : max(sum / cnt, 170)
    if a < 8 { continue }
    let s = src(x, y), o = (y * w + x) * 4
    out[o] = px[s]; out[o + 1] = px[s + 1]; out[o + 2] = px[s + 2]; out[o + 3] = UInt8(a)
    if x < minX { minX = x }; if x > maxX { maxX = x }; if y < minY { minY = y }; if y > maxY { maxY = y }
  } }
  if maxX < 0 { continue }
  let cw = maxX - minX + 1, ch = maxY - minY + 1
  var crop = [UInt8](repeating: 0, count: cw * ch * 4)
  for y in 0..<ch { for x in 0..<(cw * 4) { crop[y * cw * 4 + x] = out[((y + minY) * w + minX) * 4 + x] } }
  let provider = CGDataProvider(data: Data(crop) as CFData)!
  let img = CGImage(width: cw, height: ch, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: cw * 4, space: srgb, bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue), provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
  let url = outDir.appendingPathComponent(name + ".png")
  guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else { fail("can't write \(url.path)") }
  CGImageDestinationAddImage(dest, img, nil)
  CGImageDestinationFinalize(dest)
  print("\(name) \(p.x0 + minX) \(p.y0 + minY) \(cw) \(ch)")
}
