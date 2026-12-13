import type { FeatureProperties } from '../types/gis';
export function tooltipText(props: FeatureProperties) {
  const s = props.station_info;
  return s ? `${s.name}\nکد: ${s.code}\nولتاژ: ${s.voltage_kv} kV\n${s.region}\nپروژه: ${s.project_name}` : props.name_local;
}
