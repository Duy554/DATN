import * as THREE from 'three'
import type { Locker, LockerState } from '../../api/types.ts'
import type { PartKind } from './lockerParts.ts'

export interface Selection {
  kind: PartKind
  instance?: string
}

export interface LockerModel {
  root: THREE.Group
  pickables: THREE.Mesh[]
  update: (dt: number) => void
  setLockerStatus: (lockers: Locker[]) => void
  highlight: (selection: Selection | null) => void
  setXray: (on: boolean) => void
  dispose: () => void
}

const LOCKERS = ['A1', 'A2', 'A3'] as const
const ACCENT = new THREE.Color('#22c3d6')
const BLACK = new THREE.Color('#000000')
const STATE_COLOR: Record<LockerState, string> = {
  FREE: '#22c55e',
  RESERVED: '#3b82f6',
  DUE_SOON: '#f59e0b',
  MISMATCH: '#ef4444',
}

const FOAM = '#efe8ee'
const DOOR_OPEN_ANGLE = -1.15

interface MeshOptions {
  emissive?: string
  emissiveIntensity?: number
  metalness?: number
  roughness?: number
  /** Vỏ tủ / cửa: trong suốt khi bật chế độ nhìn xuyên */
  shell?: boolean
}

interface DoorRig {
  pivot: THREE.Group
  led: THREE.Mesh
  target: number
  state: LockerState
}

/**
 * Dựng mô hình tủ nguyên mẫu 3 ngăn (giống ảnh mô hình mẫu): thân foam, 3 cửa, nóc có 3 OLED +
 * 3 bàn phím, bo điều khiển phía sau, module PCF8574 và dây bus ở mặt trước, khóa / micro-switch /
 * load cell bên trong. Mỗi mesh mang userData.kind để chọn khi bấm.
 */
export function buildLockerModel(): LockerModel {
  const root = new THREE.Group()
  const pickables: THREE.Mesh[] = []
  const doors = new Map<string, DoorRig>()
  let selectionBox: THREE.Box3Helper | null = null
  let selected: THREE.Mesh[] = []
  let time = 0

  function mesh(
    geometry: THREE.BufferGeometry,
    color: string,
    kind: PartKind,
    instance?: string,
    opts: MeshOptions = {},
  ): THREE.Mesh {
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.65,
      metalness: opts.metalness ?? 0.05,
      emissive: opts.emissive ?? '#000000',
      emissiveIntensity: opts.emissiveIntensity ?? 1,
    })
    const m = new THREE.Mesh(geometry, material)
    m.userData = {
      kind,
      instance,
      baseEmissive: material.emissive.clone(),
      baseIntensity: material.emissiveIntensity,
      shell: Boolean(opts.shell),
    }
    pickables.push(m)
    return m
  }

  const box = (
    w: number,
    h: number,
    d: number,
    color: string,
    kind: PartKind,
    instance?: string,
    opts?: MeshOptions,
  ) => mesh(new THREE.BoxGeometry(w, h, d), color, kind, instance, opts)

  const cylinder = (
    r: number,
    h: number,
    color: string,
    kind: PartKind,
    instance?: string,
    opts?: MeshOptions,
  ) => mesh(new THREE.CylinderGeometry(r, r, h, 20), color, kind, instance, opts)

  function place<T extends THREE.Object3D>(
    obj: T,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = root,
  ): T {
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }

  // ---- Thân tủ: rộng 3, cao 1, sâu 1,6 ----
  place(box(3, 0.04, 1.6, FOAM, 'body', undefined, { shell: true }), 0, 0.02, 0)
  place(box(3.04, 0.04, 1.64, FOAM, 'body', undefined, { shell: true }), 0, 0.98, 0)
  place(box(0.03, 0.92, 1.6, FOAM, 'body', undefined, { shell: true }), -1.485, 0.5, 0)
  place(box(0.03, 0.92, 1.6, FOAM, 'body', undefined, { shell: true }), 1.485, 0.5, 0)
  place(box(3, 0.92, 0.03, FOAM, 'body', undefined, { shell: true }), 0, 0.5, -0.785)
  place(box(0.02, 0.92, 1.55, FOAM, 'body', undefined, { shell: true }), -0.5, 0.5, 0)
  place(box(0.02, 0.92, 1.55, FOAM, 'body', undefined, { shell: true }), 0.5, 0.5, 0)

  LOCKERS.forEach((no, i) => {
    const cx = -1 + i

    // ---- Cửa xoay quanh bản lề trái ----
    const pivot = place(new THREE.Group(), cx - 0.485, 0.5, 0.815)
    place(box(0.96, 0.9, 0.03, FOAM, 'door', no, { shell: true }), 0.48, 0, 0, pivot)
    for (const y of [-0.33, -0.05, 0.25]) {
      const screw = cylinder(0.013, 0.01, '#5b6168', 'door', no, { metalness: 0.6 })
      screw.rotation.x = Math.PI / 2
      place(screw, 0.05, y, 0.018, pivot)
    }
    for (const y of [-0.2, 0.15]) {
      const screw = cylinder(0.013, 0.01, '#5b6168', 'door', no, { metalness: 0.6 })
      screw.rotation.x = Math.PI / 2
      place(screw, 0.9, y, 0.018, pivot)
    }
    const led = place(
      mesh(new THREE.SphereGeometry(0.022, 16, 12), '#111111', 'door', no, {
        emissive: STATE_COLOR.FREE,
        emissiveIntensity: 1.4,
      }),
      0.88,
      0.38,
      0.022,
      pivot,
    )

    // Module PCF8574 + header vàng + cáp dẹt trên mặt cửa (như ảnh)
    place(box(0.2, 0.055, 0.012, '#1e60c8', 'pcf', no), 0.22, 0.28, 0.022, pivot)
    place(box(0.11, 0.035, 0.022, '#f2c230', 'pcf', no), 0.25, 0.3, 0.038, pivot)
    place(box(0.1, 0.17, 0.004, '#d7dde3', 'keypad', no), 0.25, 0.39, 0.02, pivot)

    doors.set(no, { pivot, led, target: 0, state: 'FREE' })

    // ---- Nóc: OLED + bàn phím 4×4 + cáp dẹt chạy ra mép trước ----
    place(box(0.17, 0.012, 0.11, '#1e3a8a', 'oled', no), cx - 0.3, 1.006, 0.42)
    place(
      box(0.13, 0.004, 0.066, '#0b1b2b', 'oled', no, { emissive: '#36d6ff', emissiveIntensity: 0.9 }),
      cx - 0.3,
      1.014,
      0.42,
    )
    place(box(0.36, 0.008, 0.3, '#16191d', 'keypad', no), cx + 0.15, 1.004, 0.4)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const red = c === 3 || (r === 3 && (c === 0 || c === 2))
        place(
          box(0.065, 0.01, 0.05, red ? '#e0453a' : '#2b8ce0', 'keypad', no),
          cx + 0.15 - 0.12 + c * 0.08,
          1.012,
          0.4 - 0.105 + r * 0.07,
        )
      }
    }
    place(box(0.1, 0.004, 0.27, '#d7dde3', 'keypad', no), cx - 0.235, 1.002, 0.685)

    // ---- Bên trong: khóa solenoid, micro-switch, load cell + HX711 ----
    place(box(0.07, 0.14, 0.09, '#8a929b', 'lock', no, { metalness: 0.4 }), cx + 0.43, 0.55, 0.72)
    const bolt = cylinder(0.013, 0.07, '#d9dde2', 'lock', no, { metalness: 0.8, roughness: 0.3 })
    bolt.rotation.z = Math.PI / 2
    place(bolt, cx + 0.48, 0.55, 0.75)
    place(box(0.045, 0.03, 0.035, '#141414', 'switch', no), cx + 0.43, 0.69, 0.76)
    place(box(0.04, 0.004, 0.012, '#d33a2c', 'switch', no), cx + 0.43, 0.707, 0.785)
    place(
      box(0.42, 0.035, 0.06, '#c4cbd3', 'loadcell', no, { metalness: 0.5, roughness: 0.35 }),
      cx,
      0.06,
      0.05,
    )
    place(box(0.7, 0.01, 0.9, '#d9d3da', 'loadcell', no), cx, 0.083, 0.05)
    place(box(0.06, 0.01, 0.035, '#1e8a52', 'loadcell', no), cx + 0.3, 0.05, -0.6)
  })

  // ---- Bo điều khiển trên nóc, phía sau (như ảnh) ----
  place(box(0.82, 0.04, 0.46, FOAM, 'body'), 0, 1.02, -0.4)
  place(box(0.74, 0.022, 0.38, '#1f7a4d', 'board'), 0, 1.051, -0.4)
  place(box(0.06, 0.03, 0.04, '#2a7de1', 'board'), -0.33, 1.077, -0.55)
  for (let i = 0; i < 3; i++) {
    place(box(0.085, 0.075, 0.065, '#2f6fd6', 'relay', `K${i + 1}`), -0.26 + i * 0.11, 1.1, -0.5)
  }
  place(box(0.26, 0.016, 0.1, '#202326', 'esp32'), 0.17, 1.07, -0.33)
  place(
    box(0.085, 0.012, 0.07, '#c9ced4', 'esp32', undefined, { metalness: 0.7, roughness: 0.3 }),
    0.25,
    1.083,
    -0.33,
  )
  place(box(0.02, 0.012, 0.03, '#9aa1a8', 'esp32', undefined, { metalness: 0.6 }), 0.31, 1.075, -0.33)
  place(box(0.1, 0.014, 0.07, '#1b4d8f', 'rtc'), -0.27, 1.07, -0.3)
  place(cylinder(0.025, 0.008, '#c9ced4', 'rtc', undefined, { metalness: 0.8 }), -0.27, 1.081, -0.3)
  place(box(0.08, 0.014, 0.06, '#6b3fa0', 'tca'), -0.12, 1.07, -0.3)
  place(box(0.15, 0.03, 0.08, '#2453b8', 'buck'), 0.27, 1.077, -0.5)
  place(box(0.025, 0.03, 0.025, '#c9a227', 'buck'), 0.22, 1.1, -0.5)
  place(cylinder(0.022, 0.03, '#333333', 'buck'), 0.31, 1.105, -0.5)
  place(cylinder(0.025, 0.03, '#111111', 'buzzer'), 0.04, 1.077, -0.3)

  // ---- Dây bus I²C chạy ngang mặt trước rồi vòng lên bo điều khiển ----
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
  ;[
    { color: '#f0c419', dy: 0.012 },
    { color: '#3a5bd9', dy: -0.012 },
  ].forEach(({ color, dy }) => {
    const curve = new THREE.CatmullRomCurve3(
      busPoints.map(([x, y, z]) => new THREE.Vector3(x, y + dy, z)),
    )
    root.add(mesh(new THREE.TubeGeometry(curve, 160, 0.008, 6, false), color, 'bus'))
  })
  const power = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.36, 1.08, -0.5),
    new THREE.Vector3(0.8, 1.06, -0.66),
    new THREE.Vector3(1.6, 1.0, -0.9),
  ])
  root.add(mesh(new THREE.TubeGeometry(power, 60, 0.012, 6, false), '#1a1a1a', 'buck'))

  function applyEmissive(m: THREE.Mesh, on: boolean) {
    const material = m.material as THREE.MeshStandardMaterial
    const base = m.userData.baseEmissive as THREE.Color
    if (on) {
      material.emissive.copy(base.equals(BLACK) ? ACCENT : base.clone().lerp(ACCENT, 0.5))
      material.emissiveIntensity = 0.75
    } else {
      material.emissive.copy(base)
      material.emissiveIntensity = m.userData.baseIntensity as number
    }
  }

  function refreshSelectionBox() {
    if (selectionBox) {
      root.remove(selectionBox)
      selectionBox.dispose()
      selectionBox = null
    }
    if (selected.length === 0) return
    root.updateMatrixWorld(true)
    const bounds = new THREE.Box3()
    selected.forEach((m) => bounds.expandByObject(m))
    bounds.expandByScalar(0.015)
    selectionBox = new THREE.Box3Helper(bounds, ACCENT)
    root.add(selectionBox)
  }

  return {
    root,
    pickables,

    update(dt) {
      time += dt
      let moving = false
      doors.forEach((rig) => {
        const diff = rig.target - rig.pivot.rotation.y
        if (Math.abs(diff) > 0.001) {
          rig.pivot.rotation.y += diff * Math.min(1, dt * 5)
          moving = true
        }
        const pulse = rig.state === 'MISMATCH' ? 1 + 0.35 * Math.sin(time * 7) : 1
        rig.led.scale.setScalar(pulse)
      })
      if (moving && selected.some((m) => m.userData.kind === 'door')) refreshSelectionBox()
    },

    setLockerStatus(lockers) {
      lockers.forEach((locker) => {
        const rig = doors.get(locker.no)
        if (!rig) return
        rig.state = locker.state
        rig.target = locker.door === 'OPEN' ? DOOR_OPEN_ANGLE : 0
        const color = new THREE.Color(STATE_COLOR[locker.state])
        rig.led.userData.baseEmissive = color
        applyEmissive(rig.led, selected.includes(rig.led))
      })
    },

    highlight(selection) {
      selected = selection
        ? pickables.filter(
            (m) =>
              m.userData.kind === selection.kind &&
              (selection.instance === undefined || m.userData.instance === selection.instance),
          )
        : []
      pickables.forEach((m) => applyEmissive(m, selected.includes(m)))
      refreshSelectionBox()
    },

    setXray(on) {
      pickables.forEach((m) => {
        if (!m.userData.shell) return
        const material = m.material as THREE.MeshStandardMaterial
        material.transparent = on
        material.opacity = on ? 0.14 : 1
        material.depthWrite = !on
        material.needsUpdate = true
      })
    },

    dispose() {
      selectionBox?.dispose()
      pickables.forEach((m) => {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      })
    },
  }
}
