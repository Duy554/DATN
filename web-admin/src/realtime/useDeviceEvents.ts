import { useEffect, useRef, useState } from 'react'
import { Client } from '@stomp/stompjs'
import { api } from '../api/client.ts'
import type { DeviceEvent } from '../api/types.ts'
import { USE_MOCK, wsUrl } from '../config.ts'

export type WsStatus = 'mock' | 'connecting' | 'connected' | 'disconnected'

/**
 * Nhận sự kiện thiết bị của một cụm tủ qua STOMP /topic/devices/{stationId}.
 * Mỗi lần (kết nối lại) đều lấy vé mới từ /api/ws/ticket vì vé chỉ dùng một lần.
 */
export function useDeviceEvents(
  stationId: string | undefined,
  onEvent: (event: DeviceEvent) => void,
): WsStatus {
  const [status, setStatus] = useState<WsStatus>(USE_MOCK ? 'mock' : 'connecting')
  const handlerRef = useRef(onEvent)

  useEffect(() => {
    handlerRef.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (USE_MOCK || !stationId) return

    const client = new Client({ reconnectDelay: 5000 })
    client.beforeConnect = async () => {
      setStatus('connecting')
      const { data } = await api.get<{ ticket: string }>('/api/ws/ticket')
      client.brokerURL = `${wsUrl()}?ticket=${encodeURIComponent(data.ticket)}`
    }
    client.onConnect = () => {
      setStatus('connected')
      client.subscribe(`/topic/devices/${stationId}`, (message) => {
        handlerRef.current(JSON.parse(message.body) as DeviceEvent)
      })
    }
    client.onWebSocketClose = () => setStatus('disconnected')
    client.activate()

    return () => {
      void client.deactivate()
    }
  }, [stationId])

  return status
}
