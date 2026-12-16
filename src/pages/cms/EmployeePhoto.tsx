import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ImagePlus, Trash2, Users, X } from 'lucide-react'
import { Button } from '../../cms/components/Button'
import { resolveMedia } from '../../content/media'
import { photoProblem, removeEmployeePhoto, setEmployeePhoto, signedPhotoUrls } from '../../employees/api'
import { listPeople } from '../../people/api'
import type { Person } from '../../people/types'

type Props = { employeeId: string; name: string; photoPath: string | null; onChange: (path: string | null) => void }

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

// Employee photo: upload a file or copy a photo from People (About Us) into the private bucket.
export function EmployeePhoto({ employeeId, name, photoPath, onChange }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [peopleError, setPeopleError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (photoPath) signedPhotoUrls([photoPath]).then((urls) => { if (active) setUrl(urls[photoPath] ?? null) })
    return () => { active = false }
  }, [photoPath])

  function openPicker() {
    setPicking(true); setError(null)
    if (people) return
    Promise.all([listPeople('founder'), listPeople('team')])
      .then(([founders, team]) => setPeople([...founders, ...team].filter((person) => person.image_url)))
      .catch(() => setPeopleError('Unable to load People. Your account needs People access to use their photos.'))
  }

  async function save(photo: Blob) {
    setBusy(true); setError(null)
    try {
      const path = await setEmployeePhoto(employeeId, photo, photoPath)
      setPicking(false)
      onChange(path)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save the photo.')
    } finally {
      setBusy(false)
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const problem = photoProblem(file)
    if (problem) { setError(problem); return }
    void save(file)
  }

  async function copyFromPerson(person: Person) {
    setBusy(true); setError(null)
    try {
      const response = await fetch(resolveMedia(person.image_url))
      if (!response.ok) throw new Error('Unable to read that photo.')
      const blob = await response.blob()
      const problem = photoProblem(blob)
      if (problem) throw new Error(`${person.name}'s photo can't be used: ${problem}`)
      setBusy(false)
      await save(blob)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to copy that photo.')
      setBusy(false)
    }
  }

  async function remove() {
    if (!photoPath) return
    setBusy(true); setError(null)
    try {
      await removeEmployeePhoto(employeeId, photoPath)
      setUrl(null)
      onChange(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to remove the photo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="cms-employee-photo">
      <span className="cms-employee-avatar cms-employee-avatar--large" aria-hidden="true">
        {photoPath && url ? <img src={url} alt="" /> : initials(name)}
      </span>
      <div className="cms-employee-photo__actions">
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onFile} />
        <button type="button" className="cms-link-button" onClick={() => fileInput.current?.click()} disabled={busy}><ImagePlus size={14} /> Upload</button>
        <button type="button" className="cms-link-button" onClick={openPicker} disabled={busy}><Users size={14} /> From People</button>
        {photoPath ? <button type="button" className="cms-link-button" onClick={remove} disabled={busy}><Trash2 size={14} /> Remove</button> : null}
      </div>
      {busy ? <p className="cms-input-hint" role="status">Saving photo…</p> : null}
      {error ? <p className="cms-input-hint cms-input-hint--error" role="alert">{error}</p> : null}
      {picking ? (
        <div className="cms-photo-picker" role="dialog" aria-label="Choose a photo from People">
          <div className="cms-photo-picker__head"><strong>Use a photo from People</strong><Button variant="outline" onClick={() => setPicking(false)} startIcon={<X size={16} />}>Close</Button></div>
          <p className="cms-input-hint">The photo is copied into this employee's private record; changing it later in People won't affect it.</p>
          {peopleError ? <p className="cms-alert cms-alert--error">{peopleError}</p> : null}
          {!people && !peopleError ? <p className="cms-state" role="status">Loading People…</p> : null}
          {people && !people.length ? <p className="cms-state cms-state--empty">No People profiles have a photo.</p> : null}
          {people?.length ? (
            <div className="cms-photo-picker__grid">
              {people.map((person) => (
                <button key={person.id} type="button" onClick={() => copyFromPerson(person)} disabled={busy}>
                  <img src={resolveMedia(person.image_url)} alt="" />
                  <span>{person.name}</span>
                  <small>{person.role}</small>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
