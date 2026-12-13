import type { SelectedFeature } from '../types/gis'
import { geometryLabel } from '../utils/geometry'
import { useEffect, useState } from 'react'
import { fardadUrl, getStation } from '../api'

interface Props {
  feature: SelectedFeature
  onClose: () => void
  onDelete?: () => void
  busy?: boolean
}

export function FeatureInfo({ feature, onClose, onDelete, busy }: Props) {
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getStation>> | null>(null)
  const [error, setError] = useState('')
  const stationId = feature?.properties.station_id
  useEffect(() => {
    let active = true
    if (stationId) getStation(stationId).then(data => { if (active) setDetail(data) })
      .catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [stationId])
  if (!feature) return null

  const { properties, geometryType } = feature

  const rows = Object.entries(properties).filter(
    ([k]) => !['layer', 'custom_layer_id', 'custom_fields', 'station_info', 'station_id'].includes(k),
  )
  const customFieldRows = Object.entries(properties.custom_fields || {})
  const featureLabel = properties.circle_radius_m
    ? 'دایره'
    : geometryLabel(geometryType)

  return (
    <div className="flex flex-col gap-2 p-4 border-t border-nord-border flex-shrink-0">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-medium text-nord-dim tracking-wide">اطلاعات عارضه</h3>
        <button
          onClick={onClose}
          className="text-nord-dim hover:text-nord-red transition-colors text-xs"
        >
          ✕
        </button>
      </div>

      {stationId && <div className="text-xs flex flex-col gap-2">
        {error && <p role="alert" className="text-nord-red">{error}</p>}
        {detail?.id === stationId ? <>
          <strong>{detail.name} — {detail.code}</strong>
          <span>ولتاژ: {detail.voltage_kv} kV — {detail.region}</span>
          <span>مدارها: {detail.circuits.join('، ') || 'ثبت نشده'}</span>
          <span>تعداد تجهیزات: {Object.values(detail.equipment_counts).reduce((a,b) => a+b, 0)}</span>
          <a className="text-nord-frost2 underline" href={`${fardadUrl}/stations/${detail.id}`} target="_blank" rel="noopener noreferrer">مشاهده در فرداد نیرو</a>
        </> : !error && <span>در حال دریافت اطلاعات ایستگاه...</span>}
      </div>}
      {onDelete && <button disabled={busy} onClick={onDelete} className="text-xs text-nord-red self-start">حذف عارضه از نقشه</button>}
      <div className="bg-nord-card rounded-lg border border-nord-border overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-nord-border bg-nord-hover/30">
          <span className="text-xs text-nord-frost2">{featureLabel}</span>
        </div>
        <div className="divide-y divide-nord-border">
          {rows.map(([key, val]) => (
            <div key={key} className="flex items-center px-3 py-1.5 text-xs">
              <span className="text-nord-dim w-24 flex-shrink-0">{key}</span>
              <span className="text-nord-text truncate">{String(val ?? '—')}</span>
            </div>
          ))}
          {customFieldRows.length > 0 && (
            <div className="px-3 py-2">
              <div className="text-[11px] text-nord-dim mb-2">فیلدهای فایل</div>
              <div className="space-y-1.5">
                {customFieldRows.map(([key, value]) => (
                  <div key={key} className="flex items-center gap-3 text-xs">
                    <span className="text-nord-dim w-24 flex-shrink-0 truncate">
                      {key}
                    </span>
                    <span className="text-nord-text truncate">{value || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
