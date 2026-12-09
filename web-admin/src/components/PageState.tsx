import { errorMessage } from '../api/client.ts'

export function Loading({ text = 'Đang tải…' }: { text?: string }) {
  return <div className="page-state">{text}</div>
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <div className="page-state error" role="alert">
      {errorMessage(error)}
    </div>
  )
}
