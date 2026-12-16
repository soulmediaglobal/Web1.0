import type { LoginRecord } from '../../users/types'

// City on top, country below in smaller text. IP-based locations are marked as approximate.
export function LocationCell({ row }: { row: Pick<LoginRecord, 'city' | 'country' | 'location_source'> }) {
  if (!row.city && !row.country) return <td>—</td>
  const approximate = row.location_source !== 'device'
  return (
    <td>
      <span className="cms-location">
        <span className="cms-location__city">{row.city ?? row.country}</span>
        <span className="cms-location__country">
          {row.city ? row.country : null}
          {approximate ? <span className="cms-location__approx" title="Estimated from the IP address; may show the internet provider's or VPN's city.">approx.</span> : null}
        </span>
      </span>
    </td>
  )
}
