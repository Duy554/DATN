import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Locker } from '../../api/types.ts'
import { ago, remaining } from '../../utils/format.ts'
import { DOOR_LABEL, STATE_LABEL } from '../../utils/lockerState.ts'
import { buildLockerModel, type LockerModel, type Selection } from './buildLockerModel.ts'
import { PART_ORDER, PARTS, type PartKind } from './lockerParts.ts'

interface Props {
  lockers: Locker[]
  online: boolean
  lastHeartbeatAt: string
}

/**
 * Mô hình 3D tủ nguyên mẫu. Xoay bằng chuột (kéo), phóng to bằng con lăn,
 * bấm vào linh kiện (hoặc chọn trong danh sách) để làm nổi bật và xem thông tin.
 */
export function LockerModel3D({ lockers, online, lastHeartbeatAt }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const modelRef = useRef<LockerModel | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [xray, setXray] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.style.cursor = 'grab'
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50)
    camera.position.set(3.2, 2.6, 4.6)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(0, 0.55, 0)
    controls.enableDamping = true
    controls.minDistance = 2
    controls.maxDistance = 9
    controls.maxPolarAngle = Math.PI * 0.49

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.5))
    const sun = new THREE.DirectionalLight(0xffffff, 1.7)
    sun.position.set(3, 5, 4)
    scene.add(sun)
    const fill = new THREE.DirectionalLight(0xffffff, 0.6)
    fill.position.set(-4, 2, -3)
    scene.add(fill)
    const grid = new THREE.GridHelper(8, 32, 0x8899a6, 0x8899a6)
    const gridMaterial = grid.material as THREE.Material
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.2
    scene.add(grid)

    const model = buildLockerModel()
    scene.add(model.root)
    modelRef.current = model

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const pick = (ev: PointerEvent): THREE.Object3D | null => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects(model.pickables, false).find((h) => {
        const material = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial
        return !(material.transparent && material.opacity < 0.5)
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
      if (!obj) {
        setSelection(null)
        return
      }
      setSelection({
        kind: obj.userData.kind as PartKind,
        instance: obj.userData.instance as string | undefined,
      })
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
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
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
      grid.geometry.dispose()
      gridMaterial.dispose()
      renderer.dispose()
      host.removeChild(renderer.domElement)
      modelRef.current = null
    }
  }, [])

  useEffect(() => {
    modelRef.current?.setLockerStatus(lockers)
  }, [lockers])

  useEffect(() => {
    modelRef.current?.highlight(selection)
  }, [selection])

  const internalSelected = selection !== null && Boolean(PARTS[selection.kind].internal)
  useEffect(() => {
    modelRef.current?.setXray(xray || internalSelected)
  }, [xray, internalSelected])

  const part = selection ? PARTS[selection.kind] : null
  const locker = selection?.instance ? lockers.find((l) => l.no === selection.instance) : undefined

  return (
    <div className="model3d">
      <div className="model3d-stage">
        <div ref={hostRef} className="model3d-canvas" aria-label="Mô hình 3D tủ nguyên mẫu" />
        <div className="model3d-hint">Kéo để xoay · cuộn để phóng to · bấm vào linh kiện</div>
        <label className="model3d-xray">
          <input
            id="model-xray"
            type="checkbox"
            checked={xray}
            onChange={(e) => setXray(e.target.checked)}
          />
          Nhìn xuyên vỏ tủ
        </label>
      </div>

      <aside className="model3d-side">
        {part && selection ? (
          <div className="part-info">
            <div className="part-info-head">
              <h3>
                {part.name}
                {selection.instance && <span className="part-instance">{selection.instance}</span>}
              </h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelection(null)}>
                Bỏ chọn
              </button>
            </div>
            <p>{part.role}</p>
            <dl className="kv">
              <dt>Giao tiếp</dt>
              <dd>{part.iface}</dd>
              <dt>Số lượng</dt>
              <dd>{part.count}</dd>
              <dt>Trạng thái</dt>
              <dd>
                {locker ? (
                  <>
                    <span className={`pill st-pill-${locker.state}`}>{STATE_LABEL[locker.state]}</span>{' '}
                    cửa {DOOR_LABEL[locker.door].toLowerCase()}
                    {locker.endsAt && ` · ${remaining(locker.endsAt)}`}
                  </>
                ) : selection.kind === 'esp32' ? (
                  online ? (
                    `Online · heartbeat ${ago(lastHeartbeatAt)}`
                  ) : (
                    'Mất kết nối (nhận LWT)'
                  )
                ) : online ? (
                  'Hoạt động bình thường'
                ) : (
                  'Không xác định vì thiết bị offline'
                )}
              </dd>
            </dl>
            {part.perLocker && !selection.instance && (
              <p className="muted small">Bấm trực tiếp lên mô hình để chọn của từng ngăn A1 – A3.</p>
            )}
          </div>
        ) : (
          <div className="part-info empty">
            <h3>Chọn một linh kiện</h3>
            <p className="muted">
              Bấm lên mô hình hoặc chọn trong danh sách. Linh kiện bên trong (khóa, micro-switch, load
              cell) sẽ hiện khi bật nhìn xuyên.
            </p>
          </div>
        )}

        <ul className="part-list">
          {PART_ORDER.map((kind) => (
            <li key={kind}>
              <button
                type="button"
                className={selection?.kind === kind ? 'part-btn active' : 'part-btn'}
                onClick={() => setSelection(selection?.kind === kind && !selection.instance ? null : { kind })}
              >
                <span>{PARTS[kind].name}</span>
                <small>×{PARTS[kind].count}</small>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
