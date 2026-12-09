import { useEffect, useState } from 'react'

/** Thời điểm hiện tại, cập nhật theo chu kỳ (mặc định mỗi giây) cho đồng hồ đếm ngược. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
