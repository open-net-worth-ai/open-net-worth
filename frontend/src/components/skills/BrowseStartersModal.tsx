import { useEffect, useState } from 'react'
import { Badge, Button, Cluster, ErrorState, Loading, Modal, Stack, Text } from '../ui'
import { authFetch } from '../../api/client'
import type { Skill, StarterSkill } from '../../types/skills'
import { useT } from '../../i18n'

interface BrowseStartersModalProps {
  onClose: () => void
  onAdded: (skill: Skill) => void
}

/**
 * Browse and add built-in starter skills not yet installed.
 * GET /api/skills/starters → StarterSkill[] (only starters absent from the store).
 * "Add" → POST /api/skills/starters/{id} → {ok, skill, already?} → refresh + onAdded.
 */
export function BrowseStartersModal({ onClose, onAdded }: BrowseStartersModalProps) {
  const t = useT()
  const [starters, setStarters] = useState<StarterSkill[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null) // id of skill being added
  const [addError, setAddError] = useState<string | null>(null)
  const [added, setAdded] = useState<Set<string>>(new Set())

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const res = await authFetch('/api/skills/starters')
        if (!res.ok) {
          const d = await res.json().catch(() => null)
          const msg =
            typeof d?.detail === 'string'
              ? d.detail
              : t('skills.starters.loadFailed', { status: res.status })
          if (!cancelled) setLoadError(msg)
          return
        }
        const data: StarterSkill[] = await res.json()
        if (!cancelled) setStarters(data)
      } catch {
        if (!cancelled) setLoadError(t('skills.common.unreachable'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once; `t` only words the error
  }, [])

  async function addStarter(starter: StarterSkill) {
    setAdding(starter.id)
    setAddError(null)
    try {
      const res = await authFetch(`/api/skills/starters/${encodeURIComponent(starter.id)}`, {
        method: 'POST',
      })
      if (!res.ok) {
        const d = await res.json().catch(() => null)
        const msg =
          typeof d?.detail === 'string'
            ? d.detail
            : t('skills.starters.addFailed', { status: res.status })
        setAddError(msg)
        return
      }
      const d = await res.json()
      setAdded((prev) => new Set([...prev, starter.id]))
      onAdded(d.skill)
    } catch {
      setAddError(t('skills.common.unreachable'))
    } finally {
      setAdding(null)
    }
  }

  return (
    <Modal
      open
      size="md"
      title={t('skills.menu.starters')}
      onClose={onClose}
      footer={
        <Cluster justify="end" gap="--space-2">
          <Button variant="ghost" onClick={onClose}>
            {t('skills.common.close')}
          </Button>
        </Cluster>
      }
    >
      <Stack gap="--space-4">
        <Text tone="muted" size="sm">
          {t('skills.starters.intro')}
        </Text>

        {addError && (
          <div role="alert">
            <Text tone="bad" size="sm">
              {addError}
            </Text>
          </div>
        )}

        {loading ? (
          <Loading label={t('skills.starters.loading')} />
        ) : loadError ? (
          <ErrorState message={loadError} />
        ) : starters.length === 0 ? (
          <div style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
            <Text tone="faint" size="sm">
              {t('skills.starters.allInstalled')}
            </Text>
          </div>
        ) : (
          <div className="starter-list">
            {starters.map((s) => (
              <StarterRow
                key={s.id}
                starter={s}
                isAdded={added.has(s.id)}
                isAdding={adding === s.id}
                onAdd={() => void addStarter(s)}
              />
            ))}
          </div>
        )}
      </Stack>
    </Modal>
  )
}

function StarterRow({
  starter,
  isAdded,
  isAdding,
  onAdd,
}: {
  starter: StarterSkill
  isAdded: boolean
  isAdding: boolean
  onAdd: () => void
}) {
  const t = useT()
  return (
    <div className="starter-row">
      <div className="starter-row__info">
        <Stack gap="--space-1">
          <Text size="sm" weight={600}>
            {starter.name}
          </Text>
          {starter.description && (
            <Text tone="muted" size="xs">
              {starter.description}
            </Text>
          )}
        </Stack>
      </div>
      <div className="starter-row__action">
        {isAdded ? (
          <Badge tone="muted">{t('skills.starters.added')}</Badge>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            loading={isAdding}
            disabled={isAdding}
            onClick={onAdd}
          >
            {t('skills.starters.add')}
          </Button>
        )}
      </div>
    </div>
  )
}
