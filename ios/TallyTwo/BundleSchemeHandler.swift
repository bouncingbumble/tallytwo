import UniformTypeIdentifiers
import WebKit

/// Serves the bundled dist/ on tally://app/ (docs/SHELL.md §7); WKWebView will not fetch() file:// URLs.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
  private let root = Bundle.main.resourceURL!.appendingPathComponent("dist").standardizedFileURL

  /// Module scripts must arrive as JavaScript; UTType has no answer for some of these.
  private let mimeTypes = [
    "html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json",
    "webmanifest": "application/manifest+json", "png": "image/png", "m4a": "audio/mp4",
    "woff": "font/woff", "woff2": "font/woff2",
  ]

  func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
    guard let url = task.request.url else { return }
    var path = url.path.isEmpty ? "/" : url.path
    if path.hasSuffix("/") { path += "index.html" }
    let file = root.appendingPathComponent(path).standardizedFileURL
    guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
      task.didFailWithError(URLError(.fileDoesNotExist))
      return
    }
    let ext = file.pathExtension.lowercased()
    let mime = mimeTypes[ext] ?? UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
    let response = HTTPURLResponse(
      url: url, statusCode: 200, httpVersion: "HTTP/1.1",
      headerFields: ["Content-Type": mime, "Content-Length": String(data.count)])!
    task.didReceive(response)
    task.didReceive(data)
    task.didFinish()
  }

  func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
