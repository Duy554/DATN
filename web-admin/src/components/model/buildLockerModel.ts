import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { LockerState } from '../../api/types.ts'
import type { PartKind } from './lockerParts.ts'
import { KEYPAD_LAYOUT, SIM_LOCKERS, type LockerSim, type SimLockerNo } from './lockerSim.ts'
import { labelTexture, OledScreen } from './textures.ts'

export interface Selection {
  kind: PartKind
  instance?: string
}

export interface LockerModel {
  root: THREE.Group
  pickables: THREE.Mesh[]
  update: (dt: number) => void
  highlight: (selection: Selection | null) => void
  boundsFor: (selection: Selection) => THREE.Box3 | null
  pressKeyVisual: (mesh: THREE.Object3D) => void
  setXray: (on: boolean) => void
  dispose: () => void
}

type Mat = THREE.MeshStandardMaterial

const ACCENT = new THREE.Color('#22c3d6')
const STATE_COLOR: Record<LockerState, string> = {
  FREE: '#22c55e',
  RESERVED: '#3b82f6',
  DUE_SOON: '#f59e0b',
  MISMATCH: '#ef4444',
}
const FOAM = '#f2ecf1'
const EDGE = '#b5a9b3'
const DOOR_OPEN_ANGLE = -1.15

interface MeshOptions {
  emissive?: string
  emissiveIntensity?: number
  metalness?: number
  roughness?: number
  /** Vỏ tủ / cửa: trong suốt khi bật nhìn xuyên */
  shell?: boolean
  /** Không đổi màu phát sáng khi chọn (màn OLED đã tự phát sáng) */
  noTint?: boolean
  map?: THREE.Texture
  emissiveMap?: THREE.Texture
}

function materialsOf(m: THREE.Mesh): Mat[] {
  return Array.isArray(m.material) ? (m.material as Mat[]) : [m.material as Mat]
}

/**
 * Mô hình tủ nguyên mẫu 3 ngăn (giống ảnh mô hình mẫu): thân foam, 3 cửa, nóc có 3 OLED +
 * 3 bàn phím, bo điều khiển phía sau, PCF8574 và dây bus ở mặt trước; khóa / micro-switch /
 * load cell bên trong. Mọi bộ phận chuyển động theo trạng thái của LockerSim.
 */
export function buildLockerModel(sim: LockerSim): LockerModel {
  const root = new THREE.Group()
  const pickables: THREE.Mesh[] = []
  const edgeLines: THREE.LineSegments[] = []
  const disposables = new Set<{ dispose: () => void }>()
  let selectionBox: THREE.Box3Helper | null = null
  let selected: THREE.Mesh[] = []
  let time = 0

  const track = <T extends { dispose: () => void }>(item: T) => {
    disposables.add(item)
    return item
  }

  function material(color: string, o: MeshOptions = {}): Mat {
    const m = track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: o.roughness ?? 0.6,
        metalness: o.metalness ?? 0.05,
        emissive: o.emissive ?? '#000000',
        emissiveIntensity: o.emissiveIntensity ?? 1,
        map: o.map ?? null,
        emissiveMap: o.emissiveMap ?? null,
      }),
    )
    m.userData.baseEmissive = m.emissive.clone()
    m.userData.baseIntensity = m.emissiveIntensity
    return m
  }

  function register(m: THREE.Mesh, kind: PartKind, instance: string | undefined, o: MeshOptions) {
    track(m.geometry)
    m.userData.kind = kind
    m.userData.instance = instance
    m.userData.shell = Boolean(o.shell)
    m.userData.noTint = Boolean(o.noTint)
    m.castShadow = true
    m.receiveShadow = true
    pickables.push(m)
    return m
  }

  const mesh = (geo: THREE.BufferGeometry, color: string, kind: PartKind, instance?: string, o: MeshOptions = {}) =>
    register(new THREE.Mesh(geo, material(color, o)), kind, instance, o)

  const box = (w: number, h: number, d: number, color: string, kind: PartKind, instance?: string, o?: MeshOptions) =>
    mesh(new THREE.BoxGeometry(w, h, d), color, kind, instance, o)

  const rbox = (w: number, h: number, d: number, color: string, kind: PartKind, instance?: string, o?: MeshOptions) =>
    mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.012, Math.min(w, h, d) / 2.5)), color, kind, instance, o)

  const cylinder = (r: number, h: number, color: string, kind: PartKind, instance?: string, o?: MeshOptions) =>
    mesh(new THREE.CylinderGeometry(r, r, h, 32), color, kind, instance, o)

  const tex = (t: THREE.Texture) => track(t)

  function edges(m: THREE.Mesh, w: number, h: number, d: number, color = EDGE) {
    const boxGeo = new THREE.BoxGeometry(w, h, d)
    const geo = track(new THREE.EdgesGeometry(boxGeo))
    boxGeo.dispose()
    const lines = new THREE.LineSegments(geo, track(new THREE.LineBasicMaterial({ color, transparent: true })))
    m.add(lines)
    edgeLines.push(lines)
    return m
  }

  function place<T extends THREE.Object3D>(obj: T, x: number, y: number, z: number, parent: THREE.Object3D = root): T {
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }

  const shellPanel = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    edges(place(rbox(w, h, d, FOAM, 'body', undefined, { shell: true, roughness: 0.9 }), x, y, z), w, h, d)

  // ---------- Thân tủ: rộng 3, cao 1, sâu 1,6 ----------
  shellPanel(3, 0.04, 1.6, 0, 0.02, 0)
  shellPanel(3.04, 0.04, 1.64, 0, 0.98, 0)
  shellPanel(0.03, 0.92, 1.6, -1.485, 0.5, 0)
  shellPanel(0.03, 0.92, 1.6, 1.485, 0.5, 0)
  shellPanel(3, 0.92, 0.03, 0, 0.5, -0.785)
  shellPanel(0.02, 0.92, 1.55, -0.5, 0.5, 0)
  shellPanel(0.02, 0.92, 1.55, 0.5, 0.5, 0)

  interface LockerRig {
    pivot: THREE.Group
    led: THREE.Mesh
    bolt: THREE.Mesh
    boltBaseX: number
    lever: THREE.Mesh
    relayLed: THREE.Mesh
    item: THREE.Mesh
    oled: OledScreen
    screen: THREE.Mesh
    state: LockerState | null
  }
  const rigs = new Map<SimLockerNo, LockerRig>()
  const keys: THREE.Mesh[] = []
  const relayLeds: THREE.Mesh[] = []

  // Relay + đèn báo trên bo (tạo trước để gắn vào rig từng ngăn)
  place(box(0.82, 0.04, 0.46, FOAM, 'body'), 0, 1.02, -0.4)
  place(rbox(0.74, 0.022, 0.38, '#1f7a4d', 'board', undefined, { roughness: 0.45 }), 0, 1.051, -0.4)
  place(box(0.06, 0.03, 0.04, '#2a7de1', 'board'), -0.33, 1.077, -0.55)
  place(box(0.06, 0.03, 0.04, '#2a7de1', 'board'), -0.33, 1.077, -0.26)
  const relayTexture = tex(labelTexture('SRD-05VDC', { bg: '#2f6fd6', fg: '#e8f0ff', width: 160, height: 120, sub: 'SL-C', scale: 0.2 }))
  SIM_LOCKERS.forEach((no, i) => {
    const x = -0.26 + i * 0.11
    place(rbox(0.085, 0.075, 0.065, '#2f6fd6', 'relay', no, { map: relayTexture, roughness: 0.4 }), x, 1.1, -0.5)
    const led = place(
      mesh(new THREE.SphereGeometry(0.008, 16, 12), '#330606', 'relay', no, { emissive: '#ff2a2a', emissiveIntensity: 0 }),
      x,
      1.068,
      -0.44,
    )
    relayLeds.push(led)
  })

  SIM_LOCKERS.forEach((no, i) => {
    const cx = -1 + i

    // ---- Cửa xoay quanh bản lề trái ----
    const pivot = place(new THREE.Group(), cx - 0.485, 0.5, 0.815)
    edges(place(rbox(0.96, 0.9, 0.03, FOAM, 'door', no, { shell: true, roughness: 0.88 }), 0.48, 0, 0, pivot), 0.96, 0.9, 0.03)
    const screwPositions: [number, number][] = [
      [0.05, -0.33],
      [0.05, -0.05],
      [0.05, 0.25],
      [0.9, -0.2],
      [0.9, 0.15],
    ]
    for (const [sx, sy] of screwPositions) {
      const screw = cylinder(0.013, 0.01, '#5b6168', 'door', no, { metalness: 0.8, roughness: 0.3 })
      screw.rotation.x = Math.PI / 2
      place(screw, sx, sy, 0.018, pivot)
    }
    place(
      box(0.12, 0.06, 0.003, '#ffffff', 'door', no, {
        map: tex(labelTexture(no, { bg: '#ffffff', fg: '#1d2a33', width: 128, height: 64, scale: 0.55 })),
        roughness: 0.5,
      }),
      0.72,
      0.38,
      0.017,
      pivot,
    )
    const led = place(
      mesh(new THREE.SphereGeometry(0.02, 24, 16), '#111111', 'door', no, { emissive: STATE_COLOR.FREE, emissiveIntensity: 1.6 }),
      0.88,
      0.38,
      0.022,
      pivot,
    )
    // Module PCF8574 + header vàng + cáp dẹt trên mặt cửa (như ảnh)
    place(
      rbox(0.2, 0.055, 0.012, '#1e60c8', 'pcf', no, {
        map: tex(labelTexture('PCF8574', { bg: '#1e60c8', fg: '#dbe8ff', width: 192, height: 56, scale: 0.4 })),
      }),
      0.22,
      0.28,
      0.022,
      pivot,
    )
    place(box(0.11, 0.035, 0.022, '#f2c230', 'pcf', no, { roughness: 0.4 }), 0.25, 0.3, 0.038, pivot)
    place(box(0.1, 0.17, 0.004, '#d7dde3', 'pcf', no, { roughness: 0.5 }), 0.25, 0.39, 0.02, pivot)

    // ---- Nóc: OLED + bàn phím 4×4 + cáp dẹt ra mép trước ----
    place(rbox(0.17, 0.012, 0.11, '#1e3a8a', 'oled', no, { roughness: 0.4 }), cx - 0.3, 1.006, 0.42)
    const oled = new OledScreen()
    tex(oled.texture)
    const screen = place(
      box(0.13, 0.004, 0.066, '#000000', 'oled', no, {
        emissive: '#ffffff',
        emissiveIntensity: 1.25,
        emissiveMap: oled.texture,
        noTint: true,
        roughness: 0.25,
      }),
      cx - 0.3,
      1.014,
      0.42,
    )
    place(rbox(0.36, 0.008, 0.3, '#16191d', 'keypad', no, { roughness: 0.5 }), cx + 0.15, 1.004, 0.4)
    KEYPAD_LAYOUT.forEach((row, r) =>
      row.forEach((label, c) => {
        const red = /[A-D*#]/.test(label)
        const bg = red ? '#e0453a' : '#2b8ce0'
        const side = material(bg, { roughness: 0.45 })
        const top = material(bg, {
          roughness: 0.45,
          map: tex(labelTexture(label, { bg, fg: '#ffffff', width: 80, height: 64, scale: 0.62 })),
        })
        const key = register(
          new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.01, 0.05, 2, 0.003), [side, side, top, side, side, side]),
          'keypad',
          no,
          {},
        )
        key.userData.key = label
        key.userData.baseY = 1.012
        place(key, cx + 0.15 - 0.12 + c * 0.08, 1.012, 0.4 - 0.105 + r * 0.07)
        keys.push(key)
      }),
    )
    // Cáp dẹt từ bàn phím chạy ra mép trước, xuống module PCF8574
    place(box(0.1, 0.004, 0.27, '#d7dde3', 'pcf', no, { roughness: 0.5 }), cx - 0.235, 1.002, 0.685)

    // ---- Bên trong: khóa solenoid, micro-switch, load cell + HX711, đồ gửi ----
    place(rbox(0.07, 0.14, 0.09, '#8a929b', 'lock', no, { metalness: 0.55, roughness: 0.35 }), cx + 0.43, 0.55, 0.72)
    const bolt = cylinder(0.013, 0.07, '#d9dde2', 'lock', no, { metalness: 0.9, roughness: 0.2 })
    bolt.rotation.z = Math.PI / 2
    place(bolt, cx + 0.48, 0.55, 0.75)
    place(box(0.045, 0.03, 0.035, '#141414', 'switch', no), cx + 0.43, 0.69, 0.76)
    const lever = place(box(0.045, 0.004, 0.012, '#d33a2c', 'switch', no), cx + 0.43, 0.707, 0.785)
    place(rbox(0.42, 0.035, 0.06, '#c4cbd3', 'loadcell', no, { metalness: 0.6, roughness: 0.3 }), cx, 0.06, 0.05)
    place(box(0.7, 0.01, 0.9, '#d9d3da', 'loadcell', no), cx, 0.083, 0.05)
    place(
      box(0.06, 0.01, 0.035, '#1e8a52', 'loadcell', no, {
        map: tex(labelTexture('HX711', { bg: '#1e8a52', fg: '#e3ffe9', width: 96, height: 56, scale: 0.42 })),
      }),
      cx + 0.3,
      0.05,
      -0.6,
    )
    const item = place(rbox(0.32, 0.2, 0.26, '#c48a3a', 'loadcell', no, { roughness: 0.85 }), cx - 0.05, 0.19, 0.1)
    item.visible = false

    rigs.set(no, {
      pivot,
      led,
      bolt,
      boltBaseX: cx + 0.48,
      lever,
      relayLed: relayLeds[i],
      item,
      oled,
      screen,
      state: null,
    })
  })

  // ---------- Linh kiện còn lại trên bo ----------
  place(box(0.26, 0.016, 0.1, '#202326', 'esp32'), 0.17, 1.07, -0.33)
  place(
    box(0.085, 0.012, 0.07, '#c9ced4', 'esp32', undefined, {
      metalness: 0.75,
      roughness: 0.28,
      map: tex(labelTexture('ESP32', { bg: '#c9ced4', fg: '#2b3036', width: 128, height: 104, sub: 'WROOM-32', scale: 0.3 })),
    }),
    0.25,
    1.083,
    -0.33,
  )
  place(box(0.02, 0.012, 0.03, '#9aa1a8', 'esp32', undefined, { metalness: 0.7 }), 0.31, 1.075, -0.33)
  const espBlue = place(
    mesh(new THREE.SphereGeometry(0.007, 14, 10), '#0b1a40', 'esp32', undefined, { emissive: '#3b82ff', emissiveIntensity: 0 }),
    0.08,
    1.081,
    -0.36,
  )
  const espRed = place(
    mesh(new THREE.SphereGeometry(0.007, 14, 10), '#3a0909', 'esp32', undefined, { emissive: '#ff3030', emissiveIntensity: 1.6 }),
    0.08,
    1.081,
    -0.3,
  )
  place(
    box(0.1, 0.014, 0.07, '#1b4d8f', 'rtc', undefined, {
      map: tex(labelTexture('DS3231', { bg: '#1b4d8f', fg: '#dbe8ff', width: 128, height: 88, scale: 0.34 })),
    }),
    -0.27,
    1.07,
    -0.3,
  )
  place(cylinder(0.025, 0.008, '#c9ced4', 'rtc', undefined, { metalness: 0.85, roughness: 0.25 }), -0.27, 1.081, -0.27)
  place(
    box(0.08, 0.014, 0.06, '#6b3fa0', 'tca', undefined, {
      map: tex(labelTexture('TCA9548A', { bg: '#6b3fa0', fg: '#f1e8ff', width: 128, height: 96, scale: 0.24 })),
    }),
    -0.12,
    1.07,
    -0.3,
  )
  place(
    rbox(0.15, 0.03, 0.08, '#2453b8', 'buck', undefined, {
      map: tex(labelTexture('LM2596', { bg: '#2453b8', fg: '#e3ecff', width: 160, height: 88, scale: 0.34 })),
    }),
    0.27,
    1.077,
    -0.5,
  )
  place(box(0.025, 0.03, 0.025, '#c9a227', 'buck', undefined, { metalness: 0.6 }), 0.22, 1.1, -0.5)
  place(cylinder(0.022, 0.03, '#333333', 'buck'), 0.31, 1.105, -0.5)
  place(cylinder(0.025, 0.03, '#111111', 'buzzer'), 0.04, 1.077, -0.3)
  const ringMaterial = track(new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0, depthWrite: false }))
  const ringGeometry = track(new THREE.TorusGeometry(0.035, 0.003, 8, 40))
  const buzzerRing = new THREE.Mesh(ringGeometry, ringMaterial)
  buzzerRing.rotation.x = Math.PI / 2
  place(buzzerRing, 0.04, 1.095, -0.3)

  // ---------- Dây bus I²C chạy ngang mặt trước rồi lên bo ----------
  const busPoints = [
    [-1.24, 0.79, 0.86],
    [-0.95, 0.56, 0.9],
    [-0.6, 0.63, 0.9],
    [-0.24, 0.79, 0.86],
    [0.1, 0.6, 0.9],
    [0.45, 0.66, 0.9],
    [0.76, 0.79, 0.86],
    [1.15, 0.92, 0.9],
    [1.42, 1.06, 0.7],
    [1.25, 1.08, 0.1],
    [0.6, 1.08, -0.2],
    [0.36, 1.07, -0.3],
  ]
  const busMeshes = [
    { color: '#f0c419', dy: 0.012 },
    { color: '#3a5bd9', dy: -0.012 },
  ].map(({ color, dy }) => {
    const curve = new THREE.CatmullRomCurve3(busPoints.map(([x, y, z]) => new THREE.Vector3(x, y + dy, z)))
    const m = mesh(new THREE.TubeGeometry(curve, 200, 0.008, 8, false), color, 'bus', undefined, { roughness: 0.4 })
    root.add(m)
    return m
  })
  const power = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.36, 1.08, -0.5),
    new THREE.Vector3(0.8, 1.06, -0.66),
    new THREE.Vector3(1.6, 1.0, -0.9),
  ])
  root.add(mesh(new THREE.TubeGeometry(power, 80, 0.012, 8, false), '#1a1a1a', 'buck', undefined, { roughness: 0.5 }))

  // ---------- Làm nổi bật ----------
  function applyEmissive(m: THREE.Mesh, on: boolean) {
    if (m.userData.noTint) return
    for (const mat of materialsOf(m)) {
      const base = mat.userData.baseEmissive as THREE.Color
      if (on) {
        mat.emissive.copy(base.getHex() === 0 ? ACCENT : base.clone().lerp(ACCENT, 0.5))
        // Bề mặt có in chữ (phím, chip) chỉ phủ nhẹ để vẫn đọc được chữ
        mat.emissiveIntensity = mat.map ? 0.22 : 0.75
      } else {
        mat.emissive.copy(base)
        mat.emissiveIntensity = mat.userData.baseIntensity as number
      }
    }
  }

  function setBase(m: THREE.Mesh, color: THREE.ColorRepresentation | null, intensity: number) {
    const mat = materialsOf(m)[0]
    if (color !== null) (mat.userData.baseEmissive as THREE.Color).set(color)
    mat.userData.baseIntensity = intensity
    applyEmissive(m, selected.includes(m))
  }

  function matching(selection: Selection) {
    return pickables.filter(
      (m) =>
        m.userData.kind === selection.kind &&
        (selection.instance === undefined || m.userData.instance === selection.instance),
    )
  }

  function refreshSelectionBox() {
    if (selectionBox) {
      root.remove(selectionBox)
      selectionBox.dispose()
      selectionBox = null
    }
    const visible = selected.filter((m) => m.visible)
    if (visible.length === 0) return
    root.updateMatrixWorld(true)
    const bounds = new THREE.Box3()
    visible.forEach((m) => bounds.expandByObject(m))
    bounds.expandByScalar(0.012)
    selectionBox = new THREE.Box3Helper(bounds, ACCENT)
    root.add(selectionBox)
  }

  let busWasActive = false
  const relayWasOn = new Map<SimLockerNo, boolean>()

  return {
    root,
    pickables,

    update(dt) {
      time += dt
      const s = sim.getSnapshot()
      const now = Date.now()
      let moving = false

      SIM_LOCKERS.forEach((no, i) => {
        const rig = rigs.get(no)
        if (!rig) return
        const L = s.lockers[no]

        // Cửa
        const target = L.doorOpen ? DOOR_OPEN_ANGLE : 0
        const diff = target - rig.pivot.rotation.y
        if (Math.abs(diff) > 0.001) {
          rig.pivot.rotation.y += diff * Math.min(1, dt * 5)
          moving = true
        }
        // Đèn trạng thái trên cửa
        if (rig.state !== L.business) {
          rig.state = L.business
          setBase(rig.led, STATE_COLOR[L.business], 1.6)
        }
        rig.led.scale.setScalar(L.business === 'MISMATCH' ? 1 + 0.35 * Math.sin(time * 7) : 1)
        // Chốt khóa rút vào khi relay cấp điện
        const boltTarget = rig.boltBaseX - (L.relayOn ? 0.035 : 0)
        rig.bolt.position.x += (boltTarget - rig.bolt.position.x) * Math.min(1, dt * 14)
        // Cần gạt micro-switch: bị cửa ép khi đóng
        const leverTarget = L.doorOpen ? -0.45 : 0
        rig.lever.rotation.y += (leverTarget - rig.lever.rotation.y) * Math.min(1, dt * 12)
        // Đèn relay
        if (relayWasOn.get(no) !== L.relayOn) {
          relayWasOn.set(no, L.relayOn)
          setBase(rig.relayLed, null, L.relayOn ? 2.4 : 0)
        }
        // Đồ trong ngăn theo khối lượng load cell
        rig.item.visible = L.weightKg > 0
        if (rig.item.visible) {
          const scale = Math.min(1.4, 0.35 + L.weightKg * 0.5)
          rig.item.scale.set(1, scale, 1)
          rig.item.position.y = 0.088 + 0.1 * scale
        }
        // Màn OLED
        rig.oled.draw(sim.oledView(no, now))
        const screenMat = materialsOf(rig.screen)[0]
        const tcaActive = s.tcaChannel !== null && now < s.tcaUntil
        screenMat.emissiveIntensity = !tcaActive ? 1.25 : s.tcaChannel === i ? 2.4 : 0.35
      })

      // Phím lún xuống khi bấm
      for (const key of keys) {
        const pressedAt = key.userData.pressedAt as number | undefined
        const down = pressedAt !== undefined && time - pressedAt < 0.15
        const targetY = (key.userData.baseY as number) - (down ? 0.006 : 0)
        key.position.y += (targetY - key.position.y) * Math.min(1, dt * 30)
      }

      // Đèn ESP32: xanh nháy theo heartbeat khi online, tắt khi offline, nháy nhanh khi khởi động
      const booting = now < s.bootingUntil
      const blue = booting
        ? Math.sin(time * 20) > 0
          ? 2
          : 0
        : s.online && (time % 2 < 0.15 || now - s.heartbeatAt < 300)
          ? 2
          : 0
      const blueMat = materialsOf(espBlue)[0]
      if (blueMat.userData.baseIntensity !== blue) setBase(espBlue, null, blue)
      void espRed

      // Dây bus sáng lên khi có giao dịch I²C
      const busActive = now < s.busActiveUntil
      if (busActive) {
        const glow = 0.5 + 0.5 * Math.sin(time * 18)
        busMeshes.forEach((m) => {
          const mat = materialsOf(m)[0]
          mat.emissive.set(mat.color)
          mat.emissiveIntensity = 0.3 + glow * 0.7
        })
      } else if (busWasActive) {
        busMeshes.forEach((m) => applyEmissive(m, selected.includes(m)))
      }
      busWasActive = busActive

      // Vòng sáng ở còi khi kêu
      if (now < s.buzzerUntil) {
        const phase = (time * 3) % 1
        buzzerRing.scale.setScalar(1 + phase * 1.8)
        ringMaterial.opacity = 0.8 * (1 - phase)
      } else {
        ringMaterial.opacity = 0
      }

      if (moving && selected.length > 0) refreshSelectionBox()
    },

    highlight(selection) {
      selected = selection ? matching(selection) : []
      pickables.forEach((m) => applyEmissive(m, selected.includes(m)))
      refreshSelectionBox()
    },

    boundsFor(selection) {
      const meshes = matching(selection).filter((m) => m.visible)
      if (meshes.length === 0) return null
      root.updateMatrixWorld(true)
      const bounds = new THREE.Box3()
      meshes.forEach((m) => bounds.expandByObject(m))
      return bounds
    },

    pressKeyVisual(obj) {
      obj.userData.pressedAt = time
    },

    setXray(on) {
      pickables.forEach((m) => {
        if (!m.userData.shell) return
        for (const mat of materialsOf(m)) {
          mat.transparent = on
          mat.opacity = on ? 0.14 : 1
          mat.depthWrite = !on
          mat.needsUpdate = true
        }
      })
      edgeLines.forEach((l) => {
        ;(l.material as THREE.LineBasicMaterial).opacity = on ? 0.2 : 0.9
      })
    },

    dispose() {
      selectionBox?.dispose()
      disposables.forEach((d) => d.dispose())
      disposables.clear()
    },
  }
}
