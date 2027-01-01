import UIKit
import UniformTypeIdentifiers

// Collects what was shared (a page's title and link, or some text) and hands it to
// Mumblo as mumblo://share?title=…&text=…&url=…, which opens a new post with it.
final class ShareViewController: UIViewController {
  private var handled = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .clear
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !handled else { return }
    handled = true
    Task { await share() }
  }

  private func share() async {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    var title: String?
    var text: String?
    var link: URL?

    for item in items {
      if text == nil, let t = item.attributedContentText?.string, !t.isEmpty { text = t }
      if title == nil, let t = item.attributedTitle?.string, !t.isEmpty { title = t }
      for provider in item.attachments ?? [] {
        if link == nil, provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
          if let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL, !url.isFileURL {
            link = url
          }
        }
        if text == nil, provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
          if let s = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
            text = s
          }
        }
      }
    }

    // Some apps put the link in the text too; don't repeat it
    if let l = link?.absoluteString, let t = text, t.trimmingCharacters(in: .whitespacesAndNewlines) == l { text = nil }

    var parts = URLComponents()
    parts.scheme = "mumblo"
    parts.host = "share"
    parts.queryItems = [
      title.map { URLQueryItem(name: "title", value: $0) },
      text.map { URLQueryItem(name: "text", value: $0) },
      link.map { URLQueryItem(name: "url", value: $0.absoluteString) },
    ].compactMap { $0 }

    await MainActor.run {
      if let url = parts.url { openHostApp(url) }
      extensionContext?.completeRequest(returningItems: nil)
    }
  }

  // Share extensions can't call UIApplication.shared, so walk the responder chain to
  // the application object and call -openURL:options:completionHandler: on it.
  private func openHostApp(_ url: URL) {
    let selector = NSSelectorFromString("openURL:options:completionHandler:")
    var responder: UIResponder? = self
    while let r = responder {
      if r.responds(to: selector), String(describing: type(of: r)).contains("Application") {
        typealias OpenURL = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, AnyObject?) -> Void
        let fn = unsafeBitCast(r.method(for: selector), to: OpenURL.self)
        fn(r, selector, url as NSURL, NSDictionary(), nil)
        return
      }
      responder = r.next
    }
  }
}
