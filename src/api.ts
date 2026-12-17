import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { localDay, type Visit, type Command } from '../shared/model'
const key = ['visits'] as const
const pages = import.meta.env.MODE === 'pages'
type ScheduleData = { today: string; rows: Visit[] }
function refreshInterval() {
  const now = new Date()
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 50)
  return Math.min(30_000, midnight.getTime() - now.getTime())
}
class ServerError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
async function request(path: string, options: RequestInit = {}): Promise<Visit[]> {
  let res: Response
  try {
    res = await fetch('/api/' + path, { ...options, signal: options.signal ?? AbortSignal.timeout(15000) })
  } catch {
    throw new Error('Сервер недоступен. Проверь подключение и повтори попытку.')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok || !Array.isArray(body))
    throw new ServerError(body?.message || 'Не удалось получить данные. Попробуй ещё раз.', res.status)
  return body
}
export function useVisits() {
  return useQuery({
    queryKey: key,
    // Меняем дату и список вместе, чтобы в полночь не показывать пустой экран.
    queryFn: async ({ signal }): Promise<ScheduleData> => {
      const today = localDay()
      const rows = pages
        ? await (await import('./browser-store')).browserVisits(today)
        : await request('visits?today=' + today, { signal })
      return { today, rows }
    },
    retry: 1,
    refetchInterval: refreshInterval,
    refetchOnWindowFocus: true,
  })
}
export function useChange() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (cmd: Command) => {
      if (pages) return (await import('./browser-store')).browserVisits(localDay(), cmd)
      return request('commands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cmd),
      })
    },
    onSuccess: async (rows) => {
      await cache.cancelQueries({ queryKey: key })
      const today = cache.getQueryData<ScheduleData>(key)?.today ?? localDay()
      cache.setQueryData(key, { today, rows })
      if (today !== localDay()) await cache.invalidateQueries({ queryKey: key })
    },
    onError: (err) => {
      if ('status' in err && err.status === 409) void cache.invalidateQueries({ queryKey: key })
    },
  })
}
