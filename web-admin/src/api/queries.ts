import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client.ts'
import { USE_MOCK } from '../config.ts'
import type {
  AuditRecord,
  CommandResult,
  CommCommand,
  CommStatus,
  CreateRentalResult,
  DashboardSummary,
  Locker,
  OfflinePin,
  PaymentRecord,
  Quote,
  Rental,
  StaffRental,
  Station,
  TrafficMessage,
  UserAccount,
} from './types.ts'

/** Bản dữ liệu giả không có WebSocket, nên tự làm mới mỗi 4 giây để thấy trạng thái đổi. */
const mockPolling = USE_MOCK ? 4000 : false

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get<DashboardSummary>('/api/staff/dashboard')).data,
    refetchInterval: mockPolling,
  })
}

export function useStations() {
  return useQuery({
    queryKey: ['stations'],
    queryFn: async () => (await api.get<Station[]>('/api/stations')).data,
  })
}

export function useLockers(stationId: string | undefined) {
  return useQuery({
    queryKey: ['lockers', stationId],
    queryFn: async () => (await api.get<Locker[]>(`/api/stations/${stationId}/lockers`)).data,
    enabled: Boolean(stationId),
    refetchInterval: mockPolling,
  })
}

export function useAuditLogs() {
  return useQuery({
    queryKey: ['audit'],
    queryFn: async () => (await api.get<AuditRecord[]>('/api/admin/audit-logs')).data,
  })
}

export function usePayments() {
  return useQuery({
    queryKey: ['payments'],
    queryFn: async () => (await api.get<PaymentRecord[]>('/api/admin/payments')).data,
    refetchInterval: mockPolling,
  })
}

export function useConfirmPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) =>
      (await api.post<PaymentRecord>(`/api/admin/payments/${code}/confirm`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payments'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get<UserAccount[]>('/api/admin/users')).data,
  })
}

export function useSetUserStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { username: string; status: UserAccount['status'] }) =>
      (await api.patch<UserAccount>(`/api/admin/users/${input.username}`, { status: input.status }))
        .data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function useQuote(stationId: string | undefined, minutes: number) {
  return useQuery({
    queryKey: ['quote', stationId, minutes],
    queryFn: async () =>
      (await api.get<Quote>('/api/pricing/quote', { params: { stationId, minutes } })).data,
    enabled: Boolean(stationId),
  })
}

export function useRental(rentalId: string | undefined) {
  return useQuery({
    queryKey: ['rental', rentalId],
    queryFn: async () => (await api.get<Rental>(`/api/rentals/${rentalId}`)).data,
    enabled: Boolean(rentalId),
    refetchInterval: 4000,
  })
}

export function useMyRentals() {
  return useQuery({
    queryKey: ['my-rentals'],
    queryFn: async () => (await api.get<Rental[]>('/api/rentals/me')).data,
  })
}

/** STAFF/ADMIN tra cứu phiên thuê để hỗ trợ khách (mới nhất trước) */
export function useStaffRentals() {
  return useQuery({
    queryKey: ['staff-rentals'],
    queryFn: async () => (await api.get<StaffRental[]>('/api/staff/rentals')).data,
    refetchInterval: mockPolling,
  })
}

export function useEmergencyOpen(stationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { lockerNo: string; reason: string }) =>
      (
        await api.post<CommandResult>(
          `/api/staff/stations/${stationId}/lockers/${input.lockerNo}/emergency-open`,
          { reason: input.reason },
        )
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['lockers', stationId] }),
  })
}

export function useOfflinePin(stationId: string) {
  return useMutation({
    mutationFn: async (lockerNo: string) =>
      (await api.post<OfflinePin>(`/api/staff/stations/${stationId}/lockers/${lockerNo}/offline-pin`))
        .data,
  })
}

/** Đặt tủ: giữ ngăn và tạo khoản thanh toán chờ chuyển khoản QR. */
export function useCreateRental() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { stationId: string; minutes: number }) =>
      (await api.post<CreateRentalResult>('/api/rentals', input)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-rentals'] }),
  })
}

/** Chỉ có ở bản mô phỏng: giả lập ngân hàng báo đã nhận tiền. */
export function useSimulatePaid() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) =>
      (await api.post<PaymentRecord>(`/api/payments/${code}/simulate-paid`)).data,
    onSuccess: (payment) => {
      void queryClient.invalidateQueries({ queryKey: ['rental', payment.rentalId] })
      void queryClient.invalidateQueries({ queryKey: ['my-rentals'] })
    },
  })
}

export function useRentalAction(rentalId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (action: 'open' | 'return') =>
      (await api.post<CommandResult>(`/api/rentals/${rentalId}/${action}`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rental', rentalId] })
      void queryClient.invalidateQueries({ queryKey: ['my-rentals'] })
    },
  })
}

/** Tab Truyền thông: trạng thái kết nối backend ↔ MQTT broker */
export function useCommStatus() {
  return useQuery({
    queryKey: ['comm-status'],
    queryFn: async () => (await api.get<CommStatus>('/api/staff/comm/status')).data,
    refetchInterval: 5000,
  })
}

/** Bản tin MQTT gần nhất của một cụm tủ (cũ → mới), làm mới mỗi 2 giây */
export function useCommMessages(stationId: string) {
  return useQuery({
    queryKey: ['comm-messages', stationId],
    queryFn: async () =>
      (await api.get<TrafficMessage[]>(`/api/staff/comm/${stationId}/messages`)).data,
    refetchInterval: 2000,
  })
}

export function useSendCommCommand(stationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (command: CommCommand) =>
      (await api.post<CommandResult>(`/api/staff/comm/${stationId}/commands`, command)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['comm-messages', stationId] })
      void queryClient.invalidateQueries({ queryKey: ['lockers', stationId] })
    },
  })
}
