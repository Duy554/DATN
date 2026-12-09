import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Locker } from '../../api/types.ts'
import { buildLockerModel, type LockerModel, type Selection } from './buildLockerModel.ts'
import { PARTS, type PartKind } from './lockerParts.ts'
import { LockerSim, SIM_LOCKERS, type SimLockerNo } from './lockerSim.ts'
import { PartPanel } from './PartPanel.tsx'

interface Props {
  lockers: Locker[]
  online: boolean
  lastHeartbeatAt: string
}

const HOME_POS = new THREE.Vector3(2.75, 2.25, 3.9)
const HOME_TARGET = new THREE.Vector3(0, 0.5, 0)
const FRONT_KINDS = new Set<PartKind>(['door', 'pcf', 'lock', 'switch', 'loadcell'])
const FRONT_DIR = new THREE.Vector3(0.35, 0.5, 1).normalize()
const TOP_DIR = new THREE.Vector3(0.18, 1.3, 0.85).normalize()
const TWEEN_MS = 750

/** Vị trí nhìn toàn tủ, lùi ra xa hơn khi khung hình hẹp / dọc để không cắt mất hai bên tủ. */
function homePosition(aspect: number) {
  const factor = Math.max(1, 1.5 / Math.max(aspect, 0.3))
  return HOME_TARGET.clone().add(HOME_POS.clone().sub(HOME_TARGET).multiplyScalar(factor))
}

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)

/**
 * Mô hình 3D tủ nguyên mẫu, thao tác được:
 * - bấm linh kiện → camera bay tới zoom vào linh kiện đó;
 * - bấm lần nữa → thao tác (mở cửa, cấp điện relay, đổi màn OLED…);
 * - bấm phím trên bàn phím 3D → nhập PIN, OLED hiển thị theo.
 */
export function LockerModel3D({ lockers, online, lastHeartbeatAt }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const modelRef = useRef<LockerModel | null>(null)
  const fitRef = useRef<((selection: Selection | null) => void) | null>(null)
  const selectionRef = useRef<Selection | null>(null)
  const [sim] = useState(() => new LockerSim())
  const snapshot = useSyncExternalStore(sim.subscribe, sim.getSnapshot)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [xray, setXray] = useState(false)

  useEffect(() => {
    selectionRef.current = selection
  }, [selection])

  useEffect(() => {
    sim.syncFromServer(lockers, online)
  }, [sim, lockers, online])

  useEffect(() => () => sim.dispose(), [sim])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    // Render sắc nét: tối thiểu 1,5× pixel kể cả màn hình thường, tone mapping, bóng đổ mềm
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio, 1.5), 2.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.style.cursor = 'grab'
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTexture

    const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 50)
    camera.position.copy(HOME_POS)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(HOME_TARGET)
    controls.enableDamping = true
    controls.minDistance = 0.25
    controls.maxDistance = 9
    controls.maxPolarAngle = Math.PI * 0.49

    scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa0aa, 0.55))
    const sun = new THREE.DirectionalLight(0xffffff, 1.9)
    sun.position.set(3, 6, 4)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.left = -3
    sun.shadow.camera.right = 3
    sun.shadow.camera.top = 3
    sun.shadow.camera.bottom = -3
    sun.shadow.camera.near = 0.5
    sun.shadow.camera.far = 15
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.02
    scene.add(sun)
    const fill = new THREE.DirectionalLight(0xffffff, 0.45)
    fill.position.set(-4, 2, -3)
    scene.add(fill)

    const groundGeometry = new THREE.PlaneGeometry(14, 14)
    const groundMaterial = new THREE.ShadowMaterial({ opacity: 0.22 })
    const ground = new THREE.Mesh(groundGeometry, groundMaterial)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)
    const grid = new THREE.GridHelper(8, 32, 0x8899a6, 0x8899a6)
    const gridMaterial = grid.material as THREE.Material
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.12
    grid.position.y = 0.001
    scene.add(grid)

    const model = buildLockerModel(sim)
    scene.add(model.root)
    modelRef.current = model

    // ---- Camera bay tới linh kiện ----
    const tween = {
      active: false,
      t0: 0,
      fromPos: new THREE.Vector3(),
      toPos: new THREE.Vector3(),
      fromTarget: new THREE.Vector3(),
      toTarget: new THREE.Vector3(),
    }
    const startTween = (pos: THREE.Vector3, target: THREE.Vector3) => {
      tween.fromPos.copy(camera.position)
      tween.fromTarget.copy(controls.target)
      tween.toPos.copy(pos)
      tween.toTarget.copy(target)
      tween.t0 = performance.now()
      tween.active = true
      controls.enabled = false
    }
    fitRef.current = (sel) => {
      if (!sel) {
        startTween(homePosition(camera.aspect), HOME_TARGET)
        return
      }
      const bounds = model.boundsFor(sel)
      if (!bounds) return
      const center = bounds.getCenter(new THREE.Vector3())
      const radius = Math.max(bounds.getSize(new THREE.Vector3()).length() / 2, 0.06)
      const distance = Math.max((radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2)) * 1.12, 0.32)
      const dir =
        sel.kind === 'bus' || sel.kind === 'body'
          ? camera.position.clone().sub(controls.target).normalize()
          : (FRONT_KINDS.has(sel.kind) ? FRONT_DIR : TOP_DIR).clone()
      startTween(center.clone().addScaledVector(dir, distance), center)
    }

    // ---- Chọn / thao tác bằng chuột ----
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const pick = (ev: PointerEvent): THREE.Object3D | null => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects(model.pickables, false).find((h) => {
        if (!h.object.visible) return false
        const mat = (h.object as THREE.Mesh).material
        const first = (Array.isArray(mat) ? mat[0] : mat) as THREE.MeshStandardMaterial
        return !(first.transparent && first.opacity < 0.5)
      })
      return hit?.object ?? null
    }

    let downX = 0
    let downY = 0
    const onDown = (ev: PointerEvent) => {
      downX = ev.clientX
      downY = ev.clientY
    }
    const onUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 5) return
      const obj = pick(ev)
      if (!obj) return
      const kind = obj.userData.kind as PartKind
      const instance = obj.userData.instance as string | undefined
      const current = selectionRef.current
      const key = obj.userData.key as string | undefined
      const lockerNo = SIM_LOCKERS.find((n) => n === instance) as SimLockerNo | undefined
      if (key && lockerNo) {
        model.pressKeyVisual(obj)
        sim.pressKey(lockerNo, key)
        if (!(current?.kind === 'keypad' && current.instance === instance)) setSelection({ kind: 'keypad', instance })
        return
      }
      if (current && current.kind === kind && current.instance === instance) {
        sim.interact(kind, instance)
        return
      }
      setSelection({ kind, instance })
    }
    const onMove = (ev: PointerEvent) => {
      if (ev.buttons) return
      renderer.domElement.style.cursor = pick(ev) ? 'pointer' : 'grab'
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)
    renderer.domElement.addEventListener('pointermove', onMove)

    const resize = () => {
      const width = host.clientWidth
      const height = host.clientHeight
      renderer.setSize(width, height)
      camera.aspect = width / Math.max(height, 1)
      camera.updateProjectionMatrix()
      // Đang xem toàn tủ: chỉnh lại khoảng cách theo kích thước khung mới (mở / thu gọn menu…)
      if (!selectionRef.current && !tween.active) {
        camera.position.copy(homePosition(camera.aspect))
        controls.target.copy(HOME_TARGET)
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (tween.active) {
        const k = Math.min(1, (now - tween.t0) / TWEEN_MS)
        const e = ease(k)
        camera.position.lerpVectors(tween.fromPos, tween.toPos, e)
        controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e)
        if (k >= 1) {
          tween.active = false
          controls.enabled = true
        }
      }
      model.update(dt)
      controls.update()
      renderer.render(scene, camera)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      renderer.domElement.removeEventListener('pointermove', onMove)
      controls.dispose()
      model.dispose()
      groundGeometry.dispose()
      groundMaterial.dispose()
      grid.geometry.dispose()
      gridMaterial.dispose()
      envTexture.dispose()
      pmrem.dispose()
      renderer.dispose()
      host.removeChild(renderer.domElement)
      modelRef.current = null
      fitRef.current = null
    }
  }, [sim])

  useEffect(() => {
    modelRef.current?.highlight(selection)
    fitRef.current?.(selection)
  }, [selection])

  const internalSelected = selection !== null && Boolean(PARTS[selection.kind].internal)
  useEffect(() => {
    modelRef.current?.setXray(xray || internalSelected)
  }, [xray, internalSelected])

  return (
    <div className="model3d">
      <div className="model3d-stage">
        <div ref={hostRef} className="model3d-canvas" aria-label="Mô hình 3D tủ nguyên mẫu, thao tác được" />
        <div className="model3d-hint">
          {selection
            ? 'Bấm lần nữa vào linh kiện đang chọn để thao tác · kéo để xoay'
            : 'Bấm vào linh kiện để zoom · kéo để xoay · cuộn để phóng to'}
        </div>
        <div className="model3d-tools">
          <label className="model3d-xray" htmlFor="model-xray">
            <input id="model-xray" type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} />
            Nhìn xuyên vỏ
          </label>
          {selection && (
            <button type="button" className="btn btn-sm" onClick={() => setSelection(null)}>
              Xem toàn tủ
            </button>
          )}
        </div>
      </div>
      <PartPanel
        sim={sim}
        snapshot={snapshot}
        selection={selection}
        onSelect={setSelection}
        lastHeartbeatAt={lastHeartbeatAt}
      />
    </div>
  )
}
