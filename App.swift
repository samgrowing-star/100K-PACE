import Cocoa
import CoreBluetooth
import WebKit

let ft = CBUUID(string: "1826")
let cps = CBUUID(string: "1818")
let csc = CBUUID(string: "1816")
let cadence = CBUUID(string: "2A5B")
let machineStatus = CBUUID(string: "2ADA")
let indoor = CBUUID(string: "2AD2")
let features = CBUUID(string: "2ACC")
let resistanceRange = CBUUID(string: "2AD6")
let powerRange = CBUUID(string: "2AD8")
let cp = CBUUID(string: "2AD9")
let watts = CBUUID(string: "2A63")
class Pace: NSObject, NSApplicationDelegate, WKScriptMessageHandler, CBCentralManagerDelegate,
  CBPeripheralDelegate, NSWindowDelegate, WKNavigationDelegate
{
  var window: NSWindow!, page: WKWebView!, radio: CBCentralManager?
  var found = [String: CBPeripheral](), names = [String: String](), connected: CBPeripheral?,
    control: CBCharacteristic?
  var expanded = false
  var advertised = [String: Set<String>]()
  var activeStreams = Set<String>()
  var discovering = Set<CBUUID>()
  var subscribing = Set<CBUUID>()
  var properties = [String: [UInt8]]()
  var lastTrainer: CBPeripheral?
  var accessories = [String: Accessory]()
  var scan = false, controlling = false, readySent = false, inRide = false
  var connectTimer: Timer?, watchdog: Timer?, activity: NSObjectProtocol?
  let store = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("PaceIndoor")
  func applicationDidFinishLaunching(_ notification: Notification) {
    let menu = NSMenu()
    let group = NSMenuItem()
    let sub = NSMenu()
    menu.addItem(group)
    group.submenu = sub
    sub.addItem(
      withTitle: "退出 100K PACE", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    NSApp.mainMenu = menu
    let edit = NSMenuItem()
    let items = NSMenu(title: "编辑")
    menu.addItem(edit)
    edit.submenu = items
    for (name, action, key) in [
      ("全选", "selectAll:", "a"), ("复制", "copy:", "c"), ("粘贴", "paste:", "v"), ("剪切", "cut:", "x"),
    ] {
      items.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
    }
    let config = WKWebViewConfiguration()
    config.userContentController.add(self, name: "pace")
    try? FileManager.default.createDirectory(at: store, withIntermediateDirectories: true)
    let draft =
      (try? Data(contentsOf: store.appendingPathComponent("draft.json")))?.base64EncodedString()
      ?? ""
    let file = store.appendingPathComponent("rides.json")
    let json = (try? Data(contentsOf: file))?.base64EncodedString() ?? ""
    config.userContentController.addUserScript(
      WKUserScript(
        source: "window.draft='" + draft + "';window.saved='" + json + "'",
        injectionTime: .atDocumentStart,
        forMainFrameOnly: true))
    let screen = NSScreen.main!.visibleFrame
    let rect = NSRect(
      x: 0, y: 0, width: min(1440, screen.width - 42), height: min(930, screen.height - 70))
    window = NSWindow(
      contentRect: rect,
      styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
      backing: .buffered, defer: false)
    window.title = "100K PACE · 室内骑行"
    window.titlebarAppearsTransparent = true
    window.titleVisibility = .hidden
    window.appearance = NSAppearance(named: .darkAqua)
    window.minSize = NSSize(width: 900, height: 620)
    window.center()
    window.delegate = self
    window.backgroundColor = NSColor(calibratedRed: 0.05, green: 0.07, blue: 0.10, alpha: 1)
    page = WKWebView(frame: rect, configuration: config)
    page.navigationDelegate = self
    window.contentView = page
    let url = Bundle.main.url(forResource: "index", withExtension: "html")!
    page.loadFileURL(url, allowingReadAccessTo: url)
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }
  func windowShouldClose(_ sender: NSWindow) -> Bool {
    if inRide {
      page.evaluateJavaScript("window.requestEnd()")
      return false
    }
    return true
  }
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    if inRide {
      page.evaluateJavaScript("window.requestEnd()")
      return .terminateCancel
    }
    return .terminateNow
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  func applicationWillTerminate(_ notification: Notification) {
    releaseControl()
    if let p = connected { radio?.cancelPeripheralConnection(p) }
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    inRide = false
    releaseControl()
  }
  func post(_ event: String, _ payload: [String: Any] = [:]) {
    page.callAsyncJavaScript(
      "window.ble(event,payload)", arguments: ["event": event, "payload": payload], in: nil,
      in: .page, completionHandler: nil)
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    guard message.frameInfo.isMainFrame, let a = message.body as? [String: Any],
      let op = a["op"] as? String
    else { return }
    switch op {
    case "session": inRide = a["active"] as? Bool == true
    case "full": window.toggleFullScreen(nil)
    case "wake":
      if let token = activity {
        ProcessInfo.processInfo.endActivity(token)
        activity = nil
      }
      if a["on"] as? Bool == true {
        activity = ProcessInfo.processInfo.beginActivity(
          options: [.idleDisplaySleepDisabled, .userInitiated], reason: "室内骑行训练")
      }
    case "checkpoint":
      if let text = a["json"] as? String {
        do {
          try text.write(
            to: store.appendingPathComponent("draft.json"), atomically: true, encoding: .utf8)
        } catch { post("error", ["msg": "训练进度保存失败"]) }
      }
    case "save":
      guard let data = a["json"] as? String else { return }
      do {
        try data.write(
          to: store.appendingPathComponent("rides.json"), atomically: true, encoding: .utf8)
        if a["completed"] as? Bool == true {
          try? FileManager.default.removeItem(at: store.appendingPathComponent("draft.json"))
        }
      } catch { post("error", ["msg": "记录写入失败，请检查本机存储空间"]) }
    case "export":
      guard let data = a["csv"] as? String else { return }
      let ext = a["format"] as? String ?? "csv"
      guard ["csv", "fit", "tcx"].contains(ext) else { return }
      guard let bytes = ext == "fit" ? Data(base64Encoded: data) : data.data(using: .utf8) else {
        return
      }
      let panel = NSSavePanel()
      panel.nameFieldStringValue = "100K-PACE-ride." + ext
      panel.beginSheetModal(for: window) { r in
        if r == .OK, let url = panel.url {
          do { try bytes.write(to: url, options: .atomic) } catch {
            self.post("error", ["msg": "文件保存失败"])
          }
        }
      }
    case "aux":
      guard let kind = a["kind"] as? String, ["hr", "lr", "core"].contains(kind) else { return }
      if accessories[kind] == nil {
        accessories[kind] = Accessory(kind) { [weak self] event, payload in
          self?.post(event, payload)
        }
      }
      let sensor = accessories[kind]
      switch a["action"] as? String {
      case "scan": sensor?.scan()
      case "stop": sensor?.stop()
      case "connect": sensor?.connect(a["id"] as? String ?? "")
      case "disconnect": sensor?.drop("已断开传感器")
      default: break
      }
    case "scan":
      guard connected == nil else { return }
      expanded = a["expanded"] as? Bool == true
      scan = true
      if radio == nil { radio = CBCentralManager(delegate: self, queue: nil) } else { beginScan() }
    case "stopScan": stopScan()
    case "connect", "reconnect":
      guard let p = op == "reconnect" ? lastTrainer : found[a["id"] as? String ?? ""],
        connected == nil, radio?.state == .poweredOn
      else {
        post("lost", ["msg": "未能连接骑行台"])
        return
      }
      properties.removeAll()
      readySent = false
      activeStreams.removeAll()
      discovering.removeAll()
      subscribing.removeAll()
      control = nil
      lastTrainer = p
      stopScan()
      connected = p
      p.delegate = self
      radio?.connect(p)
      connectTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
        self?.drop("连接超时，请唤醒骑行台并断开其他训练软件")
      }
    case "disconnect": drop("已断开骑行台")
    case "write":
      guard let p = connected, let c = control, c.isNotifying, activeStreams.contains("2AD2"),
        activeStreams.contains("2AD9"),
        let bytes = a["bytes"] as? [UInt8],
        let first = bytes.first, [0, 4, 5, 7, 8, 17].contains(first),
        first == 4
          ? [2, 3].contains(bytes.count)
          : bytes.count == [0: 1, 5: 3, 7: 1, 8: 2, 17: 7][Int(first)],
        first == 0 || controlling
      else {
        post("writeError")
        return
      }
      if first == 0 {
        controlling = true
        arm()
      }
      if first == 8 { arm() }
      p.writeValue(Data(bytes), for: c, type: .withResponse)
    case "pulse": if controlling { arm() }
    case "release": releaseControl()
    default: break
    }
  }
  func arm() {
    watchdog?.invalidate()
    watchdog = Timer.scheduledTimer(withTimeInterval: 7, repeats: false) { [weak self] _ in
      self?.releaseControl()
      self?.post("writeError")
    }
  }
  func releaseControl() {
    watchdog?.invalidate()
    if controlling, let p = connected, let c = control, p.state == .connected {
      p.writeValue(Data([8, 1]), for: c, type: .withResponse)
    }
    controlling = false
  }
  func stopScan() {
    scan = false
    if radio?.state == .poweredOn { radio?.stopScan() }
  }
  func beginScan() {
    guard scan, let central = radio else { return }
    if central.state == .poweredOn {
      found.removeAll()
      names.removeAll()
      advertised.removeAll()
      if central.isScanning { central.stopScan() }
      central.scanForPeripherals(withServices: nil, options: nil)
      for service in [ft, cps] {
        for p in central.retrieveConnectedPeripherals(withServices: [service]) {
          discover(p, [CBAdvertisementDataServiceUUIDsKey: [service]])
        }
      }
    } else if central.state != .unknown && central.state != .resetting {
      post(
        "error",
        [
          "msg": central.state == .unauthorized
            ? "请在系统设置 → 隐私与安全性 → 蓝牙中允许 100K PACE" : "请开启 Mac 蓝牙，再重新扫描"
        ])
    }
  }
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    if connected != nil && central.state != .poweredOn { drop("蓝牙不可用，连接已断开") }
    beginScan()
  }
  func discover(_ p: CBPeripheral, _ ad: [String: Any]) {
    let id = p.identifier.uuidString
    guard ad[CBAdvertisementDataIsConnectable] as? Bool != false else { return }
    var services = ad[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []
    services += ad[CBAdvertisementDataOverflowServiceUUIDsKey] as? [CBUUID] ?? []
    if let data = ad[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data] { services += data.keys }
    var profiles = advertised[id] ?? Set<String>()
    if services.contains(ft) { profiles.insert("FTMS") }
    if services.contains(cps) { profiles.insert("CPS") }
    if services.contains(csc) { profiles.insert("CSC") }
    let name = ad[CBAdvertisementDataLocalNameKey] as? String ?? names[id] ?? p.name ?? "未命名设备"
    guard expanded || profiles.contains("FTMS") || profiles.contains("CPS") else { return }
    if found[id] != nil && names[id] == name && advertised[id] == profiles { return }
    found[id] = p
    names[id] = name
    advertised[id] = profiles
    post("found", ["name": name, "id": id, "profiles": profiles.sorted()])
  }
  func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any], rssi RSSI: NSNumber
  ) { if scan { discover(peripheral, advertisementData) } }
  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    if peripheral == connected { peripheral.discoverServices([ft, cps, csc]) }
  }
  func centralManager(
    _ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?
  ) { if peripheral == connected { drop("连接失败，请重新扫描") } }
  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?
  ) { if peripheral == connected { drop("骑行台连接已中断", retry: true) } }
  func drop(_ msg: String, retry: Bool = false) {
    releaseControl()
    connectTimer?.invalidate()
    if let p = connected, radio?.state == .poweredOn { radio?.cancelPeripheralConnection(p) }
    connected = nil
    control = nil
    readySent = false
    post("lost", ["msg": msg, "retry": retry])
  }
  // Service order is unspecified. Announce one ready event, then incremental updates.
  func publishStreams(_ p: CBPeripheral) {
    let hasIndoor = activeStreams.contains("2AD2")
    if hasIndoor || activeStreams.contains("2A63") {
      connectTimer?.invalidate()
      let message: [String: Any] = [
        "name": names[p.identifier.uuidString] ?? "骑行台", "ftms": hasIndoor,
        "can": hasIndoor && activeStreams.contains("2AD9") && control?.isNotifying == true,
        "properties": properties,
        "streams": activeStreams.sorted(),
      ]
      post(readySent ? "streams" : "ready", message)
      readySent = true
    } else if discovering.isEmpty && subscribing.isEmpty {
      drop("未找到室内单车数据或蓝牙功率通道，请检查骑行台的蓝牙模式。")
    }
  }
  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard p == connected else { return }
    let services = (p.services ?? []).filter { [ft, cps, csc].contains($0.uuid) }
    discovering = Set(services.map { $0.uuid })
    for service in services {
      let ids: [CBUUID] =
        service.uuid == ft
        ? [indoor, cp, features, resistanceRange, powerRange, machineStatus]
        : service.uuid == cps ? [watts] : [cadence]
      p.discoverCharacteristics(ids, for: service)
    }
    publishStreams(p)
  }
  func peripheral(
    _ p: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?
  ) {
    guard p == connected else { return }
    discovering.remove(service.uuid)
    for field in service.characteristics ?? [] {
      let id = field.uuid
      if [features, resistanceRange, powerRange].contains(id) && field.properties.contains(.read) {
        p.readValue(for: field)
        continue
      }
      guard field.properties.contains(.notify) || field.properties.contains(.indicate) else {
        continue
      }
      if id == cp {
        guard field.properties.contains(.write) else { continue }
        control = field
      } else if id == indoor || id == watts {
        subscribing.insert(id)
      } else if id != cadence && id != machineStatus {
        continue
      }
      p.setNotifyValue(true, for: field)
    }
    publishStreams(p)
  }
  func peripheral(
    _ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?
  ) {
    guard p == connected else { return }
    subscribing.remove(c.uuid)
    if c.isNotifying && error == nil {
      activeStreams.insert(c.uuid.uuidString)
    } else {
      activeStreams.remove(c.uuid.uuidString)
      if c.uuid == cp || c.uuid == indoor {
        releaseControl()
        if c.uuid == cp { control = nil }
      }
    }
    publishStreams(p)
  }
  func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
    if p == connected, let bytes = c.value, error == nil {
      if [features, resistanceRange, powerRange].contains(c.uuid) {
        properties[c.uuid.uuidString] = [UInt8](bytes)
        post("properties", ["properties": properties])
        return
      }
      if c.uuid == machineStatus && bytes.first == 0xFF {
        controlling = false
        watchdog?.invalidate()
      }
      if c.uuid == cp
        && (bytes.starts(with: [128, 8, 1])
          || (bytes.count >= 3 && bytes[0] == 128
            && (bytes[2] == 5 || (bytes[1] == 0 && bytes[2] != 1))))
      {
        controlling = false
        watchdog?.invalidate()
      }
      post("data", ["key": c.uuid.uuidString, "bytes": [UInt8](bytes)])
    }
  }
  func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
    if p == connected, error != nil { post("writeError") }
  }
}
@main struct Launcher {
  static func main() {
    let app = NSApplication.shared
    let delegate = Pace()
    app.setActivationPolicy(.regular)
    app.delegate = delegate
    app.run()
    withExtendedLifetime(delegate) {}
  }
}
