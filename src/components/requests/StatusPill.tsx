import { STATUS_LABEL, STATUS_STYLE, type RequestStatus } from '../../lib/types'

export default function StatusPill({ status }: { status: RequestStatus }) {
  return <span className={`inline-block shrink-0 self-start rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
}
