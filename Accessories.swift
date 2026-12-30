import CoreBluetooth
import Foundation

// A separate delegate keeps accessory failures independent from trainer control.
final class Accessory: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  let kind: String
  let service: CBUUID
  let value: CBUUID
  let post: (String, [String: Any]) -> Void
  var found = [String: CBPeripheral]()
  var active: CBPeripheral?
  var timeout: Timer?
  var central: CBCentralManager!
  var scanning = false

  init(_ kind: String, _ post: @escaping (String, [String: Any]) -> Void) {
    self.kind = kind
    service = CBUUID(
      string: kind == "hr" ? "180D" : kind == "lr" ? "1818" : "00002100-5B1E-4347-B07C-97B514DAE121"
    )
    value = CBUUID(
      string: kind == "hr" ? "2A37" : kind == "lr" ? "2A63" : "00002101-5B1E-4347-B07C-97B514DAE121"
    )
    self.post = post
    super.init()
  }
  func emit(_ name: String, _ info: [String: Any] = [:]) {
    var event = info
    event["kind"] = kind
    post(name, event)
  }
  func scan() {
    guard active == nil else { return }
    scanning = true
    if central == nil {
      central = CBCentralManager(delegate: self, queue: nil)
    } else {
      centralManagerDidUpdateState(central)
    }
  }
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    if central.state == .poweredOn {
      guard scanning else { return }
      found.removeAll()
      central.scanForPeripherals(withServices: [service])
      for p in central.retrieveConnectedPeripherals(withServices: [service]) { list(p, p.name) }
    } else if central.state != .unknown && central.state != .resetting {
      drop("请检查蓝牙是否开启以及访问权限")
    }
  }
  func list(_ p: CBPeripheral, _ name: String?) {
    let id = p.identifier.uuidString
    found[id] = p
    emit("auxFound", ["id": id, "name": name ?? "蓝牙传感器"])
  }
  func centralManager(
    _ central: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any],
    rssi RSSI: NSNumber
  ) {
    if scanning { list(p, advertisementData[CBAdvertisementDataLocalNameKey] as? String ?? p.name) }
  }
  func stop() {
    scanning = false
    if central?.state == .poweredOn { central.stopScan() }
  }
  func connect(_ id: String) {
    guard let p = found[id], active == nil else { return }
    stop()
    active = p
    p.delegate = self
    central.connect(p)
    timeout = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
      self?.drop("传感器连接超时")
    }
  }
  func drop(_ message: String) {
    timeout?.invalidate()
    timeout = nil
    stop()
    if let p = active, central.state == .poweredOn { central.cancelPeripheralConnection(p) }
    active = nil
    emit("auxLost", ["msg": message])
  }
  func centralManager(_ central: CBCentralManager, didConnect p: CBPeripheral) {
    if p == active { p.discoverServices([service]) }
  }
  func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?)
  { if p == active { drop("传感器连接失败") } }
  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?
  ) { if p == active { drop("传感器已断开") } }
  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard p == active else { return }
    guard let s = p.services?.first(where: { $0.uuid == service }) else {
      drop("设备没有所需服务")
      return
    }
    p.discoverCharacteristics([value], for: s)
  }
  func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    guard p == active else { return }
    guard let c = s.characteristics?.first(where: { $0.uuid == value }) else {
      drop("设备没有所需数据通道")
      return
    }
    p.setNotifyValue(true, for: c)
  }
  func peripheral(
    _ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?
  ) {
    guard p == active else { return }
    guard c.isNotifying else {
      drop("无法接收传感器数据")
      return
    }
    timeout?.invalidate()
    timeout = nil
    emit("auxReady", ["name": p.name ?? "蓝牙传感器"])
  }
  func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
    if p == active, let bytes = c.value, error == nil { emit("auxData", ["bytes": [UInt8](bytes)]) }
  }
}
